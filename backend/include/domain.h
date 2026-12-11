#pragma once
#include <chrono>
#include <json/json.h>
#include <stdexcept>
#include <string>
#include <string_view>

namespace staff {
struct Error : std::runtime_error {
    int status;
    std::string code;
    Json::Value fields{Json::objectValue};
    Error(int s, std::string c, std::string message)
        : std::runtime_error(std::move(message)), status(s), code(std::move(c)) {}
};
std::string env(const char* name, const std::string& fallback = "");
Json::Value parseJson(const std::string& input);
std::string jsonString(const Json::Value& value);
bool validDate(std::string_view input);
size_t utf8Length(const std::string& value);
bool validEmployeeNumber(const std::string& input);
void validateEmployee(const Json::Value& input);
void validateFilters(const Json::Value& input);
void validateTool(const Json::Value& tool);
int positiveInteger(const std::string& input, int fallback, int maximum);
int requireVersion(const Json::Value& input);
std::string contractState(const std::string& end, const std::string& today,
                          const std::string& status);
Json::Value toolSchema();
} // namespace staff
