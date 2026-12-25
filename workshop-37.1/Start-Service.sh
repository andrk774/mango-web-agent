#!/bin/sh
cd "$(dirname "$0")" || exit 1
exec python3 -I -B app/server.py --usb-service --device-only --project demo
