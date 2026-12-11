#include "domain.h"
#include <catch2/catch_test_macros.hpp>
using namespace staff;
static Json::Value valid() {
    return parseJson(
        R"({"employee_number":"ST-2000","name":"测试员工","department_id":"design","job_title":"设计师","hire_date":"2024-02-29","status":"active","contract_start":"2024-03-01","contract_end":"2027-03-01","notes":""})");
}
TEST_CASE("Calendar validation rejects impossible dates and accepts leap days") {
    REQUIRE(validDate("2024-02-29"));
    REQUIRE_FALSE(validDate("2025-02-29"));
    REQUIRE_FALSE(validDate("2025-04-31"));
    REQUIRE_FALSE(validDate("2025-00-01"));
    REQUIRE_FALSE(validDate("2025-1-01"));
    REQUIRE_FALSE(validDate("202a-01-01"));
    REQUIRE_FALSE(validDate("1899-12-31"));
}
TEST_CASE("Employee validation protects identifiers, dates and user fields") {
    auto v = valid();
    REQUIRE_NOTHROW(validateEmployee(v));
    v["contract_end"] = Json::nullValue;
    REQUIRE_NOTHROW(validateEmployee(v));
    v["contract_start"] = "2023-03-01";
    REQUIRE_THROWS_AS(validateEmployee(v), Error);
    v = valid();
    v["employee_number"] = "a';DROP TABLE employees;";
    REQUIRE_THROWS_AS(validateEmployee(v), Error);
    v = valid();
    v["name"] = "   ";
    REQUIRE_THROWS_AS(validateEmployee(v), Error);
    v = valid();
    v["notes"] = std::string(1001, 'x');
    REQUIRE_THROWS_AS(validateEmployee(v), Error);
    v = valid();
    v["status"] = "administrator";
    REQUIRE_THROWS_AS(validateEmployee(v), Error);
    v = valid();
    v["contract_end"] = false;
    REQUIRE_THROWS_AS(validateEmployee(v), Error);
    REQUIRE(validEmployeeNumber("0012345678"));
}
TEST_CASE("Contract buckets use inclusive end dates and exclude departed staff") {
    REQUIRE(contractState("2026-12-11", "2026-12-11", "active") == "soon");
    REQUIRE(contractState("2026-12-10", "2026-12-11", "active") == "expired");
    REQUIRE(contractState("2027-01-10", "2026-12-11", "on_leave") == "soon");
    REQUIRE(contractState("2027-01-11", "2026-12-11", "active") == "valid");
    REQUIRE(contractState("", "2026-12-11", "active") == "long_term");
    REQUIRE(contractState("2020-01-01", "2026-12-11", "departed") == "inactive");
}
TEST_CASE("Only bounded pagination and versioned mutations are accepted") {
    REQUIRE(positiveInteger("", 12, 50) == 12);
    REQUIRE(positiveInteger("50", 12, 50) == 50);
    for (auto s : {"-1", "51", "0", "1;select", "999999999999999999999"})
        REQUIRE_THROWS_AS(positiveInteger(s, 12, 50), Error);
    Json::Value v;
    REQUIRE_THROWS_AS(requireVersion(v), Error);
    v["version"] = 1;
    REQUIRE(requireVersion(v) == 1);
}
TEST_CASE("AI tools cannot introduce SQL, writes or malformed filters") {
    REQUIRE(toolSchema().isObject());
    REQUIRE_NOTHROW(
        validateTool(parseJson(R"({"tool":"search_employees","filters":{"contract":"soon"}})")));
    for (auto s : {R"({"tool":"execute_sql","filters":{}})",
                   R"({"tool":"search_employees","filters":{"sql":"SELECT 1"}})",
                   R"({"tool":"search_employees","filters":{"contract_from":"2025-02-30"}})",
                   R"({"tool":"search_employees","filters":{"deleted":"true"}})"})
        REQUIRE_THROWS_AS(validateTool(parseJson(s)), Error);
    REQUIRE_THROWS_AS(parseJson(R"({"a":1,"a":2})"), Error);
}
