#!/usr/bin/env bash

# ============================================================
# Sharpishly Mobile Audio Transfer
# Ubuntu 22.04
#
# Source:
#   /home/maxie/sharpishly-audio/output/
#
# Destination:
#   Android phone -> Music/Sharpishly/
#
# Supports:
#   Android MTP (USB)
#   iPhone support packages (USB access requires pairing)
# ============================================================

set -Eeuo pipefail

SOURCE="$HOME/sharpishly-audio/output"
MOUNT_POINT="$HOME/mnt/sharpishly-phone"
DESTINATION="Music/Sharpishly"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log() {
    echo -e "${GREEN}[SHARPISHLY]${NC} $*"
}

warn() {
    echo -e "${YELLOW}[WARNING]${NC} $*"
}

error() {
    echo -e "${RED}[ERROR]${NC} $*" >&2
}

cleanup() {
    if mountpoint -q "$MOUNT_POINT"; then
        log "Unmounting mobile device..."
        fusermount3 -u "$MOUNT_POINT" 2>/dev/null ||
            fusermount -u "$MOUNT_POINT" 2>/dev/null ||
            true
    fi
}

trap cleanup EXIT INT TERM

# ------------------------------------------------------------
# 1. Check operating system
# ------------------------------------------------------------

if [[ ! -f /etc/os-release ]]; then
    error "Cannot identify operating system."
    exit 1
fi

source /etc/os-release

log "Operating system: $PRETTY_NAME"

if [[ "$ID" != "ubuntu" ]]; then
    warn "This script was designed for Ubuntu."
fi

# ------------------------------------------------------------
# 2. Check source directory
# ------------------------------------------------------------

if [[ ! -d "$SOURCE" ]]; then
    error "Audio output directory not found: $SOURCE"
    exit 1
fi

shopt -s nullglob

AUDIO_FILES=("$SOURCE"/*.wav)

if [[ ${#AUDIO_FILES[@]} -eq 0 ]]; then
    error "No WAV files found in $SOURCE"
    exit 1
fi

log "Found ${#AUDIO_FILES[@]} WAV file(s)."

# ------------------------------------------------------------
# 3. Install required packages
# ------------------------------------------------------------

PACKAGES=(
    usbutils
    mtp-tools
    jmtpfs
    gvfs
    gvfs-backends
    gvfs-fuse
    libimobiledevice-utils
    ifuse
    usbmuxd
    rsync
)

log "Checking required packages..."

if ! command -v jmtpfs >/dev/null 2>&1 ||
   ! command -v mtp-detect >/dev/null 2>&1; then

    log "Installing USB and mobile device packages..."

    sudo apt-get update
    sudo apt-get install -y "${PACKAGES[@]}"

else
    log "Core Android MTP packages are already installed."
fi

# ------------------------------------------------------------
# 4. Check USB devices
# ------------------------------------------------------------

log "Scanning USB devices..."

lsusb

echo

if ! command -v jmtpfs >/dev/null 2>&1; then
    error "jmtpfs is not installed."
    exit 1
fi

# ------------------------------------------------------------
# 5. Check Android MTP availability
# ------------------------------------------------------------

log "Checking for MTP devices..."

if ! mtp-detect 2>&1 | grep -qiE 'Found [0-9]+ device|Android|MTP'; then
    warn "No obvious MTP device detected."
    warn "Check that your phone is unlocked and set to File Transfer."

    echo
    read -r -p "Attempt to mount anyway? (y/N): " ANSWER

    if [[ ! "$ANSWER" =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# ------------------------------------------------------------
# 6. Prepare mount point
# ------------------------------------------------------------

mkdir -p "$MOUNT_POINT"

if mountpoint -q "$MOUNT_POINT"; then
    error "Mount point is already in use: $MOUNT_POINT"
    error "Unmount it before running this script again."
    exit 1
fi

# ------------------------------------------------------------
# 7. Mount Android phone
# ------------------------------------------------------------

echo
log "Attempting to mount Android phone..."
warn "Connect only ONE Android phone at a time."

read -r -p "Press ENTER when your phone is unlocked and in File Transfer mode..."

if ! jmtpfs "$MOUNT_POINT"; then
    error "Unable to mount phone."
    warn "Check the USB cable, unlock the phone and select File Transfer (MTP)."
    exit 1
fi

sleep 3

if ! mountpoint -q "$MOUNT_POINT"; then
    error "Phone did not mount successfully."
    exit 1
fi

log "Phone mounted successfully."

# ------------------------------------------------------------
# 8. Locate phone storage
# ------------------------------------------------------------

PHONE_STORAGE="$MOUNT_POINT"

for DIRECTORY in "$MOUNT_POINT"/*; do
    if [[ -d "$DIRECTORY" ]]; then
        case "$(basename "$DIRECTORY")" in
            *Internal*|*internal*|*Phone*|*phone*)
                PHONE_STORAGE="$DIRECTORY"
                break
                ;;
        esac
    fi
done

log "Phone storage: $PHONE_STORAGE"

# ------------------------------------------------------------
# 9. Create destination directory
# ------------------------------------------------------------

DEST="$PHONE_STORAGE/$DESTINATION"

if ! mkdir -p "$DEST"; then
    error "Cannot create destination directory on phone."
    exit 1
fi

log "Destination: $DEST"

# ------------------------------------------------------------
# 10. Transfer WAV and associated source documents
# ------------------------------------------------------------

COPIED=0
SKIPPED=0

for WAV in "${AUDIO_FILES[@]}"; do

    FILENAME=$(basename "$WAV")
    BASENAME="${FILENAME%.wav}"

    if [[ ! -s "$WAV" ]]; then
        warn "Skipping empty audio file: $FILENAME"
        ((SKIPPED+=1))
        continue
    fi

    log "Copying audio: $FILENAME"

    if rsync -h --progress "$WAV" "$DEST/"; then
        ((COPIED+=1))
    else
        error "Failed to copy $FILENAME"
        continue
    fi

    # Copy associated PDF and HTML files when available.
    for EXT in pdf html; do

        DOCUMENT="$SOURCE/$BASENAME.$EXT"

        if [[ -s "$DOCUMENT" ]]; then
            log "Copying associated document: $(basename "$DOCUMENT")"

            if rsync -h "$DOCUMENT" "$DEST/"; then
                ((COPIED+=1))
            else
                warn "Could not copy $(basename "$DOCUMENT")"
            fi
        fi

    done

done

# ------------------------------------------------------------
# 11. Final report
# ------------------------------------------------------------

echo
echo "============================================================"
log "TRANSFER COMPLETE"
echo "============================================================"

echo "Files transferred: $COPIED"
echo "Files skipped:     $SKIPPED"
echo "Phone destination: $DEST"

echo
log "Your audio files should now be available in:"
echo "Music/Sharpishly/"

echo
warn "Do not disconnect the phone until it has been unmounted."

read -r -p "Press ENTER to safely disconnect the phone..."

cleanup

log "Phone safely unmounted."