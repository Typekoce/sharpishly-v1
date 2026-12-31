#!/usr/bin/env bash
# ==============================================================================
# bake_permissions.sh — Grant the PHP worker user write access to the existing
# files and target directories required by BakeModel::bake().
#
# Note: Only run this in development environments where BAKE_ENABLED is active;
# keep BAKE_ENABLED disabled in production.
#
# Usage:
#   ./bake_permissions.sh               # Uses default WEB_USER=www-data
#   WEB_USER=php-fpm ./bake_permissions.sh
# ==============================================================================

set -euo pipefail

# Run from the repository root (directory containing this script).
cd "$(dirname "$0")"

WEB_USER="${WEB_USER:-www-data}"

# Four existing wiring files edited in place by BakeModel::insert().
WIRING_FILES=(
  "build.sh"
  "build/javascript/core/app_routes.js"
  "build/javascript/controllers/modules_controller.js"
  "app/php/src/Models/ScaffoldModel.php"
)

# Target directories where BakeModel::bake() writes new generated module files.
TARGET_DIRS=(
  "app/php/src/Controllers"
  "app/php/src/Models"
  "build/javascript/controllers"
  "public/views/pages"
  "build/css"
)

if ! id "$WEB_USER" >/dev/null 2>&1; then
  echo "[error] User '$WEB_USER' does not exist. Override with WEB_USER=<user> ./bake_permissions.sh" >&2
  exit 1
fi

echo "Aligning group ownership to '$WEB_USER'..."

# Grant group write (g+w) on existing wiring files without altering execute bits
# (keeps build.sh executable).
for f in "${WIRING_FILES[@]}"; do
  if [ ! -e "$f" ]; then
    echo "[warn] Missing file: $f" >&2
    continue
  fi
  sudo chgrp "$WEB_USER" "$f"
  sudo chmod g+w "$f"
done

# Grant group write + setgid (2775) on target directories so newly created
# module files inherit the web group and remain writable.
for d in "${TARGET_DIRS[@]}"; do
  if [ ! -d "$d" ]; then
    echo "[warn] Missing directory: $d" >&2
    continue
  fi
  sudo chgrp "$WEB_USER" "$d"
  sudo chmod 2775 "$d"
done

echo ""
echo "Verifying write access as '$WEB_USER':"
FAILED=0
for path in "${WIRING_FILES[@]}" "${TARGET_DIRS[@]}"; do
  if [ ! -e "$path" ]; then
    echo "MISS $path"
    FAILED=1
  elif sudo -u "$WEB_USER" test -w "$path"; then
    echo "OK   $path"
  else
    echo "FAIL $path"
    FAILED=1
  fi
done

if [ "$FAILED" -ne 0 ]; then
  echo "" >&2
  echo "[error] One or more paths are still not writable by '$WEB_USER'." >&2
  echo "Check execute (+x) permissions on parent directories or container user mappings." >&2
  exit 1
fi
