#!/bin/sh
set -e

# Bind-mounting the repo replaces /app, so Linux node_modules live in a named
# volume. Re-sync when SWC/chokidar are missing or package-lock.json changed
# (common after Nest upgrades — a stale volume still has the old install).
stamp=node_modules/.package-lock-stamp
if [ ! -d node_modules/@swc/core ] \
  || [ ! -d node_modules/@swc/cli ] \
  || [ ! -d node_modules/chokidar ] \
  || [ ! -f "$stamp" ] \
  || [ package-lock.json -nt "$stamp" ]; then
  echo "Syncing container node_modules (npm ci)..."
  npm ci
  mkdir -p node_modules
  touch "$stamp"
fi

exec "$@"
