#pragma once
#include "db.h"
#include <drogon/drogon.h>

namespace staff {
struct Reply {
    int status = 200;
    Json::Value body;
};
struct Context {
    Db& db;
    drogon::HttpRequestPtr request;
    std::string sessionHash, actor, cookie;
    Json::Value clock;
};
Json::Value listEmployees(Db& db, const Json::Value& filters, int page = 1, int pageSize = 12);
Json::Value employee(Db& db, const std::string& id);
Json::Value departmentStats(Db& db, const Json::Value& filters = Json::Value(Json::objectValue));
Json::Value contractSummary(Db& db, const Json::Value& filters = Json::Value(Json::objectValue));
Json::Value clock(Db& db);
Reply route(Context& ctx);
void identify(Context& ctx);
Json::Value assistant(Context& ctx, const Json::Value& body);
Json::Value requestModel(const Json::Value& messages, int maxTokens);
} // namespace staff
