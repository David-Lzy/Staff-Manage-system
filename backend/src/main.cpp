#include "service.h"
#include <condition_variable>
#include <curl/curl.h>
#include <filesystem>
#include <functional>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

namespace {
// Bounded workers keep blocking PostgreSQL/model calls off Drogon's event loops.
class Workers {
    std::mutex mutex_;
    std::condition_variable ready_;
    std::queue<std::function<void()>> tasks_;
    bool stopping_ = false;
    size_t capacity_;
    std::vector<std::thread> threads_;

  public:
    explicit Workers(int count, size_t capacity = 64) : capacity_(capacity) {
        for (int i = 0; i < count; ++i)
            threads_.emplace_back([this] {
                while (true) {
                    std::function<void()> task;
                    {
                        std::unique_lock lock(mutex_);
                        ready_.wait(lock, [this] { return stopping_ || !tasks_.empty(); });
                        if (stopping_ && tasks_.empty())
                            return;
                        task = std::move(tasks_.front());
                        tasks_.pop();
                    }
                    task();
                }
            });
    }
    ~Workers() {
        {
            std::lock_guard lock(mutex_);
            stopping_ = true;
        }
        ready_.notify_all();
        for (auto& t : threads_)
            t.join();
    }
    bool submit(std::function<void()> task) {
        std::lock_guard lock(mutex_);
        if (tasks_.size() >= capacity_)
            return false;
        tasks_.push(std::move(task));
        ready_.notify_one();
        return true;
    }
};
drogon::HttpResponsePtr response(int status, const Json::Value& body) {
    auto r = drogon::HttpResponse::newHttpJsonResponse(body);
    r->setStatusCode(static_cast<drogon::HttpStatusCode>(status));
    r->addHeader("Cache-Control", "no-store");
    if (status == 429)
        r->addHeader("Retry-After", "60");
    return r;
}
Json::Value error(const staff::Error& e) {
    Json::Value v;
    v["error"]["code"] = e.code;
    v["error"]["message"] = e.what();
    v["error"]["fields"] = e.fields;
    return v;
}
void originCheck(const drogon::HttpRequestPtr& req) {
    if (req->method() == drogon::Get || req->method() == drogon::Head)
        return;
    auto origin = req->getHeader("origin");
    if (origin.empty())
        return;
    auto expected = staff::env("PUBLIC_ORIGIN", staff::env("RENDER_EXTERNAL_URL"));
    if (expected.empty())
        expected = (req->isOnSecureConnection() ? "https://" : "http://") + req->getHeader("host");
    if (origin != expected)
        throw staff::Error(403, "origin_rejected", "请从本站页面提交修改。");
}
} // namespace
int main(int argc, char** argv) {
    using namespace staff;
    setenv("PGCONNECT_TIMEOUT", "5", 0);
    if (env("DATABASE_URL").empty()) {
        std::cerr << "DATABASE_URL is required\n";
        return 1;
    }
    try {
        curl_global_init(CURL_GLOBAL_DEFAULT);
        {
            Db db;
            migrate(db);
            if (argc == 2 && std::string(argv[1]) == "--reset-demo") {
                seed(db, true);
                std::cout << "Demo data reset\n";
                return 0;
            }
            seed(db);
            db.script("DELETE FROM rate_limits WHERE updated_at < now()-interval '2 days'; DELETE "
                      "FROM sessions WHERE last_seen < now()-interval '7 days'");
            if (argc == 2 && std::string(argv[1]) == "--migrate") {
                std::cout << "Migrations and seed are ready\n";
                return 0;
            }
            if (argc > 1) {
                std::cerr << "Usage: staff-server [--migrate|--reset-demo]\n";
                return 1;
            }
        }
        Workers workers(6), aiWorkers(2, 2);
        auto handler = [&workers, &aiWorkers](
                           const drogon::HttpRequestPtr& req,
                           std::function<void(const drogon::HttpResponsePtr&)>&& callback) {
            auto cb = std::move(callback);
            auto& queue = req->path() == "/api/v1/assistant/query" ? aiWorkers : workers;
            bool accepted = queue.submit([req, cb] {
                drogon::HttpResponsePtr result;
                std::string cookie;
                try {
                    originCheck(req);
                    Db db;
                    if (req->path() == "/healthz") {
                        Json::Value body;
                        body["status"] = "ok";
                        body["database"] = "ready";
                        result = response(200, body);
                    } else {
                        Context ctx{db, req, "", "", "", clock(db)};
                        identify(ctx);
                        cookie = ctx.cookie;
                        auto reply = route(ctx);
                        result = response(reply.status, reply.body);
                    }
                } catch (const Error& e) {
                    result = response(e.status, error(e));
                } catch (const DbError& e) {
                    if (e.state == "23505") {
                        Error err(409, "duplicate_employee_number",
                                  "这个员工编号已被使用，包括回收站中的记录。");
                        err.fields["employee_number"] = "请使用不同的员工编号。";
                        result = response(409, error(err));
                    } else {
                        std::cerr << "Database error [" << e.state << "]\n";
                        result = response(503, error(Error(503, "database_unavailable",
                                                           "数据服务暂不可用，请稍后重试。")));
                    }
                } catch (const std::exception&) {
                    std::cerr << "Unhandled request error\n";
                    result = response(
                        500, error(Error(500, "internal_error", "服务暂时遇到问题，请稍后重试。")));
                }
                if (!cookie.empty()) {
                    drogon::Cookie c("staff_session", cookie);
                    c.setPath("/");
                    c.setHttpOnly(true);
                    c.setMaxAge(7 * 24 * 3600);
                    c.setSameSite(drogon::Cookie::SameSite::kLax);
                    c.setSecure(env("APP_ENV", "development") == "production");
                    result->addCookie(c);
                }
                cb(result);
            });
            if (!accepted)
                cb(response(503, error(Error(503, "busy", "当前访问人数较多，请稍后再试。"))));
        };
        auto& app = drogon::app();
        app.setLogLevel(trantor::Logger::kWarn).setThreadNum(2).setClientMaxBodySize(16384);
        app.setDocumentRoot(env("STATIC_DIR", "frontend/dist"));
        app.registerHandlerViaRegex("/api/.*", handler,
                                    {drogon::Get, drogon::Post, drogon::Patch, drogon::Delete,
                                     drogon::Put, drogon::Options});
        app.registerHandler("/healthz", handler, {drogon::Get});
        app.setCustom404Page(drogon::HttpResponse::newHttpJsonResponse(
            error(Error(404, "not_found", "页面不存在。"))));
        app.registerPreRoutingAdvice([](const drogon::HttpRequestPtr& req,
                                        drogon::AdviceCallback&& cb,
                                        drogon::AdviceChainCallback&& next) {
            auto path = req->path();
            if (req->method() == drogon::Get &&
                (path == "/" || path == "/employees" || path == "/departments" ||
                 path == "/contracts" || path == "/activity" || path == "/about")) {
                auto file = env("STATIC_DIR", "frontend/dist") + "/index.html";
                if (std::filesystem::exists(file)) {
                    auto res = drogon::HttpResponse::newFileResponse(file);
                    res->addHeader("Cache-Control", "no-cache");
                    cb(res);
                    return;
                }
            }
            next();
        });
        app.registerPostHandlingAdvice(
            [](const drogon::HttpRequestPtr&, const drogon::HttpResponsePtr& r) {
                r->addHeader("X-Content-Type-Options", "nosniff");
                r->addHeader("Referrer-Policy", "same-origin");
                r->addHeader("X-Frame-Options", "DENY");
                r->addHeader("Content-Security-Policy",
                             "default-src 'self'; script-src 'self'; style-src 'self' "
                             "'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src "
                             "'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
            });
        auto port = positiveInteger(env("PORT", "9000"), 9000, 65535);
        std::cout << "Staff Studio listening on port " << port << "\n";
        app.addListener("0.0.0.0", static_cast<uint16_t>(port)).run();
        curl_global_cleanup();
    } catch (const DbError& e) {
        std::cerr << "Startup database error [" << e.state << "]\n";
        return 1;
    } catch (const std::exception& e) {
        std::cerr << "Startup failed: " << e.what() << "\n";
        return 1;
    }
}
