#!/usr/bin/env bash
# Accende o spegne il secondo fattore al login di UN tenant (ADR-0050 D9, mig. 000553).
# Uso: bash db/scripts/secondo-fattore-tenant.sh <TENANT_CODE> stato|spegni|accendi
# Il bersaglio è il database del .env di questa macchina (come gli altri script di db/scripts).
# Prima di scrivere in produzione il backup deve essere verificato da meno di 24 ore:
#   bash ~/.claude/tools/backup-verificato.sh heuresys_advanced
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env}"
codice="${1:?tenant_code}"; azione="${2:-stato}"
[[ -f "$ENV_FILE" ]] || { echo ".env non trovato: $ENV_FILE" >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
# shellcheck disable=SC1091
. "$REPO_ROOT/deploy/postgres/env-proprietario.sh"
: "${POSTGRES_HOST:?}" "${POSTGRES_PORT:?}" "${POSTGRES_DB:?}" "${POSTGRES_USER:?}" "${POSTGRES_PASSWORD:?}"
export PGPASSWORD="$POSTGRES_PASSWORD"
psqlc() { psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -X -At "$@"; }
case "$azione" in
  stato) ;;
  spegni) valore=false ;;
  accendi) valore=true ;;
  *) echo "azione sconosciuta: $azione" >&2; exit 2 ;;
esac
if [ "${valore:-}" != "" ]; then
  # psql non sostituisce le variabili dentro -c: la query passa dallo standard input.
  n=$(psqlc -q -v c="$codice" <<SQL | wc -l
UPDATE sys.sys_tenancies SET tenant_second_factor_required = $valore, updated_at = now() WHERE tenant_code = :'c' RETURNING 1;
SQL
)
  [ "$n" = "1" ] || { echo "tenant $codice non trovato: nessuna modifica" >&2; exit 1; }
fi
psqlc -v c="$codice" <<'SQL'
SELECT tenant_code, tenant_second_factor_required FROM sys.sys_tenancies WHERE tenant_code = :'c';
SQL
