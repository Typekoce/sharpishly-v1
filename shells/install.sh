#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Sharpishly Bare-Metal Provisioning & Pre-Flight Checks (install.sh)
# ==============================================================================

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST_ROLE="${HOSTNAME_ROLE:-$(hostname -s 2>/dev/null || hostname)}"
PIPER_VENV="${PIPER_VENV:-$HOME/piper-env}"
PIPER_VOICES_DIR="${PIPER_VOICES_DIR:-$HOME/piper-voices}"
PIPER_VOICE="${PIPER_VOICE:-en_GB-alan-medium}"
OLLAMA_MODELS_DIR="${OLLAMA_MODELS_DIR:-/usr/share/ollama/.ollama/models}"
NGINX_SITE_NAME="${NGINX_SITE_NAME:-sharpishly.conf}"
NGINX_AVAILABLE="/etc/nginx/sites-available/$NGINX_SITE_NAME"
NGINX_ENABLED="/etc/nginx/sites-enabled/$NGINX_SITE_NAME"

# Resource thresholds (in MB)
MIN_RAM_MB=1024
MIN_AVAIL_RAM_MB=512
MIN_RAM_MB_7B=15000
MIN_VRAM_MB_7B=6144
MIN_DISK_MB=4096

CHECK_ONLY=0
SKIP_OLLAMA=0
SKIP_PIPER=0
SKIP_NGINX_HOSTS=0

usage() {
  cat <<'EOF'
Usage: ./install.sh [--check-only] [--skip-ollama] [--skip-piper] [--skip-nginx-hosts] [--help]

  --check-only        Run read-only pre-flight checks without modifying the system.
  --skip-ollama       Skip Ollama installation and model pulls.
  --skip-piper        Skip Piper TTS virtual environment and voice setup.
  --skip-nginx-hosts  Skip Nginx vhost, symlink, and /etc/hosts updates.
  --help              Show this help message and exit.
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --check-only)
      CHECK_ONLY=1
      ;;
    --skip-ollama)
      SKIP_OLLAMA=1
      ;;
    --skip-piper)
      SKIP_PIPER=1
      ;;
    --skip-nginx-hosts)
      SKIP_NGINX_HOSTS=1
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
OLLAMA_MODELS=()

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

detect_max_vram_mb() {
  local vram_mb=0
  if command -v nvidia-smi >/dev/null 2>&1; then
    vram_mb=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits 2>/dev/null \
      | awk '{gsub(/[^0-9.]/, "", $1); if ($1+0 > m) m=$1+0} END {print int(m)}' || true)
    vram_mb="${vram_mb:-0}"
  fi

  if [ "$vram_mb" -eq 0 ] && compgen -G "/sys/class/drm/card*/device/mem_info_vram_total" >/dev/null 2>&1; then
    local sys_vram
    sys_vram=$(awk '{sum+=$1} END {print int(sum/1048576)}' /sys/class/drm/card*/device/mem_info_vram_total 2>/dev/null || true)
    sys_vram="${sys_vram:-0}"
    if [ "$sys_vram" -gt "$vram_mb" ]; then
      vram_mb="$sys_vram"
    fi
  fi

  printf '%d\n' "$vram_mb"
}

detect_lan_ip() {
  local ip=""
  ip=$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i=1; i<=NF; i++) if ($i=="src") {print $(i+1); exit}}' || true)
  if [ -z "$ip" ]; then
    ip=$(hostname -I 2>/dev/null | tr ' ' '\n' | awk '/^192\.168\.|^10\.|^172\.(1[6-9]|2[0-9]|3[0-1])\./ {print; exit}' || true)
  fi
  printf '%s\n' "${ip:-127.0.0.1}"
}

resolve_ollama_disk_target() {
  local candidate
  for candidate in "$OLLAMA_MODELS_DIR" "/usr/share/ollama" "$HOME/.ollama" "/"; do
    if [ -e "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  printf '/\n'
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

configure_host_targets() {
  local ram_mb vram_mb allow_7b=0
  ram_mb=$(detect_total_ram_mb)
  vram_mb=$(detect_max_vram_mb)

  if [ -n "${OLLAMA_MODELS_OVERRIDE:-}" ]; then
    local normalized="${OLLAMA_MODELS_OVERRIDE//,/ }"
    # shellcheck disable=SC2206
    OLLAMA_MODELS=($normalized)
    MIN_DISK_MB="${MIN_DISK_MB_OVERRIDE:-8192}"
    log "Using OLLAMA_MODELS_OVERRIDE for host '$HOST_ROLE': ${OLLAMA_MODELS[*]}"
    return
  fi

  case "$HOST_ROLE" in
    seaview)
      if [ "$ram_mb" -ge "$MIN_RAM_MB_7B" ] || [ "$vram_mb" -ge "$MIN_VRAM_MB_7B" ]; then
        allow_7b=1
      fi
      if [ "$allow_7b" -eq 1 ]; then
        OLLAMA_MODELS=("qwen2.5:0.5b" "qwen2.5:7b" "nomic-embed-text:latest")
        MIN_DISK_MB=12288
        log "Host 'seaview' eligible for 7B (RAM: ${ram_mb}MB, VRAM: ${vram_mb}MB, min disk: ${MIN_DISK_MB}MB)"
      else
        OLLAMA_MODELS=("qwen2.5:0.5b" "nomic-embed-text:latest")
        MIN_DISK_MB=6144
        warn "Host 'seaview' below 7B threshold (RAM: ${ram_mb}MB < ${MIN_RAM_MB_7B}MB, VRAM: ${vram_mb}MB < ${MIN_VRAM_MB_7B}MB); keeping small models only."
      fi
      ;;
    maxie)
      OLLAMA_MODELS=("qwen2.5:0.5b" "nomic-embed-text:latest")
      MIN_DISK_MB=4096
      log "Host 'maxie' configured for lightweight models: ${OLLAMA_MODELS[*]}"
      ;;
    *)
      OLLAMA_MODELS=("qwen2.5:0.5b" "nomic-embed-text:latest")
      MIN_DISK_MB=4096
      log "Host '$HOST_ROLE' configured with default lightweight models: ${OLLAMA_MODELS[*]}"
      ;;
  esac
}

check_system_resources() {
  local total_ram_mb avail_ram_mb swap_mb cpu_cores ollama_disk_target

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

  if [ "$swap_mb" -eq 0 ] && [ "$total_ram_mb" -lt 4096 ]; then
    warn "No swap configured on a <4GB RAM host; large package/model steps may hit OOM."
  fi

  check_path_disk_mb "$REPO_ROOT" "$MIN_DISK_MB"
  check_path_disk_mb "/" "$MIN_DISK_MB"

  ollama_disk_target=$(resolve_ollama_disk_target)
  if [ "$ollama_disk_target" != "/" ] && [ "$ollama_disk_target" != "$REPO_ROOT" ]; then
    check_path_disk_mb "$ollama_disk_target" "$MIN_DISK_MB"
  fi
}

has_ollama_model() {
  local target="$1"
  local target_base="${target%%:*}"
  local line model_name model_base

  while IFS= read -r line; do
    [ -z "$line" ] && continue
    model_name=$(printf '%s\n' "$line" | awk '{print $1}')
    [ -z "$model_name" ] && continue
    if [ "$model_name" = "$target" ]; then
      return 0
    fi
    if [[ "$target" != *:* ]]; then
      model_base="${model_name%%:*}"
      if [ "$model_base" = "$target_base" ]; then
        return 0
      fi
    fi
  done < <(ollama list 2>/dev/null | awk 'NR>1 {print $0}' || true)

  return 1
}

wait_for_ollama() {
  local attempts=15
  local i=1
  while [ "$i" -le "$attempts" ]; do
    if ollama list >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

# ------------------------------------------------------------------------------
# 1. Pre-Flight Checks (Read-Only)
# ------------------------------------------------------------------------------
preflight_checks() {
  log "Running pre-flight checks on '$HOST_ROLE'..."

  detect_distro
  configure_host_targets
  check_system_resources

  if ! getent hosts deb.debian.org >/dev/null 2>&1 \
    && ! getent hosts archive.ubuntu.com >/dev/null 2>&1 \
    && ! ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1; then
    warn "Network check reported limited connectivity; package/model downloads may fail."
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

  if command -v ollama >/dev/null 2>&1; then
    log "Ollama binary: $(ollama --version 2>/dev/null || echo 'present')"
  else
    warn "Ollama binary: not installed"
  fi

  if command -v himalaya >/dev/null 2>&1; then
    log "Himalaya CLI: $(himalaya --version 2>/dev/null | head -n 1 || echo 'present')"
  else
    log "Himalaya CLI: not installed (managed separately outside install.sh)"
  fi

  if [ -x "$PIPER_VENV/bin/python3" ]; then
    log "Piper venv: $PIPER_VENV (OK)"
  else
    warn "Piper venv: not found at $PIPER_VENV"
  fi

  if compgen -G "$PIPER_VOICES_DIR/*${PIPER_VOICE}*" >/dev/null 2>&1; then
    log "Piper voice '$PIPER_VOICE': present"
  else
    warn "Piper voice '$PIPER_VOICE': not found"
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
    "$REPO_ROOT/storage/logs/ollama.log" \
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
# 3. Ollama & Per-Host Local Models
# ------------------------------------------------------------------------------
install_ollama() {
  if [ "$SKIP_OLLAMA" -eq 1 ]; then
    log "Skipping Ollama setup (--skip-ollama)."
    return 0
  fi

  log "Checking Ollama installation..."
  if ! command -v ollama >/dev/null 2>&1; then
    curl -fsSL https://ollama.com/install.sh | sh
  else
    log "Ollama already installed; skipping installer."
  fi

  if ! ollama list >/dev/null 2>&1; then
    if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ] && systemctl list-unit-files 2>/dev/null | grep -q "^ollama\.service"; then
      $SUDO systemctl start ollama || true
      wait_for_ollama || true
    fi
    if ! ollama list >/dev/null 2>&1 && ! pgrep -f "ollama serve" >/dev/null 2>&1; then
      nohup ollama serve >"$REPO_ROOT/storage/logs/ollama.log" 2>&1 &
      wait_for_ollama || warn "Ollama daemon did not respond within timeout."
    fi
  fi

  local model
  for model in "${OLLAMA_MODELS[@]}"; do
    if has_ollama_model "$model"; then
      log "Ollama model '$model' already present; skipping pull."
    else
      log "Pulling Ollama model '$model' for '$HOST_ROLE'..."
      ollama pull "$model"
    fi
  done
}

# ------------------------------------------------------------------------------
# 4. Piper TTS Environment & Voice
# ------------------------------------------------------------------------------
setup_piper() {
  if [ "$SKIP_PIPER" -eq 1 ]; then
    log "Skipping Piper TTS setup (--skip-piper)."
    return 0
  fi

  log "Checking Piper TTS virtual environment..."
  if [ ! -x "$PIPER_VENV/bin/python3" ]; then
    python3 -m venv "$PIPER_VENV"
  fi

  # shellcheck disable=SC1091
  source "$PIPER_VENV/bin/activate"
  pip install --upgrade pip -q
  pip install -q piper-tts beautifulsoup4 pypdf requests

  mkdir -p "$PIPER_VOICES_DIR"
  if compgen -G "$PIPER_VOICES_DIR/*${PIPER_VOICE}*" >/dev/null 2>&1; then
    log "Piper voice '$PIPER_VOICE' already downloaded in $PIPER_VOICES_DIR."
  else
    log "Downloading Piper voice '$PIPER_VOICE'..."
    python3 -m piper.download_voices "$PIPER_VOICE" --data-dir "$PIPER_VOICES_DIR"
  fi
  deactivate
}

# ------------------------------------------------------------------------------
# 5. Main Execution
# ------------------------------------------------------------------------------
preflight_checks

if [ "$CHECK_ONLY" -eq 1 ]; then
  log "Pre-flight check complete (--check-only). No changes made."
  exit 0
fi

prepare_storage_dirs
install_lemp
configure_nginx_vhost
install_ollama
setup_piper
touch "$REPO_ROOT/.install-complete"
log "Provisioning complete for '$HOST_ROLE'."