#!/bin/sh
set -eu
dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "${MANGO35_PYTHON:-python3}" -I -B "$dir/app/server.py" --port 38611 --project "${1:-$dir/demo}"
