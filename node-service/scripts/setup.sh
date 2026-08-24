#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f src/config/local-config.js ]]; then
  cp src/config/local-config.example.js src/config/local-config.js
  chmod 600 src/config/local-config.js
  echo "Created src/config/local-config.js. Fill in your private values, then run this script again."
  exit 0
fi

npm install --omit=optional --no-audit --no-fund
echo "Dependencies installed. Run: npm run telegram:login, save the session, then npm start"
