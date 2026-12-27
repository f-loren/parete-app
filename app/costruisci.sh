#!/usr/bin/env bash
# Parete.app e il suo zip in costruita/, su un Mac con Go e node: lo usano GitHub (app.yml) e chi la costruisce da sé.
#   app/costruisci.sh [tappa]
# Solo per le prove degli aggiornamenti, PARETE_INDIRIZZO e PARETE_CHIAVE_PUBBLICA cambiano da dove si
# cercano le versioni nuove e con che chiave si verificano.
set -euo pipefail
tappa=${1:-}
[[ "$tappa" =~ ^([0-9]+[a-z]?)?$ ]] || { echo "tappa non valida"; exit 1; }
cd "$(dirname "$0")/.."

export GOOS=darwin GOARCH=arm64 CGO_ENABLED=1
export CGO_CFLAGS="-O2 -mmacosx-version-min=13.0" CGO_LDFLAGS="-O2 -mmacosx-version-min=13.0"
export MACOSX_DEPLOYMENT_TARGET=13.0

go vet -tags prove ./...
go test -tags prove ./...

app=costruita/Parete.app
rm -rf costruita
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
# La versione sta in un posto solo, Info.plist.
versione=$(plutil -extract CFBundleShortVersionString raw app/Info.plist)
opzioni="-s -w -X main.tappa=$tappa -X main.versione=$versione"
[ -z "${PARETE_INDIRIZZO:-}" ] || opzioni+=" -X main.indirizzo=$PARETE_INDIRIZZO"
[ -z "${PARETE_CHIAVE_PUBBLICA:-}" ] || opzioni+=" -X main.chiave=$PARETE_CHIAVE_PUBBLICA"
go build -tags production -trimpath -ldflags "$opzioni" -o "$app/Contents/MacOS/parete" ./app
cp app/Info.plist "$app/Contents/"
cp app/icon.icns "$app/Contents/Resources/"
codesign --force -s - "$app"
codesign --verify --strict "$app"
# ditto e non zip, che perde il permesso di avviare l'app. Senza attributi estesi: diventerebbero file
# «._», che rompono la firma dell'app (o sono un secondo elemento in cima) quando si aggiorna da sé.
ditto -c -k --norsrc --noextattr --noqtn --keepParent "$app" "costruita/Parete${tappa:+-tappa-$tappa}.zip"
