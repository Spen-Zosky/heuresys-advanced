#!/usr/bin/env bash
# ============================================================================
# scripts/ci/runner-job-avviato.sh — controllo di MACCHINA del runner di CI sulla VM di produzione.
#
# PERCHÉ (Enzo, 2026-12-09, «Allora solo vm»). L'interlock di db/scripts/ci-db-usa-e-getta.sh sta nel codice
# del repo: un ramo nato prima, un re-run o un workflow_dispatch porta con sé lo script vecchio, che parla
# con PostgreSQL senza porta, cioè con il cluster della PRODUZIONE (5432). Questo controllo sta sulla
# macchina e non nel ramo: il runner lo esegue prima del checkout di ogni job.
#
# COSA DECIDE, leggendo workflow e script AL COMMIT DELLA CORSA (repo pubblico, nessuna credenziale):
#   - job leggero (elenco LEGGERI) il cui blocco nel workflow non parla con il database: passa;
#   - ogni altro job: passa solo se la porta di CI della macchina è giusta, se quel cluster non contiene
#     database della produzione e se lo script del commit ha l'interlock e la porta su ogni comando.
# CHIUSO PER DIFETTO: dato mancante, GitHub che non risponde, job sconosciuto = job fermato.
#
# I passi `if: always()` girano anche dopo un rifiuto (actions/runner, JobExtension.cs), nella cartella
# lasciata dalla corsa prima. Per questo il rifiuto scrive in $GITHUB_ENV una porta morta e nessuna copia:
# `ci-db-usa-e-getta.sh rimuovi`, vecchio o nuovo, non trova niente da togliere.
#
# INSTALLAZIONE (non la fa nessuno script): copia in una cartella della macchina fuori da _work, poi
# ACTIONS_RUNNER_HOOK_JOB_STARTED=<percorso assoluto> e CI_PG_PORT/POSTGRES_PORT nell'ambiente del runner.
# L'argomento facoltativo è l'indirizzo del repo e serve solo alle prove: il runner non passa argomenti.
# ============================================================================
# Il runner lancia il controllo con `bash -e -o pipefail`: qui gli esiti dei grep si leggono uno per uno, e -e
# farebbe uscire al primo «non trovato» senza dire perché.
set +e
set -uo pipefail

REPO=Spen-Zosky/heuresys-advanced
ORIGINE="${1:-https://github.com/$REPO.git}"
LEGGERI=" atlas-freshness.yml:atlas-freshness attese-bloccanti.yml:censimento build-web.yml:build-web
 copertura-agente.yml:copertura-agente file-generati.yml:file-generati i18n-parity.yml:i18n-parity
 lint.yml:lint livello-agentico.yml:livello-agentico shell-tests.yml:shell-tests state-lint.yml:state-lint
 state-lint.yml:avviso test-integration.yml:test-integration typecheck.yml:typecheck "
PESANTI=" playwright-smoke.yml:playwright-smoke playwright-integrale.yml:playwright-integrale
 test-integration.yml:test-integration-meta "
PARLA_COL_DB='psql|createdb|dropdb|pg_dump|pg_restore|ci-db-usa-e-getta|migrate|db:|POSTGRES_(DB|DATABASE|PORT|USER|PASSWORD)|PGPORT|PGHOST|sudo'

TMP=""
pulisci() { [ -z "$TMP" ] || rm -rf "$TMP"; }
trap pulisci EXIT

ferma() {
  echo "::error title=Job fermato dal controllo del runner::$*"
  if [ -n "${GITHUB_ENV:-}" ]; then
    printf '%s\n' CI_DB_CORSA= CI_PG_PORT=1 POSTGRES_PORT=1 PGPORT=1 >> "$GITHUB_ENV"
  fi
  exit 1
}
passa() { echo "[controllo runner] via libera: $*"; exit 0; }

[ "${GITHUB_REPOSITORY:-}" = "$REPO" ] || ferma "repository inatteso: '${GITHUB_REPOSITORY:-}'"
[[ "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || ferma "GITHUB_SHA assente o malformato"
FLUSSO_SHA="${GITHUB_WORKFLOW_SHA:-$GITHUB_SHA}"
[[ "$FLUSSO_SHA" =~ ^[0-9a-f]{40}$ ]] || ferma "GITHUB_WORKFLOW_SHA malformato"
JOB="${GITHUB_JOB:-}"
[[ "$JOB" =~ ^[A-Za-z0-9_-]+$ ]] || ferma "GITHUB_JOB assente o malformato"
FLUSSO="${GITHUB_WORKFLOW_REF:-}"; FLUSSO="${FLUSSO%%@*}"; FLUSSO="${FLUSSO#"$REPO"/}"
[[ "$FLUSSO" =~ ^\.github/workflows/[A-Za-z0-9_-]+\.yml$ ]] || ferma "GITHUB_WORKFLOW_REF assente o malformato"

# --- i file al commit della corsa ---------------------------------------------------------------
TMP="$(mktemp -d)" && [ -n "$TMP" ] || ferma "nessuna cartella temporanea"
g() { GIT_TERMINAL_PROMPT=0 GIT_CONFIG_GLOBAL=/dev/null timeout 60 git -C "$TMP" -c credential.helper= "$@"; }
g init -q --bare || ferma "git non funziona"
scarica() {
  local i
  for i in 1 2 3; do
    g fetch -q --depth 1 "$ORIGINE" "$1" 2>/dev/null && return 0
    [ "$i" = 3 ] || sleep "$((i * 3))"
  done
  return 1
}
scarica "$GITHUB_SHA" || ferma "non riesco a leggere il commit ${GITHUB_SHA:0:8}: senza leggerlo non parte niente"
[ "$FLUSSO_SHA" = "$GITHUB_SHA" ] || scarica "$FLUSSO_SHA" || ferma "non riesco a leggere il workflow al commit ${FLUSSO_SHA:0:8}"
g show "$FLUSSO_SHA:$FLUSSO" > "$TMP/flusso.yml" 2>/dev/null || ferma "$FLUSSO non c'è al commit ${FLUSSO_SHA:0:8}"

senza_commenti() { grep -vE '^[[:space:]]*#' "$1" || true; }
senza_commenti "$TMP/flusso.yml" > "$TMP/flusso"
# Il blocco del job: dalla sua chiave (due spazi, sotto `jobs:`) alla chiave di pari livello successiva.
awk -v job="$JOB" '
  /^jobs:/ { j = 1; next }
  /^[^ ]/  { j = 0; b = 0 }
  j && /^  [A-Za-z0-9_-]+:/ { k = $1; sub(/:.*/, "", k); b = (k == job) }
  j && b { print }' "$TMP/flusso" > "$TMP/blocco"
[ -s "$TMP/blocco" ] || ferma "il job '$JOB' non c'è in $FLUSSO"

# --- job leggeri --------------------------------------------------------------------------------
NOME="$(basename "$FLUSSO"):$JOB"
leggero=no
case "$LEGGERI" in *[[:space:]]"$NOME"[[:space:]]*) leggero=si ;; esac
# `tree` è il workflow riusabile che confronta gli alberi: GITHUB_WORKFLOW_REF è quello di chi lo chiama.
if [ "$JOB" = tree ] && grep -qE '^[[:space:]]+uses: \./\.github/workflows/tree-gia-verificato\.yml[[:space:]]*$' "$TMP/blocco"; then
  g show "$FLUSSO_SHA:.github/workflows/tree-gia-verificato.yml" > "$TMP/tree.yml" 2>/dev/null || ferma "workflow tree assente"
  senza_commenti "$TMP/tree.yml" > "$TMP/blocco"
  leggero=si
fi
# Le variabili scritte prima di `jobs:` valgono per tutti i job: si guardano insieme al blocco.
sed '/^jobs:/,$d' "$TMP/flusso" | grep -vE '^[[:space:]]+- ' > "$TMP/testa"
# Solo «nessuna corrispondenza» (1) fa passare: un errore di grep (2) non è un via libera. Niente pipe: con
# pipefail un grep -q che esce presto farebbe fallire chi scrive, e il fallimento sembrerebbe un «non trovato».
grep -qE "$PARLA_COL_DB" "$TMP/testa" "$TMP/blocco"; rc=$?
if [ "$leggero" = si ] && [ "$rc" = 1 ]; then
  passa "$NOME non parla con il database"
fi

# --- job pesanti: solo quelli dell'elenco ---------------------------------------------------------
case "$PESANTI" in
  *[[:space:]]"$NOME"[[:space:]]*) ;;
  *) ferma "$NOME parla con il database e non è fra i job pesanti noti, oppure è un job nuovo da mettere in elenco" ;;
esac
PORTA="${CI_PG_PORT:-}"
[[ "$PORTA" =~ ^[0-9]+$ ]] || ferma "CI_PG_PORT assente dall'ambiente del runner"
case "$PORTA" in 5432|5435|6432) ferma "CI_PG_PORT=$PORTA è un cluster della produzione" ;; esac
[ "${POSTGRES_PORT:-}" = "$PORTA" ] || ferma "POSTGRES_PORT=${POSTGRES_PORT:-<vuoto>} diversa da CI_PG_PORT=$PORTA"
prod="$(cd / && timeout 20 sudo -n -u postgres psql -p "$PORTA" -tAc "SELECT count(*) FROM pg_database WHERE datname IN ('heuresys_advanced','heuresys_advanced_anteprima','heuresys_datastore')" 2>/dev/null)" \
  || ferma "il cluster di CI sulla porta $PORTA non risponde"
[ "$prod" = 0 ] || ferma "sulla porta $PORTA c'è un database della produzione"

S=db/scripts/ci-db-usa-e-getta.sh
g show "$GITHUB_SHA:$S" > "$TMP/script.sh" 2>/dev/null || ferma "$S non c'è al commit ${GITHUB_SHA:0:8}: il ramo va aggiornato con main"
senza_commenti "$TMP/script.sh" > "$TMP/script"
for c in crea controlla rimuovi; do
  grep -qE "^[[:space:]]*$c\)( shift;)? interlock; $c( \"\\\$@\")? ;;" "$TMP/script" \
    || ferma "al commit ${GITHUB_SHA:0:8} '$c' non passa dall'interlock: il ramo va aggiornato con main"
done
grep -qF 'PORTA="${CI_PG_PORT:-5432}"' "$TMP/script" || ferma "al commit ${GITHUB_SHA:0:8} lo script non usa CI_PG_PORT"
CLIENTE='(psql|createdb|dropdb|pg_dump|pg_restore)'
awk -v c="sudo .*$CLIENTE" '$0 ~ c && index($0, "-p \"$PORTA\"") == 0 { exit 3 }' "$TMP/script" \
  || ferma "al commit ${GITHUB_SHA:0:8} un comando verso PostgreSQL non porta la porta di CI"

# Il job stesso: prima crea la sua copia, poi la controlla, e solo dopo tocca il database; ogni cliente
# PostgreSQL scritto nel workflow porta la porta della corsa, e nessun passo diventa l'utente postgres.
awk -v c="(^|[^A-Za-z0-9_-])$CLIENTE " '
  /ci-db-usa-e-getta\.sh|migrate\.sh|pnpm (run )?db:|vitest run|playwright test|e2e-blocchi|pnpm dev/ || $0 ~ c {
    n++
    if (n == 1 && $0 !~ /run: bash db\/scripts\/ci-db-usa-e-getta\.sh crea /) { ko = 1; exit }
    if (n == 2 && $0 !~ /run: bash db\/scripts\/ci-db-usa-e-getta\.sh controlla *$/) { ko = 1; exit }
  }
  $0 ~ c && index($0, "-p \"$POSTGRES_PORT\"") == 0 { ko = 1; exit }
  /sudo .*postgres/ { ko = 1; exit }
  END { if (ko || n < 2) exit 3 }' "$TMP/blocco" \
  || ferma "$NOME al commit ${GITHUB_SHA:0:8} tocca PostgreSQL fuori dalla copia della corsa: il ramo va aggiornato con main"

# Le porte della produzione non compaiono in nessuna forma; l'unica ammessa è il valore di riserva, che non
# scatta perché POSTGRES_PORT è già stata controllata qui sopra. Il workflow non può ridefinire la porta.
sed 's/\${POSTGRES_PORT:-5432}//g' "$TMP/flusso" > "$TMP/porte" || ferma "lettura del workflow fallita"
grep -qE '(^|[^0-9])(5432|5435|6432)([^0-9]|$)' "$TMP/porte"; [ $? = 1 ] \
  || ferma "$FLUSSO ha scritta a mano la porta di un cluster della produzione: il ramo va aggiornato con main"
grep -qE "(POSTGRES_PORT|PGPORT|CI_PG_PORT)[\"']?[[:space:]]*(:|=[^%])" "$TMP/porte"; [ $? = 1 ] \
  || ferma "$FLUSSO ridefinisce la porta del database"
[ -z "${GITHUB_ENV:-}" ] || printf 'PGPORT=%s\n' "$PORTA" >> "$GITHUB_ENV"
passa "$NOME al commit ${GITHUB_SHA:0:8} usa il cluster di CI sulla porta $PORTA"
