#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="/etc/catchmemory/api.env"
HEALTH_HOST="127.0.0.1"
HEALTH_PORT="${PORT:-3000}"
HEALTH_PATH="/api/health"
RESTART_ON_FAILURE="false"

if [[ "${1:-}" == "--restart-on-failure" ]]; then
  RESTART_ON_FAILURE="true"
fi

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
  HEALTH_PORT="${PORT:-3000}"
fi

HEALTH_URL="http://${HEALTH_HOST}:${HEALTH_PORT}${HEALTH_PATH}"

if curl --fail --silent --show-error --max-time 10 "${HEALTH_URL}" >/dev/null; then
  echo "CatchMemory API health check passed: ${HEALTH_URL}"
  exit 0
fi

echo "CatchMemory API health check failed: ${HEALTH_URL}" >&2

if [[ "${RESTART_ON_FAILURE}" == "true" ]]; then
  echo "Restarting catchmemory-api.service after failed health check..." >&2
  systemctl restart catchmemory-api
fi

exit 1
