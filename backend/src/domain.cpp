#include "domain.h"
#include <charconv>
#include <cstdlib>
#include <regex>
#include <set>

namespace staff {
std::string env(const char* key, const std::string& fallback) {
    auto value = std::getenv(key);
    return value && *value ? value : fallback;
}
Json::Value parseJson(const std::string& input) {
    Json::CharReaderBuilder builder;
    builder["rejectDupKeys"] = true;
    builder["failIfExtra"] = true;
    builder["allowComments"] = false;
    builder["allowTrailingCommas"] = false;
    builder["stackLimit"] = 64;
    Json::Value result;
    std::string errors;
    std::unique_ptr<Json::CharReader> reader(builder.newCharReader());
    bool valid = false;
    try {
        valid = reader->parse(input.data(), input.data() + input.size(), &result, &errors);
    } catch (const std::exception&) {
        throw Error(400, "invalid_json", "JSON 嵌套过深或格式无效。");
    }
    if (!valid)
        throw Error(400, "invalid_json", "请求不是有效的 JSON。");
    return result;
}
std::string jsonString(const Json::Value& value) {
    Json::StreamWriterBuilder writer;
    writer["indentation"] = "";
    writer["emitUTF8"] = true;
    return Json::writeString(writer, value);
}
bool validDate(std::string_view s) {
    if (s.size() != 10 || s[4] != '-' || s[7] != '-')
        return false;
    for (size_t i = 0; i < s.size(); ++i)
        if (i != 4 && i != 7 && (s[i] < '0' || s[i] > '9'))
            return false;
    int y = 0, m = 0, d = 0;
    std::from_chars(s.data(), s.data() + 4, y);
    std::from_chars(s.data() + 5, s.data() + 7, m);
    std::from_chars(s.data() + 8, s.data() + 10, d);
    return y >= 1900 && y <= 2200 &&
           std::chrono::year_month_day{std::chrono::year{y}, std::chrono::month{unsigned(m)},
                                       std::chrono::day{unsigned(d)}}
               .ok();
}
bool validEmployeeNumber(const std::string& s) {
    return std::regex_match(s, std::regex("[A-Za-z0-9][A-Za-z0-9_-]{1,23}"));
}
size_t utf8Length(const std::string& value) {
    size_t count = 0;
    for (unsigned char c : value)
        if ((c & 0xc0) != 0x80)
            ++count;
    return count;
}
void validateEmployee(const Json::Value& v) {
    Error err(400, "validation_failed", "请检查表单中标出的字段。");
    if (!v.isObject())
        throw err;
    for (auto [key, limit] : {std::pair{"name", 60}, {"job_title", 80}, {"department_id", 40}}) {
        if (!v[key].isString() ||
            v[key].asString().find_first_not_of(" \t\r\n") == std::string::npos ||
            utf8Length(v[key].asString()) > unsigned(limit))
            err.fields[key] = "请填写有效内容，且不要超过 " + std::to_string(limit) + " 个字符。";
    }
    if (!v["employee_number"].isString() || !validEmployeeNumber(v["employee_number"].asString()))
        err.fields["employee_number"] = "编号须为 2–24 位字母、数字、短横线或下划线。";
    if (!v["status"].isString() ||
        (v["status"] != "active" && v["status"] != "on_leave" && v["status"] != "departed"))
        err.fields["status"] = "请选择有效的在职状态。";
    for (const char* key : {"hire_date", "contract_start"})
        if (!v[key].isString() || !validDate(v[key].asString()))
            err.fields[key] = "请填写有效日期（1900–2200 年）。";
    if (v.isMember("contract_end") && !v["contract_end"].isNull() &&
        (!v["contract_end"].isString() || !validDate(v["contract_end"].asString())))
        err.fields["contract_end"] = "请填写有效日期，或选择无固定期限。";
    if (v.isMember("notes") && (!v["notes"].isString() || utf8Length(v["notes"].asString()) > 1000))
        err.fields["notes"] = "备注最多 1000 个字符。";
    if (err.fields.empty()) {
        if (v["contract_start"].asString() < v["hire_date"].asString())
            err.fields["contract_start"] = "合同开始日期不能早于入职日期。";
        if (!v["contract_end"].isNull() &&
            v["contract_end"].asString() < v["contract_start"].asString())
            err.fields["contract_end"] = "合同结束日期不能早于开始日期。";
    }
    if (!err.fields.empty())
        throw err;
}
void validateFilters(const Json::Value& v) {
    if (!v.isObject())
        throw Error(400, "invalid_filters", "筛选条件必须是对象。");
    const std::set<std::string> allowed{
        "q", "department", "status", "contract", "contract_from", "contract_to", "deleted"};
    for (const auto& key : v.getMemberNames()) {
        if (!allowed.contains(key) || !v[key].isString() || v[key].asString().size() > 200)
            throw Error(400, "invalid_filters", "筛选条件不受支持。");
    }
    auto s = v.get("status", "").asString();
    if (!s.empty() && s != "active" && s != "on_leave" && s != "departed")
        throw Error(400, "invalid_status", "在职状态无效。");
    auto c = v.get("contract", "").asString();
    if (!c.empty() && c != "expired" && c != "soon" && c != "long_term" && c != "valid")
        throw Error(400, "invalid_contract", "合同筛选无效。");
    for (const char* k : {"contract_from", "contract_to"})
        if (v.isMember(k) && !v[k].asString().empty() && !validDate(v[k].asString()))
            throw Error(400, "invalid_date", "日期格式应为 YYYY-MM-DD。");
    if (!v.get("contract_from", "").asString().empty() &&
        !v.get("contract_to", "").asString().empty() &&
        v["contract_from"].asString() > v["contract_to"].asString())
        throw Error(400, "invalid_date_range", "结束日期不能早于开始日期。");
    auto d = v.get("deleted", "").asString();
    if (!d.empty() && d != "true" && d != "false")
        throw Error(400, "invalid_filters", "回收站筛选无效。");
}
int positiveInteger(const std::string& s, int fallback, int maximum) {
    if (s.empty())
        return fallback;
    int n = 0;
    auto [ptr, ec] = std::from_chars(s.data(), s.data() + s.size(), n);
    if (ec != std::errc{} || ptr != s.data() + s.size() || n < 1 || n > maximum)
        throw Error(400, "invalid_number", "分页参数超出允许范围。");
    return n;
}
int requireVersion(const Json::Value& v) {
    if (!v["version"].isInt() || v["version"].asInt() < 1)
        throw Error(400, "version_required", "请携带记录的当前版本号。");
    return v["version"].asInt();
}
static auto day(const std::string& s) {
    return std::chrono::sys_days(std::chrono::year{std::stoi(s.substr(0, 4))} /
                                 std::stoi(s.substr(5, 2)) / std::stoi(s.substr(8, 2)));
}
std::string contractState(const std::string& end, const std::string& today,
                          const std::string& status) {
    if (status == "departed")
        return "inactive";
    if (end.empty())
        return "long_term";
    auto days = (day(end) - day(today)).count();
    return days < 0 ? "expired" : days <= 30 ? "soon" : "valid";
}
void validateTool(const Json::Value& t) {
    if (!t.isObject() || !t["tool"].isString() || !t["filters"].isObject())
        throw Error(502, "ai_invalid_plan", "AI 返回了无法执行的查询，请换个问法。");
    auto name = t["tool"].asString();
    if (name != "search_employees" && name != "department_stats" && name != "contract_summary" &&
        name != "unsupported")
        throw Error(502, "ai_invalid_plan", "AI 查询类型不受支持。");
    try {
        validateFilters(t["filters"]);
    } catch (...) {
        throw Error(502, "ai_invalid_plan", "AI 返回的查询条件无效，请换个问法。");
    }
    if (t["filters"].get("deleted", "false").asString() == "true")
        throw Error(502, "ai_invalid_plan", "AI 仅查询当前演示记录。");
}
Json::Value toolSchema() {
    return parseJson(
        R"({"type":"object","additionalProperties":false,"required":["tool","filters"],"properties":{"tool":{"type":"string","enum":["search_employees","department_stats","contract_summary","unsupported"]},"filters":{"type":"object","additionalProperties":false,"properties":{"q":{"type":"string"},"department":{"type":"string"},"status":{"type":"string","enum":["active","on_leave","departed"]},"contract":{"type":"string","enum":["expired","soon","long_term","valid"]},"contract_from":{"type":"string"},"contract_to":{"type":"string"}}}}})");
}
} // namespace staff
