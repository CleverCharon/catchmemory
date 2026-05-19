#!/usr/bin/env bash

parse_database_url() {
  local database_url="$1"
  local prefix="${2:-DB}"

  if [[ -z "${database_url}" ]]; then
    echo "Missing database URL." >&2
    return 1
  fi

  eval "$(DATABASE_URL_TO_PARSE="${database_url}" DATABASE_URL_PREFIX="${prefix}" node <<'NODE'
const prefix = process.env.DATABASE_URL_PREFIX || "DB";
const rawUrl = process.env.DATABASE_URL_TO_PARSE || "";

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function emit(name, value) {
  console.log(`${prefix}_${name}=${shellQuote(value)}`);
}

const url = new URL(rawUrl);

if (!["mysql:", "mariadb:"].includes(url.protocol)) {
  throw new Error(`Unsupported database protocol: ${url.protocol}`);
}

emit("USER", decodeURIComponent(url.username));
emit("PASSWORD", decodeURIComponent(url.password));
emit("HOST", url.hostname || "127.0.0.1");
emit("PORT", url.port || "3306");
emit("NAME", decodeURIComponent(url.pathname.replace(/^\/+/, "")));
NODE
)"
}

mysql_ident() {
  printf '`%s`' "$(printf '%s' "$1" | sed 's/`/``/g')"
}

write_mysql_defaults_file() {
  local target_file="$1"
  local prefix="${2:-DB}"
  local user_var="${prefix}_USER"
  local password_var="${prefix}_PASSWORD"
  local host_var="${prefix}_HOST"
  local port_var="${prefix}_PORT"

  umask 077
  cat > "${target_file}" <<EOF
[client]
user=${!user_var}
password=${!password_var}
host=${!host_var}
port=${!port_var}
default-character-set=utf8mb4
EOF
}

choose_mysql_client() {
  if command -v mariadb >/dev/null 2>&1; then
    command -v mariadb
    return
  fi

  command -v mysql
}

choose_mysqldump() {
  if command -v mariadb-dump >/dev/null 2>&1; then
    command -v mariadb-dump
    return
  fi

  command -v mysqldump
}
