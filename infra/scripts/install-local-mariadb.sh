#!/usr/bin/env bash
set -euo pipefail

DB_NAME="${DB_NAME:-catchmemory}"
APP_DB_USER="${APP_DB_USER:-zmc}"
MIGRATION_DB_USER="${MIGRATION_DB_USER:-clever}"
APP_DB_PASSWORD="${APP_DB_PASSWORD:-}"
MIGRATION_DB_PASSWORD="${MIGRATION_DB_PASSWORD:-}"
ENV_DIR="/etc/catchmemory"
BACKUP_DIR="/var/backups/catchmemory/mysql"
SYSTEMD_DIR="/etc/systemd/system"
APP_ROOT="/opt/catchmemory/app"

sql_string() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/''/g")"
}

mysql_ident() {
  printf '`%s`' "$(printf '%s' "$1" | sed 's/`/``/g')"
}

generate_password() {
  openssl rand -base64 32 | tr -d '\n'
}

install_packages() {
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y mariadb-server mariadb
    return
  fi

  if command -v yum >/dev/null 2>&1; then
    yum install -y mariadb-server mariadb
    return
  fi

  if command -v apt-get >/dev/null 2>&1; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -y
    apt-get install -y mariadb-server mariadb-client
    return
  fi

  echo "Unsupported Linux distribution: missing dnf/yum/apt-get." >&2
  exit 1
}

write_mariadb_config() {
  local config_file

  if [[ -d /etc/my.cnf.d ]]; then
    config_file="/etc/my.cnf.d/catchmemory.cnf"
  elif [[ -d /etc/mysql/mariadb.conf.d ]]; then
    config_file="/etc/mysql/mariadb.conf.d/60-catchmemory.cnf"
  else
    echo "Cannot find MariaDB config directory." >&2
    exit 1
  fi

  cat > "${config_file}" <<'EOF'
[mysqld]
bind-address=127.0.0.1
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
skip-name-resolve
innodb_buffer_pool_size=512M
max_connections=50
table_open_cache=512
performance_schema=OFF
EOF

  chmod 644 "${config_file}"
}

ensure_swap() {
  if swapon --show | grep -q .; then
    return
  fi

  if [[ -e /swapfile ]]; then
    chmod 600 /swapfile
    mkswap /swapfile
  else
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
  fi

  swapon /swapfile

  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
}

create_database_and_users() {
  local db_ident app_user app_password migration_user migration_password
  db_ident="$(mysql_ident "${DB_NAME}")"
  app_user="$(sql_string "${APP_DB_USER}")"
  app_password="$(sql_string "${APP_DB_PASSWORD}")"
  migration_user="$(sql_string "${MIGRATION_DB_USER}")"
  migration_password="$(sql_string "${MIGRATION_DB_PASSWORD}")"

  mariadb <<SQL
CREATE DATABASE IF NOT EXISTS ${db_ident}
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS ${app_user}@'localhost' IDENTIFIED BY ${app_password};
ALTER USER ${app_user}@'localhost' IDENTIFIED BY ${app_password};
CREATE USER IF NOT EXISTS ${app_user}@'127.0.0.1' IDENTIFIED BY ${app_password};
ALTER USER ${app_user}@'127.0.0.1' IDENTIFIED BY ${app_password};
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE, SHOW VIEW
  ON ${db_ident}.* TO ${app_user}@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE, SHOW VIEW
  ON ${db_ident}.* TO ${app_user}@'127.0.0.1';

CREATE USER IF NOT EXISTS ${migration_user}@'localhost' IDENTIFIED BY ${migration_password};
ALTER USER ${migration_user}@'localhost' IDENTIFIED BY ${migration_password};
CREATE USER IF NOT EXISTS ${migration_user}@'127.0.0.1' IDENTIFIED BY ${migration_password};
ALTER USER ${migration_user}@'127.0.0.1' IDENTIFIED BY ${migration_password};
GRANT ALL PRIVILEGES ON ${db_ident}.* TO ${migration_user}@'localhost';
GRANT ALL PRIVILEGES ON ${db_ident}.* TO ${migration_user}@'127.0.0.1';

FLUSH PRIVILEGES;
SQL
}

install_backup_timer_files() {
  if [[ -f "${APP_ROOT}/infra/systemd/catchmemory-db-backup.service" ]]; then
    cp "${APP_ROOT}/infra/systemd/catchmemory-db-backup.service" "${SYSTEMD_DIR}/catchmemory-db-backup.service"
    cp "${APP_ROOT}/infra/systemd/catchmemory-db-backup.timer" "${SYSTEMD_DIR}/catchmemory-db-backup.timer"
    chmod 644 "${SYSTEMD_DIR}/catchmemory-db-backup.service" "${SYSTEMD_DIR}/catchmemory-db-backup.timer"
    chmod 755 "${APP_ROOT}/infra/scripts/backup-local-mysql.sh" "${APP_ROOT}/infra/scripts/restore-local-mysql.sh"
    systemctl daemon-reload

    if [[ "${ENABLE_BACKUP_TIMER:-false}" == "true" ]]; then
      systemctl enable --now catchmemory-db-backup.timer
    fi
  fi
}

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run this script with sudo." >&2
  exit 1
fi

if [[ -z "${APP_DB_PASSWORD}" ]]; then
  APP_DB_PASSWORD="$(generate_password)"
fi

if [[ -z "${MIGRATION_DB_PASSWORD}" ]]; then
  MIGRATION_DB_PASSWORD="$(generate_password)"
fi

mkdir -p "${ENV_DIR}" "${BACKUP_DIR}"
chmod 750 "${ENV_DIR}" "${BACKUP_DIR}"

echo "[1/6] Installing MariaDB packages..."
install_packages

echo "[2/6] Writing conservative MariaDB config for 2c2g ECS..."
write_mariadb_config

echo "[3/6] Ensuring swap exists..."
ensure_swap

echo "[4/6] Starting MariaDB..."
systemctl enable --now mariadb
systemctl restart mariadb

echo "[5/6] Creating database and users..."
create_database_and_users

echo "[6/6] Installing optional backup timer files..."
install_backup_timer_files

echo "Local MariaDB is ready."
echo
echo "Use these values in /etc/catchmemory/api.env after importing data:"
echo "DATABASE_URL=mysql://${APP_DB_USER}:${APP_DB_PASSWORD}@127.0.0.1:3306/${DB_NAME}"
echo "DATABASE_MIGRATION_URL=mysql://${MIGRATION_DB_USER}:${MIGRATION_DB_PASSWORD}@127.0.0.1:3306/${DB_NAME}"
echo
echo "Backup timer installed. Enable it after cutover with:"
echo "  sudo systemctl enable --now catchmemory-db-backup.timer"
