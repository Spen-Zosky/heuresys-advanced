#!/bin/bash
# Esegue un .sql (o stdin) sul database di produzione in SOLA LETTURA con l'utenza degli agenti. Uso: sql.sh <file.sql> [opzioni psql]
set -e
f="${1:--}"; [ "$f" != "-" ] && f="$(realpath "$f")"; shift || true
cd "$(dirname "$(realpath "$0")")" && cd "$(git rev-parse --show-toplevel)"
. deploy/postgres/env-agenti.sh >/dev/null
PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=120000' psql -h localhost -d heuresys_advanced -XAt -v ON_ERROR_STOP=1 "$@" -f "$f"
