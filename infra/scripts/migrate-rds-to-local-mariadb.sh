#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/catchmemory/app}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/catchmemory/migration}"
SOURCE_DATABASE_URL="${SOURCE_DATABASE_URL:-}"
TARGET_DATABASE_URL="${TARGET_DATABASE_URL:-}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

source "${SCRIPT_DIR}/lib/mysql-url.sh"

if [[ -z "${SOURCE_DATABASE_URL}" || -z "${TARGET_DATABASE_URL}" ]]; then
  cat >&2 <<'EOF'
Usage:
  SOURCE_DATABASE_URL='mysql://rds_user:rds_password@rds-host:3306/catchmemory' \
  TARGET_DATABASE_URL='mysql://clever:local_password@127.0.0.1:3306/catchmemory' \
  sudo -E bash infra/scripts/migrate-rds-to-local-mariadb.sh
EOF
  exit 1
fi

parse_database_url "${SOURCE_DATABASE_URL}" "SOURCE"
parse_database_url "${TARGET_DATABASE_URL}" "TARGET"

if [[ "${ALLOW_REMOTE_TARGET:-false}" != "true" && "${TARGET_HOST}" != "127.0.0.1" && "${TARGET_HOST}" != "localhost" ]]; then
  echo "Refusing to import into non-local target host: ${TARGET_HOST}" >&2
  exit 1
fi

MYSQL_BIN="$(choose_mysql_client)"
MYSQLDUMP_BIN="$(choose_mysqldump)"
SOURCE_CLIENT_FILE="$(mktemp)"
TARGET_CLIENT_FILE="$(mktemp)"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
DUMP_FILE="${BACKUP_ROOT}/${SOURCE_NAME}-rds-${TIMESTAMP}.sql.gz"
TARGET_DB_IDENT="$(mysql_ident "${TARGET_NAME}")"
COLLATION_FIX_EXPR="${COLLATION_FIX_EXPR:-s/utf8mb4_0900_ai_ci/utf8mb4_unicode_ci/g; s/utf8mb4_0900_as_cs/utf8mb4_unicode_ci/g}"

cleanup() {
  rm -f "${SOURCE_CLIENT_FILE}" "${TARGET_CLIENT_FILE}" "${DUMP_FILE}.tmp"
}
trap cleanup EXIT

mkdir -p "${BACKUP_ROOT}"
chmod 750 "${BACKUP_ROOT}"
write_mysql_defaults_file "${SOURCE_CLIENT_FILE}" "SOURCE"
write_mysql_defaults_file "${TARGET_CLIENT_FILE}" "TARGET"

echo "[1/3] Dumping source RDS database to ${DUMP_FILE}..."
"${MYSQLDUMP_BIN}" \
  --defaults-extra-file="${SOURCE_CLIENT_FILE}" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --events \
  --hex-blob \
  "${SOURCE_NAME}" | gzip -9 > "${DUMP_FILE}.tmp"
mv "${DUMP_FILE}.tmp" "${DUMP_FILE}"
chmod 600 "${DUMP_FILE}"

echo "[2/3] Recreating local target database..."
"${MYSQL_BIN}" --defaults-extra-file="${TARGET_CLIENT_FILE}" --execute "
DROP DATABASE IF EXISTS ${TARGET_DB_IDENT};
CREATE DATABASE ${TARGET_DB_IDENT}
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
"

echo "[3/3] Importing dump into local database..."
gzip -dc "${DUMP_FILE}" \
  | sed -e "${COLLATION_FIX_EXPR}" \
  | "${MYSQL_BIN}" --defaults-extra-file="${TARGET_CLIENT_FILE}" "${TARGET_NAME}"

echo "Migration import finished."
echo "Source dump kept at: ${DUMP_FILE}"
