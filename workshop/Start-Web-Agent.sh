#!/bin/sh
set -eu
dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
agent=${1:?Specify the Web Agent directory}
exec "${MANGO_AGENT_PYTHON:-$agent/.venv/bin/python}" -I -B "$dir/app/platform36.py" agent "$agent"
