#include "db.h"
#include <algorithm>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <sstream>

namespace staff {
static PGconn* connect() {
    auto url = env("DATABASE_URL");
    if (env("APP_ENV") == "production") {
        const char* keys[] = {"dbname", "connect_timeout", "sslmode", "sslrootcert", nullptr};
        const char* values[] = {url.c_str(), "5", "verify-full", "system", nullptr};
        return PQconnectdbParams(keys, values, 1);
    }
    const char* keys[] = {"dbname", "connect_timeout", nullptr};
    const char* values[] = {url.c_str(), "5", nullptr};
    return PQconnectdbParams(keys, values, 1);
}
Db::Db() : connection_(connect()) {
    if (!connection_ || PQstatus(connection_) != CONNECTION_OK) {
        if (connection_)
            PQfinish(connection_);
        connection_ = nullptr;
        throw DbError("connection");
    }
    try {
        query(
            "SELECT set_config('TimeZone',$1,false), set_config('statement_timeout','8000',false), "
            "set_config('lock_timeout','3000',false)",
            {env("APP_TIMEZONE", "Australia/Adelaide")});
    } catch (...) {
        PQfinish(connection_);
        connection_ = nullptr;
        throw;
    }
}
Db::~Db() {
    if (connection_)
        PQfinish(connection_);
}
Json::Value Db::query(const std::string& sql, const std::vector<std::string>& args) {
    std::vector<const char*> params;
    for (auto& a : args)
        params.push_back(a.c_str());
    std::unique_ptr<PGresult, decltype(&PQclear)> result(
        PQexecParams(connection_, sql.c_str(), int(params.size()), nullptr, params.data(), nullptr,
                     nullptr, 0),
        PQclear);
    if (!result || (PQresultStatus(result.get()) != PGRES_TUPLES_OK &&
                    PQresultStatus(result.get()) != PGRES_COMMAND_OK)) {
        const char* code = result ? PQresultErrorField(result.get(), PG_DIAG_SQLSTATE) : nullptr;
        throw DbError(code ? code : "unknown");
    }
    Json::Value rows(Json::arrayValue);
    for (int i = 0; i < PQntuples(result.get()); ++i) {
        Json::Value row(Json::objectValue);
        for (int j = 0; j < PQnfields(result.get()); ++j) {
            auto key = PQfname(result.get(), j);
            if (PQgetisnull(result.get(), i, j)) {
                row[key] = Json::nullValue;
                continue;
            }
            std::string value = PQgetvalue(result.get(), i, j);
            switch (PQftype(result.get(), j)) {
            case 16:
                row[key] = (value == "t");
                break;
            case 20:
            case 21:
            case 23:
                row[key] = Json::Int64(std::stoll(value));
                break;
            case 114:
            case 3802:
                row[key] = parseJson(value);
                break;
            default:
                row[key] = value;
            }
        }
        rows.append(row);
    }
    return rows;
}
void Db::script(const std::string& sql) {
    std::unique_ptr<PGresult, decltype(&PQclear)> r(PQexec(connection_, sql.c_str()), PQclear);
    if (!r || (PQresultStatus(r.get()) != PGRES_COMMAND_OK &&
               PQresultStatus(r.get()) != PGRES_TUPLES_OK)) {
        auto code = r ? PQresultErrorField(r.get(), PG_DIAG_SQLSTATE) : nullptr;
        throw DbError(code ? code : "unknown");
    }
}
std::string sha256(const std::string& input) {
    unsigned char digest[EVP_MAX_MD_SIZE];
    unsigned int len = 0;
    if (!EVP_Digest(input.data(), input.size(), digest, &len, EVP_sha256(), nullptr))
        throw std::runtime_error("Digest failed");
    std::ostringstream s;
    for (unsigned i = 0; i < len; ++i)
        s << std::hex << std::setw(2) << std::setfill('0') << int(digest[i]);
    return s.str();
}
std::string randomToken() {
    unsigned char bytes[32];
    if (RAND_bytes(bytes, sizeof(bytes)) != 1)
        throw std::runtime_error("Random generation failed");
    std::ostringstream s;
    for (auto b : bytes)
        s << std::hex << std::setw(2) << std::setfill('0') << int(b);
    return s.str();
}
void migrate(Db& db) {
    Transaction transaction(db);
    db.query("SELECT pg_advisory_xact_lock(7368101)");
    db.script("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text "
              "NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
    std::vector<std::filesystem::path> files;
    for (const auto& file :
         std::filesystem::directory_iterator(env("MIGRATIONS_DIR", "backend/migrations")))
        if (file.path().extension() == ".sql")
            files.push_back(file.path());
    std::sort(files.begin(), files.end());
    if (files.empty())
        throw std::runtime_error("No migrations found");
    for (const auto& file : files) {
        std::ifstream stream(file);
        if (!stream)
            throw std::runtime_error("Migration file cannot be read");
        std::string sql((std::istreambuf_iterator<char>(stream)), {});
        const auto checksum = sha256(sql);
        auto existing = db.query("SELECT checksum FROM schema_migrations WHERE name=$1",
                                 {file.filename().string()});
        if (!existing.empty()) {
            if (existing[0]["checksum"].asString() != checksum)
                throw std::runtime_error("Applied migration checksum changed");
            continue;
        }
        db.script(sql);
        db.query("INSERT INTO schema_migrations(name,checksum) VALUES ($1,$2)",
                 {file.filename().string(), checksum});
    }
    transaction.commit();
}
void seed(Db& db, bool reset) {
    Transaction transaction(db);
    db.query("SELECT pg_advisory_xact_lock(7368101)");
    if (!reset && !db.query("SELECT id FROM demo_state").empty()) {
        transaction.commit();
        return;
    }
    if (reset) {
        db.script("DELETE FROM activity_log; DELETE FROM employees; DELETE FROM departments; "
                  "DELETE FROM demo_state");
        db.query("INSERT INTO activity_log(actor,action,employee_name) VALUES "
                 "('维护者','reset','演示数据')");
    }
    db.script(R"(
      INSERT INTO departments(id,name,color,description) VALUES
      ('engineering','研发部','#6478ed','用技术把想法变为现实'),
      ('product','产品部','#14b8a6','发现需求，创造值得使用的产品'),
      ('design','设计部','#a78bfa','让每一次体验都更美好'),
      ('marketing','市场部','#f59e0b','连接品牌与更广阔的世界'),
      ('operations','运营部','#38bdf8','让业务在细节中持续成长'),
      ('people','人力资源部','#f472b6','陪伴每一个人的成长');
      INSERT INTO employees(employee_number,name,department_id,job_title,hire_date,status,contract_start,contract_end,notes)
      SELECT 'ST-' || (1000+i)::text,
        (ARRAY['林','陈','周','许','沈','陆','顾','苏','程','叶'])[1+(i-1)%10] ||
        (ARRAY['知夏','予安','星野','书言','亦然','清和','以宁','景行','沐辰','云舒','时雨','望川'])[1+(i-1)%12],
        (ARRAY['engineering','product','design','marketing','operations','people'])[1+(i-1)%6],
        CASE (i-1)%6
          WHEN 0 THEN (ARRAY['软件工程师','后端工程师','质量工程师'])[1+((i-1)/6)%3]
          WHEN 1 THEN (ARRAY['产品经理','产品分析师','产品运营'])[1+((i-1)/6)%3]
          WHEN 2 THEN (ARRAY['体验设计师','界面设计师','视觉设计师'])[1+((i-1)/6)%3]
          WHEN 3 THEN (ARRAY['品牌策划','内容策划','增长专员'])[1+((i-1)/6)%3]
          WHEN 4 THEN (ARRAY['业务运营','用户运营','数据运营'])[1+((i-1)/6)%3]
          ELSE (ARRAY['人力资源专员','招聘专员','组织发展专员'])[1+((i-1)/6)%3] END,
        CASE WHEN i<=6 THEN current_date-i*4 ELSE current_date-(30+i*17) END,
        CASE WHEN i%13=0 THEN 'departed' WHEN i%11=0 THEN 'on_leave' ELSE 'active' END,
        CASE WHEN i<=6 THEN current_date-i*4 ELSE current_date-(30+i*17) END,
        CASE WHEN i<=6 THEN current_date+i*17 WHEN i%7=0 THEN NULL ELSE current_date+(ARRAY[-7,0,7,21,90,365])[1+(i-1)%6] END,
        '这是一条虚构的演示记录。欢迎一起完善这间小小的数字办公室。'
      FROM generate_series(1,60) AS g(i);
      INSERT INTO demo_state(id) VALUES (1);
    )");
    if (!reset)
        db.query("INSERT INTO activity_log(actor,action,employee_name) VALUES('Staff "
                 "Studio','reset','60 位虚构伙伴的共享办公室')");
    transaction.commit();
}
bool consume(Db& db, const std::string& key, const std::string& bucket, int limit) {
    auto result = db.query(R"(INSERT INTO rate_limits(key,bucket,uses) VALUES($1,$2,1)
      ON CONFLICT(key,bucket) DO UPDATE SET uses=rate_limits.uses+1,updated_at=now()
      WHERE rate_limits.uses < $3::integer RETURNING uses)",
                           {key, bucket, std::to_string(limit)});
    return !result.empty();
}
} // namespace staff
