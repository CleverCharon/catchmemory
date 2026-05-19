#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/catchmemory/app}"
ENV_FILE="${ENV_FILE:-/etc/catchmemory/api.env}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/catchmemory/mysql}"
RETENTION_DAYS="${MYSQL_BACKUP_RETENTION_DAYS:-14}"
MYSQL_BACKUP_OSS_URI="${MYSQL_BACKUP_OSS_URI:-}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

source "${SCRIPT_DIR}/lib/mysql-url.sh"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing env file: ${ENV_FILE}" >&2
  exit 1
fi

set -a
source "${ENV_FILE}"
set +a

DATABASE_URL_FOR_BACKUP="${DATABASE_MIGRATION_URL:-${DATABASE_URL:-}}"
parse_database_url "${DATABASE_URL_FOR_BACKUP}" "DB"

MYSQLDUMP_BIN="$(choose_mysqldump)"
CLIENT_FILE="$(mktemp)"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="${BACKUP_ROOT}/${DB_NAME}-${TIMESTAMP}.sql.gz"

cleanup() {
  rm -f "${CLIENT_FILE}" "${BACKUP_FILE}.tmp"
}
trap cleanup EXIT

mkdir -p "${BACKUP_ROOT}"
chmod 750 "${BACKUP_ROOT}"
write_mysql_defaults_file "${CLIENT_FILE}" "DB"

"${MYSQLDUMP_BIN}" \
  --defaults-extra-file="${CLIENT_FILE}" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --events \
  --hex-blob \
  "${DB_NAME}" | gzip -9 > "${BACKUP_FILE}.tmp"

mv "${BACKUP_FILE}.tmp" "${BACKUP_FILE}"
chmod 600 "${BACKUP_FILE}"

if [[ "${RETENTION_DAYS}" =~ ^[0-9]+$ ]] && [[ "${RETENTION_DAYS}" -gt 0 ]]; then
  find "${BACKUP_ROOT}" -type f -name "${DB_NAME}-*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
fi

if [[ -n "${MYSQL_BACKUP_OSS_URI}" ]]; then
  if command -v ossutil64 >/dev/null 2>&1; then
    ossutil64 cp "${BACKUP_FILE}" "${MYSQL_BACKUP_OSS_URI%/}/"
  elif command -v ossutil >/dev/null 2>&1; then
    ossutil cp "${BACKUP_FILE}" "${MYSQL_BACKUP_OSS_URI%/}/"
  else
    echo "MYSQL_BACKUP_OSS_URI is set, but ossutil is not installed. Local backup kept only." >&2
  fi
fi

echo "Backup written: ${BACKUP_FILE}"
