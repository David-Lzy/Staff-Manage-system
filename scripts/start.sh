#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
./scripts/build-image.sh
compose=(./scripts/docker.sh compose -f compose.yaml)
ca_bundle="${BUILD_CA_BUNDLE:-${CODEX_PROXY_CERT:-}}"
if [[ -n "$ca_bundle" ]]; then
  # Trust the managed proxy only for this local runtime; keep the release image portable.
  mkdir -p .local
  cp "$ca_bundle" .local/cloud-ca.pem
  chmod 644 .local/cloud-ca.pem
  python3 - "$repo_root" <<'PY'
import json, sys
from pathlib import Path
root = Path(sys.argv[1])
override = {"services": {"app": {
    "environment": {"SSL_CERT_FILE": "/run/staff-ca.pem"},
    "volumes": [{"type": "bind", "source": str(root / '.local/cloud-ca.pem'),
                 "target": "/run/staff-ca.pem", "read_only": True}],
}}}
(root / '.local/cloud-compose.json').write_text(json.dumps(override))
PY
  compose+=(-f .local/cloud-compose.json)
fi
"${compose[@]}" up -d --no-build
for attempt in {1..40}; do
  if curl --noproxy localhost,127.0.0.1 -fsS http://127.0.0.1:3000/healthz; then
    printf '\nStaff Studio is ready on local port 3000.\n'
    exit 0
  fi
  sleep 2
done
"${compose[@]}" logs --tail 30 app
exit 1
