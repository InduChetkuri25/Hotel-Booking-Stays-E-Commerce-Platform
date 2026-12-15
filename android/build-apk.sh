#!/usr/bin/env bash
# Build with Android SDK 36 and JDK 17+ without a Gradle download.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the installed Android SDK}"
SDK_TOOLS="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/36.0.0}"
ANDROID_JAR="${ANDROID_JAR:-$ANDROID_HOME/platforms/android-36/android.jar}"
ROOT="$PWD"
mkdir -p data
OUT=$(mktemp -d "$ROOT/data/build-XXXXXX")
SOURCE="$ROOT/android/app/src/main"
SIGN="$ROOT/data/android-signing"
mkdir -p "$OUT/classes" "$OUT/dex" "$SIGN"
test -f dist-android/mobile.html
"$SDK_TOOLS/aapt2" compile --dir "$SOURCE/res" -o "$OUT/res.zip"
# Gradle normally provides package name, versions and API levels during manifest merge.
sed 's/<manifest /<manifest package="com.indu.staynest" android:versionCode="3" android:versionName="1.2" /; /<uses-permission/i\    <uses-sdk android:minSdkVersion="28" android:targetSdkVersion="36"/>' "$SOURCE/AndroidManifest.xml" > "$OUT/AndroidManifest.xml"
"$SDK_TOOLS/aapt2" link -o "$OUT/unsigned.apk" -I "$ANDROID_JAR" -A dist-android --manifest "$OUT/AndroidManifest.xml" "$OUT/res.zip"
SRC="$SOURCE/java/com/indu/staynest/MainActivity.java"
if [ -n "${ECJ_JAR:-}" ]; then
  java -jar "$ECJ_JAR" -source 8 -target 8 -cp "$ANDROID_JAR" -d "$OUT/classes" "$SRC"
else
  javac -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$OUT/classes" "$SRC"
fi
"$SDK_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 28 --output "$OUT/dex" "$OUT"/classes/com/indu/staynest/*.class
(cd "$OUT/dex"; zip -q "$OUT/unsigned.apk" classes*.dex)
"$SDK_TOOLS/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
umask 077
if [[ ! -e "$SIGN/app.p12" && ! -e "$SIGN/password" ]]; then
  openssl rand -hex 32 >"$SIGN/password"
  keytool -genkeypair -keystore "$SIGN/app.p12" -storepass:file "$SIGN/password" -alias staynest -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=StayNest Android" -noprompt
fi
apk="$ROOT/data/StayNest-v1.2.apk"
"$SDK_TOOLS/apksigner" sign --ks "$SIGN/app.p12" --ks-pass "file:$SIGN/password" --ks-key-alias staynest --out "$apk" "$OUT/aligned.apk"
"$SDK_TOOLS/apksigner" verify --verbose --print-certs "$apk"
"$SDK_TOOLS/zipalign" -c 4 "$apk"
sha256sum "$apk"

# Optional Play upload artifact from the exact same dex, resources and assets.
if [[ -n "${BUNDLETOOL_JAR:-}" ]]; then
  "$SDK_TOOLS/aapt2" link --proto-format -o "$OUT/resources.zip" -I "$ANDROID_JAR" --manifest "$OUT/AndroidManifest.xml" "$OUT/res.zip"
  mkdir -p "$OUT/base/manifest" "$OUT/base/dex"
  unzip -qo "$OUT/resources.zip" -d "$OUT/base"
  mv "$OUT/base/AndroidManifest.xml" "$OUT/base/manifest/"
  cp "$OUT/dex/"*.dex "$OUT/base/dex/"
  cp -r dist-android "$OUT/base/assets"
  (cd "$OUT/base" && zip -qr "$OUT/base.zip" .)
  aab="$ROOT/data/StayNest-v1.2.aab"
  java -jar "$BUNDLETOOL_JAR" build-bundle --modules="$OUT/base.zip" --output="$OUT/release.aab"
  if command -v jarsigner >/dev/null; then signer=(jarsigner)
  else signer=(java -m jdk.jartool/sun.security.tools.jarsigner.Main); fi
  "${signer[@]}" -keystore "$SIGN/app.p12" -storepass:file "$SIGN/password" -signedjar "$aab" "$OUT/release.aab" staynest
  "${signer[@]}" -verify "$aab"
  java -jar "$BUNDLETOOL_JAR" validate --bundle="$aab"
  sha256sum "$aab"
fi
