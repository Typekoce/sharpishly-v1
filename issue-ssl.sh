#!/usr/bin/env bash
set -euo pipefail

DOMAIN="sharpishly.mooo.com"
EMAIL="${1:-}"

if ! command -v snap >/dev/null 2>&1; then
  echo "Error: snapd is not installed." >&2
  exit 1
fi

# Guard against mixing APT and snap Certbot installations
if dpkg -l 2>/dev/null | grep -qE '^ii[[:space:]]+(certbot|python3-certbot(-nginx|-apache)?)([[:space:]]|:|$)'; then
  echo "Removing APT certbot / plugin packages to avoid conflicts with snap Certbot..."
  sudo apt-get remove -y certbot python3-certbot-nginx python3-certbot-apache 2>/dev/null || true
fi

echo "Installing Certbot via snap..."
sudo snap install --classic certbot

if [[ ! -e /usr/bin/certbot ]]; then
  sudo ln -s /snap/bin/certbot /usr/bin/certbot
fi

echo "Testing Nginx configuration before Certbot run..."
sudo nginx -t

if [[ -n "$EMAIL" ]]; then
  sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
else
  # Prompts interactively for an email address for expiry notices
  sudo certbot --nginx -d "$DOMAIN" --redirect
fi

echo "Running Certbot dry-run renewal check..."
sudo certbot renew --dry-run
