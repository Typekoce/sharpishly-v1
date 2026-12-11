#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Sharpishly Minimal Bare-Metal Provisioning & Pre-Flight Checks (install_minimal.sh)
# Target: Low-RAM cloud nodes (e.g., 1GB RAM DigitalOcean Droplet) — omits Ollama,
# local LLM models, and Piper TTS voice downloads.
# ==============================================================================

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST_ROLE="${HOSTNAME_ROLE:-$(hostname -s 2>/dev/null || hostname)}"
NGINX_SITE_NAME="${NGINX_SITE_NAME:-sharpishly.conf}"
NGINX_AVAILABLE="/etc/nginx/sites-available/$NGINX_SITE_NAME"
NGINX_ENABLED="/etc/nginx/sites-enabled/$NGINX_SITE_NAME"

# Resource thresholds (in MB) tuned for 1GB RAM minimal deployment
MIN_RAM_MB=900
MIN_AVAIL_RAM_MB=256
MIN_DISK_MB=2048

CHECK_ONLY=0
SKIP_NGINX_HOSTS=0
SETUP_SWAP=1

usage() {
  cat <<'EOF'
Usage: ./install_minimal.sh [--check-only] [--skip-nginx-hosts] [--no-swap] [--help]

  --check-only        Run read-only pre-flight checks without modifying the system.
  --skip-nginx-hosts  Skip Nginx vhost, symlink, and /etc/hosts updates.
  --no-swap           Skip automatic 2GB swapfile creation when swap is absent.
  --help              Show this help message and exit.
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --check-only)
      CHECK_ONLY=1
      ;;
    --skip-nginx-hosts)
      SKIP_NGINX_HOSTS=1
      ;;
    --no-swap)
      SETUP_SWAP=0
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      printf '[ERROR] Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

DISTRO_ID=""
DISTRO_ID_LIKE=""
DISTRO_VERSION=""
DISTRO_PRETTY=""
MISSING_APT=()

SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    echo "[ERROR] Run as root or install sudo." >&2
    exit 1
  fi
fi

log()  { printf '[INFO] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*"; }
err()  { printf '[ERROR] %s\n' "$*" >&2; }

detect_distro() {
  if [ ! -r /etc/os-release ]; then
    err "Cannot read /etc/os-release; unsupported or unidentifiable Linux distribution."
    exit 1
  fi

  # shellcheck disable=SC1091
  . /etc/os-release
  DISTRO_ID="${ID:-unknown}"
  DISTRO_ID_LIKE="${ID_LIKE:-}"
  DISTRO_VERSION="${VERSION_ID:-unknown}"
  DISTRO_PRETTY="${PRETTY_NAME:-$DISTRO_ID $DISTRO_VERSION}"

  case " $DISTRO_ID $DISTRO_ID_LIKE " in
    *" debian "*|*" ubuntu "*)
      log "Distro: $DISTRO_PRETTY (supported)"
      ;;
    *)
      err "Unsupported distro '$DISTRO_PRETTY'. Expected Debian, Ubuntu, or a Debian/Ubuntu derivative."
      exit 1
      ;;
  esac
}

detect_total_ram_mb() {
  awk '/MemTotal:/ {printf "%d\n", int($2 / 1024)}' /proc/meminfo 2>/dev/null || echo 0
}

detect_avail_ram_mb() {
  awk '/MemAvailable:/ {printf "%d\n", int($2 / 1024)}' /proc/meminfo 2>/dev/null || echo 0
}

detect_swap_mb() {
  awk '/SwapTotal:/ {printf "%d\n", int($2 / 1024)}' /proc/meminfo 2>/dev/null || echo 0
}

detect_lan_ip() {
  local ip=""
  ip=$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i=1; i<=NF; i++) if ($i=="src") {print $(i+1); exit}}' || true)
  if [ -z "$ip" ]; then
    ip=$(hostname -I 2>/dev/null | tr ' ' '\n' | awk '/^192\.168\. Pipeline|^10\.|^172\.(1[6-9]|2[0-9]|3[0-1])\./ {print; exit}' || true)
  fi
  printf '%s\n' "${ip:-127.0.0.1}"
}

check_path_disk_mb() {
  local path="$1"
  local required_mb="$2"
  local avail_mb
  avail_mb=$(df -Pm "$path" 2>/dev/null | awk 'NR==2 {print $4}' || true)
  avail_mb="${avail_mb:-0}"

  if [ "$avail_mb" -lt "$required_mb" ]; then
    err "Insufficient free disk space on '$path' (${avail_mb}MB available, ${required_mb}MB required)."
    exit 1
  fi
  log "Free disk space on '$path': ${avail_mb}MB (minimum required: ${required_mb}MB)"
}

check_system_resources() {
  local total_ram_mb avail_ram_mb swap_mb cpu_cores

  total_ram_mb=$(detect_total_ram_mb)
  avail_ram_mb=$(detect_avail_ram_mb)
  swap_mb=$(detect_swap_mb)
  cpu_cores=$(nproc 2>/dev/null || echo 1)

  log "CPU cores: $cpu_cores | Total RAM: ${total_ram_mb}MB | Available RAM: ${avail_ram_mb}MB | Swap: ${swap_mb}MB"

  if [ "${total_ram_mb:-0}" -lt "$MIN_RAM_MB" ]; then
    err "Total RAM (${total_ram_mb:-0}MB) is below minimum required (${MIN_RAM_MB}MB)."
    exit 1
  fi

  if [ "${avail_ram_mb:-0}" -lt "$MIN_AVAIL_RAM_MB" ]; then
    err "Available RAM (${avail_ram_mb:-0}MB) is too low for installation (minimum ${MIN_AVAIL_RAM_MB}MB free)."
    exit 1
  fi

  if [ "$swap_mb" -eq 0 ] && [ "$total_ram_mb" -lt 2048 ]; then
    warn "No swap configured on a <2GB RAM host; a 2GB /swapfile will be created unless --no-swap is passed."
  fi

  check_path_disk_mb "$REPO_ROOT" "$MIN_DISK_MB"
  check_path_disk_mb "/" "$MIN_DISK_MB"
}

ensure_swap() {
  if [ "$SETUP_SWAP" -eq 0 ]; then
    log "Skipping swap setup (--no-swap)."
    return 0
  fi

  local total_ram_mb swap_mb
  total_ram_mb=$(detect_total_ram_mb)
  swap_mb=$(detect_swap_mb)

  if [ "$swap_mb" -gt 0 ] || [ "$total_ram_mb" -ge 2048 ]; then
    log "Swap check: ${swap_mb}MB active (no action needed)."
    return 0
  fi

  if [ -f /swapfile ]; then
    log "/swapfile already exists; ensuring it is enabled..."
    $SUDO chmod 600 /swapfile
    $SUDO swapon /swapfile 2>/dev/null || true
    return 0
  fi

  log "Creating 2GB swapfile at /swapfile for low-RAM stability..."
  if ! $SUDO fallocate -l 2G /swapfile 2>/dev/null; then
    $SUDO dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  fi
  $SUDO chmod 600 /swapfile
  $SUDO mkswap /swapfile >/dev/null
  $SUDO swapon /swapfile

  if ! grep -q '^/swapfile ' /etc/fstab 2>/dev/null; then
    printf '/swapfile none swap sw 0 0\n' | $SUDO tee -a /etc/fstab >/dev/null
  fi
  log "2GB swapfile enabled and persisted in /etc/fstab."
}

# ------------------------------------------------------------------------------
# 1. Pre-Flight Checks (Read-Only)
# ------------------------------------------------------------------------------
preflight_checks() {
  log "Running minimal pre-flight checks on '$HOST_ROLE' (Ollama & Piper omitted)..."

  detect_distro
  check_system_resources

  if ! getent hosts deb.debian.org >/dev/null 2>&1 \
    && ! getent hosts archive.ubuntu.com >/dev/null 2>&1 \
    && ! ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1; then
    warn "Network check reported limited connectivity; package downloads may fail."
  else
    log "Network reachability: OK"
  fi

  MISSING_APT=()
  local pkg
  for pkg in curl git jq unzip ca-certificates python3 python3-venv python3-pip nginx php-fpm php-cli php-mysql php-curl php-mbstring php-xml; do
    if ! dpkg -s "$pkg" >/dev/null 2>&1; then
      MISSING_APT+=("$pkg")
    fi
  done

  if ! dpkg -s mysql-server >/dev/null 2>&1 \
    && ! dpkg -s default-mysql-server >/dev/null 2>&1 \
    && ! dpkg -s mariadb-server >/dev/null 2>&1; then
    MISSING_APT+=("mysql-server")
  fi

  if [ "${#MISSING_APT[@]}" -eq 0 ]; then
    log "All required APT packages are already installed."
  else
    log "Missing APT packages (${#MISSING_APT[@]}): ${MISSING_APT[*]}"
  fi

  if command -v php >/dev/null 2>&1; then
    log "PHP CLI: $(php -v 2>/dev/null | head -n 1 || echo 'present')"
  fi

  if [ -d "$REPO_ROOT/storage/logs" ] && [ -w "$REPO_ROOT/storage/logs" ]; then
    log "Storage directory '$REPO_ROOT/storage/logs': writable"
  elif [ -w "$REPO_ROOT" ]; then
    log "Storage directory not created yet; '$REPO_ROOT' is writable for setup"
  else
    err "Cannot create or write to '$REPO_ROOT/storage/logs'."
    exit 1
  fi

  if command -v nginx >/dev/null 2>&1; then
    if $SUDO nginx -t >/dev/null 2>&1; then
      log "Nginx config test: OK"
    else
      warn "Nginx config test reported issues (check config or sudo permissions)"
    fi
  fi
}

prepare_storage_dirs() {
  mkdir -p \
    "$REPO_ROOT/storage/audio/queued" \
    "$REPO_ROOT/storage/audio/processing" \
    "$REPO_ROOT/storage/audio/completed" \
    "$REPO_ROOT/storage/audio/failed" \
    "$REPO_ROOT/storage/logs" \
    "$REPO_ROOT/storage/email/logs" \
    "$REPO_ROOT/app/php/src/cmd/storage/logs"

  touch \
    "$REPO_ROOT/storage/logs/mcp_error.log" \
    "$REPO_ROOT/storage/email/logs/app.log" \
    "$REPO_ROOT/app/php/src/cmd/storage/logs/app.log"

  if [ ! -d "$REPO_ROOT/storage/logs" ] || [ ! -w "$REPO_ROOT/storage/logs" ]; then
    err "Storage directory '$REPO_ROOT/storage/logs' is not writable."
    exit 1
  fi

  if id www-data >/dev/null 2>&1; then
    $SUDO chown -R "$(id -un):www-data" "$REPO_ROOT/storage" "$REPO_ROOT/app/php/src/cmd/storage" 2>/dev/null || true
    $SUDO chmod -R 775 "$REPO_ROOT/storage" "$REPO_ROOT/app/php/src/cmd/storage" 2>/dev/null || true
  fi
}

install_db_server_pkg() {
  if $SUDO apt-get install -y -qq mysql-server; then
    return 0
  fi
  warn "mysql-server unavailable in APT; trying default-mysql-server..."
  if $SUDO apt-get install -y -qq default-mysql-server; then
    return 0
  fi
  warn "default-mysql-server unavailable in APT; trying mariadb-server..."
  $SUDO apt-get install -y -qq mariadb-server
}

# ------------------------------------------------------------------------------
# 2. System Updates & LEMP Stack
# ------------------------------------------------------------------------------
install_lemp() {
  if [ "${#MISSING_APT[@]}" -eq 0 ]; then
    log "No missing APT packages; skipping apt-get install."
  else
    log "Installing missing APT packages: ${MISSING_APT[*]}"
    $SUDO apt-get update -qq

    local standard_pkgs=()
    local need_db=0
    local pkg
    for pkg in "${MISSING_APT[@]}"; do
      if [ "$pkg" = "mysql-server" ]; then
        need_db=1
      else
        standard_pkgs+=("$pkg")
      fi
    done

    if [ "${#standard_pkgs[@]}" -gt 0 ]; then
      $SUDO apt-get install -y -qq "${standard_pkgs[@]}"
    fi
    if [ "$need_db" -eq 1 ]; then
      install_db_server_pkg
    fi
  fi

  if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    local svc php_fpm_svc
    for svc in nginx mysql mariadb; do
      if systemctl list-unit-files 2>/dev/null | grep -q "^${svc}\.service"; then
        $SUDO systemctl enable --now "$svc" || warn "Could not start $svc via systemctl"
      fi
    done

    php_fpm_svc=$(systemctl list-unit-files 2>/dev/null | awk '/^php.*-fpm\.service/ {print $1; exit}' || true)
    if [ -n "${php_fpm_svc:-}" ]; then
      $SUDO systemctl enable --now "$php_fpm_svc" || warn "Could not start $php_fpm_svc"
    fi
  fi
}

# ------------------------------------------------------------------------------
# 2b. Nginx Vhost, Symlink & /etc/hosts Setup
# ------------------------------------------------------------------------------
configure_hosts_file() {
  local lan_ip host_alias tmp_hosts
  lan_ip=$(detect_lan_ip)
  host_alias="${HOST_ROLE}.sharpishly.dev"

  if [ ! -f /etc/hosts ]; then
    warn "/etc/hosts not found; skipping hosts update."
    return 0
  fi

  tmp_hosts=$(mktemp)
  awk -v lan_ip="$lan_ip" -v host_alias="$host_alias" '
    BEGIN {
      updated_lan = 0
    }
    /^127\.0\.0\.1[[:space:]]+localhost([[:space:]]|$)/ {
      if ($0 !~ /(^|[[:space:]])sharpishly\.dev([[:space:]]|$)/) {
        $0 = $0 " sharpishly.dev"
      }
      if ($0 !~ "(^|[[:space:]])" host_alias "([[:space:]]|$)") {
        $0 = $0 " " host_alias
      }
      print
      next
    }
    /sharpishly\.dev/ && $1 !~ /^127\./ {
      if (!updated_lan) {
        print lan_ip "\t" host_alias " sharpishly.dev"
        updated_lan = 1
      }
      next
    }
    {
      print
    }
    END {
      if (!updated_lan && lan_ip != "127.0.0.1") {
        print lan_ip "\t" host_alias " sharpishly.dev"
      }
    }
  ' /etc/hosts > "$tmp_hosts"

  $SUDO install -m 0644 "$tmp_hosts" /etc/hosts
  rm -f "$tmp_hosts"
  log "Updated /etc/hosts for 'sharpishly.dev', '$host_alias', and LAN IP '$lan_ip'."
}

configure_nginx_vhost() {
  if [ "$SKIP_NGINX_HOSTS" -eq 1 ]; then
    log "Skipping Nginx vhost and /etc/hosts setup (--skip-nginx-hosts)."
    return 0
  fi

  configure_hosts_file

  if [ ! -d /etc/nginx/sites-available ] || [ ! -d /etc/nginx/sites-enabled ]; then
    warn "Nginx sites-available/sites-enabled directories not present; skipping vhost setup."
    return 0
  fi

  local lan_ip tmp_conf
  lan_ip=$(detect_lan_ip)
  tmp_conf=$(mktemp)

  cat > "$tmp_conf" <<EOF
# /etc/nginx/sites-available/${NGINX_SITE_NAME}

upstream php_fpm_backend {
    server unix:/run/php/php8.4-fpm.sock max_fails=2 fail_timeout=10s;
    server unix:/run/php/php8.3-fpm.sock max_fails=2 fail_timeout=10s backup;
}

server {
    listen 80 default_server;
    listen [::]:80 default_server;

    server_name sharpishly.dev ${HOST_ROLE}.sharpishly.dev ${lan_ip} localhost 127.0.0.1;

    set \$v2_path ${REPO_ROOT};

    root \$v2_path/public;
    index index.html index.php;

    access_log /var/log/nginx/sharpishly2_access.log;
    error_log  /var/log/nginx/sharpishly2_error.log warn;

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    location ~ ^/(php|api)(/|\$) {
        fastcgi_split_path_info ^/(php|api)(/.+)\$;
        include fastcgi_params;
        fastcgi_pass php_fpm_backend;

        fastcgi_param SCRIPT_FILENAME \$v2_path/app/php/src/index.php;
        fastcgi_param PATH_INFO       \$fastcgi_path_info;
        fastcgi_param SCRIPT_NAME     /\$1/index.php;
        fastcgi_param REQUEST_URI     \$request_uri;

        fastcgi_read_timeout 600;
        fastcgi_send_timeout 600;
        fastcgi_buffering       off;
    }

    client_max_body_size 50M;
    client_body_buffer_size 1M;
    add_header X-Content-Type-Options nosniff;
    add_header X-Frame-Options SAMEORIGIN;
}
EOF

  $SUDO install -m 0644 "$tmp_conf" "$NGINX_AVAILABLE"
  rm -f "$tmp_conf"

  $SUDO rm -f /etc/nginx/sites-enabled/default
  $SUDO ln -sf "$NGINX_AVAILABLE" "$NGINX_ENABLED"

  if $SUDO nginx -t; then
    if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
      $SUDO systemctl reload nginx || $SUDO systemctl restart nginx || true
    elif command -v service >/dev/null 2>&1; then
      $SUDO service nginx reload || $SUDO service nginx restart || true
    fi
    log "Configured and reloaded Nginx site '$NGINX_SITE_NAME'."
  else
    err "Nginx configuration test failed after updating '$NGINX_AVAILABLE'."
    exit 1
  fi
}

# ------------------------------------------------------------------------------
# 3. Main Execution
# ------------------------------------------------------------------------------
preflight_checks

if [ "$CHECK_ONLY" -eq 1 ]; then
  log "Pre-flight check complete (--check-only). No changes made."
  exit 0
fi

ensure_swap
prepare_storage_dirs
install_lemp
configure_nginx_vhost
touch "$REPO_ROOT/.install-complete"
log "Minimal provisioning complete for '$HOST_ROLE'."