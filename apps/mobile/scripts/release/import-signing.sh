#!/usr/bin/env bash
# Installs the distribution certificate and App Store profile on a GitHub runner, and tells the
# next steps which ones to sign with. The runner is discarded afterwards.
# Needs IOS_CERTIFICATE_P12_BASE64, IOS_CERTIFICATE_PASSWORD, IOS_PROFILE_BASE64, RUNNER_TEMP, and
# GITHUB_ENV.
set -euo pipefail
umask 077
for name in IOS_CERTIFICATE_P12_BASE64 IOS_CERTIFICATE_PASSWORD IOS_PROFILE_BASE64; do
  if [[ -z "${!name:-}" ]]; then
    echo "$name is not stored in this GitHub environment. Run \`bun run ios:release-keys\` on the Mac." >&2
    exit 1
  fi
done

work="$(mktemp -d "$RUNNER_TEMP/pcob-signing.XXXXXX")"
trap 'rm -rf "$work"' EXIT
printf '%s' "$IOS_CERTIFICATE_P12_BASE64" | base64 --decode > "$work/certificate.p12"
printf '%s' "$IOS_PROFILE_BASE64" | base64 --decode > "$work/profile.mobileprovision"

keychain="$RUNNER_TEMP/pcob-signing.keychain-db"
password="$(openssl rand -hex 24)"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$work/certificate.p12" -k "$keychain" -f pkcs12 \
  -P "$IOS_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
# Lets codesign use the key without a password prompt nobody could answer.
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" > /dev/null
security list-keychains -d user -s "$keychain" login.keychain-db

certificates="$(security find-identity -v -p codesigning "$keychain" | awk '$2 ~ /^[0-9A-F]+$/ && length($2) == 40 { print $2 }')"
if [[ ! "$certificates" =~ ^[0-9A-F]{40}$ ]]; then
  echo "Expected exactly one valid signing certificate in IOS_CERTIFICATE_P12_BASE64. It may have expired." >&2
  exit 1
fi

security cms -D -i "$work/profile.mobileprovision" > "$work/profile.plist"
profile="$(plutil -extract UUID raw -o - "$work/profile.plist")"
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profiles"
cp "$work/profile.mobileprovision" "$profiles/$profile.mobileprovision"

{
  echo "PCOB_RELEASE_CERTIFICATE_SHA1=$certificates"
  echo "PCOB_RELEASE_PROFILE_UUID=$profile"
} >> "$GITHUB_ENV"
echo "Installed the signing certificate $certificates and profile $profile."
