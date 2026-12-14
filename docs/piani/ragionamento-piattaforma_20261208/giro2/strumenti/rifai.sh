#!/bin/bash
# Giro 2, voce G2-9: rifà fascicoli, qualità e schede del giro 0 sui dati nuovi, con gli stessi strumenti (copiati da giro0/strumenti; cambia solo la data di riferimento delle schede).
# SOLA LETTURA della produzione (sql.sh: utenza degli agenti, default_transaction_read_only=on). Scrive solo dentro giro2/.
set -euo pipefail
S="$(cd "$(dirname "$0")" && pwd)"; G="$(dirname "$S")"
mkdir -p "$G/sistema" "$G/fatti"
python3 "$S/fatti.py" | wc -l
for q in organico posti assenze; do bash "$S/sql.sh" "$S/$q.sql" -F $'\t' > "$G/sistema/$q.tsv"; done
bash "$S/sql.sh" "$S/qualita_tenant.sql" -F $'\t' > "$G/qualita_tenant.tsv"
python3 "$S/squadre.py"
python3 "$S/qualita.py"
python3 "$S/schede.py"
echo "fatti $(ls "$G/fatti" | wc -l), schede $(ls "$G/schede" | wc -l), organico $(($(wc -l < "$G/sistema/organico.tsv") - 1))"
