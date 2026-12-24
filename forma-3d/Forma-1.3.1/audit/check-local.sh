#!/bin/sh
# Current directory = audit/. No fetches. Requires Python 3.11+, PyYAML, Node 20+.
set -eu
python -m unittest test_quality
node ../studio/lab/maths.test.js
node ../studio/lab/bench-state.test.js
python quality.py reference --inventory inventory.json --sha 5d94e3dbd46ea7b89db17f98e9be197aa556e847 --out local-result --check
python pcbcompare.py reports local-classified baseline
