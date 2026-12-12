#!/usr/bin/env bash
# ============================================================================
# scripts/rilascia.sh — il rilascio dei thread, con le guardie dentro.
#
# PERCHE' ESISTE (2026-11-17). Enzo ha dato una delega permanente il 13/11: i thread
# rilasciano in produzione con CI verde sul commit, backup verificato prima e verifiche
# dal vivo dopo. I thread pero' armavano il rilascio a mano, con
# `git push origin <sha>:refs/heads/prod`: un comando che non porta con se' nessuna delle
# tre condizioni, quindi il controllo automatico dei permessi lo fermava e chiedeva a
# Enzo una frase da copiare. Due volte nella stessa notte. Qui le condizioni non sono
# promesse del chiamante: le controlla lo script, e se una manca non spinge niente.
#
# Guardie, tutte prima di spingere (nessuna si scavalca con un flag):
#   G0  la cartella e' allineata a origin/main (ff-only, altrimenti ferma)
#   G1  il commit e' su origin/main (uguale o antenato della punta)
#   G2  origin/prod e' antenato del commit: solo avanzamento, mai force-push
#   G3  CI: almeno una corsa sul commit, tutte concluse, nessuna bocciata
#       (dal 2026-11-19, se l'albero del commit e' gia' verde nella PR, la corsa su main
#       salta i job e risulta verde: scripts/ci/tree-gia-verificato.sh; G3 non cambia)
#   G4  backup di heuresys_advanced verificato da meno di 24 ore
#       (marcatore di ~/.claude/tools/backup-verificato.sh; se e' vecchio lo rinnova)
#   G5  (dentro arma-deploy.sh, scripts/lib/prova-catena.sh) se il deploy riapplichera' la catena delle migrazioni (un file nuovo o cambiato
#       rispetto al registro della produzione), la catena del commit si prova intera, due
#       volte, su una copia FRESCA della produzione: db/scripts/ci-rehearsal.sh --from-prod.
#       Regola di Enzo del 2026-11-28: i cambi di popolazione si provano su tutta la catena
#       relazionale prima del rilascio. Quel giorno 16 ex dipendenti entrati in produzione da
#       un seed (non da una migrazione) hanno fatto cadere la 000287 a meta' deploy; la CI non
#       poteva vederlo, perche' heuresys_ci non ha i dati che entrano dai riti.
# Dopo: l'atto e' arma-deploy.sh (uno solo, #217 I4); il rollout lo fa
# heuresys-advanced-deploy-watch.timer; la verifica dal vivo e' scripts/verifica-deploy.sh.
#
# Uso:   bash scripts/rilascia.sh <sha> [--why <testo>] [--dry-run]
# Esiti: 0 armato o gia' armato · 1 guardia rossa (niente spinto) · 2 uso sbagliato
# Env per i test: RILASCIO_CI_STATO="<totale> <verdi> <in_corso> <rosse>",
#                 RILASCIO_BACKUP_MARK=<file>, RILASCIO_NO_RINNOVO=1,
#                 RILASCIO_REGISTRO=<file file_name:sha256>, RILASCIO_CATENA_ESITO=<0|1>,
#                 RILASCIO_DB, RILASCIO_PROD_HOST (solo con un origin locale: su un origin vero
#                 fermano la G5, vedi scripts/lib/prova-catena.sh)
# ============================================================================
set -euo pipefail

SHA_IN=""; WHY=""; DRY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --why)     WHY="${2:-}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -*)        echo "uso: rilascia.sh <sha> [--why <testo>] [--dry-run]" >&2; exit 2 ;;
    *)         SHA_IN="$1"; shift ;;
  esac
done
[ -n "$SHA_IN" ] || { echo "uso: rilascia.sh <sha> [--why <testo>] [--dry-run]" >&2; exit 2; }

ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
rosso() { echo "[rilascio] FERMO — $*" >&2; exit 1; }
# Le variabili per i test valgono solo in una fixture con origin locale: su un origin vero
# (GitHub) la loro sola presenza ferma il rilascio, cosi' nessuno scavalca G3/G4 dall'ambiente.
if [ -n "${RILASCIO_CI_STATO:-}${RILASCIO_BACKUP_MARK:-}${RILASCIO_NO_RINNOVO:-}${RILASCIO_REGISTRO:-}${RILASCIO_CATENA_ESITO:-}" ]; then
  case "$(git remote get-url origin 2>/dev/null)" in
    /*|file://*) : ;;
    *) rosso "variabili RILASCIO_* di test presenti su un origin reale" ;;
  esac
fi

git fetch --quiet origin main prod 2>/dev/null || rosso "origin non risponde (fetch di main e prod)"
# G0 — la cartella da cui gira lo script e' allineata a origin/main (22/11/2026): arma-deploy.sh
# e blocco-rilascio.sh (il tag di autorizzazione per il gemello) sono quelli di QUESTA cartella;
# se e' indietro girano versioni vecchie e il tag puo' mancare. Si prova un ff-only; se non
# riesce (rami divergenti, modifiche che confliggono) si ferma con il comando da lanciare.
if ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then
  git merge --ff-only --quiet origin/main >/dev/null 2>&1 \
    && echo "[rilascio] G0: cartella portata a origin/main ($(git rev-parse --short HEAD)) — rilancio lo script aggiornato" \
    && exec bash "$ROOT/scripts/rilascia.sh" "$SHA_IN" ${WHY:+--why "$WHY"} ${DRY:+--dry-run}
  rosso "G0: la cartella non e' allineata a origin/main e il fast-forward non riesce: lancia 'git merge --ff-only origin/main' (o riallinea la cartella) e riprova"
fi
SHA="$(git rev-parse --verify -q "${SHA_IN}^{commit}" 2>/dev/null)" || rosso "commit sconosciuto: $SHA_IN"
SHORT="$(git rev-parse --short "$SHA")"

# G1 — su main
git merge-base --is-ancestor "$SHA" origin/main || rosso "G1: $SHORT non e' su origin/main"

# G2 — solo avanzamento
PROD="$(git rev-parse --verify -q origin/prod)" || rosso "G2: origin/prod non esiste"
if [ "$PROD" = "$SHA" ]; then echo "[rilascio] origin/prod e' gia' su $SHORT — niente da fare"; exit 0; fi
git merge-base --is-ancestor "$PROD" "$SHA" || rosso "G2: origin/prod ($(git rev-parse --short "$PROD")) non e' antenato di $SHORT: servirebbe un force-push, che resta di Enzo"

# G3 — CI verde sul commit
if [ -n "${RILASCIO_CI_STATO:-}" ]; then STATO="$RILASCIO_CI_STATO"
else
  # Le corse gestite da GitHub (event "dynamic": Dependabot, Pages) non sono CI del progetto, come in ci-gate.sh e nel
  # deploy-watch: un loro rosso (per esempio «security_update_not_needed» dopo che un alert e' stato chiuso da un
  # override) non si supera con una corsa piu' recente e fermerebbe il rilascio per sempre.
  STATO="$(gh run list --commit "$SHA" --limit 100 --json status,conclusion,event \
    --jq '[.[]|select(.event!="dynamic")] as $r | "\($r|length) \([$r[]|select(.conclusion=="success" or .conclusion=="skipped" or .conclusion=="neutral")]|length) \([$r[]|select(.status!="completed")]|length) \([$r[]|select(.status=="completed" and .conclusion!="success" and .conclusion!="skipped" and .conclusion!="neutral")]|length)"' 2>/dev/null)" \
    || rosso "G3: gh non risponde, CI non verificabile"
fi
read -r TOT VERDI INCORSO ROSSE <<<"$STATO"
[ "${TOT:-0}" -gt 0 ] || rosso "G3: nessuna corsa di CI su $SHORT"
[ "$ROSSE" = 0 ]      || rosso "G3: $ROSSE corse rosse su $SHORT"
[ "$INCORSO" = 0 ]    || rosso "G3: $INCORSO corse ancora in volo su $SHORT: riprova quando finiscono"
[ "$VERDI" = "$TOT" ] || rosso "G3: corse verdi $VERDI su $TOT"
echo "[rilascio] G3 ok — CI $VERDI/$TOT verde su $SHORT"

# G4 — backup verificato < 24 ore
MARK="${RILASCIO_BACKUP_MARK:-$HOME/.claude/state/backup-verificato.heuresys_advanced}"
# Fresco = verificato da meno di 24 ore E il dump verificato (prima riga del marcatore) ha
# meno di 24 ore: un marcatore recente su un dump vecchio non e' un backup recente (17/11/2026).
giovane() { [ -f "$1" ] && [ "$(( $(date +%s) - $(stat -c %Y "$1") ))" -lt 86400 ]; }
fresco() { giovane "$MARK" && giovane "$(sed -n 1p "$MARK" 2>/dev/null)"; }
if ! fresco && [ -z "${RILASCIO_NO_RINNOVO:-}" ] && [ -f "$HOME/.claude/tools/backup-verificato.sh" ]; then
  bash "$HOME/.claude/tools/backup-verificato.sh" heuresys_advanced >/dev/null 2>&1 || true
fi
fresco || rosso "G4: nessun backup verificato di heuresys_advanced nelle ultime 24 ore"
echo "[rilascio] G4 ok — backup verificato ($(sed -n 1p "$MARK" 2>/dev/null | xargs -r basename))"

# G5 la fa arma-deploy.sh (scripts/lib/prova-catena.sh), anche in dry-run: e' l'atto unico che arma,
# quindi vale anche per la chiusura di sessione e per align-clones.
if [ -n "$DRY" ]; then
  bash "$ROOT/scripts/arma-deploy.sh" --sha "$SHA" --dry-run
  echo "[rilascio] DRY-RUN — guardie verdi, armerei origin/prod -> $SHORT"; exit 0
fi

# L'atto e' uno solo (#217 I4): arma-deploy.sh, sul commit verificato.
bash "$ROOT/scripts/arma-deploy.sh" --sha "$SHA" --why "${WHY:-rilascio $SHORT dal thread, guardie G1-G4 verdi, G5 nell atto}"
# Main resta fermo fino a DEPLOYATO (scripts/blocco-rilascio.sh, 2026-11-20): il deploy parte solo se
# origin/main e' ancora il commit armato. Non e' una guardia del rilascio: se il blocco non si scrive
# il rilascio resta armato, e lo si dice.
if [ -f "$ROOT/scripts/blocco-rilascio.sh" ]; then
  BLOCCO_GIT_DIR="$ROOT" bash "$ROOT/scripts/blocco-rilascio.sh" arma "$SHA" \
    || echo "[rilascio] ATTENZIONE: blocco di main non scritto, nessuno fermerà le unioni fino a DEPLOYATO" >&2
fi
echo "[rilascio] ora: bash scripts/verifica-deploy.sh (atteso DEPLOYATO su $SHORT) e la prova dal vivo"
