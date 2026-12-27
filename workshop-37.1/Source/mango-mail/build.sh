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
out=${1:-"$PWD/mango-mail-1.3-unsigned.apk"}
work=$(mktemp -d "${TMPDIR:-/tmp}/mangomail.XXXXXX")
mkdir "$work/classes" "$work/dex"
cp -R "$src/assets" "$work/assets"
for base in suite373 market373 player373 care373; do
 for type in js css; do
  name="$base.$type"
  if [ -s "$shared/$name" ]; then cp "$shared/$name" "$work/assets/"; elif [ ! -s "$work/assets/$name" ] && [ "${MAIL_CORE_ONLY:-0}" != 1 ]; then echo "Missing shared asset: $name" >&2; exit 1; fi
 done
done
"$tools/aapt2" compile --dir "$src/res" -o "$work/res.zip"
"$tools/aapt2" link -o "$work/base.apk" --manifest "$src/AndroidManifest.xml" -I "$api" --min-sdk-version 29 --target-sdk-version 35 --version-code 4 --version-name 1.3 -A "$work/assets" "$work/res.zip"
javac -proc:none -encoding UTF-8 --release 17 -classpath "$api:$zx" -d "$work/classes" "$src"/*.java
jar cf "$work/app.jar" -C "$work/classes" .
if [ -n "${R8_JAR:-}" ]; then
 java -cp "$R8_JAR" com.android.tools.r8.D8 --min-api 29 --lib "$api" --output "$work/dex" "$zx" "$work/app.jar"
else
 "$tools/d8" --min-api 29 --lib "$api" --output "$work/dex" "$zx" "$work/app.jar"
fi
(cd "$work/dex" && zip -q ../base.apk classes*.dex)
if [ -x "$tools/zipalign" ]; then "$tools/zipalign" -f 4 "$work/base.apk" "$out"; else cp "$work/base.apk" "$out"; fi
printf '%s\n' "$out"
