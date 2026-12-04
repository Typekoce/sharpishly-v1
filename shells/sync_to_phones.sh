#!/usr/bin/env bash

# ============================================================
# SHARPISHLY MULTI-PHONE AUDIO SYNCHRONISATION
# Ubuntu 22.04
#
# Source:      ~/sharpishly-audio/output
# Destination: Music/Sharpishly
#
# Supports Android MTP devices.
# Detects Apple devices but does not mount iPhones through MTP.
# Skips unresponsive devices and continues.
#
# No automatic factory resets, rooting or bootloader unlocking.
# ============================================================

set -uo pipefail
ulimit -c 0

SOURCE="$HOME/sharpishly-audio/output"
MOUNT_ROOT="$HOME/mnt/sharpishly-phones"
LOG_DIR="$HOME/sharpishly-audio/logs"
LOG_FILE="$LOG_DIR/phone_sync.log"
DESTINATION="Music/Sharpishly"

mkdir -p "$MOUNT_ROOT" "$LOG_DIR"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log() {
    echo -e "${GREEN}[SHARPISHLY]${NC} $*"
    echo "[$(date '+%F %T')] $*" >> "$LOG_FILE"
}

warn() {
    echo -e "${YELLOW}[SKIP]${NC} $*"
    echo "[$(date '+%F %T')] SKIP: $*" >> "$LOG_FILE"
}

error() {
    echo -e "${RED}[ERROR]${NC} $*"
    echo "[$(date '+%F %T')] ERROR: $*" >> "$LOG_FILE"
}

cleanup_mount() {
    local mount_dir="$1"

    if mountpoint -q "$mount_dir"; then
        fusermount -u "$mount_dir" 2>/dev/null ||
        fusermount3 -u "$mount_dir" 2>/dev/null ||
        true
    fi
}

# ------------------------------------------------------------
# 1. Check source files
# ------------------------------------------------------------

if [[ ! -d "$SOURCE" ]]; then
    error "Audio directory not found: $SOURCE"
    exit 1
fi

shopt -s nullglob

WAV_FILES=("$SOURCE"/*.wav)

if [[ ${#WAV_FILES[@]} -eq 0 ]]; then
    error "No WAV files found."
    exit 1
fi

log "Found ${#WAV_FILES[@]} WAV files."

# ------------------------------------------------------------
# 2. Install dependencies
# ------------------------------------------------------------

PACKAGES=(
    usbutils
    mtp-tools
    jmtpfs
    gvfs
    gvfs-backends
    gvfs-fuse
    rsync
    adb
    fastboot
    libimobiledevice-utils
    ifuse
    usbmuxd
)

log "Updating Ubuntu package lists..."

if ! sudo apt-get -o Acquire::ForceIPv4=true update; then
    error "Package update failed."
    exit 1
fi

log "Installing device support packages..."

if ! sudo apt-get install -y "${PACKAGES[@]}"; then
    error "Package installation failed."
    exit 1
fi

# ------------------------------------------------------------
# 3. Detect USB devices
# ------------------------------------------------------------

log "Scanning USB devices..."

lsusb | tee -a "$LOG_FILE"

echo

# Common Android USB vendor IDs.
# Sony  = 0fce
# LG    = 1004
# Google= 18d1
# Samsung=04e8
# HTC   = 0bb4
# Motorola=22b8
# OnePlus=2a70
# Xiaomi=2717

ANDROID_VENDORS=(
    0fce
    1004
    18d1
    04e8
    0bb4
    22b8
    2a70
    2717
    2d95
    12d1
    19d2
    2a45
    05c6
    17ef
    0e8d
)

is_android_vendor() {
    local vendor="$1"

    for known in "${ANDROID_VENDORS[@]}"; do
        [[ "$vendor" == "$known" ]] && return 0
    done

    return 1
}

# ------------------------------------------------------------
# 4. Process each Android device independently
# ------------------------------------------------------------

SUCCESS=0
FAILED=0
SKIPPED=0
DEVICE_NUMBER=0

while read -r BUS DEVICE VENDOR PRODUCT; do

    DEVICE_NUMBER=$((DEVICE_NUMBER + 1))

    BUS="${BUS#Bus}"
    DEVICE="${DEVICE#Device}"

    BUS="${BUS// /}"
    DEVICE="${DEVICE// /}"

    VENDOR="${VENDOR,,}"

    if [[ "$VENDOR" == "05ac" ]]; then
        warn "Apple device detected. iPhone requires separate handling."
        SKIPPED=$((SKIPPED + 1))
        continue
    fi

    if ! is_android_vendor "$VENDOR"; then
        continue
    fi

    log "--------------------------------------------------"
    log "Android USB device detected:"
    log "Vendor: $VENDOR"
    log "Product: $PRODUCT"
    log "USB: $BUS,$DEVICE"

    # --------------------------------------------------------
    # Give each device its own mount directory.
    # --------------------------------------------------------

    MOUNT="$MOUNT_ROOT/device_${BUS}_${DEVICE}"

    mkdir -p "$MOUNT"

    if mountpoint -q "$MOUNT"; then
        warn "Device mount already exists: $MOUNT"
        SKIPPED=$((SKIPPED + 1))
        continue
    fi

    # --------------------------------------------------------
    # Attempt MTP mount.
    # --------------------------------------------------------

    log "Attempting MTP connection..."

    DEVICE_LOG="$LOG_DIR/mtp_${BUS}_${DEVICE}.log"

    jmtpfs "-device=${BUS},${DEVICE}" "$MOUNT" \
        > "$DEVICE_LOG" 2>&1 &

    JMTP_PID=$!

    MOUNTED=0

    # Allow up to 15 seconds for the mount.
    for SECOND in {1..15}; do

        sleep 1

        if mountpoint -q "$MOUNT"; then
            MOUNTED=1
            break
        fi

        if ! kill -0 "$JMTP_PID" 2>/dev/null; then
            break
        fi

    done

    # --------------------------------------------------------
    # Failed device: clean up and continue.
    # --------------------------------------------------------

    if [[ "$MOUNTED" -ne 1 ]]; then

        wait "$JMTP_PID" 2>/dev/null || true

        warn "Device $BUS:$DEVICE did not respond to MTP."

        cat "$DEVICE_LOG" >> "$LOG_FILE"

        cleanup_mount "$MOUNT"

        FAILED=$((FAILED + 1))
        continue
    fi

    log "MTP connection successful."

    # --------------------------------------------------------
    # Locate phone storage.
    # --------------------------------------------------------

    PHONE_STORAGE="$MOUNT"

    FIRST_DIRECTORY=""

    for DIRECTORY in "$MOUNT"/*; do
        if [[ -d "$DIRECTORY" ]]; then
            FIRST_DIRECTORY="$DIRECTORY"
            break
        fi
    done

    if [[ -n "$FIRST_DIRECTORY" ]]; then
        PHONE_STORAGE="$FIRST_DIRECTORY"
    fi

    # --------------------------------------------------------
    # Create destination.
    # --------------------------------------------------------

    DEST="$PHONE_STORAGE/$DESTINATION"

    if ! mkdir -p "$DEST"; then

        warn "Cannot create destination on this phone."

        cleanup_mount "$MOUNT"

        FAILED=$((FAILED + 1))
        continue
    fi

    # --------------------------------------------------------
    # Transfer audio and matching documents.
    # --------------------------------------------------------

    DEVICE_COPIED=0

    for WAV in "${WAV_FILES[@]}"; do

        FILENAME=$(basename "$WAV")
        BASENAME="${FILENAME%.wav}"

        if [[ ! -s "$WAV" ]]; then
            continue
        fi

        log "Copying $FILENAME"

        if rsync -h --progress "$WAV" "$DEST/" \
            >> "$LOG_FILE" 2>&1; then

            DEVICE_COPIED=$((DEVICE_COPIED + 1))

        else
            warn "Failed to copy $FILENAME"
            continue
        fi

        for EXT in pdf html; do

            DOCUMENT="$SOURCE/$BASENAME.$EXT"

            if [[ -s "$DOCUMENT" ]]; then

                if rsync -h "$DOCUMENT" "$DEST/" \
                    >> "$LOG_FILE" 2>&1; then

                    DEVICE_COPIED=$((DEVICE_COPIED + 1))

                else
                    warn "Failed to copy $(basename "$DOCUMENT")"
                fi

            fi

        done

    done

    log "Transferred $DEVICE_COPIED files to device $BUS:$DEVICE."

    # --------------------------------------------------------
    # Unmount before next phone.
    # --------------------------------------------------------

    cleanup_mount "$MOUNT"

    SUCCESS=$((SUCCESS + 1))

    log "Device $BUS:$DEVICE completed."

done < <(
    lsusb | awk '
    {
        bus = $2
        sub(":", "", bus)

        device = $4
        sub(":", "", device)

        split($6, ids, ":")

        print bus, device, ids[1], ids[2]
    }'
)

# ------------------------------------------------------------
# 5. Final report
# ------------------------------------------------------------

echo
echo "=================================================="
echo "SHARPISHLY PHONE SYNCHRONISATION"
echo "=================================================="

echo "Successful devices: $SUCCESS"
echo "Failed devices:     $FAILED"
echo "Skipped devices:    $SKIPPED"

echo
echo "Source:"
echo "$SOURCE"

echo
echo "Destination:"
echo "$DESTINATION"

echo
echo "Log:"
echo "$LOG_FILE"

echo "=================================================="

log "All detected devices processed."

echo
echo "Reconnect any skipped devices after correcting their USB mode."