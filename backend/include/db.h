#pragma once
#include "domain.h"
#include <libpq-fe.h>
#include <memory>
#include <vector>
namespace staff {
struct DbError : std::runtime_error {
    std::string state;
    explicit DbError(std::string s)
        : std::runtime_error("Database operation failed"), state(std::move(s)) {}
};
class Db {
    PGconn* connection_;

  public:
    Db();
    ~Db();
    Db(const Db&) = delete;
    Db& operator=(const Db&) = delete;
    Json::Value query(const std::string& sql, const std::vector<std::string>& args = {});
    void script(const std::string& sql);
};
class Transaction {
    Db& db_;
    bool done_ = false;

  public:
    explicit Transaction(Db& db) : db_(db) {
        db_.script("BEGIN");
    }
    ~Transaction() {
        if (!done_)
            try {
                db_.script("ROLLBACK");
            } catch (...) {
            }
    }
    void commit() {
        db_.script("COMMIT");
        done_ = true;
    }
};
void migrate(Db& db);
void seed(Db& db, bool reset = false);
bool consume(Db& db, const std::string& key, const std::string& bucket, int limit);
std::string sha256(const std::string& input);
std::string randomToken();
} // namespace staff
