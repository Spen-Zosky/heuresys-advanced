#!/usr/bin/env bash
# Prova di carica-catalogo-processi.sql su una COPIA della produzione (mai sull'originale).
# Uso, sulla VM dalla radice del repo (o del worktree):
#   bash db/scripts/processi/catalogo/prova-su-copia.sh <database di prova heuresys_rehearsal_*>
# Passi: impronta F0 delle righe di RTL nelle tabelle toccate; carico; seconda passata (deve
# scrivere zero righe di giornale); inversa; impronta F1 = F0; di nuovo carico (lo stato finale
# della copia e' quello della produzione dopo il carico, pronto per la catena delle migrazioni).
# L'impronta lascia fuori updated_at: gli inneschi *_set_updated_at lo riscrivono anche quando
# l'inversa rimette i valori di prima.
set -euo pipefail
DB="${1:?serve il nome del database di prova}"
case "$DB" in heuresys_rehearsal_*|heuresys_processi_prova_*) ;; *) echo "rifiuto: $DB non e' una copia di prova"; exit 2;; esac
PSQL=(sudo -n -u postgres psql -X -q -v ON_ERROR_STOP=1 -d "$DB")
# postgres legge i file per percorso relativo: la cartella di casa non gli e' attraversabile.
cd "$(dirname "$0")/.."
DIR=.
impronta() {
  "${PSQL[@]}" -At <<'SQL'
WITH t AS (SELECT tenant_id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK')
SELECT md5(string_agg(x, '|' ORDER BY x)) || ' ' || count(*) FROM (
  SELECT 'P' || (to_jsonb(p) - 'updated_at')::text x FROM sys.sys_tenant_processes p, t WHERE p.tenant_process_tenant_id = t.tenant_id
  UNION ALL SELECT 'S' || (to_jsonb(s) - 'updated_at')::text FROM sys.sys_tenant_process_steps s, t WHERE s.tenant_process_step_tenant_id = t.tenant_id
  UNION ALL SELECT 'O' || (to_jsonb(o) - 'updated_at')::text FROM sys.sys_organization_unit_processes o, t WHERE o.org_unit_process_tenant_id = t.tenant_id
  UNION ALL SELECT 'Q' || (to_jsonb(q) - 'updated_at')::text FROM sys.sys_process_participants q, t WHERE q.process_participant_tenant_id = t.tenant_id
  UNION ALL SELECT 'M' || (to_jsonb(m) - 'updated_at')::text FROM sys.sys_tenant_process_step_mappings m
  UNION ALL SELECT 'T' || (to_jsonb(r) - 'updated_at')::text FROM sys.sys_reference_translations r
   WHERE r.entity_table IN ('sys_tenant_processes', 'sys_tenant_process_steps')) y;
SQL
}
giornale() { "${PSQL[@]}" -At -c "SELECT count(*) FROM staging.catalogo_processi_undo WHERE run_id = (SELECT run_id FROM staging.catalogo_processi_undo ORDER BY eseguito_il DESC LIMIT 1) AND eseguito_il > now() - interval '10 minutes'" 2>/dev/null || echo 0; }
F0="$(impronta)"; echo "F0 prima del carico: $F0"
"${PSQL[@]}" -f "$DIR/carica-catalogo-processi.sql" | tail -3
echo "carico 1: $(giornale) righe di giornale"
"${PSQL[@]}" -At -c "SELECT count(*) FROM staging.catalogo_processi_undo" > /dev/null
N_PRIMA="$("${PSQL[@]}" -At -c "SELECT count(*) FROM staging.catalogo_processi_undo")"
"${PSQL[@]}" -f "$DIR/carica-catalogo-processi.sql" > /dev/null
N_DOPO="$("${PSQL[@]}" -At -c "SELECT count(*) FROM staging.catalogo_processi_undo")"
echo "seconda passata: $((N_DOPO - N_PRIMA)) righe di giornale (atteso 0)"
[ "$N_DOPO" = "$N_PRIMA" ] || { echo "ROSSO: la seconda passata scrive"; exit 1; }
"${PSQL[@]}" -f "$DIR/carica-catalogo-processi-inversa.sql"
F1="$(impronta)"; echo "F1 dopo l'inversa:   $F1"
[ "$F0" = "$F1" ] || { echo "ROSSO: l'inversa non riporta allo stato di prima"; exit 1; }
"${PSQL[@]}" -f "$DIR/carica-catalogo-processi.sql" | tail -1
echo "VERDE: carico, seconda passata a vuoto, inversa esatta, carico finale sulla copia $DB"
