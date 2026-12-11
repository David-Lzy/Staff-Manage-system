"""Real HTTP/PostgreSQL tests. Run ONLY against a disposable test database.

STAFF_TEST_URL defaults to http://127.0.0.1:9001. AI fixture tests are separately
enabled with STAFF_AI_TEST_URL; a real provider test requires explicit opt-in.
"""
import concurrent.futures
import datetime as dt
import http.cookiejar
import json
import os
import unittest
import urllib.error
import urllib.parse
import urllib.request
import uuid

BASE = os.environ.get("STAFF_TEST_URL", "http://127.0.0.1:9001")
AI_BASE = os.environ.get("STAFF_AI_TEST_URL")


class Client:
    def __init__(self, base=BASE):
        self.base = base
        self.cookies = http.cookiejar.CookieJar()
        handlers = [urllib.request.HTTPCookieProcessor(self.cookies)]
        if urllib.parse.urlparse(base).hostname in {"127.0.0.1", "localhost", "::1"}:
            handlers.insert(0, urllib.request.ProxyHandler({}))
        self.http = urllib.request.build_opener(*handlers)
        status, self.session, _ = self.call("GET", "/session")
        assert status == 200, self.session

    def call(self, method, path, body=None, headers=None):
        request_headers = {"Content-Type": "application/json"} if body is not None else {}
        request_headers.update(headers or {})
        payload = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        request = urllib.request.Request(self.base + "/api/v1" + path, data=payload, headers=request_headers, method=method)
        try:
            response = self.http.open(request, timeout=50)
        except urllib.error.HTTPError as error:
            response = error
        raw = response.read()
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            data = {"raw": raw.decode(errors="replace")}
        return response.status, data, response.headers

    def create(self, **changes):
        today = self.session["today"]
        payload = {
            "employee_number": "TEST-" + uuid.uuid4().hex[:12], "name": "测试伙伴",
            "department_id": "engineering", "job_title": "测试工程师",
            "hire_date": "2024-01-01", "status": "active", "contract_start": "2024-01-01",
            "contract_end": today, "notes": "虚构集成测试数据",
        }
        payload.update(changes)
        status, item, _ = self.call("POST", "/employees", payload)
        assert status == 201, (status, item)
        return item


class Integration(unittest.TestCase):
    def setUp(self):
        self.a = Client()

    def test_01_sessions_and_dashboard_use_real_data(self):
        b = Client()
        self.assertNotEqual(self.a.session["visitor"], b.session["visitor"])
        self.assertEqual(self.a.session["visitor"], self.a.call("GET", "/session")[1]["visitor"])
        cookie = list(self.a.cookies)[0]
        self.assertTrue(cookie.has_nonstandard_attr("HttpOnly"))
        self.assertEqual(cookie.get_nonstandard_attr("SameSite").lower(), "lax")
        status, dashboard, headers = self.a.call("GET", "/dashboard")
        self.assertEqual(status, 200)
        self.assertEqual(len(dashboard["departments"]), 6)
        self.assertEqual(dashboard["stats"]["total"], sum(d["total"] for d in dashboard["departments"]))
        self.assertEqual(dashboard["stats"]["headcount"], sum(d["active"] + d["on_leave"] for d in dashboard["departments"]))
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")

    def test_02_shared_crud_restore_and_audit(self):
        b = Client()
        created = self.a.create(name="共享验证伙伴")
        item_path = f'/employees/{created["id"]}'
        self.assertEqual(b.call("GET", item_path)[1]["name"], "共享验证伙伴")
        updated = dict(created, name="另一位访客修改的名字")
        status, saved, _ = b.call("PATCH", item_path, updated)
        self.assertEqual(status, 200)
        self.assertEqual(saved["version"], 2)
        self.assertEqual(self.a.call("GET", item_path)[1]["name"], updated["name"])
        status, deleted, _ = self.a.call("DELETE", item_path, {"version": saved["version"]})
        self.assertEqual(status, 200)
        self.assertIsNotNone(deleted["deleted_at"])
        q = urllib.parse.quote(created["employee_number"])
        self.assertEqual(b.call("GET", f"/employees?q={q}")[1]["total"], 0)
        self.assertEqual(b.call("GET", f"/employees?deleted=true&q={q}")[1]["total"], 1)
        status, restored, _ = b.call("POST", item_path + "/restore", {"version": deleted["version"]})
        self.assertEqual(status, 200)
        self.assertIsNone(restored["deleted_at"])
        self.assertEqual(restored["version"], 4)
        activities = self.a.call("GET", "/activity")[1]["items"]
        relevant = [a for a in activities if a["employee_id"] == created["id"]]
        self.assertEqual([a["action"] for a in relevant], ["restored", "deleted", "updated", "created"])
        self.assertEqual(relevant[0]["actor"], b.session["visitor"])

    def test_03_parallel_updates_have_one_winner(self):
        created = self.a.create()
        clients = [Client(), Client()]
        def update(pair):
            index, client = pair
            return client.call("PATCH", f'/employees/{created["id"]}', dict(created, job_title=f"并发岗位{index}"))[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(update, enumerate(clients)))
        self.assertEqual(sorted(results), [200, 409])
        self.assertEqual(self.a.call("GET", f'/employees/{created["id"]}')[1]["version"], 2)

    def test_04_validation_and_uniqueness(self):
        item = self.a.create()
        for field, value in [("hire_date", "2025-02-29"), ("contract_start", "2023-01-01"), ("contract_end", "2020-01-01"), ("status", "admin"), ("name", "  "), ("notes", "字" * 1001), ("department_id", "does-not-exist")]:
            with self.subTest(field=field):
                status, body, _ = self.a.call("POST", "/employees", dict(item, employee_number="TEST-" + uuid.uuid4().hex[:8], **{field: value}))
                self.assertEqual(status, 400, body)
        self.assertEqual(self.a.call("POST", "/employees", item)[0], 409)
        self.assertEqual(self.a.call("PATCH", f'/employees/{item["id"]}', {k: v for k, v in item.items() if k != "version"})[0], 400)
        self.assertEqual(self.a.call("DELETE", f'/employees/{item["id"]}', {"version": 99})[0], 409)
        self.assertEqual(self.a.call("GET", "/employees?page_size=500")[0], 400)
        self.assertEqual(self.a.call("GET", "/employees?contract_from=2025-01-02&contract_to=2025-01-01")[0], 400)

    def test_05_inclusive_dates_and_deleted_exclusion(self):
        today = self.a.session["today"]
        yesterday = (dt.date.fromisoformat(today) - dt.timedelta(days=1)).isoformat()
        current = self.a.create(contract_end=today)
        expired = self.a.create(contract_end=yesterday)
        inactive = self.a.create(status="departed", contract_end=today)
        self.assertEqual(current["contract_state"], "soon")
        self.assertEqual(current["days_remaining"], 0)
        self.assertEqual(expired["contract_state"], "expired")
        self.assertEqual(inactive["contract_state"], "inactive")
        for item, bucket, expected in [(current, "soon", 1), (expired, "expired", 1), (inactive, "soon", 0)]:
            path = "/employees?" + urllib.parse.urlencode({"q": item["employee_number"], "contract": bucket})
            self.assertEqual(self.a.call("GET", path)[1]["total"], expected)
        self.a.call("DELETE", f'/employees/{current["id"]}', {"version": current["version"]})
        self.assertEqual(self.a.call("GET", "/employees?" + urllib.parse.urlencode({"q": current["employee_number"], "contract": "soon"}))[1]["total"], 0)

    def test_06_search_is_parameterized_and_pagination_is_stable(self):
        injection = urllib.parse.quote("' OR 1=1; DROP TABLE employees; --")
        self.assertEqual(self.a.call("GET", "/employees?q=" + injection)[1]["total"], 0)
        first = self.a.call("GET", "/employees?page=1&page_size=5")[1]
        second = self.a.call("GET", "/employees?page=2&page_size=5")[1]
        self.assertEqual(len(first["items"]), 5)
        self.assertFalse(set(e["id"] for e in first["items"]) & set(e["id"] for e in second["items"]))
        self.assertGreater(first["total"], 5)

    def test_07_origins_methods_and_unknown_routes(self):
        data = {"question": "你好"}
        self.assertEqual(self.a.call("POST", "/assistant/query", data, {"Origin": "https://unrelated.example"})[0], 403)
        self.assertEqual(self.a.call("POST", "/employees", {}, {"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.a.call("GET", "/does-not-exist")[0], 404)
        self.assertEqual(self.a.call("GET", "/employees/999999999999")[0], 404)
        self.assertEqual(self.a.call("POST", "/employees", [1, 2, 3])[0], 400)

    def test_08_unconfigured_ai_is_explicit(self):
        self.assertEqual(self.a.call("POST", "/assistant/query", {"question": "a" * 501})[0], 400)
        status, body, _ = self.a.call("POST", "/assistant/query", {"question": "哪些合同即将到期？"})
        self.assertEqual(status, 503)
        self.assertEqual(body["error"]["code"], "ai_not_configured")
        self.assertNotIn("answer", body)


@unittest.skipUnless(AI_BASE, "deterministic model fixture not enabled")
class AIFixture(unittest.TestCase):
    def setUp(self):
        self.client = Client(AI_BASE)

    def ask(self, text):
        return self.client.call("POST", "/assistant/query", {"question": text})

    def test_evidence_is_real_and_snapshots_do_not_change(self):
        status, answer, _ = self.ask("SEARCH")
        self.assertEqual(status, 200, answer)
        self.assertTrue(answer["citations"])
        evidence_ids = {e["id"] for e in answer["evidence"]}
        self.assertTrue(set(answer["citations"]) <= evidence_ids)
        source = next(e for e in answer["evidence"] if e["id"].startswith("E:"))
        snapshot = source["snapshot"]
        self.assertNotIn("notes", snapshot)
        actual = self.client.call("GET", f'/employees/{snapshot["id"]}')[1]
        self.assertEqual(actual["name"], snapshot["name"])
        self.assertEqual(actual["version"], snapshot["version"])
        changed = self.client.call("PATCH", f'/employees/{actual["id"]}', dict(actual, name="快照之后的新名字"))
        self.assertEqual(changed[0], 200)
        self.assertNotEqual(changed[1]["name"], snapshot["name"])

    def test_illegal_tools_and_bad_filters_are_rejected(self):
        self.assertEqual(self.ask("INVALID_TOOL")[0], 502)
        self.assertEqual(self.ask("BAD_FILTER")[0], 502)

    def test_invalid_citation_is_not_shown(self):
        status, result, _ = self.ask("UNKNOWN_CITATION")
        self.assertEqual(status, 502)
        self.assertEqual(result["error"]["code"], "ai_invalid_evidence")

    def test_empty_search_reports_zero(self):
        status, answer, _ = self.ask("EMPTY")
        self.assertEqual(status, 200)
        self.assertEqual(answer["evidence"][0]["snapshot"]["total"], 0)
        self.assertIn("0", answer["answer"])

    def test_unsupported_write_does_not_modify_data(self):
        before = self.client.call("GET", "/employees")[1]["total"]
        status, result, _ = self.ask("UNSUPPORTED delete everybody")
        self.assertEqual(status, 200)
        self.assertEqual(result["tool"], "unsupported")
        self.assertEqual(self.client.call("GET", "/employees")[1]["total"], before)

    def test_department_and_contract_aggregates(self):
        status, answer, _ = self.ask("DEPARTMENT")
        self.assertEqual(status, 200)
        self.assertEqual(len(answer["evidence"]), 6)
        status, answer, _ = self.ask("CONTRACT")
        self.assertEqual(status, 200)
        self.assertIn("soon", answer["evidence"][0]["snapshot"])

    def test_provider_error_and_invalid_json(self):
        self.assertEqual(self.ask("PROVIDER_ERROR")[0], 503)
        self.assertEqual(self.ask("INVALID_JSON")[0], 502)

    def test_visitor_quota_is_enforced(self):
        for _ in range(3):
            self.assertEqual(self.ask("UNSUPPORTED")[0], 200)
        self.assertEqual(self.ask("UNSUPPORTED")[0], 429)

    def test_timeout_does_not_break_employee_queries(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            pending = pool.submit(self.ask, "TIMEOUT")
            other = Client(AI_BASE)
            self.assertEqual(other.call("GET", "/employees")[0], 200)
            self.assertEqual(pending.result()[0], 504)


@unittest.skipUnless(os.environ.get("STAFF_QUOTA_TEST_URL"), "isolated daily-quota fixture not enabled")
class GlobalQuota(unittest.TestCase):
    def test_daily_quota_is_shared_between_visitors(self):
        a, b = Client(os.environ["STAFF_QUOTA_TEST_URL"]), Client(os.environ["STAFF_QUOTA_TEST_URL"])
        self.assertEqual(a.call("POST", "/assistant/query", {"question": "UNSUPPORTED"})[0], 200)
        self.assertEqual(b.call("POST", "/assistant/query", {"question": "UNSUPPORTED"})[0], 429)
        self.assertEqual(b.call("GET", "/employees")[0], 200)


@unittest.skipUnless(os.environ.get("RUN_LIVE_AI") == "1", "real model credentials/explicit opt-in not supplied")
class LiveAI(unittest.TestCase):
    def test_real_provider(self):
        client = Client(os.environ["STAFF_LIVE_AI_URL"])
        status, result, _ = client.call("POST", "/assistant/query", {"question": "各个部门分别有多少位在职员工？"})
        self.assertEqual(status, 200, result)
        self.assertTrue(result["evidence"])
        self.assertTrue(result["citations"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
