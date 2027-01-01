#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd "$(dirname "$0")" && pwd)
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK path}"
: "${JAVA_HOME:?Set JAVA_HOME to the JDK path}"
export PATH="$JAVA_HOME/bin:$PATH"

BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
APK_OUTPUT="${APK_OUTPUT:-$ROOT/HejSamuelEbba-debug.apk}"
BUILD=$(mktemp -d)
trap 'rm -rf "$BUILD"' EXIT

mkdir -p "$BUILD/classes" "$BUILD/dex" "$(dirname "$APK_OUTPUT")"
find "$ROOT/src" -name '*.java' -print > "$BUILD/sources.txt"

"$JAVA_HOME/bin/javac" -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$BUILD/classes" @"$BUILD/sources.txt"
find "$BUILD/classes" -name '*.class' -print > "$BUILD/classes.txt"
mapfile -t CLASSES < "$BUILD/classes.txt"
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 21 --output "$BUILD/dex" "${CLASSES[@]}"

"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT/AndroidManifest.xml" \
  --min-sdk-version 21 \
  --target-sdk-version 35 \
  --version-code 2 \
  --version-name 1.1

zip -q -j "$BUILD/unsigned.apk" "$BUILD/dex/classes.dex"
"$BUILD_TOOLS/zipalign" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

"$JAVA_HOME/bin/keytool" -genkeypair \
  -keystore "$BUILD/debug.keystore" \
  -storepass android \
  -keypass android \
  -alias androiddebugkey \
  -dname 'CN=Android Debug,O=Android,C=US' \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

"$BUILD_TOOLS/apksigner" sign \
  --ks "$BUILD/debug.keystore" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --v4-signing-enabled false \
  --out "$APK_OUTPUT" \
  "$BUILD/aligned.apk"

"$BUILD_TOOLS/apksigner" verify "$APK_OUTPUT"
"$BUILD_TOOLS/zipalign" -c 4 "$APK_OUTPUT"
