#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="/opt/catchmemory/app"
APP_HOME="/opt/catchmemory"
APP_USER="catchmemory"
APP_GROUP="catchmemory"
ENV_FILE="/etc/catchmemory/api.env"
WEB_USER_DIST="${APP_ROOT}/apps/web-user/dist"
WEB_ADMIN_DIST="${APP_ROOT}/apps/web-admin/dist"
SERVICE_SOURCE="${APP_ROOT}/infra/systemd/catchmemory-api.service"
SERVICE_TARGET="/etc/systemd/system/catchmemory-api.service"
HEALTHCHECK_SERVICE_SOURCE="${APP_ROOT}/infra/systemd/catchmemory-api-healthcheck.service"
HEALTHCHECK_SERVICE_TARGET="/etc/systemd/system/catchmemory-api-healthcheck.service"
HEALTHCHECK_TIMER_SOURCE="${APP_ROOT}/infra/systemd/catchmemory-api-healthcheck.timer"
HEALTHCHECK_TIMER_TARGET="/etc/systemd/system/catchmemory-api-healthcheck.timer"
LOGROTATE_SOURCE="${APP_ROOT}/infra/logrotate/catchmemory"
LOGROTATE_TARGET="/etc/logrotate.d/catchmemory"
LOG_DIR="/var/log/catchmemory"

fix_static_permissions() {
  local dist_dir="$1"

  if [[ ! -d "${dist_dir}" ]]; then
    echo "Static dist directory not found: ${dist_dir}"
    exit 1
  fi

  find "${dist_dir}" -type d -exec chmod 755 {} \;
  find "${dist_dir}" -type f -exec chmod 644 {} \;
}

wait_for_api_health() {
  local health_url="http://127.0.0.1:${PORT}/api/health"
  local attempt

  for attempt in {1..20}; do
    if curl --fail --silent --show-error "${health_url}" >/dev/null; then
      return 0
    fi

    sleep 1
  done

  echo "API health check failed after waiting for startup: ${health_url}" >&2
  systemctl status catchmemory-api --no-pager --full | sed -n '1,40p' >&2
  tail -n 80 "${LOG_DIR}/api.stderr.log" >&2 || true
  return 1
}

ensure_runtime_user() {
  if ! getent group "${APP_GROUP}" >/dev/null 2>&1; then
    groupadd --system "${APP_GROUP}"
  fi

  if ! id -u "${APP_USER}" >/dev/null 2>&1; then
    useradd \
      --system \
      --home-dir "${APP_HOME}" \
      --shell /sbin/nologin \
      --gid "${APP_GROUP}" \
      "${APP_USER}"
  fi

  mkdir -p "${LOG_DIR}"
  chown -R "${APP_USER}:${APP_GROUP}" "${APP_HOME}" "${LOG_DIR}"
  chmod 750 "${LOG_DIR}"
}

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

for required_file in \
  "${SERVICE_SOURCE}" \
  "${HEALTHCHECK_SERVICE_SOURCE}" \
  "${HEALTHCHECK_TIMER_SOURCE}" \
  "${LOGROTATE_SOURCE}"; do
  if [[ ! -f "${required_file}" ]]; then
    echo "Missing required file: ${required_file}"
    exit 1
  fi
done

echo "[1/10] Loading production environment..."
set -a
source "${ENV_FILE}"
set +a

echo "[2/10] Installing dependencies..."
corepack enable
corepack prepare pnpm@9.15.0 --activate
umask 022
CI=true pnpm install --frozen-lockfile --prod=false

echo "[3/10] Building user web..."
pnpm --filter @catchmemory/web-user build

echo "[4/10] Building admin web..."
pnpm --filter @catchmemory/web-admin build

echo "[5/10] Building API..."
pnpm --filter @catchmemory/api build

echo "[6/10] Installing production systemd service and watchdog..."
cp "${SERVICE_SOURCE}" "${SERVICE_TARGET}"
cp "${HEALTHCHECK_SERVICE_SOURCE}" "${HEALTHCHECK_SERVICE_TARGET}"
cp "${HEALTHCHECK_TIMER_SOURCE}" "${HEALTHCHECK_TIMER_TARGET}"
cp "${LOGROTATE_SOURCE}" "${LOGROTATE_TARGET}"
chmod 644 "${SERVICE_TARGET}" "${HEALTHCHECK_SERVICE_TARGET}" "${HEALTHCHECK_TIMER_TARGET}" "${LOGROTATE_TARGET}"
chmod 755 "${APP_ROOT}/infra/scripts/check-api-health.sh"
systemctl daemon-reload
systemctl enable catchmemory-api
systemctl enable catchmemory-api-healthcheck.timer

echo "[7/10] Fixing ownership and static file permissions..."
ensure_runtime_user
chown -R "${APP_USER}:${APP_GROUP}" "${APP_ROOT}"
chmod 755 /opt /opt/catchmemory "${APP_ROOT}" "${APP_ROOT}/apps"
chmod 755 "${APP_ROOT}/apps/web-user" "${APP_ROOT}/apps/web-admin"
fix_static_permissions "${WEB_USER_DIST}"
fix_static_permissions "${WEB_ADMIN_DIST}"

echo "[8/10] Restarting API service..."
systemctl restart catchmemory-api
systemctl restart catchmemory-api-healthcheck.timer
systemctl status catchmemory-api --no-pager --full | sed -n '1,12p'
wait_for_api_health

echo "[9/10] Validating Nginx and reloading..."
nginx -t
systemctl reload nginx

echo "[10/10] Running post-deploy health checks..."
systemctl status catchmemory-api-healthcheck.timer --no-pager --full | sed -n '1,12p'
/usr/bin/bash "${APP_ROOT}/infra/scripts/check-api-health.sh"

echo "Deploy finished."
echo "User web dist: ${APP_ROOT}/apps/web-user/dist"
echo "Admin web dist: ${APP_ROOT}/apps/web-admin/dist"
echo "API entry: ${APP_ROOT}/apps/api/dist/main.js"
