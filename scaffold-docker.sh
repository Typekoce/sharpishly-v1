#!/usr/bin/env bash
# ==============================================================================
# scaffold-docker.sh — Scaffold the docker/ target directories and starter files
# referenced by docker.sh.
#
# Usage:
#   ./scaffold-docker.sh            # Create missing directories/files only
#   ./scaffold-docker.sh --force    # Overwrite existing starter files
# ==============================================================================

set -euo pipefail

cd "$(dirname "$0")"

FORCE=0
if [ "${1:-}" = "--force" ]; then
  FORCE=1
fi

# Helper: write_file <path> <mode>
# Writes stdin to <path> if missing, or if --force was passed.
write_file() {
  local path="$1"
  local mode="$2"
  local dir
  dir="$(dirname "$path")"

  mkdir -p "$dir"

  if [ -e "$path" ] && [ "$FORCE" -eq 0 ]; then
    echo "[skip] $path (already exists)"
    return 0
  fi

  cat > "$path"
  chmod "$mode" "$path"
  echo "[write] $path"
}

# 1. ts-builder (docker/ts-builder) — matches existing slim setup
write_file "docker/ts-builder/Dockerfile" 0644 <<'EOF'
FROM node:26-slim

WORKDIR /work
CMD ["sleep", "infinity"]
EOF

write_file "docker/ts-builder/.dockerignore" 0644 <<'EOF'
node_modules
dist
.git
.env
EOF

# 2. nodejs (docker/nodejs) — minimal Node.js runtime
write_file "docker/nodejs/Dockerfile" 0644 <<'EOF'
FROM node:22-alpine

WORKDIR /app
EXPOSE 3000
CMD ["node", "index.js"]
EOF

write_file "docker/nodejs/.dockerignore" 0644 <<'EOF'
node_modules
npm-debug.log
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
README.md
EOF

# 3. nodejs-22 / node-app (docker/nodejs-22) — hardened multi-stage Node 22
write_file "docker/nodejs-22/Dockerfile" 0644 <<'EOF'
FROM node:22-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
EOF

write_file "docker/nodejs-22/.dockerignore" 0644 <<'EOF'
node_modules
npm-debug.log
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
coverage
dist
EOF

# 4. mysql-db (docker/mysql)
write_file "docker/mysql/Dockerfile" 0644 <<'EOF'
FROM mysql:8.0

COPY --chown=mysql:mysql custom.cnf /etc/mysql/conf.d/custom.cnf
COPY --chown=mysql:mysql init.sql /docker-entrypoint-initdb.d/

USER mysql
EXPOSE 3306

HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD mysqladmin ping -h 127.0.0.1 --silent || exit 1
EOF

write_file "docker/mysql/custom.cnf" 0644 <<'EOF'
[mysqld]
character-set-server = utf8mb4
collation-server = utf8mb4_unicode_ci
EOF

write_file "docker/mysql/init.sql" 0644 <<'EOF'
-- Initial schema/seed statements run once on an empty data directory.
SELECT 1;
EOF

write_file "docker/mysql/.dockerignore" 0644 <<'EOF'
*.sql~
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
data/
backups/
EOF

# 5. php-fpm (docker/php)
write_file "docker/php/Dockerfile" 0644 <<'EOF'
FROM php:8.4-fpm-alpine

ENV PHP_OPCACHE_VALIDATE_TIMESTAMPS=0

WORKDIR /var/www/html

COPY --chown=www-data:www-data . .

USER www-data
EXPOSE 9000

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 \
  CMD SCRIPT_NAME=/ping SCRIPT_FILENAME=/ping REQUEST_METHOD=GET cgi-fcgi -bind -connect 127.0.0.1:9000 || exit 1

CMD ["php-fpm"]
EOF

write_file "docker/php/.dockerignore" 0644 <<'EOF'
vendor
node_modules
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
tests
storage/logs/*
EOF

# 6. python-app (docker/python)
write_file "docker/python/Dockerfile" 0644 <<'EOF'
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN useradd --create-home --shell /bin/false appuser

COPY --chown=appuser:appuser requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=appuser:appuser . .

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" || exit 1

CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
EOF

write_file "docker/python/requirements.txt" 0644 <<'EOF'
# Add runtime dependencies here (e.g. fastapi, uvicorn).
EOF

write_file "docker/python/.dockerignore" 0644 <<'EOF'
__pycache__/
*.py[cod]
*$py.class
.venv/
venv/
.pytest_cache/
.mypy_cache/
.ruff_cache/
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
coverage
dist/
build/
EOF

# 7. java-app (docker/java)
write_file "docker/java/Dockerfile" 0644 <<'EOF'
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --chown=appuser:appgroup target/app.jar app.jar

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health || exit 1

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
EOF

write_file "docker/java/.dockerignore" 0644 <<'EOF'
target/
build/
.gradle/
*.class
*.log
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
EOF

# 8. cpp-app (docker/cpp)
write_file "docker/cpp/Dockerfile" 0644 <<'EOF'
FROM alpine:3.21 AS build

RUN apk add --no-cache g++

WORKDIR /src
COPY main.cpp .
RUN g++ -O2 -Wall -Wextra -std=c++20 -o /out/server main.cpp

FROM alpine:3.21

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --chown=appuser:appgroup --from=build /out/server ./server

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD pgrep -x server >/dev/null || exit 1

ENTRYPOINT ["./server"]
EOF

write_file "docker/cpp/main.cpp" 0644 <<'EOF'
#include <chrono>
#include <csignal>
#include <iostream>
#include <thread>

namespace {
volatile sig_atomic_t running = 1;
void handle_signal(int) { running = 0; }
}

int main() {
    std::signal(SIGTERM, handle_signal);
    std::signal(SIGINT, handle_signal);
    std::cout << "cpp-app started\n";
    while (running) {
        std::this_thread::sleep_for(std::chrono::seconds(5));
    }
    std::cout << "cpp-app stopping\n";
    return 0;
}
EOF

write_file "docker/cpp/.dockerignore" 0644 <<'EOF'
build/
out/
CMakeCache.txt
CMakeFiles/
*.o
*.a
*.so
*.d
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
EOF

# 9. ollama-srv (docker/ollama)
write_file "docker/ollama/Dockerfile" 0644 <<'EOF'
FROM ollama/ollama:latest

ENV OLLAMA_HOST=0.0.0.0:11434 \
    OLLAMA_KEEP_ALIVE=5m

EXPOSE 11434

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD ollama list >/dev/null 2>&1 || exit 1

ENTRYPOINT ["ollama"]
CMD ["serve"]
EOF

write_file "docker/ollama/.dockerignore" 0644 <<'EOF'
models/
blobs/
manifests/
*.gguf
*.bin
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
EOF

# 10. server-monitor (docker/monitor)
write_file "docker/monitor/Dockerfile" 0644 <<'EOF'
FROM alpine:3.21

ENV CHECK_INTERVAL=30

RUN apk add --no-cache --virtual .runtime-deps procps curl \
    && addgroup -S monitor && adduser -S monitor -G monitor

WORKDIR /app
COPY --chown=monitor:monitor monitor.sh .
RUN chmod 0555 monitor.sh

USER monitor

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD pgrep -f monitor.sh >/dev/null || exit 1

ENTRYPOINT ["/bin/sh", "./monitor.sh"]
EOF

write_file "docker/monitor/monitor.sh" 0755 <<'EOF'
#!/bin/sh
set -u

INTERVAL="${CHECK_INTERVAL:-30}"
TARGET_URL="${TARGET_URL:-http://127.0.0.1:8080/health}"
PROC_DIR="${PROC_DIR:-/host/proc}"
[ -d "$PROC_DIR" ] || PROC_DIR="/proc"

while true; do
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  load=$(awk '{print $1, $2, $3}' "$PROC_DIR/loadavg" 2>/dev/null || echo "n/a")
  mem_pct=$(awk '/MemTotal:/{t=$2} /MemAvailable:/{a=$2} END{if(t>0) printf "%.1f", (t-a)/t*100; else print "0"}' "$PROC_DIR/meminfo" 2>/dev/null || echo "0")
  code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 5 "$TARGET_URL" 2>/dev/null || echo "000")

  echo "$ts load=[$load] mem=${mem_pct}% target=$TARGET_URL http=$code"
  sleep "$INTERVAL"
done
EOF

write_file "docker/monitor/.dockerignore" 0644 <<'EOF'
logs/
*.log
.git
.gitignore
.env
.env.*
Dockerfile
.dockerignore
docker-compose*.yml
README.md
EOF

# 11. sec-scanner (docker/cybersecurity)
write_file "docker/cybersecurity/Dockerfile" 0644 <<'EOF'
FROM alpine:3.21

RUN apk add --no-cache nmap curl openssl

WORKDIR /app
CMD ["sh"]
EOF

write_file "docker/cybersecurity/.dockerignore" 0644 <<'EOF'
*.log
*.pcap
*.xml
.git
.env
EOF

echo "Scaffold complete."
