#!/usr/bin/env bash
# Accende o spegne il secondo fattore al login di UN tenant (ADR-0050 D9, mig. 000553).
# Uso: bash db/scripts/secondo-fattore-tenant.sh <TENANT_CODE> stato|spegni|accendi
# Da lanciare sulla VM (database di produzione, socket locale). Prima di scrivere il backup
# deve essere verificato da meno di 24 ore: bash ~/.claude/tools/backup-verificato.sh heuresys_advanced
set -euo pipefail
codice="${1:?tenant_code}"; azione="${2:-stato}"
db="${HEURESYS_DB:-heuresys_advanced}"
psqlc() { psql -v ON_ERROR_STOP=1 -X -At "$db" "$@"; }
case "$azione" in
  stato) ;;
  spegni) valore=false ;;
  accendi) valore=true ;;
  *) echo "azione sconosciuta: $azione" >&2; exit 2 ;;
esac
if [ "${valore:-}" != "" ]; then
  n=$(psqlc -c "UPDATE sys.sys_tenancies SET tenant_second_factor_required = $valore, updated_at = now() WHERE tenant_code = :'c' RETURNING 1" -v c="$codice" | wc -l)
  [ "$n" = "1" ] || { echo "tenant $codice non trovato: nessuna modifica" >&2; exit 1; }
fi
psqlc -c "SELECT tenant_code, tenant_second_factor_required FROM sys.sys_tenancies WHERE tenant_code = :'c'" -v c="$codice"
