#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${ENV_FILE:-/etc/catchmemory/api.env}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_FILE="${1:-}"

source "${SCRIPT_DIR}/lib/mysql-url.sh"

if [[ -z "${BACKUP_FILE}" || ! -f "${BACKUP_FILE}" ]]; then
  echo "Usage: CONFIRM_RESTORE=catchmemory sudo bash infra/scripts/restore-local-mysql.sh /path/to/backup.sql.gz" >&2
  exit 1
fi

if [[ "${CONFIRM_RESTORE:-}" != "catchmemory" ]]; then
  echo "Refusing to restore without CONFIRM_RESTORE=catchmemory." >&2
  exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing env file: ${ENV_FILE}" >&2
  exit 1
fi

set -a
source "${ENV_FILE}"
set +a

DATABASE_URL_FOR_RESTORE="${DATABASE_MIGRATION_URL:-${DATABASE_URL:-}}"
parse_database_url "${DATABASE_URL_FOR_RESTORE}" "DB"

if [[ "${ALLOW_REMOTE_RESTORE:-false}" != "true" && "${DB_HOST}" != "127.0.0.1" && "${DB_HOST}" != "localhost" ]]; then
  echo "Refusing to restore to non-local host: ${DB_HOST}" >&2
  exit 1
fi

MYSQL_BIN="$(choose_mysql_client)"
CLIENT_FILE="$(mktemp)"
DB_IDENT="$(mysql_ident "${DB_NAME}")"

cleanup() {
  rm -f "${CLIENT_FILE}"
}
trap cleanup EXIT

write_mysql_defaults_file "${CLIENT_FILE}" "DB"

if [[ "${SKIP_PRE_RESTORE_BACKUP:-false}" != "true" ]]; then
  echo "Writing pre-restore backup..."
  bash "${SCRIPT_DIR}/backup-local-mysql.sh" || echo "Pre-restore backup failed; continuing with requested restore." >&2
fi

"${MYSQL_BIN}" --defaults-extra-file="${CLIENT_FILE}" --execute "
DROP DATABASE IF EXISTS ${DB_IDENT};
CREATE DATABASE ${DB_IDENT}
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
"

if [[ "${BACKUP_FILE}" == *.gz ]]; then
  gzip -dc "${BACKUP_FILE}" | "${MYSQL_BIN}" --defaults-extra-file="${CLIENT_FILE}" "${DB_NAME}"
else
  "${MYSQL_BIN}" --defaults-extra-file="${CLIENT_FILE}" "${DB_NAME}" < "${BACKUP_FILE}"
fi

echo "Restore finished: ${BACKUP_FILE} -> ${DB_NAME}"
