#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
if [ ! -r "$ZXING" ] || [ ! -r "$ANDROID_ALL_JAR" ]; then
    echo 'Укажите пути к JAR в переменных ZXING и ANDROID_ALL_JAR.' >&2
    exit 2
fi
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
javac -proc:none -encoding UTF-8 -cp "$ZXING:$ANDROID_ALL_JAR" -d "$d" \
    qa/Decode367.java qa/MailHarness.java Source/mango-mail/MailCore.java Source/mango-mail/WorkshopWire.java
X="$d" CLASSPATH="$d:$ZXING:$ANDROID_ALL_JAR" python -B qa/post.py dist-372/Mango-Mail-1.2.apk
