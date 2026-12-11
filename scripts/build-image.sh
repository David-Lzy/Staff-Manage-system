#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
if [[ $# == 0 ]]; then set -- -t staff-studio:local; fi
ca_bundle="${BUILD_CA_BUNDLE:-${CODEX_PROXY_CERT:-}}"
if [[ -n "$ca_bundle" ]]; then
  # Session-only Dockerfile. The trusted proxy CA is never copied into image layers.
  test -r "$ca_bundle"
  session_dockerfile="$(mktemp /tmp/staff-Dockerfile.XXXXXX)"
  trap 'rm -f "$session_dockerfile"' EXIT
  python3 - "$session_dockerfile" <<'PY'
from pathlib import Path
import sys
source = Path('Dockerfile').read_text()
assert 'RUN npm ci\n' in source
source = source.replace('RUN npm ci\n', 'RUN --mount=type=secret,id=proxy_ca,required=true NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca npm ci --strict-ssl=true\n', 1)
Path(sys.argv[1]).write_text(source)
PY
  ./scripts/docker.sh build -f "$session_dockerfile" --secret "id=proxy_ca,src=$ca_bundle" "$@" .
else
  ./scripts/docker.sh build "$@" .
fi
