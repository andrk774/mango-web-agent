#!/bin/sh
# Unsigned, reproducible source build. Host signing material is deliberately separate.
set -eu
src=$(cd "$(dirname "$0")" && pwd)
shared=${MANGO_SHARED:-"$src/../../app"}
if [ -z "${MANGO_SHARED:-}" ] && [ -d "$src/../app" ]; then shared="$src/../app"; fi
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
tools=${ANDROID_BUILD_TOOLS:-"$sdk/build-tools/35.0.0"}
api=${ANDROID_JAR:-"$sdk/platforms/android-35/android.jar"}
zx=${ZXING_JAR:?Point ZXING_JAR to ZXing core 3.5.3}
out=${1:-"$PWD/mango-mail-2.3-unsigned.apk"}
work=$(mktemp -d "${TMPDIR:-/tmp}/mangomail.XXXXXX")
mkdir "$work/classes" "$work/dex"
cp -R "$src/assets" "$work/assets"
for base in suite373 market373 player373 care373; do
 for type in js css; do
  name="$base.$type"
  if [ -s "$shared/$name" ]; then cp "$shared/$name" "$work/assets/"; elif [ ! -s "$work/assets/$name" ]; then echo "Missing shared asset: $name" >&2; exit 1; fi
 done
done
for name in motion374.html motion374.css motion374.js motion-core374.js motion-art374.js motion-export374.js \
  video382.js video382.css video-core382.js video-render382.js video-zip382.js \
  center383.css center383.js voice383.js video-speech382.js video-vosk382.js video-ru382.tar.gz \
  forma375.html forma375.css forma375.js perf375.js perf375.css \
  space379.css pro379.css space379.js pro379.js monitor379.js \
  models375.js render375.js engine375.js sculta375.js desk378.js desk378.css vault378.js vault378.css widgets378.js widgets378.css av377.js guard-core376.js documents381.js guard-zip376.js security380.js security380.css guard376.js guard376.css; do
 if [ ! -s "$shared/$name" ]; then echo "Missing shared file: $name" >&2; exit 1; fi
 cp "$shared/$name" "$work/assets/"
done
mkdir -p "$work/assets/licenses"
cp "$shared/../licenses/Video-Speech-382.txt" "$work/assets/licenses/"
db="$shared/../ClamAV/database"
cp "$shared/mango377.ndb" "$db/daily.cvd" "$db/daily-28227.cvd.sign" \
   "$db/bytecode.cvd" "$db/bytecode-339.cvd.sign" "$work/assets/"
(cd "$work/assets" && sha256sum -c "$src/clamav/BASE-SHA256SUMS" >&2)
if [ -n "${MANGO_FULL_CVD:-}" ]; then
 cp "$MANGO_FULL_CVD/main.cvd" "$MANGO_FULL_CVD/main-63.cvd.sign" "$work/assets/"
 (cd "$work/assets" && sha256sum -c "$src/clamav/FULL-SHA256SUMS" >&2)
fi
# Load the native bridge before any editor code. The page stays on the bundled origin.
for html in "$work/assets/motion374.html" "$work/assets/forma375.html"; do
 grep -q '<head>' "$html" || { echo "Expected a document head in $html" >&2; exit 1; }
 sed 's|<head>|<head><script src="mobile-motion.js"></script>|' "$html" >"$work/patched.html"
 mv "$work/patched.html" "$html"
done
"$tools/aapt2" compile --dir "$src/res" -o "$work/res.zip"
"$tools/aapt2" link -o "$work/base.apk" --manifest "$src/AndroidManifest.xml" -I "$api" --min-sdk-version 29 --target-sdk-version 35 --version-code 18 --version-name 2.3 -A "$work/assets" "$work/res.zip"
javac -proc:none -encoding UTF-8 --release 17 -classpath "$api:$zx" -d "$work/classes" "$src"/*.java
jar cf "$work/app.jar" -C "$work/classes" .
if [ -n "${R8_JAR:-}" ]; then
 java -cp "$R8_JAR" com.android.tools.r8.D8 --min-api 29 --lib "$api" --output "$work/dex" "$zx" "$work/app.jar"
else
 "$tools/d8" --min-api 29 --lib "$api" --output "$work/dex" "$zx" "$work/app.jar"
fi
# Match the deterministic ZIP dates used by aapt2, stripping host uid and timestamps.
(cd "$work/dex" && export TZ=UTC && touch -t 198001010000.00 classes*.dex && zip -Xq ../base.apk classes*.dex)
# Android installs executable code only from lib/<ABI>/lib*.so. Both bundles
# are immutable, checksum-pinned local inputs. No download happens at build time.
(cd "$src/clamav" && sha256sum -c SHA256SUMS >&2)
for abi in arm64-v8a x86_64; do
 unzip -q "$src/clamav/$abi.zip" -d "$work"
done
(cd "$work" && export TZ=UTC LC_ALL=C && touch -t 198001010000.00 lib/*/*.so && zip -Xq base.apk lib/*/*.so)
if [ -x "$tools/zipalign" ]; then "$tools/zipalign" -f 4 "$work/base.apk" "$out"; else cp "$work/base.apk" "$out"; fi
printf '%s\n' "$out"
