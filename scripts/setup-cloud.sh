#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
export npm_config_cache="${npm_config_cache:-$repo_root/.local/npm-cache}"
./scripts/docker.sh info --format '{{.ServerVersion}}'
npm ci --prefix frontend
npm run generate:api --prefix frontend
npm run build --prefix frontend
./scripts/build-image.sh --target build-base -t staff-build-base
./scripts/docker.sh run --rm --mount "type=bind,src=$repo_root,dst=/src" staff-build-base \
  sh -c 'cmake -S backend -B build -DCMAKE_BUILD_TYPE=Debug && cmake --build build -j2 && ctest --test-dir build --output-on-failure'
./scripts/build-image.sh
