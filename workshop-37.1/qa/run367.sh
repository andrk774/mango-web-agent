set -eu
cd "$(dirname "$0")/.."
: "${ZXING:?Specify local ZXing core 3.5.3 jar}"
D=$(mktemp -d)
trap 'rm -f "$D/Decode367.class" "$D/app/mango/bridge/"*.class; rmdir "$D/app/mango/bridge" "$D/app/mango" "$D/app" "$D"' EXIT
javac -proc:none -d "$D" -cp "$ZXING" qa/{Decode367,BridgeTransport}.java Source/mobile-bridge/app/src/main/java/app/mango/bridge/WorkshopWire.java
CLASSPATH="$D:$ZXING" python -B qa/flow367.py "$@"
