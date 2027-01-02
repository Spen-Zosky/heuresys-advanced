#!/bin/bash
# Aspetta il file della password comune, poi lancia la raccolta con i contatori di scrittura prima e dopo.
# Uso: lancia_raccolta.sh <piano.json>
set -u
D="$(cd "$(dirname "$0")/.." && pwd)"; S="$D/strumenti"; OUT="$D/piattaforma"
F="$HOME/.config/mod-collaudo/rtl-password-comune"
for i in $(seq 1 720); do [ -s "$F" ] && break; sleep 10; done
[ -s "$F" ] || { echo "password comune assente dopo due ore"; exit 2; }
mkdir -p "$OUT"
bash "$S/sql.sh" "$S/scritture.sql" -F '|' > "$OUT/_scritture_prima.txt"
node "$S/raccogli.mjs" "$1" "$OUT"; rc=$?
bash "$S/sql.sh" "$S/scritture.sql" -F '|' > "$OUT/_scritture_dopo.txt"
echo "raccolta finita con codice $rc"
exit $rc
