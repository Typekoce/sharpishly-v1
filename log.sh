#!/usr/bin/env bash
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

tail -F \
  /var/log/nginx/sharpishly2_error.log \
  /var/log/nginx/sharpishly2_access.log \
  # /var/log/nginx/sharpishly_error.log \
  # /var/log/nginx/error.log \
  # /var/log/php8.4-fpm.log \
  # /var/log/php8.3-fpm.log \
  # "$SCRIPT_DIR/storage/logs/mcp_error.log" \
  # "$SCRIPT_DIR/app/php/src/cmd/storage/logs/app.log" \
  # "$SCRIPT_DIR"/storage/email/logs/*.*