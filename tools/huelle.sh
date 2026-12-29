#!/bin/bash
# Kennung der Android-Hülle: alles in der APK außer der Oberfläche. Gleiche Kennung heißt, ein Update geht ohne neue APK.
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
git ls-tree -r "${1:-HEAD}" -- app build.gradle settings.gradle gradle.properties gradle | grep -v 'app/src/main/assets/www/' | sha256sum | cut -c1-16
