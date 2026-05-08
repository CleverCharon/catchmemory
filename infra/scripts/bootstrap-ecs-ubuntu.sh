#!/usr/bin/env bash
set -euo pipefail

APP_USER="catchmemory"
APP_GROUP="catchmemory"
APP_ROOT="/opt/catchmemory"
APP_REPO_DIR="${APP_ROOT}/app"
ENV_DIR="/etc/catchmemory"
LOG_DIR="/var/log/catchmemory"
BACKUP_DIR="/var/backups/catchmemory"

echo "[1/7] Installing base packages..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git nginx rsync build-essential ca-certificates

echo "[2/7] Installing Node.js 22..."
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/^v//; s/\..*$//')" != "22" ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "[3/7] Enabling corepack / pnpm..."
corepack enable
corepack prepare pnpm@9.15.0 --activate

echo "[4/7] Creating system user and directories..."
if ! id -u "${APP_USER}" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "${APP_ROOT}" --shell /bin/bash --user-group "${APP_USER}"
fi

mkdir -p "${APP_ROOT}" "${ENV_DIR}" "${LOG_DIR}" "${BACKUP_DIR}"
chown -R "${APP_USER}:${APP_GROUP}" "${APP_ROOT}" "${LOG_DIR}" "${BACKUP_DIR}"
chmod 750 "${ENV_DIR}" "${LOG_DIR}" "${BACKUP_DIR}"

echo "[5/7] Preparing SSL challenge directory..."
mkdir -p /var/www/_letsencrypt
chown -R www-data:www-data /var/www/_letsencrypt

echo "[6/7] Checking repo path..."
if [[ ! -d "${APP_REPO_DIR}/.git" ]]; then
  cat <<EOF
Repository not found at ${APP_REPO_DIR}

Please clone your project first:
  sudo mkdir -p ${APP_ROOT}
  sudo chown -R \$USER:\$USER ${APP_ROOT}
  cd ${APP_ROOT}
  git clone <your-repo-url> app
EOF
fi

echo "[7/7] Done."
echo "Node version: $(node -v)"
echo "pnpm version: $(pnpm -v)"
echo "Nginx version: $(nginx -v 2>&1)"
