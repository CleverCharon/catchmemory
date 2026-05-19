#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-preview}"
APP_ROOT="/opt/catchmemory/app"
SERVICE_TARGET="/etc/systemd/system/catchmemory-api.service"
HEALTHCHECK_SERVICE_TARGET="/etc/systemd/system/catchmemory-api-healthcheck.service"
HEALTHCHECK_TIMER_TARGET="/etc/systemd/system/catchmemory-api-healthcheck.timer"
NGINX_TARGET="/etc/nginx/conf.d/catchmemory.conf"
LOGROTATE_TARGET="/etc/logrotate.d/catchmemory"
LEGACY_NGINX_FILES=(
  "/etc/nginx/conf.d/catchmemory-app.conf"
  "/etc/nginx/conf.d/catchmemory-admin.conf"
  "/etc/nginx/conf.d/catchmemory-api.conf"
  "/etc/nginx/conf.d/catchmemory-root.conf"
)

if [[ ! -d "${APP_ROOT}" ]]; then
  echo "App directory not found: ${APP_ROOT}"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "[1/4] Installing systemd service..."
cp "${INFRA_DIR}/systemd/catchmemory-api.service" "${SERVICE_TARGET}"
cp "${INFRA_DIR}/systemd/catchmemory-api-healthcheck.service" "${HEALTHCHECK_SERVICE_TARGET}"
cp "${INFRA_DIR}/systemd/catchmemory-api-healthcheck.timer" "${HEALTHCHECK_TIMER_TARGET}"
cp "${INFRA_DIR}/logrotate/catchmemory" "${LOGROTATE_TARGET}"
systemctl daemon-reload
systemctl enable catchmemory-api
systemctl enable catchmemory-api-healthcheck.timer

echo "[2/4] Installing Nginx config (${MODE})..."
for legacy_file in "${LEGACY_NGINX_FILES[@]}"; do
  if [[ -f "${legacy_file}" ]]; then
    mv "${legacy_file}" "${legacy_file}.bak"
  fi
done

if [[ "${MODE}" == "preview" ]]; then
  cp "${INFRA_DIR}/nginx/catchmemory.preview-ip.conf" "${NGINX_TARGET}"
elif [[ "${MODE}" == "production" ]]; then
  cp "${INFRA_DIR}/nginx/catchmemory.production.conf" "${NGINX_TARGET}"
else
  echo "Unknown mode: ${MODE}"
  echo "Usage: sudo bash infra/scripts/install-service-and-nginx.sh [preview|production]"
  exit 1
fi

echo "[3/4] Testing Nginx..."
nginx -t

echo "[4/4] Reloading Nginx..."
systemctl reload nginx

echo "Done. Active mode: ${MODE}"
