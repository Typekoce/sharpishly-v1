#!/usr/bin/env bash
set -u

DOMAIN="sharpishly.mooo.com"
EXPECTED_IP="144.126.228.71"
AUTO_FIX=false

if [[ "${1:-}" == "--fix" ]]; then
  AUTO_FIX=true
fi

PASS_COUNT=0
WARN_COUNT=0
FAIL_COUNT=0

pass() {
  echo "[PASS] $1"
  PASS_COUNT=$((PASS_COUNT + 1))
}

warn() {
  echo "[WARN] $1"
  WARN_COUNT=$((WARN_COUNT + 1))
}

fail() {
  echo "[FAIL] $1"
  FAIL_COUNT=$((FAIL_COUNT + 1))
}

have_cmd() {
  command -v "$1" >/dev/null 2>&1
}

SUDO=""
HAS_PRIV_ACCESS=false

if [[ "$EUID" -eq 0 ]]; then
  SUDO=""
  HAS_PRIV_ACCESS=true
elif have_cmd sudo; then
  SUDO="sudo"
  if sudo -n true >/dev/null 2>&1; then
    HAS_PRIV_ACCESS=true
  fi
fi

can_run_priv() {
  if [[ "$EUID" -eq 0 ]]; then
    return 0
  fi
  if [[ -n "$SUDO" ]] && sudo -n true >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

echo "=========================================="
echo " Pre-SSL Readiness Check for $DOMAIN"
echo " Target Public IP: $EXPECTED_IP"
echo " Mode: $( [[ "$AUTO_FIX" == true ]] && echo "CHECK + FIX" || echo "CHECK ONLY" )"
echo "=========================================="

# 1. OS, Privileges & Time Sync
echo ""
echo "--- 1. OS, Privileges & Clock ---"
if [[ -r /etc/os-release ]]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "Detected OS: ${PRETTY_NAME:-Unknown}"
  if [[ "${VERSION_ID:-}" == "24.04" ]]; then
    pass "Running Ubuntu 24.04 LTS (${VERSION_CODENAME:-noble})"
  else
    warn "Expected Ubuntu 24.04 LTS, found ${VERSION_ID:-unknown}"
  fi
else
  warn "Cannot read /etc/os-release"
fi

if [[ "$EUID" -eq 0 ]]; then
  pass "Running as root"
elif [[ -n "$SUDO" ]] && [[ "$HAS_PRIV_ACCESS" == true ]]; then
  pass "User '${USER:-$(id -un)}' has passwordless sudo access"
elif [[ -n "$SUDO" ]]; then
  warn "User '${USER:-$(id -un)}' has sudo, but non-interactive sudo (-n) is unavailable"
else
  fail "Not running as root and sudo is not installed"
fi

if have_cmd timedatectl; then
  NTP_SYNC="$(timedatectl show -p NTPSynchronized --value 2>/dev/null || true)"
  if [[ "$NTP_SYNC" == "yes" ]]; then
    pass "System clock is NTP-synchronized"
  else
    warn "System clock is not reported as NTP-synchronized (NTPSynchronized=${NTP_SYNC:-unknown})"
  fi
else
  warn "timedatectl not found; cannot verify NTP clock synchronization"
fi

# 2. APT Updates & Reboot Status
echo ""
echo "--- 2. System Packages & Updates ---"
if have_cmd apt-get; then
  if [[ "$AUTO_FIX" == true ]]; then
    if can_run_priv; then
      echo "Refreshing APT package lists..."
      $SUDO apt-get update -qq && pass "APT package index updated" || fail "Failed to run apt-get update"
    else
      warn "Skipping apt-get update (--fix requires root or passwordless sudo)"
    fi
  else
    if [[ -n "$(find /var/lib/apt/lists -maxdepth 1 -mmin -1440 2>/dev/null)" ]]; then
      pass "APT package lists were updated within the last 24 hours"
    else
      warn "APT package lists are older than 24 hours (run 'apt update')"
    fi
  fi

  if have_cmd apt; then
    UPGRADABLE_COUNT="$(apt list --upgradable 2>/dev/null | grep -cv '^Listing\.\.\.' || true)"
    if [[ "$UPGRADABLE_COUNT" -eq 0 ]]; then
      pass "No pending APT package upgrades"
    else
      warn "$UPGRADABLE_COUNT upgradable APT package(s) available"
    fi
  fi
else
  fail "apt-get not found"
fi

if [[ -f /var/run/reboot-required ]]; then
  warn "System reboot is required (/var/run/reboot-required exists)"
  if [[ -f /var/run/reboot-required.pkgs ]]; then
    echo "  Reboot required by: $(tr '\n' ' ' < /var/run/reboot-required.pkgs)"
  fi
else
  pass "No pending kernel/system reboot required"
fi

# 3. Required CLI Utilities & Certbot / Snap
echo ""
echo "--- 3. Required Tools & Certbot ---"
REQUIRED_PKGS=(curl openssl ca-certificates)
MISSING_PKGS=()

for pkg in "${REQUIRED_PKGS[@]}"; do
  if dpkg -s "$pkg" >/dev/null 2>&1; then
    pass "Package installed: $pkg"
  else
    warn "Package missing: $pkg"
    MISSING_PKGS+=("$pkg")
  fi
done

if ! have_cmd dig; then
  warn "dig not found; installing dnsutils enables accurate public DNS, AAAA, and CAA checks"
  MISSING_PKGS+=("dnsutils")
else
  pass "dig utility available"
fi

if [[ "$AUTO_FIX" == true && "${#MISSING_PKGS[@]}" -gt 0 ]]; then
  if can_run_priv; then
    echo "Installing missing packages: ${MISSING_PKGS[*]}"
    $SUDO apt-get install -y "${MISSING_PKGS[@]}" && pass "Installed: ${MISSING_PKGS[*]}" || fail "Failed installing: ${MISSING_PKGS[*]}"
  else
    warn "Skipping package install (${MISSING_PKGS[*]}) — requires root or passwordless sudo"
  fi
fi

if have_cmd certbot; then
  pass "Certbot found: $(certbot --version 2>&1 | head -n1)"
else
  warn "Certbot is not installed yet (on Ubuntu 24.04 snapd, 'snap install --classic certbot' is standard)"
  if have_cmd snap; then
    pass "snapd is available for Certbot snap installation"
  else
    warn "snapd is not installed"
  fi
fi

if dpkg -l 2>/dev/null | grep -qE '^ii[[:space:]]+python3-certbot-(nginx|apache)([[:space:]]|:|$)'; then
  pass "APT Certbot web-server plugin detected"
fi

# 4. Web Server Check (Nginx / Apache)
echo ""
echo "--- 4. Web Server Status ---"
WEB_SERVER_FOUND=false

if have_cmd nginx; then
  WEB_SERVER_FOUND=true
  pass "Nginx binary installed ($(nginx -v 2>&1 | sed 's/.*\///'))"
  if systemctl is-active --quiet nginx; then
    pass "Nginx service is active/running"
  else
    warn "Nginx service is not currently running"
  fi
  if can_run_priv; then
    if $SUDO nginx -t >/dev/null 2>&1; then
      pass "Nginx configuration syntax test passed (nginx -t)"
    else
      fail "Nginx configuration test failed (run 'nginx -t')"
    fi
  else
    warn "Skipped 'nginx -t' (requires root or passwordless sudo to avoid interactive prompt)"
  fi
fi

if have_cmd apache2; then
  WEB_SERVER_FOUND=true
  pass "Apache2 binary installed"
  if systemctl is-active --quiet apache2; then
    pass "Apache2 service is active/running"
  else
    warn "Apache2 service is not currently running"
  fi
  if can_run_priv; then
    if $SUDO apache2ctl configtest >/dev/null 2>&1; then
      pass "Apache2 configuration syntax test passed"
    else
      fail "Apache2 configuration test failed (run 'apache2ctl configtest')"
    fi
  else
    warn "Skipped 'apache2ctl configtest' (requires root or passwordless sudo to avoid interactive prompt)"
  fi
fi

if [[ "$WEB_SERVER_FOUND" == false ]]; then
  warn "Neither Nginx nor Apache2 is installed yet"
fi

# 5. Network Interfaces, Public DNS (A, AAAA, CAA) & HTTP Reachability
echo ""
echo "--- 5. Network, Public DNS & HTTP Checks ($DOMAIN) ---"
if ip addr show | grep -qE "inet ${EXPECTED_IP//./\\.}/"; then
  pass "Expected IP $EXPECTED_IP is bound on a local interface"
else
  warn "Expected IP $EXPECTED_IP not found on local interfaces (normal on NAT/cloud instances where public IP is mapped externally)"
fi

RESOLVED_IPS=""
if have_cmd dig; then
  RESOLVED_IPS="$(
    {
      dig +short +time=3 +tries=1 A "$DOMAIN" @1.1.1.1 2>/dev/null || true
      dig +short +time=3 +tries=1 A "$DOMAIN" @8.8.8.8 2>/dev/null || true
    } | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | sort -u
  )"
fi

if [[ -n "$RESOLVED_IPS" ]]; then
  echo "Public DNS A record(s) for $DOMAIN: $(echo "$RESOLVED_IPS" | tr '\n' ' ')"
  if echo "$RESOLVED_IPS" | grep -qx "$EXPECTED_IP"; then
    if [[ "$(echo "$RESOLVED_IPS" | wc -l)" -eq 1 ]]; then
      pass "$DOMAIN resolves cleanly to $EXPECTED_IP via public resolvers"
    else
      warn "$DOMAIN resolves to multiple A records including $EXPECTED_IP"
    fi
  else
    fail "$DOMAIN resolves to ($(echo "$RESOLVED_IPS" | tr '\n' ' ')), expected $EXPECTED_IP"
  fi
else
  fail "Could not resolve an IPv4 A record for $DOMAIN via public resolvers (1.1.1.1 / 8.8.8.8)"
fi

if have_cmd dig; then
  AAAA_RECORDS="$(
    {
      dig +short +time=3 +tries=1 AAAA "$DOMAIN" @1.1.1.1 2>/dev/null || true
      dig +short +time=3 +tries=1 AAAA "$DOMAIN" @8.8.8.8 2>/dev/null || true
    } | grep -E '^[0-9a-fA-F:]+$' | sort -u
  )"
  if [[ -n "$AAAA_RECORDS" ]]; then
    warn "AAAA IPv6 record(s) found for $DOMAIN ($(echo "$AAAA_RECORDS" | tr '\n' ' ')) — verify server IPv6 reaches the internet or Let's Encrypt HTTP-01 over IPv6 may fail"
  else
    pass "No unexpected AAAA IPv6 record found for $DOMAIN"
  fi

  CAA_RECORDS="$(dig +short +time=3 +tries=1 CAA "$DOMAIN" @1.1.1.1 2>/dev/null || true)"
  if [[ -n "$CAA_RECORDS" ]]; then
    echo "CAA record(s) for $DOMAIN:"
    echo "$CAA_RECORDS" | sed 's/^/  /'
    if echo "$CAA_RECORDS" | grep -qi 'letsencrypt\.org'; then
      pass "CAA record permits letsencrypt.org"
    else
      fail "CAA record exists for $DOMAIN and does not explicitly allow letsencrypt.org"
    fi
  else
    pass "No restrictive CAA record found for $DOMAIN"
  fi
fi

# Check external HTTP reachability & redirect target on port 80
if have_cmd curl; then
  HTTP_HEADERS="$(curl -sI --max-time 8 "http://$DOMAIN" 2>/dev/null || true)"
  if [[ -n "$HTTP_HEADERS" ]]; then
    HTTP_STATUS="$(printf '%s\n' "$HTTP_HEADERS" | head -n1 | tr -d '\r')"
    pass "HTTP endpoint reachable on port 80 ($HTTP_STATUS)"
    LOCATION_HEADER="$(printf '%s\n' "$HTTP_HEADERS" | grep -i '^Location:' | head -n1 | sed 's/^Location:[[:space:]]*//i' | tr -d '\r')"
    if [[ -n "$LOCATION_HEADER" ]]; then
      echo "  Redirect Location: $LOCATION_HEADER"
      if printf '%s\n' "$LOCATION_HEADER" | grep -qE "^https?://${DOMAIN}(/|:|$)"; then
        pass "Port 80 redirects to same host ($DOMAIN)"
      else
        warn "Port 80 redirects to a different target ($LOCATION_HEADER) — check HTTP-01 challenge path handling"
      fi
    fi
  else
    warn "Could not reach http://$DOMAIN externally (check cloud firewall/security group and listener on port 80)"
  fi
fi

# 6. Firewall & Ports 80 / 443
echo ""
echo "--- 6. Firewall & Ports (80 / 443) ---"
if have_cmd ufw; then
  if can_run_priv; then
    UFW_STATUS="$($SUDO ufw status 2>/dev/null || true)"
    if echo "$UFW_STATUS" | grep -q "^Status: active"; then
      pass "UFW firewall is active"

      if echo "$UFW_STATUS" | grep -qE '(^|[[:space:]])80(/tcp)?([[:space:]]|$)' || \
         echo "$UFW_STATUS" | grep -qE '(^|[[:space:]])(Nginx Full|Nginx HTTP|Apache Full)([[:space:]]|$)'; then
        pass "UFW allows HTTP (port 80)"
      else
        warn "UFW active, but explicit port 80 / HTTP profile rule not found"
        if [[ "$AUTO_FIX" == true ]]; then
          $SUDO ufw allow 80/tcp && pass "Added UFW rule for 80/tcp" || fail "Failed adding UFW rule for 80/tcp"
        fi
      fi

      if echo "$UFW_STATUS" | grep -qE '(^|[[:space:]])443(/tcp)?([[:space:]]|$)' || \
         echo "$UFW_STATUS" | grep -qE '(^|[[:space:]])(Nginx Full|Nginx HTTPS|Apache Full)([[:space:]]|$)'; then
        pass "UFW allows HTTPS (port 443)"
      else
        warn "UFW active, but explicit port 443 / HTTPS profile rule not found"
        if [[ "$AUTO_FIX" == true ]]; then
          $SUDO ufw allow 443/tcp && pass "Added UFW rule for 443/tcp" || fail "Failed adding UFW rule for 443/tcp"
        fi
      fi
    else
      warn "UFW is installed but inactive (not enabled by --fix to avoid SSH lockout)"
    fi
  else
    warn "Skipped UFW status check (requires root or passwordless sudo to avoid interactive prompt)"
  fi
else
  warn "UFW not installed; verify host/cloud firewall allows TCP 80 and 443"
fi

if have_cmd ss; then
  if ss -tlnp 2>/dev/null | grep -qE ':80([[:space:]]|$)'; then
    pass "A process is listening on TCP port 80"
  else
    warn "No process currently listening on TCP port 80 (needed for HTTP-01 challenge)"
  fi
  if ss -tlnp 2>/dev/null | grep -qE ':443([[:space:]]|$)'; then
    pass "A process is listening on TCP port 443"
  else
    warn "No process currently listening on TCP port 443 yet"
  fi
fi

# Summary
echo ""
echo "=========================================="
echo " Summary: $PASS_COUNT PASS | $WARN_COUNT WARN | $FAIL_COUNT FAIL"
echo "=========================================="

if [[ "$FAIL_COUNT" -gt 0 ]]; then
  exit 1
fi
exit 0
