#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-preview}"
APP_ROOT="/opt/catchmemory/app"
SERVICE_TARGET="/etc/systemd/system/catchmemory-api.service"
NGINX_TARGET="/etc/nginx/conf.d/catchmemory.conf"

if [[ ! -d "${APP_ROOT}" ]]; then
  echo "App directory not found: ${APP_ROOT}"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "[1/4] Installing systemd service..."
cp "${INFRA_DIR}/systemd/catchmemory-api.service" "${SERVICE_TARGET}"
systemctl daemon-reload
systemctl enable catchmemory-api

echo "[2/4] Installing Nginx config (${MODE})..."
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
