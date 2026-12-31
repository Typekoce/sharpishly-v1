#!/usr/bin/env bash
# ==============================================================================
# docker.sh — Build and manage Sharpishly Docker containers.
#
# Always (re)builds and starts the `ts-builder` container, which compiles the
# TypeScript tools in app/php/storage/ts-tools into ts-tools/dist.
#
# Optionally builds/starts additional containers, each from docker/<dir>:
#   ts-builder      (docker/ts-builder)     TypeScript tool builder (always)
#   nodejs          (docker/nodejs)         Node.js container
#   nodejs-22       (docker/nodejs-22)      Node.js 22 Alpine container
#   node-app        (docker/nodejs-22)      Alias for nodejs-22
#   mysql-db        (docker/mysql)          MySQL database
#   php-fpm         (docker/php)            PHP-FPM worker
#   python-app      (docker/python)         Python service
#   java-app        (docker/java)           Java service
#   cpp-app         (docker/cpp)            C++ service
#   ollama-srv      (docker/ollama)         Ollama inference server
#   server-monitor  (docker/monitor)        Server monitor
#   sec-scanner     (docker/cybersecurity)  Security/network probe
#
# Usage:
#   ./docker.sh                 # ts-builder only (default)
#   ./docker.sh all             # ts-builder + every additional target
#   ./docker.sh nodejs nodejs-22  # ts-builder + the named targets
#
# Environment overrides:
#   MYSQL_ROOT_PASSWORD   MySQL root password (default: change-me; override it!)
#   MYSQL_HOST_PORT       Host port mapped to MySQL 3306 (default: 3306)
#   CHECK_INTERVAL        server-monitor poll interval in seconds (default: 30)
#   OLLAMA_DATA_DIR       container path for Ollama models (default: /root/.ollama)
# ==============================================================================

# -e: exit on error; -u: unset variables are errors; pipefail: a pipeline
# fails if any command in it fails.
set -euo pipefail

# Run from the script's own directory so relative paths (docker/..., app/...)
# work no matter where the script is invoked from.
cd "$(dirname "$0")"

# ------------------------------------------------------------------------------
# ts-builder paths
# ------------------------------------------------------------------------------
# Host directory holding the .ts sources (mounted into the container at /work).
TOOLS_DIR="$PWD/app/php/storage/ts-tools"
# Compiled JavaScript output directory.
DIST_DIR="$TOOLS_DIR/dist"

# ------------------------------------------------------------------------------
# Helper: recreate_container
# Removes any old container, builds the image, then starts it detached.
# Arguments:
#   $1 - container name
#   $2 - image name/tag
#   $3 - build context directory (must contain a Dockerfile)
#   $4.. - extra `docker run` flags (placed before the image name)
#   Optionally, a literal `--` followed by a command/args to run in the
#   container (placed after the image name).
# ------------------------------------------------------------------------------
recreate_container() {
  local name="$1"
  local image="$2"
  local context_dir="$3"
  shift 3

  # Split remaining args into run flags (before `--`) and container command
  # (after `--`).
  local -a run_args=()
  local -a cmd_args=()
  while [ "$#" -gt 0 ]; do
    if [ "$1" = "--" ]; then
      shift
      cmd_args=( "$@" )
      break
    fi
    run_args+=( "$1" )
    shift
  done

  # Skip targets with no Dockerfile so partial checkouts don't abort the run.
  if [ ! -d "$context_dir" ] || [ ! -f "$context_dir/Dockerfile" ]; then
    echo "[skip] $name: missing $context_dir/Dockerfile" >&2
    return 0
  fi

  # Remove any previous container of the same name (ignore if absent).
  docker rm -f "$name" >/dev/null 2>&1 || true

  # Build the image from its context directory.
  docker build -t "$image" "$context_dir"

  # Start detached. The ${arr[@]+"${arr[@]}"} form is safe for empty arrays
  # under `set -u` on older bash versions.
  docker run -d --name "$name" \
    ${run_args[@]+"${run_args[@]}"} \
    "$image" \
    ${cmd_args[@]+"${cmd_args[@]}"}
}

# ------------------------------------------------------------------------------
# ts-builder lifecycle (existing behavior, unchanged)
# ------------------------------------------------------------------------------
# Remove the old ts-builder container, then prune dangling image layers.
docker rm -f ts-builder >/dev/null 2>&1 || true
docker image prune -f --filter "dangling=true" >/dev/null 2>&1 || true

# Make sure dist exists; fall back to sudo if the current user can't create it.
if ! mkdir -p "$DIST_DIR" 2>/dev/null; then
  sudo mkdir -p "$DIST_DIR"
fi
# Give www-data ownership and set the setgid bit (2775) so new files inherit
# the www-data group.
sudo chown -R www-data:www-data "$TOOLS_DIR"
sudo chmod 2775 "$TOOLS_DIR" "$DIST_DIR"

# Build the ts-builder image from docker/ts-builder.
docker build -t ts-builder docker/ts-builder

# Run ts-builder hardened:
#   --network none            no network access
#   --user www-data uid:gid   non-root, matches file ownership
#   --cap-drop ALL            no Linux capabilities
#   no-new-privileges         block privilege escalation
#   --pids-limit/--memory     resource caps
#   -v TOOLS_DIR:/work        bind-mount the tools directory
# `sleep infinity` keeps it alive so tools can be run via `docker exec`.
docker run -d --name ts-builder --restart unless-stopped \
  --network none \
  --user "$(id -u www-data):$(id -g www-data)" \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --pids-limit 128 \
  --memory 512m \
  -v "$TOOLS_DIR:/work" \
  ts-builder sleep infinity

# ------------------------------------------------------------------------------
# Additional containers (opt-in via CLI arguments)
# ------------------------------------------------------------------------------
TARGETS=( "$@" )

# No arguments: only ts-builder was requested, so we're done.
if [ "${#TARGETS[@]}" -eq 0 ]; then
  exit 0
fi

# "all" as the first argument expands to every additional target.
if [ "${TARGETS[0]}" = "all" ]; then
  TARGETS=(
    nodejs
    nodejs-22
    mysql-db
    php-fpm
    python-app
    java-app
    cpp-app
    ollama-srv
    server-monitor
    sec-scanner
  )
fi

# Numeric www-data IDs, resolved once for containers sharing host files.
WWW_UID="$(id -u www-data)"
WWW_GID="$(id -g www-data)"

for target in "${TARGETS[@]}"; do
  case "$target" in
    ts-builder)
      # Already built and started above.
      ;;

    nodejs)
      # Node.js runtime from docker/nodejs; host 3001 -> container 3000 so it
      # does not collide with nodejs-22 if both are started.
      NODEJS_ARGS=(
        --restart unless-stopped
        --cap-drop ALL
        --security-opt no-new-privileges
        -p "3001:3000"
      )
      recreate_container "nodejs" "nodejs" "docker/nodejs" "${NODEJS_ARGS[@]}"
      ;;

    nodejs-22|node-app)
      # Node.js 22 Alpine runtime from docker/nodejs-22; host 3000 -> 3000.
      NODE22_ARGS=(
        --restart unless-stopped
        --cap-drop ALL
        --security-opt no-new-privileges
        -p "3000:3000"
      )
      recreate_container "nodejs-22" "nodejs-22" "docker/nodejs-22" "${NODE22_ARGS[@]}"
      ;;

    mysql-db)
      # MySQL with a persistent named volume. Root password comes from the
      # environment; the default is a placeholder only.
      mysql_port="${MYSQL_HOST_PORT:-3306}"

      # Free the port if a previous mysql-db container is holding it.
      docker rm -f mysql-db >/dev/null 2>&1 || true

      # Fail early if something else is listening on the chosen host port.
      # awk reads all of ss's output, so pipefail/SIGPIPE can't mask a match.
      if ss -tln 2>/dev/null | awk -v p="$mysql_port" \
           '$4 ~ ("[:.]" p "$") { found=1 } END { exit !found }'; then
        echo "[error] mysql-db: host port ${mysql_port} is already in use (set MYSQL_HOST_PORT or stop the listener)." >&2
        exit 1
      fi

      MYSQL_ARGS=(
        --restart unless-stopped
        -e "MYSQL_ROOT_PASSWORD=${MYSQL_ROOT_PASSWORD:-change-me}"
        -v "sharpishly-mysql-data:/var/lib/mysql"
        -p "${mysql_port}:3306"
      )
      recreate_container "mysql-db" "mysql-db" "docker/mysql" "${MYSQL_ARGS[@]}"
      ;;

    php-fpm)
      # PHP-FPM as www-data, with app/php mounted at /var/www/html
      # (this includes the storage/ts-tools tree). FastCGI on port 9000.
      PHP_ARGS=(
        --restart unless-stopped
        --user "${WWW_UID}:${WWW_GID}"
        --cap-drop ALL
        --security-opt no-new-privileges
        -v "$PWD/app/php:/var/www/html"
        -p "9000:9000"
      )
      recreate_container "php-fpm" "php-fpm" "docker/php" "${PHP_ARGS[@]}"
      ;;

    python-app)
      # Python service (e.g. FastAPI/Uvicorn) on port 8000.
      PY_ARGS=(
        --restart unless-stopped
        --cap-drop ALL
        --security-opt no-new-privileges
        -p "8000:8000"
      )
      recreate_container "python-app" "python-app" "docker/python" "${PY_ARGS[@]}"
      ;;

    java-app)
      # Java service (e.g. Spring Boot) on port 8080, memory capped at 1 GB.
      JAVA_ARGS=(
        --restart unless-stopped
        --cap-drop ALL
        --security-opt no-new-privileges
        --memory 1g
        -p "8080:8080"
      )
      recreate_container "java-app" "java-app" "docker/java" "${JAVA_ARGS[@]}"
      ;;

    cpp-app)
      # C++ service; host 8081 -> container 8080 to avoid clashing with java-app.
      CPP_ARGS=(
        --restart unless-stopped
        --cap-drop ALL
        --security-opt no-new-privileges
        -p "8081:8080"
      )
      recreate_container "cpp-app" "cpp-app" "docker/cpp" "${CPP_ARGS[@]}"
      ;;

    ollama-srv)
      # Ollama inference server; models persist in a named volume.
      # Override OLLAMA_DATA_DIR if your image uses /home/ollama/.ollama.
      OLLAMA_DATA_DIR="${OLLAMA_DATA_DIR:-/root/.ollama}"
      OLLAMA_ARGS=(
        --restart unless-stopped
        -e "OLLAMA_HOST=0.0.0.0:11434"
        -v "sharpishly-ollama-data:${OLLAMA_DATA_DIR}"
        -p "11434:11434"
      )
      recreate_container "ollama-srv" "ollama-srv" "docker/ollama" "${OLLAMA_ARGS[@]}"
      ;;

    server-monitor)
      # Monitor reading the host's /proc (read-only) at /host/proc.
      MON_ARGS=(
        --restart unless-stopped
        --cap-drop ALL
        --security-opt no-new-privileges
        -e "CHECK_INTERVAL=${CHECK_INTERVAL:-30}"
        -v "/proc:/host/proc:ro"
      )
      recreate_container "server-monitor" "server-monitor" "docker/monitor" "${MON_ARGS[@]}"
      ;;

    sec-scanner)
      # Skip creating the output directory if the Dockerfile is absent.
      if [ ! -f "docker/cybersecurity/Dockerfile" ]; then
        echo "[skip] sec-scanner: missing docker/cybersecurity/Dockerfile" >&2
        continue
      fi
      # Idle security/network probe with a TTY. NET_RAW is the only capability
      # added back (for ping/raw sockets). Output is written to storage/sec-output.
      mkdir -p "$PWD/storage/sec-output"
      SEC_ARGS=(
        --tty
        --cap-drop ALL
        --cap-add NET_RAW
        --security-opt no-new-privileges
        -v "$PWD/storage/sec-output:/work/output"
      )
      # `--` separates run flags from the container command.
      recreate_container "sec-scanner" "sec-scanner" "docker/cybersecurity" \
        "${SEC_ARGS[@]}" -- sleep infinity
      ;;

    *)
      # Unrecognised target names are reported and skipped.
      echo "[warn] Unknown target '$target' — ignoring." >&2
      ;;
  esac
done

# Final cleanup of dangling layers left by the builds above.
docker image prune -f --filter "dangling=true" >/dev/null 2>&1 || true