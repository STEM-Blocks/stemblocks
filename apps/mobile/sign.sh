#!/usr/bin/env bash
# Signs the APK that was built. Without KEYSTORE it makes a key for this one time, which is enough for the emulator.
#   PASSWORD=... [KEYSTORE=<base64>] bash sign.sh <folder for the result>
set -euo pipefail
out=$1
mkdir -p "$out"
key=$(mktemp -d)
trap 'rm -rf "${key:?}"' EXIT
if [ -n "${KEYSTORE:-}" ]; then
  base64 -d <<<"$KEYSTORE" >"$key/key.p12"
elif [ "${GITHUB_REF_TYPE:-}" = tag ]; then
  echo "The secret ANDROID_KEYSTORE is missing. See RELEASING.md"
  exit 1
else
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$key/key.p12" -storetype PKCS12 -storepass "$PASSWORD" -alias stemblocks -keyalg RSA -keysize 2048 -validity 30 -dname CN=Test
fi
tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 | sort -V | tail -1)
version=$(node -p 'require("./package.json").version')
code=$(node -p 'require("./src-tauri/tauri.conf.json").bundle.android.versionCode')
apk=$(find src-tauri/gen/android/app/build/outputs/apk -name '*release-unsigned.apk')
# An installed app looks at these two numbers before it takes an update
says=$("$tools/aapt2" dump badging "$apk" | grep '^package:')
echo "$says"
[[ $says == *"versionCode='$code' versionName='$version'"* ]] || { echo "The APK does not say $version and $code"; exit 1; }
"$tools/zipalign" -f -P 16 4 "$apk" "$key/aligned.apk"
export PASSWORD
"$tools/apksigner" sign --ks "$key/key.p12" --ks-type PKCS12 --ks-key-alias stemblocks --ks-pass env:PASSWORD --v4-signing-enabled false --out "$out/StemBlocks_$version.apk" "$key/aligned.apk"
"$tools/apksigner" verify --print-certs "$out/StemBlocks_$version.apk" | grep SHA-256
