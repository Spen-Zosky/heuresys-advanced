#!/usr/bin/env bash
# ============================================================================
# db/scripts/rtl-saldi-2026-allinea-ccnl.sh — involucro dello script fuori catena.
#
#   bash db/scripts/rtl-saldi-2026-allinea-ccnl.sh            # backup verificato + prova (ROLLBACK)
#   bash db/scripts/rtl-saldi-2026-allinea-ccnl.sh --esegui   # ... e poi la corsa vera + conteggi
#
# Il backup verificato da meno di 24 ore e' IMPOSTO qui, non solo dichiarato: se
# backup-verificato.sh non esce verde, lo script esce rosso e non scrive niente.
# Il bersaglio e' il database del .env di questa macchina (come storia36.sh).
# ============================================================================
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env}"
SQL="$SCRIPT_DIR/rtl-saldi-2026-allinea-ccnl.sql"
log() { echo "[saldi-2026] $*"; }
die() { echo "[saldi-2026] ERRORE: $*" >&2; exit 1; }

ESEGUI=0
[[ "${1:-}" == "--esegui" ]] && ESEGUI=1

[[ -f "$ENV_FILE" ]] || die ".env non trovato: $ENV_FILE"
set -a; # shellcheck disable=SC1090
source "$ENV_FILE"; set +a
# shellcheck disable=SC1091
. "$REPO_ROOT/deploy/postgres/env-proprietario.sh"
: "${POSTGRES_HOST:?}" "${POSTGRES_PORT:?}" "${POSTGRES_DB:?}" "${POSTGRES_USER:?}" "${POSTGRES_PASSWORD:?}"
export PGPASSWORD="$POSTGRES_PASSWORD"
PSQL=(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -X -v ON_ERROR_STOP=1)

log "bersaglio: $POSTGRES_HOST:$POSTGRES_PORT/$POSTGRES_DB"

# 1. backup verificato da meno di 24 ore: senza, non si scrive
BV="${BACKUP_VERIFICATO:-$HOME/.claude/tools/backup-verificato.sh}"
[[ -f "$BV" ]] || die "manca $BV: senza la verifica del backup non scrivo"
bash "$BV" "$POSTGRES_DB" || die "il backup di $POSTGRES_DB non e' verificato da meno di 24 ore: non scrivo"

# 2. conteggi prima
CONTA="select count(*) filter (where balance_year=2026 and balance_leave_type='VACATION') as vacation_2026, count(*) as saldi_rtl, coalesce(sum(balance_used_days),0) as goduto_totale from sys.sys_time_off_balances where balance_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0'"
log "conteggi prima:"; "${PSQL[@]}" -c "$CONTA"

# 3. prova (ROLLBACK)
log "prova (ROLLBACK):"; "${PSQL[@]}" -v prova=1 -f "$SQL"

if [[ "$ESEGUI" -ne 1 ]]; then
  log "prova finita. Per la corsa vera: --esegui"; exit 0
fi

# 4. corsa vera, poi conteggi dopo e seconda corsa (deve scrivere 0)
log "corsa vera:"; "${PSQL[@]}" -v prova=0 -f "$SQL"
log "conteggi dopo:"; "${PSQL[@]}" -c "$CONTA"
log "seconda corsa (deve dire candidati 0):"; "${PSQL[@]}" -v prova=0 -f "$SQL"
log "ritorno, se serve: -v run_id=<uuid> -f db/scripts/rtl-saldi-2026-allinea-ccnl-inversa.sql (run_id: staging.saldi_2026_allinea_undo)"
