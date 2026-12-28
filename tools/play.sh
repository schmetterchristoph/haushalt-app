#!/bin/bash
# Signiert das Play-Store-Paket des aktuellen Commits mit dem Upload-Schlüssel und legt es neben den Schlüssel.
set -euo pipefail
: "${SIGNATUR:?Ordner mit upload.jks angeben}"
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
git fetch -q --depth 1 origin +build:refs/remotes/origin/build
read -r SHA NR < <(git show origin/build:build.txt)
[ "$SHA" = "$(git rev-parse HEAD)" ] || { echo "Der Build gehört zu $SHA, nicht zum aktuellen Commit."; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
AAB="haushalt-play-1.0.$NR.aab"
git show origin/build:play.aab > "$T/$AAB"
jarsigner -keystore "$SIGNATUR/upload.jks" -storepass:file "$SIGNATUR/upload-passwort.txt" -sigalg SHA256withRSA -digestalg SHA-256 "$T/$AAB" upload > /dev/null
jarsigner -verify "$T/$AAB" | grep -q "jar verified"
cp "$T/$AAB" "$SIGNATUR/"
echo "Signiert: $SIGNATUR/$AAB"
