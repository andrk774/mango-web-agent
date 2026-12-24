#!/bin/sh
# Execute in audit/ on a trusted checkout of the specified Quiver revision.
set -eu
python -m unittest test_quality
node ../studio/lab/maths.test.js
python quality.py "$1" --sha "$2" --out "$3" --check
