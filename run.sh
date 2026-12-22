#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ -x .tools/bin/node ]; then export PATH="$PWD/.tools/bin:$PATH"; fi
if ! command -v npm >/dev/null; then echo "Installer Node.js 22.12+ avec npm." >&2; exit 1; fi
if [ ! -x node_modules/.bin/vite ]; then npm ci --no-audit --no-fund; fi
exec npm run "${1:-dev}" -- "${@:2}"
