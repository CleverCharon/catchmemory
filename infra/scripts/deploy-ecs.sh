#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="/opt/catchmemory/app"
ENV_FILE="/etc/catchmemory/api.env"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run this script with sudo:"
  echo "  sudo bash infra/scripts/deploy-ecs.sh"
  exit 1
fi

if [[ "$(pwd)" != "${APP_ROOT}" ]]; then
  echo "Please run this script from ${APP_ROOT}"
  echo "Current directory: $(pwd)"
  exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing env file: ${ENV_FILE}"
  echo "Copy .env.production.example to ${ENV_FILE} and fill real values first."
  exit 1
fi

echo "[1/8] Loading production environment..."
set -a
source "${ENV_FILE}"
set +a

echo "[2/8] Installing dependencies..."
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install --frozen-lockfile

echo "[3/8] Building user web..."
pnpm --filter @catchmemory/web-user build

echo "[4/8] Building admin web..."
pnpm --filter @catchmemory/web-admin build

echo "[5/8] Building API..."
pnpm --filter @catchmemory/api build

echo "[6/8] Fixing ownership..."
chown -R catchmemory:catchmemory "${APP_ROOT}"

echo "[7/8] Restarting API service..."
systemctl restart catchmemory-api
systemctl status catchmemory-api --no-pager --full | sed -n '1,12p'

echo "[8/8] Validating Nginx and reloading..."
nginx -t
systemctl reload nginx

echo "Deploy finished."
echo "User web dist: ${APP_ROOT}/apps/web-user/dist"
echo "Admin web dist: ${APP_ROOT}/apps/web-admin/dist"
echo "API entry: ${APP_ROOT}/apps/api/dist/main.js"
