#!/bin/sh
set -eu
dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "${MANGO35_PYTHON:-python3}" -I -B "$dir/app/server.py" --workspace --device-only --project "${1:-$dir/demo}"
