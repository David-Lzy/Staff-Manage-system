#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
export npm_config_cache="${npm_config_cache:-$repo_root/.local/npm-cache}"
project="staff-check-$$"
compose=(./scripts/docker.sh compose -p "$project" -f compose.test.yaml)
cleanup() {
  local status=$?
  if [[ $status != 0 ]]; then "${compose[@]}" logs --tail 40; fi
  "${compose[@]}" down --volumes --remove-orphans >/dev/null
  return "$status"
}
trap cleanup EXIT
if [[ "${1:-}" != --skip-build ]]; then ./scripts/build-image.sh; fi
"${compose[@]}" up -d
export STAFF_TEST_URL="http://127.0.0.1:${TEST_PORT:-9100}"
export STAFF_AI_TEST_URL="http://127.0.0.1:${AI_TEST_PORT:-9102}"
export STAFF_QUOTA_TEST_URL="http://127.0.0.1:${QUOTA_TEST_PORT:-9103}"
for url in "$STAFF_TEST_URL" "$STAFF_AI_TEST_URL" "$STAFF_QUOTA_TEST_URL"; do
  ready=false
  for attempt in {1..40}; do
    if curl --noproxy localhost,127.0.0.1 -fsS "$url/healthz" >/dev/null; then ready=true; break; fi
    sleep 2
  done
  if [[ "$ready" != true ]]; then "${compose[@]}" logs --tail 30; exit 1; fi
done
python3 tests/integration.py
# Re-run migrations and restart the app. Neither operation may reset visitor data.
before="$(curl --noproxy localhost,127.0.0.1 -fsS "$STAFF_TEST_URL/api/v1/employees?page_size=1")"
"${compose[@]}" exec -T app /app/staff-server --migrate
"${compose[@]}" restart app
for attempt in {1..30}; do
  if curl --noproxy localhost,127.0.0.1 -fsS "$STAFF_TEST_URL/healthz" >/dev/null; then break; fi
  sleep 1
done
after="$(curl --noproxy localhost,127.0.0.1 -fsS "$STAFF_TEST_URL/api/v1/employees?page_size=1")"
BEFORE_RESULT="$before" AFTER_RESULT="$after" python3 - <<'PY'
import json, os
before, after = (json.loads(os.environ[n]) for n in ('BEFORE_RESULT','AFTER_RESULT'))
assert before['total'] == after['total'], 'Restart changed record count'
assert before['items'] == after['items'], 'Restart changed employee data'
print('Migration repeatability and restart persistence: PASS')
PY
npm run test:e2e --prefix frontend
