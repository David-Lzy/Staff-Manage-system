#include "service.h"
#include <regex>

namespace staff {
static const std::string fields = R"(SELECT to_jsonb(e) || jsonb_build_object(
  'department_name',d.name,'department_color',d.color,
  'contract_state',CASE WHEN e.status='departed' THEN 'inactive' WHEN e.contract_end IS NULL THEN 'long_term'
    WHEN e.contract_end<current_date THEN 'expired' WHEN e.contract_end<=current_date+30 THEN 'soon' ELSE 'valid' END,
  'days_remaining',e.contract_end-current_date) AS item
  FROM employees e JOIN departments d ON e.department_id=d.id )";
static const std::string where = R"( WHERE
  ($1='' OR e.name ILIKE '%'||$1||'%' OR e.employee_number ILIKE '%'||$1||'%' OR e.job_title ILIKE '%'||$1||'%')
  AND ($2='' OR e.department_id=$2) AND ($3='' OR e.status=$3)
  AND ($4='' OR (e.status<>'departed' AND (
    ($4='expired' AND e.contract_end<current_date) OR
    ($4='soon' AND e.contract_end BETWEEN current_date AND current_date+30) OR
    ($4='long_term' AND e.contract_end IS NULL) OR ($4='valid' AND e.contract_end>current_date+30))))
  AND ($5='' OR (e.status<>'departed' AND e.contract_end>=NULLIF($5,'')::date))
  AND ($6='' OR (e.status<>'departed' AND e.contract_end<=NULLIF($6,'')::date))
  AND ((e.deleted_at IS NOT NULL)=$7::boolean) )";

static std::vector<std::string> parameters(Db& db, const Json::Value& f) {
    validateFilters(f);
    auto department = f.get("department", "").asString();
    if (!department.empty() &&
        db.query("SELECT id FROM departments WHERE id=$1", {department}).empty())
        throw Error(400, "unknown_department", "这个部门不存在。");
    std::vector<std::string> result;
    for (const char* key :
         {"q", "department", "status", "contract", "contract_from", "contract_to"})
        result.push_back(f.get(key, "").asString());
    result.push_back(f.get("deleted", "false").asString().empty()
                         ? "false"
                         : f.get("deleted", "false").asString());
    return result;
}
Json::Value clock(Db& db) {
    return db.query(
        "SELECT current_date::text AS today, to_json(now()) AS now, to_char(now(),'YYYY-MM-DD "
        "HH24:MI') AS minute, current_setting('TimeZone') AS timezone")[0];
}
Json::Value listEmployees(Db& db, const Json::Value& filters, int page, int pageSize) {
    auto args = parameters(db, filters);
    Json::Value result;
    result["total"] =
        db.query("SELECT count(*) AS total FROM employees e" + where, args)[0]["total"];
    args.push_back(std::to_string(pageSize));
    args.push_back(std::to_string((page - 1) * pageSize));
    auto rows =
        db.query(fields + where +
                     " ORDER BY e.created_at DESC,e.id DESC LIMIT $8::integer OFFSET $9::integer",
                 args);
    result["items"] = Json::Value(Json::arrayValue);
    for (auto& row : rows)
        result["items"].append(row["item"]);
    result["page"] = page;
    result["page_size"] = pageSize;
    result["total_pages"] = (result["total"].asInt() + pageSize - 1) / pageSize;
    return result;
}
Json::Value employee(Db& db, const std::string& id) {
    if (!std::regex_match(id, std::regex("[1-9][0-9]{0,14}")))
        throw Error(404, "not_found", "没有找到这位员工。");
    auto rows = db.query(fields + " WHERE e.id=$1::bigint", {id});
    if (rows.empty())
        throw Error(404, "not_found", "没有找到这位员工。");
    return rows[0]["item"];
}
Json::Value departmentStats(Db& db, const Json::Value& filters) {
    auto args = parameters(db, filters);
    return db.query("WITH matched AS (SELECT e.* FROM employees e" + where + R"()
      SELECT d.id,d.name,d.color,d.description,count(e.id) AS total,
        count(e.id) FILTER(WHERE e.status='active') AS active,
        count(e.id) FILTER(WHERE e.status='on_leave') AS on_leave,
        count(e.id) FILTER(WHERE e.status='departed') AS departed,
        count(e.id) FILTER(WHERE e.status<>'departed' AND e.contract_end BETWEEN current_date AND current_date+30) AS expiring,
        (SELECT COALESCE(jsonb_agg(p),'[]'::jsonb) FROM
          (SELECT job_title AS title,count(*) AS total FROM matched WHERE department_id=d.id GROUP BY job_title ORDER BY count(*) DESC,job_title LIMIT 5) p) AS positions
      FROM departments d LEFT JOIN matched e ON d.id=e.department_id
      GROUP BY d.id ORDER BY count(e.id) DESC,d.id)",
                    args);
}
Json::Value contractSummary(Db& db, const Json::Value& filters) {
    auto args = parameters(db, filters);
    return db.query(
        R"(SELECT count(*) FILTER(WHERE e.status<>'departed' AND e.contract_end<current_date) AS expired,
      count(*) FILTER(WHERE e.status<>'departed' AND e.contract_end BETWEEN current_date AND current_date+30) AS soon,
      count(*) FILTER(WHERE e.status<>'departed' AND e.contract_end>current_date+30) AS valid,
      count(*) FILTER(WHERE e.status<>'departed' AND e.contract_end IS NULL) AS long_term
      FROM employees e)" +
            where,
        args)[0];
}
void identify(Context& ctx) {
    auto token = ctx.request->getCookie("staff_session");
    if (std::regex_match(token, std::regex("[a-f0-9]{64}"))) {
        ctx.sessionHash = sha256(token);
        auto rows = ctx.db.query("UPDATE sessions SET last_seen=now() WHERE token_hash=$1 AND "
                                 "last_seen>now()-interval '7 days' RETURNING name",
                                 {ctx.sessionHash});
        if (!rows.empty()) {
            ctx.actor = rows[0]["name"].asString();
            return;
        }
    }
    token = randomToken();
    ctx.sessionHash = sha256(token);
    ctx.actor = "访客 · " + token.substr(0, 6);
    ctx.db.query("INSERT INTO sessions(token_hash,name) VALUES($1,$2)",
                 {ctx.sessionHash, ctx.actor});
    ctx.cookie = token;
}
static Json::Value body(Context& ctx) {
    auto input = ctx.request->body();
    if (input.size() > 16384)
        throw Error(413, "too_large", "提交的内容过长。");
    if (ctx.request->getHeader("content-type").find("application/json") != 0)
        throw Error(415, "json_required", "请使用 JSON 提交请求。");
    auto parsed = parseJson(std::string(input));
    if (!parsed.isObject())
        throw Error(400, "invalid_json", "请求内容必须是 JSON 对象。");
    return parsed;
}
static void writeLimit(Context& ctx) {
    if (!consume(ctx.db, "write:" + ctx.sessionHash, ctx.clock["minute"].asString(), 30))
        throw Error(429, "write_rate_limited", "操作有些频繁，请稍等一分钟再试。");
}
static void log(Context& ctx, const std::string& action, const Json::Value& before,
                const Json::Value& after) {
    ctx.db.query(
        R"(INSERT INTO activity_log(actor,action,employee_id,employee_name,before_snapshot,after_snapshot)
      VALUES($1,$2,$3::bigint,$4,$5::jsonb,$6::jsonb))",
        {ctx.actor, action, after["id"].asString(), after["name"].asString(), jsonString(before),
         jsonString(after)});
}
static void departmentExists(Db& db, const Json::Value& data) {
    if (db.query("SELECT id FROM departments WHERE id=$1", {data["department_id"].asString()})
            .empty()) {
        Error err(400, "validation_failed", "请选择有效的部门。");
        err.fields["department_id"] = "这个部门不存在。";
        throw err;
    }
}
static std::vector<std::string> employeeArgs(const Json::Value& data) {
    std::vector<std::string> args;
    for (const char* k : {"employee_number", "name", "department_id", "job_title", "hire_date",
                          "status", "contract_start"})
        args.push_back(data[k].asString());
    args.push_back(data["contract_end"].isNull() ? "" : data["contract_end"].asString());
    args.push_back(data.get("notes", "").asString());
    return args;
}
static Json::Value filters(Context& ctx) {
    Json::Value result(Json::objectValue);
    for (const char* k :
         {"q", "department", "status", "contract", "contract_from", "contract_to", "deleted"}) {
        auto value = ctx.request->getParameter(k);
        if (!value.empty())
            result[k] = value;
    }
    return result;
}
static Json::Value activity(Db& db) {
    Json::Value items(Json::arrayValue);
    auto rows = db.query("SELECT to_jsonb(a) AS item FROM (SELECT "
                         "id,actor,action,employee_id,employee_name,created_at FROM activity_log "
                         "ORDER BY id DESC LIMIT 40) a");
    for (auto& row : rows)
        items.append(row["item"]);
    return items;
}
Reply route(Context& ctx) {
    const auto path = ctx.request->path();
    const auto method = ctx.request->method();
    auto& db = ctx.db;
    if (method == drogon::Get && path == "/api/v1/session") {
        Json::Value result = ctx.clock;
        result["visitor"] = ctx.actor;
        result["ai_available"] = !env("AI_API_KEY").empty();
        return {200, result};
    }
    if (method == drogon::Get && path == "/api/v1/employees") {
        Transaction tx(db);
        db.script("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        auto result = listEmployees(
            db, filters(ctx), positiveInteger(ctx.request->getParameter("page"), 1, 10000),
            positiveInteger(ctx.request->getParameter("page_size"), 12, 50));
        result["queried_at"] = ctx.clock["now"];
        tx.commit();
        return {200, result};
    }
    if (method == drogon::Post && path == "/api/v1/employees") {
        writeLimit(ctx);
        auto data = body(ctx);
        validateEmployee(data);
        departmentExists(db, data);
        Transaction tx(db);
        db.query("SELECT pg_advisory_xact_lock(7368102)");
        if (db.query("SELECT count(*) AS n FROM employees")[0]["n"].asInt() >= 2000)
            throw Error(409, "demo_capacity",
                        "演示空间已达到 2000 条记录上限，可以编辑或恢复已有记录。");
        auto rows = db.query(
            R"(INSERT INTO employees(employee_number,name,department_id,job_title,hire_date,status,contract_start,contract_end,notes)
          VALUES($1,$2,$3,$4,$5::date,$6,$7::date,NULLIF($8,'')::date,$9) RETURNING id)",
            employeeArgs(data));
        auto saved = employee(db, rows[0]["id"].asString());
        log(ctx, "created", Json::nullValue, saved);
        tx.commit();
        return {201, saved};
    }
    std::smatch match;
    if (std::regex_match(path, match,
                         std::regex("/api/v1/employees/([1-9][0-9]{0,14})(/restore)?"))) {
        std::string id = match[1];
        bool restore = match[2].matched;
        if (method == drogon::Get && !restore)
            return {200, employee(db, id)};
        if ((method == drogon::Patch && !restore) || (method == drogon::Delete && !restore) ||
            (method == drogon::Post && restore)) {
            writeLimit(ctx);
            auto data = body(ctx);
            int version = requireVersion(data);
            if (method == drogon::Patch) {
                validateEmployee(data);
                departmentExists(db, data);
            }
            Transaction tx(db);
            db.query("SELECT id FROM employees WHERE id=$1::bigint FOR UPDATE", {id});
            auto before = employee(db, id);
            if (before["version"].asInt() != version)
                throw Error(
                    409, "version_conflict",
                    "这条记录刚刚被其他访客更新。你的输入已保留，请载入最新记录后重新确认。");
            bool deleted = !before["deleted_at"].isNull();
            if (deleted != restore)
                throw Error(409, "record_state_changed",
                            deleted ? "这条记录已进入回收站，请先恢复。" : "这条记录已经恢复了。");
            std::string action;
            if (method == drogon::Patch) {
                auto args = employeeArgs(data);
                args.push_back(id);
                db.query(
                    R"(UPDATE employees SET employee_number=$1,name=$2,department_id=$3,job_title=$4,
                    hire_date=$5::date,status=$6,contract_start=$7::date,contract_end=NULLIF($8,'')::date,notes=$9,
                    version=version+1,updated_at=now() WHERE id=$10::bigint)",
                    args);
                action = "updated";
            } else {
                db.query(
                    "UPDATE employees SET deleted_at=" + std::string(restore ? "NULL" : "now()") +
                        ",version=version+1,updated_at=now() WHERE id=$1::bigint",
                    {id});
                action = restore ? "restored" : "deleted";
            }
            auto saved = employee(db, id);
            log(ctx, action, before, saved);
            tx.commit();
            return {200, saved};
        }
    }
    if (method == drogon::Get && path == "/api/v1/departments") {
        Json::Value r;
        r["items"] = departmentStats(db);
        r["queried_at"] = ctx.clock["now"];
        return {200, r};
    }
    if (method == drogon::Get && path == "/api/v1/activity") {
        Json::Value r;
        r["items"] = activity(db);
        return {200, r};
    }
    if (method == drogon::Get && path == "/api/v1/dashboard") {
        Transaction tx(db);
        db.script("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        Json::Value r;
        r["stats"] = db.query(R"(SELECT count(*) AS total,
          count(*) FILTER(WHERE status IN ('active','on_leave')) AS headcount,
          count(*) FILTER(WHERE status='on_leave') AS on_leave,
          count(*) FILTER(WHERE hire_date BETWEEN current_date-30 AND current_date) AS new_hires,
          count(DISTINCT department_id) AS departments FROM employees WHERE deleted_at IS NULL)")
                         [0];
        r["contracts"] = contractSummary(db);
        r["departments"] = departmentStats(db);
        r["activity"] = activity(db);
        r["visitors"] = db.query(
            "SELECT count(*) AS n FROM sessions WHERE last_seen>now()-interval '10 minutes'")[0]
                                                                                             ["n"];
        Json::Value f;
        f["contract"] = "soon";
        r["expiring"] = listEmployees(db, f, 1, 5)["items"];
        r["clock"] = ctx.clock;
        tx.commit();
        return {200, r};
    }
    if (method == drogon::Post && path == "/api/v1/assistant/query")
        return {200, assistant(ctx, body(ctx))};
    throw Error(404, "not_found", "没有找到这个接口。");
}
} // namespace staff
