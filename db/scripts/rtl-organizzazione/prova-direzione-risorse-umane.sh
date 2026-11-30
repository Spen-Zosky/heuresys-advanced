#!/usr/bin/env bash
# ============================================================================
# La prova di direzione-risorse-umane.sql su una copia fresca della produzione (vedi prova-su-copia.sh).
# Un passo per volta; ogni passo scrive il suo registro in ~/.cache/heuresys-rehearsal/dirhr_<passo>.log.
#
#   bash .../prova-direzione-risorse-umane.sh secco       impronta prima, prova a secco, impronta dopo (uguale)
#   bash .../prova-direzione-risorse-umane.sh applica     applica, ripete (deve dire GIÀ APPLICATO), impronta, confronto
#   bash .../prova-direzione-risorse-umane.sh annulla     inversa, impronta, confronto con «prima»
#   bash .../prova-direzione-risorse-umane.sh riapplica   applica di nuovo, impronta, confronto con «applicato»
# ============================================================================
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
P="bash $D/prova-su-copia.sh"
LOG="$HOME/.cache/heuresys-rehearsal"
CAPO='Bruno, Marco'
RUN_FILE="$LOG/dirhr_run_id"

case "${1:-}" in
  secco)
    $P impronta prima
    $P sql "$D/direzione-risorse-umane.sql" -v "capo_ufficio_personale=$CAPO" 2>&1 | tee "$LOG/dirhr_secco.log" | tail -60
    $P impronta secco
    echo "--- differenze prima/secco (attese: nessuna)"; $P confronta prima secco
    ;;
  applica)
    $P sql "$D/direzione-risorse-umane.sql" -v "capo_ufficio_personale=$CAPO" -v applica=1 2>&1 | tee "$LOG/dirhr_applica.log" | tail -60
    grep -E '^ *run_id' "$LOG/dirhr_applica.log" | sed -E 's/.*\|//; s/ //g' > "$RUN_FILE"
    echo "run_id: $(cat "$RUN_FILE")"
    echo "--- seconda corsa (attesa: GIÀ APPLICATO)"
    $P sql "$D/direzione-risorse-umane.sql" -v "capo_ufficio_personale=$CAPO" -v applica=1 2>&1 | tail -3
    $P impronta applicato
    echo "--- differenze prima/applicato"; $P confronta prima applicato
    ;;
  annulla)
    RID="$(cat "$RUN_FILE")"
    $P sql "$D/direzione-risorse-umane-inversa.sql" -v "run_id=$RID" 2>&1 | tail -15
    $P sql "$D/direzione-risorse-umane-inversa.sql" -v "run_id=$RID" -v applica=1 2>&1 | tee "$LOG/dirhr_annulla.log" | tail -15
    $P impronta annullato
    echo "--- differenze prima/annullato (attese SOLO: sys_positions +3 e sys_organization_units +1 per i posti e la direzione spenti, e le tabelle del loro rimando, es. sys_position_skill_requirements dopo un deploy)"; $P confronta prima annullato
    ;;
  riapplica)
    $P sql "$D/direzione-risorse-umane.sql" -v "capo_ufficio_personale=$CAPO" -v applica=1 2>&1 | tee "$LOG/dirhr_riapplica.log" | tail -60
    grep -E '^ *run_id' "$LOG/dirhr_riapplica.log" | sed -E 's/.*\|//; s/ //g' > "$RUN_FILE"
    $P impronta riapplicato
    echo "--- differenze applicato/riapplicato"; $P confronta applicato riapplicato
    ;;
  *) sed -n 2,11p "$0"; exit 1 ;;
esac
