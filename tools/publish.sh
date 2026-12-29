#!/bin/bash
# Signiert den Build des aktuellen Commits und veröffentlicht ihn im Zweig "apk".
set -euo pipefail
: "${SIGNATUR:?Ordner mit signatur.jks angeben}"; NOTES="${1:?Kurz beschreiben, was neu ist}"
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
git fetch -q --depth 1 origin +build:refs/remotes/origin/build
T=$(mktemp -d); trap 'rm -rf "$T"; git worktree prune' EXIT
for f in build.txt unsigniert.apk apksigner.jar; do git show "origin/build:$f" > "$T/$f"; done
read -r SHA NR < "$T/build.txt"
[ "$SHA" = "$(git rev-parse HEAD)" ] || { echo "Der Build gehört zu $SHA, nicht zum aktuellen Commit."; exit 1; }
APK="haushalt-1.0.$NR.apk"
git fetch -q origin +apk:refs/remotes/origin/apk 2>/dev/null && git worktree add -q --detach "$T/w" origin/apk || { git worktree add -q --detach "$T/w"; git -C "$T/w" checkout -q --orphan apk-neu; git -C "$T/w" rm -rqf .; }
java -jar "$T/apksigner.jar" sign --ks "$SIGNATUR/signatur.jks" --ks-key-alias haushalt --ks-pass "file:$SIGNATUR/signatur-passwort.txt" --out "$T/w/$APK" "$T/unsigniert.apk"
rm -f "$T"/w/*.idsig
# Die letzten Versionen bleiben liegen: Handys mit einer älteren Anzeige laden sonst ins Leere. haushalt.apk ist der feste Link zum Weitergeben.
ls "$T"/w/haushalt-*.apk | sort -V | head -n -5 | xargs -r rm
cp "$T/w/$APK" "$T/w/haushalt.apk"
# Oberfläche einzeln und signiert: Apps mit derselben Hülle laden nur sie und brauchen keine neue APK.
H=$(tools/huelle.sh); WEB="haushalt-web-1.0.$NR.zip"
mkdir "$T/www"; git archive HEAD:app/src/main/assets/www | tar x -C "$T/www"
echo "{\"nr\": $NR, \"huelle\": \"$H\"}" > "$T/www/web.json"
(cd "$T/www" && zip -qr -X "$T/w/$WEB" .)
ls "$T"/w/haushalt-web-*.zip | sort -V | head -n -5 | xargs -r rm
(umask 077; openssl pkcs12 -in "$SIGNATUR/signatur.jks" -passin "file:$SIGNATUR/signatur-passwort.txt" -nodes -nocerts -out "$T/k.pem" 2>/dev/null)
SIG=$(openssl dgst -sha256 -sign "$T/k.pem" "$T/w/$WEB" | base64 -w0); rm -f "$T/k.pem"
java -jar "$T/apksigner.jar" verify --print-certs "$T/w/$APK" | grep SHA-256
H="$H" WEB="$WEB" SIG="$SIG" NR="$NR" APK="$APK" NOTES="$NOTES" python3 -c 'import json,os; e=os.environ; print(json.dumps({"code":int(e["NR"]),"name":"1.0."+e["NR"],"file":e["APK"],"notes":e["NOTES"],"huelle":e["H"],"web":e["WEB"],"websig":e["SIG"]},ensure_ascii=False))' > "$T/w/version.json"
git -C "$T/w" add -A; git -C "$T/w" commit -qm "Version 1.0.$NR"; git -C "$T/w" push -q origin HEAD:refs/heads/apk
git worktree remove --force "$T/w"; git branch -D apk-neu 2>/dev/null || true
echo "Veröffentlicht: $APK"
