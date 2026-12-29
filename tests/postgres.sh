#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
name="pc01-test-$$"
export PGPASSWORD="$(node -p "require('crypto').randomBytes(24).toString('hex')")"
docker run -d --rm --name "$name" -e POSTGRES_PASSWORD="$PGPASSWORD" -p 127.0.0.1::5432 postgres:16 >/dev/null
trap 'docker stop "$name" >/dev/null' EXIT
export PGHOST=127.0.0.1 PGDATABASE=postgres PGUSER=postgres
export PGPORT="$(docker port "$name" 5432/tcp | cut -d: -f2)"
for i in {1..60}; do
  if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
export PC_DISPOSABLE="$name"
node --test tests/*.test.ts
