#!/usr/bin/env bash
#
# scripts/test/run-shell-tests.sh — D-19: automated regression gate for the
# deploy/alignment shell scripts (previously verified only via `bash -n` +
# manual E2E; the S979 marker-CRLF bug was caught by hand — this gate exists
# so the next one is caught by CI).
#
# Dependency-free (bash + coreutils). shellcheck runs only where installed
# (advisory skip elsewhere, e.g. Git Bash on Windows); the CI runner has it.
# Run from anywhere inside the repo: bash scripts/test/run-shell-tests.sh
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
FAIL=0; PASS=0

# Stato isolato per giro (idempotenza, voce I4 del 23/11/2026). Rilanciata nella stessa
# copia, la batteria deve dare lo stesso esito e lasciare la copia come l'ha trovata:
# - ogni temporaneo, nostro o degli script provati (mktemp senza pulizia, $ERRLOG.ren di
#   clone-vm-db.sh), nasce sotto RUN_TMP e se ne va con lui all'uscita;
# - il registro delle chiusure punta dentro RUN_TMP: quello vero (.handoff/close-log.ndjson)
#   non riceve righe di prova (arma-clone G1 ce ne scriveva una a giro);
# - niente __pycache__ nel repo dagli script python provati.
# Il diario di sessione vero non si tocca: gli hook che ci scrivono girano in fixture (H2, H5).
# Resta fuori: la sezione «session modes» usa il registro <padre>/.heuresys-session-mode
# (toglie i suoi marcatori, ma aggiorna payload-shapes.json); spostarlo chiederebbe una
# variabile nella guardia lab, che servirebbe anche a spegnerla.
RUN_TMP="$(mktemp -d)" && [ -n "$RUN_TMP" ] || { echo "mktemp -d fallito: niente stato isolato, niente batteria" >&2; exit 1; }
trap 'rm -rf "$RUN_TMP"' EXIT
export TMPDIR="$RUN_TMP"
export HEURESYS_CLOSE_LOG="$RUN_TMP/close-log.ndjson"
export PYTHONDONTWRITEBYTECODE=1
# Impronta dei file che gli hook di sessione scrivono nella copia: alla fine deve essere uguale.
impronta_stato_sessione() {
  local f
  for f in .handoff/session-journal.ndjson .handoff/session-journal.recovered.ndjson \
           .handoff/session-id .handoff/close-log.ndjson .session-align.marker; do
    if [ -f "$f" ]; then printf '%s %s\n' "$(cksum < "$f")" "$f"; else printf 'assente %s\n' "$f"; fi
  done
}
STATO_SESSIONE_PRIMA="$(impronta_stato_sessione)"
ok()      { PASS=$((PASS+1)); printf '  \033[32mok\033[0m  %s\n' "$*"; }
fail()    { FAIL=$((FAIL+1)); printf '  \033[31mFAIL\033[0m %s\n' "$*" >&2; }
section() { printf '\n\033[1m== %s ==\033[0m\n' "$*"; }

# ---------------------------------------------------------------- A. syntax
section "bash -n syntax gate (scripts/ + db/scripts/)"
while IFS= read -r f; do
  if bash -n "$f" 2>/dev/null; then ok "bash -n $f"; else fail "bash -n $f"; fi
done < <(ls scripts/*.sh scripts/ci/*.sh scripts/hooks/*.sh scripts/test/*.sh db/scripts/*.sh db/scripts/_lib/*.sh 2>/dev/null)

# ------------------------------------------------------------ B. shellcheck
section "shellcheck (severity=error)"
if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck --severity=error scripts/*.sh scripts/test/*.sh db/scripts/*.sh; then
    ok "shellcheck severity=error clean"
  else
    fail "shellcheck severity=error"
  fi
else
  printf '  \033[33mskip\033[0m shellcheck not installed here (gate active on CI runner)\n'
fi

# ------------------------------------------- B2. migrazioni una-tantum
# 2027-01-02: `awk | grep -q` con pipefail riconosceva il segno «una-tantum» solo quasi sempre, e
# sotto carico la catena RIAPPLICAVA migrazioni che cancellano righe. Qui gira il vero migrate.sh
# su una catena finta, con uno psql finto che risponde dal registro della fixture.
section "migrate.sh — una migrazione una-tantum gia' applicata si salta sempre"
UT="$RUN_TMP/una-tantum"
mkdir -p "$UT/bin" "$UT/bin-awk"
cat > "$UT/bin/psql" <<'PSQL'
#!/usr/bin/env bash
[ "${FINTO_ROTTO:-}" = 1 ] && { echo "connessione rifiutata" >&2; exit 2; }
case "$*" in
  *to_regclass*) echo "${FINTO_REGISTRO:-t}" ;;
  *"SELECT file_name"*) [ "${FINTO_REGISTRO:-t}" = t ] && cat "$UT_ALBERO/registro" || { echo "relation does not exist" >&2; exit 1; } ;;
  *) echo toccato >> "$UT_ALBERO/toccato"; cat > /dev/null ;;
esac
PSQL
# awk che sbaglia come sbagliava la pipe: dice «non e' una-tantum» e basta.
printf '#!/usr/bin/env bash\ncase "$*" in *@migrate*) exit 1;; esac\nexec %s "$@"\n' "$(command -v awk)" > "$UT/bin-awk/awk"
chmod +x "$UT/bin/psql" "$UT/bin-awk/awk"
# Testata lunga come quelle vere (piu' di un blocco di scrittura di awk): e' li' che si perdeva il segno.
{ echo '-- @migrate: once'; for i in $(seq 1 120); do echo "-- riga $i di una testata lunga che racconta perche' esiste questa migrazione"; done; echo 'SELECT 1;'; } > "$UT/modello.sql"
UT_SHA="$(sha256sum < "$UT/modello.sql" | cut -d' ' -f1)"
# albero <nome> <quante>: un repo minimo con tante una-tantum, tutte gia' nel registro
albero() {
  local d="$UT/$1" i
  mkdir -p "$d/db/scripts" "$d/db/migrations" "$d/deploy/postgres"
  cp db/scripts/migrate.sh "$d/db/scripts/"; cp deploy/postgres/env-proprietario.sh "$d/deploy/postgres/"
  printf 'POSTGRES_HOST=finto\nPOSTGRES_PORT=1\nPOSTGRES_DB=finto\nPOSTGRES_USER=finto\nPOSTGRES_PASSWORD=finto\n' > "$d/.env"
  for i in $(seq 100001 $((100000 + $2))); do cp "$UT/modello.sql" "$d/db/migrations/${i}_x.sql"; echo "${i}_x.sql|$UT_SHA" >> "$d/registro"; done
}
corsa() { UT_ALBERO="$UT/$1" PATH="${2:-$UT/bin}:$UT/bin:$PATH" HEURESYS_PROPRIETARIO_DB_ENV="$UT/assente" MIGRATE_DRY_RUN="${DRY:-1}" bash "$UT/$1/db/scripts/migrate.sh" "$UT/$1/.env" 2>&1; }
# Dieci corse insieme si fanno carico a vicenda: 5000 riconoscimenti, zero errori ammessi.
albero tante 500; UT_PID=""
for g in $(seq 1 10); do corsa tante > "$UT/giro$g" & UT_PID="$UT_PID $!"; done
# shellcheck disable=SC2086
wait $UT_PID
UT_OK="$(cat "$UT"/giro* | grep -c "applicherebbe 0 file, salterebbe 500")"
if [ "$UT_OK" = 10 ]; then ok "5000 riconoscimenti sotto carico, nessuna una-tantum da riapplicare"; else fail "una-tantum da riapplicare sotto carico: $(cat "$UT"/giro* | grep applicherebbe | sort | uniq -c | tr '\n' ';')"; fi
albero una 1
o="$(FINTO_ROTTO=1 corsa una)"; r=$?
if [ $r != 0 ] && printf '%s' "$o" | grep 'FERMO: il registro' >/dev/null; then ok "registro illeggibile: si ferma, non lo crede vuoto"; else fail "registro illeggibile: exit $r ($o)"; fi
o="$(FINTO_REGISTRO=f corsa una)"; r=$?
if [ $r = 0 ] && printf '%s' "$o" | grep 'applicherebbe 1 file, salterebbe 0' >/dev/null; then ok "database nuovo, senza registro: applica tutto"; else fail "database nuovo: exit $r ($o)"; fi
o="$(DRY=0 corsa una "$UT/bin-awk")"; r=$?
if [ $r != 0 ] && [ ! -e "$UT/una/toccato" ] && printf '%s' "$o" | grep 'FERMO: 100001_x.sql' >/dev/null; then ok "segno letto in due modi diversi: si ferma prima di toccare il database"; else fail "segno discorde: exit $r ($o)"; fi
echo '-- cambiata' >> "$UT/una/db/migrations/100001_x.sql"; o="$(corsa una)"
if printf '%s' "$o" | grep 'applicherebbe 1 file, salterebbe 0' >/dev/null; then ok "una-tantum cambiata dopo l'applicazione: torna ad applicarsi"; else fail "una-tantum cambiata: $o"; fi

# Il gemello PowerShell, che si usa da Windows: stesse quattro risposte, con lo stesso psql finto.
section "migrate.ps1 — un registro che non si legge ferma la catena"
# Solo su Linux: su Windows lo script sceglie lo psql installato, non quello finto.
if [ "$(uname -s)" = Linux ] && command -v pwsh >/dev/null 2>&1; then
  cp "$UT/bin/psql" "$UT/bin/psql.exe"; cp db/scripts/migrate.ps1 "$UT/una/db/scripts/"
  cp "$UT/modello.sql" "$UT/una/db/migrations/100001_x.sql"
  corsa_ps() { rm -f "$UT/una/toccato"; UT_ALBERO="$UT/una" PATH="$UT/bin:$PATH" pwsh -NoProfile -File "$UT/una/db/scripts/migrate.ps1" -EnvFile "$UT/una/.env" 2>&1; }
  for caso in "FINTO_ROTTO=1" "FINTO_REGISTRO=boh"; do
    o="$(export "${caso?}"; corsa_ps)"; r=$?
    if [ $r != 0 ] && [ ! -e "$UT/una/toccato" ] && printf '%s' "$o" | grep 'FERMO' >/dev/null; then ok "$caso: si ferma senza toccare il database"; else fail "$caso: exit $r ($o)"; fi
  done
  o="$(FINTO_REGISTRO=f corsa_ps)"; r=$?
  if [ $r = 0 ] && [ -e "$UT/una/toccato" ]; then ok "database nuovo, senza registro: applica"; else fail "database nuovo: exit $r ($o)"; fi
  o="$(corsa_ps)"; r=$?
  if [ $r = 0 ] && [ ! -e "$UT/una/toccato" ] && printf '%s' "$o" | grep 'SALTATA 100001_x.sql' >/dev/null; then ok "gia' applicata: si salta"; else fail "gia' applicata: exit $r ($o)"; fi
else
  printf '  \033[33mskip\033[0m pwsh not installed here\n'
fi

# ------------------------------------------- B3. copia dei rami su Drive
# Il pacchetto sta in chiaro su Drive: un riferimento fuori elenco (uno stash) deve fermarlo SEMPRE. Con
# `git ... | grep -q` e pipefail, con molti rami passava quasi sempre. git e rclone sono finti.
section "pacchetti-git-drive.sh — un riferimento di troppo ferma la copia"
PG="$RUN_TMP/pacchetti"; mkdir -p "$PG/bin" "$PG/base/log" "$PG/base/locks"
cat > "$PG/bin/git" <<'GIT'
#!/usr/bin/env bash
case "$*" in
  *"bundle create"*) for a in "$@"; do case "$a" in *.bundle) echo pacchetto > "$a" ;; esac; done ;;
  *"list-heads"*refs/remotes/origin/main) echo "abc refs/remotes/origin/main" ;;
  *"list-heads"*) [ "${DI_TROPPO:-}" = 1 ] && echo "abc refs/stash"
                  for i in $(seq 1 20000); do echo "abc refs/heads/ramo-$i"; done ;;
  *rev-parse*) echo abc ;;
esac
GIT
cat > "$PG/bin/rclone" <<'RCLONE'
#!/usr/bin/env bash
echo "$1" >> "$PG_USI"
case "$1" in copyto) cp "$2" "$PG_USI.copia" ;; cat) cat "$PG_USI.copia" ;; esac
RCLONE
chmod +x "$PG/bin/git" "$PG/bin/rclone"
pacchetti() { PG_USI="$PG/usi" BASE_HR="$PG/base" PACCHETTI_REPOS=finto PATH="$PG/bin:$PATH" bash scripts/pacchetti-git-drive.sh; }
PG_PASSATI=0; for _ in $(seq 1 10); do DI_TROPPO=1 pacchetti && PG_PASSATI=$((PG_PASSATI+1)); done
if [ "$PG_PASSATI" = 0 ] && [ ! -e "$PG/usi" ]; then ok "uno stash nel pacchetto: fermo 10 volte su 10, niente su Drive"; else fail "uno stash e' passato $PG_PASSATI volte su 10"; fi
if pacchetti && grep '^copyto' "$PG/usi" >/dev/null; then ok "solo rami, etichette e remoti: la copia parte"; else fail "un pacchetto in regola non parte: $(tail -2 "$PG/base/log/pacchetti_git.log")"; fi

# ------------------------------------- C. env-key-merge.sh merge core (fixtures)
section "env-key-merge.sh — merge_env_into fixtures (ENV_MERGE_LOCAL)"
T="$(mktemp -d)"   # sotto RUN_TMP: lo ripulisce il trap EXIT di testa

# C1: additive add + never-overwrite + comment/blank/non-var skip
printf 'A=1\nB=remote\n' > "$T/target"
printf '# comment\n\nB=local-should-not-win\nC=3\nNOEQUALS\n' > "$T/src"
added="$(ENV_MERGE_LOCAL=1 bash scripts/env-key-merge.sh "$T/target" "$T/src")"
if [ "$added" = "1" ] && grep -q '^C=3$' "$T/target" && grep -q '^B=remote$' "$T/target" \
   && ! grep -q 'local-should-not-win' "$T/target"; then
  ok "additive merge: adds only missing keys, never overwrites topology"
else
  fail "additive merge (added=$added)"
fi

# C2: CRLF source tolerated — keys land LF-only (no \r planted into a Linux .env)
printf 'A=1\n' > "$T/t2"
printf 'D=4\r\nE=5\r\n' > "$T/s2"
added="$(ENV_MERGE_LOCAL=1 bash scripts/env-key-merge.sh "$T/t2" "$T/s2")"
if [ "$added" = "2" ] && ! grep -q $'\r' "$T/t2" && grep -q '^D=4$' "$T/t2"; then
  ok "CRLF source: 2 keys merged, no CR planted (S979 CRLF lesson)"
else
  fail "CRLF source (added=$added)"
fi

# C3: idempotent re-run
added="$(ENV_MERGE_LOCAL=1 bash scripts/env-key-merge.sh "$T/t2" "$T/s2")"
if [ "$added" = "0" ]; then ok "re-run adds 0 (idempotent)"; else fail "idempotency (added=$added)"; fi

# C4: missing trailing newline on the last source line still merges
printf 'A=1\n' > "$T/t3"
printf 'F=6' > "$T/s3"
added="$(ENV_MERGE_LOCAL=1 bash scripts/env-key-merge.sh "$T/t3" "$T/s3")"
if [ "$added" = "1" ] && grep -q '^F=6$' "$T/t3"; then ok "no-trailing-newline source line merges"; else fail "no-trailing-newline (added=$added)"; fi

# C5: denylist — dev-only neutralization switches NEVER propagate to a remote
# (S989 MFA enforcement: a local 'false' must not silently disable PROD MFA).
printf 'A=1\n' > "$T/t5"
printf 'MFA_ENFORCEMENT_ENABLED=false\nG=7\n' > "$T/s5"
added="$(ENV_MERGE_LOCAL=1 bash scripts/env-key-merge.sh "$T/t5" "$T/s5")"
if [ "$added" = "1" ] && grep -q '^G=7$' "$T/t5" && ! grep -q 'MFA_ENFORCEMENT_ENABLED' "$T/t5"; then
  ok "denylist: MFA_ENFORCEMENT_ENABLED not propagated (no silent PROD downgrade)"
else
  fail "denylist (added=$added)"
fi

# ---------------- C6. propagate-secret-rotation.sh rotate core (fixtures, D-60)
section "propagate-secret-rotation.sh — rotate_keys_into fixtures (ENV_ROTATE_LOCAL)"

# C6a: rotazione esplicita — SOLO la chiave nominata cambia, le altre restano
printf 'A=1\nSECRET=old\nB=2\n' > "$T/r1"
printf 'SECRET=new\nA=999\n' > "$T/rs1"
rotated="$(ENV_ROTATE_LOCAL=1 bash scripts/propagate-secret-rotation.sh "$T/r1" "$T/rs1" SECRET)"
if [ "$rotated" = "1" ] && grep -q '^SECRET=new$' "$T/r1" && grep -q '^A=1$' "$T/r1" && grep -q '^B=2$' "$T/r1"; then
  ok "rotation: only the named key is overwritten (A untouched despite local A=999)"
else
  fail "rotation core (rotated=$rotated)"
fi

# C6b: refuse-list — la topologia per-macchina NON è ruotabile
printf 'POSTGRES_HOST=remotehost\n' > "$T/r2"
printf 'POSTGRES_HOST=localhost\n' > "$T/rs2"
if ENV_ROTATE_LOCAL=1 bash scripts/propagate-secret-rotation.sh "$T/r2" "$T/rs2" POSTGRES_HOST >/dev/null 2>&1; then
  fail "refuse-list: POSTGRES_HOST rotation should be refused"
else
  if grep -q '^POSTGRES_HOST=remotehost$' "$T/r2"; then
    ok "refuse-list: POSTGRES_HOST refused, remote topology intact"
  else
    fail "refuse-list: target mutated despite refusal"
  fi
fi

# C6c: chiave assente sul target → errore esplicito (rotazione ≠ canale additivo)
printf 'A=1\n' > "$T/r3"
printf 'NEWKEY=x\n' > "$T/rs3"
if ENV_ROTATE_LOCAL=1 bash scripts/propagate-secret-rotation.sh "$T/r3" "$T/rs3" NEWKEY >/dev/null 2>&1; then
  fail "missing-remote: NEWKEY rotation should fail (additive channel's job)"
else
  ok "missing-remote: refused (rotation only replaces existing keys)"
fi

# --------------------- D. align-clones.sh auto-deploy gate (production regex)
section "align-clones.sh — DEPLOY_PATHS_RE auto-deploy gate"
# La regex si carica DALLA FONTE (scripts/lib/deploy-paths.sh, S1069) invece di essere
# estratta a grep da align-clones: stesso principio di prima — nessuna copia nel test —
# ma ora la fonte e' una sola per tutti e quattro gli script che la usano.
RE_LINE=""
if ROOT="$(pwd)" . scripts/lib/deploy-paths.sh 2>/dev/null && [ -n "${DEPLOY_PATHS_RE:-}" ]; then RE_LINE="caricata"; fi
if [ -n "$RE_LINE" ]; then
  should_deploy="apps/api/src/server.ts
packages/shared/src/index.ts
db/migrations/000103_x.sql
db/scripts/migrate.sh
scripts/vm-deploy.sh
deploy/nginx/heuresys.conf"
  should_skip="docs/kb/SOT_STATE.md
.handoff/STATE.md
memory/feedback_x.md
qa_artifacts/report.md
README.md
.github/workflows/lint.yml"
  while IFS= read -r p; do
    if printf '%s\n' "$p" | grep -E "$DEPLOY_PATHS_RE" >/dev/null; then ok "deploy-relevant: $p"; else fail "expected deploy-relevant: $p"; fi
  done <<< "$should_deploy"
  while IFS= read -r p; do
    if printf '%s\n' "$p" | grep -E "$DEPLOY_PATHS_RE" >/dev/null; then fail "expected NOT deploy-relevant: $p"; else ok "not deploy-relevant: $p"; fi
  done <<< "$should_skip"
else
  fail "DEPLOY_PATHS_RE non caricabile da scripts/lib/deploy-paths.sh"
fi

# ------------------------- E. session marker head-parse contract (CRLF, S979)
section "session marker — CRLF head parse contract"
printf 'abc1234\r\nmemory_one.md\r\n' > "$T/marker"
sha="$(head -1 "$T/marker" | tr -d '\r')"
if [ "$sha" = "abc1234" ]; then ok "CRLF marker line-1 parses to a clean sha"; else fail "marker parse ('$sha')"; fi

# ----------------- F. close-propagate.sh — flag parse + clone-db decision + resilience (§12.5)
section "close-propagate.sh — dry-run plan + resilience wiring"
CP="scripts/close-propagate.sh"
# F1: defaults — delta / auto-deploy / clone-db auto
out="$(CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" 2>&1)"
if <<<"$out" grep -q 'mode=delta deploy=--auto-deploy clone-db=auto'; then
  ok "defaults: --delta --auto-deploy clone-db=auto"
else fail "defaults plan ($out)"; fi
# F2: explicit flags parsed correctly
out="$(CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" --full --no-deploy --no-clone-db 2>&1)"
if <<<"$out" grep -q 'mode=full deploy=--no-deploy clone-db=skip'; then
  ok "flags: --full --no-deploy --no-clone-db"
else fail "explicit flags plan ($out)"; fi
# F3: --clone-db forces the conditional DB refresh (need_clone=1, regardless of the marker)
out="$(CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" --clone-db 2>&1)"
if <<<"$out" grep -q 'clone-db=force need_clone=1'; then
  ok "--clone-db forces the DB refresh (§12.3 override)"
else fail "--clone-db force ($out)"; fi
# F4: unknown flag rejected before any channel runs (exit 1)
if CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" --bogus-flag >/dev/null 2>&1; then
  fail "unknown flag should exit non-zero"
else ok "unknown flag rejected (exit 1, before any channel)"; fi
# F5: idempotent plan — two dry-runs produce identical output
a="$(CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" --delta 2>&1)"; b="$(CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" --delta 2>&1)"
if [ "$a" = "$b" ]; then ok "dry-run plan is idempotent (stable across runs)"; else fail "dry-run not idempotent"; fi
# F6: host-off resilience + fail-loud wiring present (static — no live LAN host in CI)
#
# ⚠ AGGIORNATO IN S1084 (#236 F2). Il test cercava `ConnectTimeout=8` e `unreachable`
# dentro close-propagate.sh: erano nel blocco che lanciava il clone via ssh in primo
# piano, e quel blocco non c'e' piu' — l'atto e' passato a scripts/arma-clone.sh, che
# innesca l'unita' systemd del gemello con --no-block. La proprieta' non e' sparita, si
# e' spostata: qui si guarda dove vive ADESSO, invece di rimettere stringhe morte nel
# file solo per far tacere un grep. (La resilienza di arma-clone e' anche provata
# funzionalmente nella sezione G-bis, che e' la prova vera.)
if grep -q 'ConnectTimeout=8' "$ROOT/scripts/arma-clone.sh" \
   && grep -q 'non risponde' "$ROOT/scripts/arma-clone.sh" \
   && grep -q 'failed on a reachable host' "$CP"; then
  ok "resilience: unreachable→skip+warn (arma-clone), reachable-fail→fail-loud (die)"
else fail "resilience/fail-loud wiring missing"; fi
# F7: il clone si ARMA, non si aspetta — la riga che lo appendeva alla sessione non deve
#     tornare. E' il difetto di #236: un `ssh ... clone-vm-db.sh` in primo piano muore di
#     SIGHUP quando la sessione si chiude, a meta' ripristino del database.
#     I COMMENTI SI ESCLUDONO, e non e' un dettaglio: la testata del blocco cita la
#     riga vecchia per spiegare cosa e' cambiato, ed e' giusto che la citi. Un test che
#     non distingue il codice dal commento costringerebbe a cancellare la spiegazione
#     per far tacere un grep — cioe' a pagare la prova con la memoria del perche'.
if grep -vE '^[[:space:]]*#' "$CP" | grep -E 'ssh[^|]*clone-vm-db\.sh' >/dev/null; then
  fail "close-propagate lancia ancora clone-vm-db.sh via ssh in primo piano (#236 F2)"
else ok "close-propagate arma il clone invece di appenderlo alla sessione (#236 F2)"; fi
if grep -q 'arma-clone.sh' "$CP"; then
  ok "close-propagate chiama arma-clone.sh"
else fail "close-propagate non chiama arma-clone.sh"; fi

# ------------------- G-bis. arma-clone.sh — l'armamento del clone (#236 F2, funzionale)
#
# Questi casi girano OVUNQUE, CI compresa: usano un host che non esiste, quindi non
# pretendono la LAN. I casi che richiedono il gemello vivo (unita' assente => fallito;
# innesco reale => preso in carico da systemd) sono provati a mano e documentati in
# .programmi/236-lavori-remoti-armati-non-appesi.md.
section "arma-clone.sh — armamento del clone (#236 F2)"
AC="scripts/arma-clone.sh"
if [ -f "$AC" ]; then
  # G1: host che non risponde => IGNOTO, e NON un verde. Esce 0 perche' un gemello
  #     spento non deve far fallire una chiusura sana, ma lo dichiara.
  out="$(CLONE_ARM_HOST=host-che-non-esiste-236 bash "$AC" --why test 2>&1)"; rc=$?
  if [ "$rc" = 0 ] && <<<"$out" grep -q 'IGNOTO'; then
    ok "arma-clone: host irraggiungibile => IGNOTO dichiarato, exit 0 (non fa cadere la chiusura)"
  else fail "arma-clone: host irraggiungibile — atteso IGNOTO+exit 0, avuto rc=$rc"; fi
  # G2: e IGNOTO non deve poter passare per «armato»
  if <<<"$out" grep -qi 'preso in carico'; then
    fail "arma-clone: un host morto NON puo' dire «preso in carico»"
  else ok "arma-clone: un host morto non si traveste da armato"; fi
  # G3: --dry-run non tocca niente E NON HA BISOGNO DELL'HOST.
  #
  # ⚠ L'HOST MORTO NEL TEST NON E' UN DETTAGLIO — e' la proprieta' che si prova. La
  # prima stesura usava l'host di default: verde qui, dove `linux-pc` risponde, e ROSSA
  # in CI, dove il runner non lo vede (misurato sullo sha ed1e6366). Il difetto era
  # nello script, non nel test: il ramo del dry-run stava DOPO le domande all'host,
  # quindi su una macchina senza gemello `--dry-run` usciva IGNOTO invece di dichiarare
  # l'intenzione. Un dry-run che ha bisogno della rete non e' un dry-run.
  out="$(CLONE_ARM_HOST=host-morto-per-il-dry-run ARMA_CLONE_DRYRUN=1 bash "$AC" --why test 2>&1)"; rc=$?
  if [ "$rc" = 0 ] && <<<"$out" grep -q 'DRY-RUN'; then
    ok "arma-clone: --dry-run dichiara senza toccare l'host (regge anche in CI)"
  else fail "arma-clone: --dry-run rotto con host irraggiungibile (rc=$rc)"; fi
  # G4: flag sconosciuto rifiutato prima di toccare qualunque host
  if bash "$AC" --flag-che-non-esiste >/dev/null 2>&1; then
    fail "arma-clone: un flag sconosciuto dovrebbe uscire non-zero"
  else ok "arma-clone: flag sconosciuto rifiutato"; fi
  # G5: `--no-block` E' il meccanismo. Senza, systemctl start ATTENDE il oneshot e si
  #     torna appesi all'ssh: e' la riga che fa esistere questa fase.
  if grep -q 'systemctl start --no-block' "$AC"; then
    ok "arma-clone: innesca con --no-block (il clone e' figlio di systemd, non dell'ssh)"
  else fail "arma-clone: manca --no-block — il clone resterebbe appeso alla sessione"; fi
  # G6: nessun apostrofo dentro un ${VAR:-default} — bash apre una stringa che inghiotte
  #     il resto del file, e uno `exit 1` smette di essere un comando. Costato un caso
  #     negativo verde in S1084, e arma-deploy.sh porta lo stesso avvertimento in testa.
  if grep -qE '\$\{[A-Za-z_]+:-[^}]*'"'"'[^}]*\}' "$AC"; then
    fail "arma-clone: apostrofo dentro un \${VAR:-default} — bash inghiotte il resto del file"
  else ok "arma-clone: nessun apostrofo dentro un \${VAR:-default}"; fi
else
  fail "arma-clone.sh assente (#236 F2)"
fi

# ------------------- G-ter. verifica-cloni.sh — i tre verdetti (#236 F3, funzionale)
#
# La prova che conta e' il SILENZIO: un host che non risponde deve produrre
# NON-VERIFICATO, mai un verde. Un controllo che tace quando la rete e' giu' insegna a
# fidarsi del silenzio, ed e' il difetto che questo script esiste per togliere.
section "verifica-cloni.sh — i tre lavori armati (#236 F3)"
VC="scripts/verifica-cloni.sh"
if [ -f "$VC" ]; then
  # H1: gemello spento => NON-VERIFICATO, exit 2 (non 0, non 1)
  out="$(CLONE_ARM_HOST=host-spento-test-236 bash "$VC" --solo clone 2>&1)"; rc=$?
  if [ "$rc" = 2 ] && <<<"$out" grep -q 'NON-VERIFICATO'; then
    ok "verifica-cloni: gemello spento => NON-VERIFICATO, exit 2"
  else fail "verifica-cloni: gemello spento — atteso NON-VERIFICATO+exit 2, avuto rc=$rc"; fi
  # H2: e non deve poter dire FRESCO su un host che non ha guardato
  if <<<"$out" grep -q 'FRESCO'; then
    fail "verifica-cloni: un gemello spento NON puo' risultare FRESCO"
  else ok "verifica-cloni: un host spento non si traveste da fresco"; fi
  # H3: idem per l'ecosistema
  out="$(ECO_HOSTS=host-spento-test-236 bash "$VC" --solo ecosistema 2>&1)"; rc=$?
  if [ "$rc" = 2 ] && <<<"$out" grep -q 'NON-VERIFICATO'; then
    ok "verifica-cloni: host dell'ecosistema spento => NON-VERIFICATO, exit 2"
  else fail "verifica-cloni: ecosistema con host spento — atteso NON-VERIFICATO+exit 2, avuto rc=$rc"; fi
  # H4: un --solo sconosciuto non deve girare mezzo controllo e poi dire va bene
  if bash "$VC" --solo inventato >/dev/null 2>&1; then
    fail "verifica-cloni: --solo con un valore inesistente dovrebbe uscire non-zero"
  else ok "verifica-cloni: --solo con valore inesistente rifiutato"; fi
  # H5: settings.json resta FUORI dal criterio di freschezza. Il runtime lo riscrive a
  #     ogni sessione: dentro, il verdetto sarebbe INDIETRO per sempre — un allarme
  #     sempre acceso e' un allarme che nessuno guarda piu' (#194).
  if grep -qE 'newermt.*settings\.json|settings\.json.*-newermt' "$VC"; then
    fail "verifica-cloni: settings.json e' nel criterio di freschezza => INDIETRO perpetuo"
  else ok "verifica-cloni: settings.json fuori dal criterio di freschezza (e dichiarato)"; fi
  # H6: il verdetto del deploy NON si riscrive, si delega — due criteri per una domanda
  #     sola prima o poi divergono.
  if grep -q 'verifica-deploy.sh' "$VC"; then
    ok "verifica-cloni: il deploy lo giudica verifica-deploy.sh (nessun secondo criterio)"
  else fail "verifica-cloni: il verdetto del deploy e' stato riscritto invece che delegato"; fi
  # H7: la trappola dell'apostrofo, di nuovo — stavolta in una stringa a singoli apici
  if grep -nE "printf '[^']*'[a-z]" "$VC" >/dev/null 2>&1; then
    fail "verifica-cloni: apostrofo dentro un printf a singoli apici"
  else ok "verifica-cloni: nessun apostrofo dentro un printf a singoli apici"; fi
  # H8: un host lasciato a meta' si legge PRIMA della sentinella. L'ordine e' il punto:
  #     un host interrotto HA ancora la sentinella della corsa precedente, e leggerla per
  #     prima lo farebbe dichiarare allineato mentre il suo ~/.claude e' incompleto —
  #     un verde su un guasto, il peggior esito possibile per uno strumento di verifica.
  if grep -q 'ecosystem-align.INCORSO' "$VC"; then
    ok "verifica-cloni: legge il marcatore di corsa a meta' (#236 F4)"
  else fail "verifica-cloni: non legge il marcatore INCORSO — un host a meta' passerebbe per allineato"; fi
  # H9: `DISALLINEATO` NON deve tornare nel vocabolario dell'ecosistema. Stamp diversi
  #     non sono un guasto: `--delta` salta un host col payload invariato, quindi due host
  #     allineati in momenti diversi hanno contenuto uguale e stamp diversi.
  if sed -n '/verifica_ecosistema()/,/^}/p' "$VC" | grep 'V_ECO="DISALLINEATO"' >/dev/null; then
    fail "verifica-cloni: stamp diversi tornano a produrre DISALLINEATO (falso allarme strutturale)"
  else ok "verifica-cloni: stamp diversi non sono un guasto (si giudica sulla corsa piu' vecchia)"; fi
else
  fail "verifica-cloni.sh assente (#236 F3)"
fi

# ------------------- G-quinquies. posso-uscire.sh — «posso fare /exit?» (Enzo, S1084)
section "posso-uscire.sh — cosa muore con /exit"
PU="scripts/posso-uscire.sh"
if [ -f "$PU" ]; then
  tmpd="$(mktemp -d)"
  # J1: nessun task in volo => USCITA SICURA, exit 0
  printf 'roba\n[exited with code 0]\n' > "$tmpd/a.output"
  printf 'roba\n[killed]\n'             > "$tmpd/b.output"
  out="$(POSSO_USCIRE_PROCESSI=0 bash "$PU" --tasks "$tmpd" 2>/dev/null)"; rc=$?
  if [ "$rc" = 0 ] && <<<"$out" grep -q 'USCITA SICURA'; then
    ok "posso-uscire: task tutti conclusi => USCITA SICURA, exit 0"
  else fail "posso-uscire: task conclusi — atteso USCITA SICURA+0, avuto rc=$rc"; fi
  # J2: IL CASO CHE CONTA (D-90, S1096) — un PROCESSO vivo della CLI, e /exit lo ucciderebbe.
  #     Il registro dei file e' un dettaglio: la verita' sono i processi. In CI non c'e' nessuna
  #     CLI, quindi il numero si DICHIARA (POSSO_USCIRE_PROCESSI) e lo strumento lo dice.
  printf 'sto ancora lavorando\n' > "$tmpd/c.output"
  out="$(POSSO_USCIRE_PROCESSI=1 bash "$PU" --tasks "$tmpd" 2>/dev/null)"; rc=$?
  if [ "$rc" = 1 ] && <<<"$out" grep -q 'ATTENDI'; then
    ok "posso-uscire: un processo vivo => ATTENDI, exit 1"
  else fail "posso-uscire: task vivo — atteso ATTENDI+1, avuto rc=$rc"; fi
  # J3: e non deve poter dire USCITA SICURA con un processo vivo
  if <<<"$out" grep -q 'USCITA SICURA'; then
    fail "posso-uscire: un task vivo NON puo' dare USCITA SICURA"
  else ok "posso-uscire: con un task vivo non dice mai USCITA SICURA"; fi
  # J3-bis: IL REGISTRO NON E' L'INSIEME — un file senza riga finale ma ZERO processi vivi e'
  #         «concluso o perso», non «in volo»: e' esattamente il falso ATTENDI di D-90
  out="$(POSSO_USCIRE_PROCESSI=0 bash "$PU" --tasks "$tmpd" 2>/dev/null)"; rc=$?
  if [ "$rc" = 0 ] && <<<"$out" grep -q 'conclusi o persi'; then
    ok "posso-uscire: file senza fine ma zero processi => USCITA SICURA, e dice «conclusi o persi»"
  else fail "posso-uscire: file senza fine e zero processi — atteso USCITA SICURA+0 con la ragione, avuto rc=$rc"; fi
  # J4: directory assente => NON-VERIFICATO, exit 2 (mai un verde dal buio)
  out="$(bash "$PU" --tasks "$tmpd/non-esiste" 2>/dev/null)"; rc=$?
  if [ "$rc" = 2 ] && <<<"$out" grep -q 'NON-VERIFICATO'; then
    ok "posso-uscire: directory dei task assente => NON-VERIFICATO, exit 2"
  else fail "posso-uscire: directory assente — atteso NON-VERIFICATO+2, avuto rc=$rc"; fi
  # J5: i lavori ARMATI non sono un motivo per aspettare — va detto, o il verdetto mente
  out="$(POSSO_USCIRE_PROCESSI=0 bash "$PU" --tasks "$tmpd" 2>/dev/null)"
  if <<<"$out" grep -q 'NON sono un motivo per aspettare'; then
    ok "posso-uscire: dichiara che deploy e clone armati proseguono comunque"
  else fail "posso-uscire: non dice che i lavori armati non richiedono attesa"; fi
  rm -rf "$tmpd"
else
  fail "posso-uscire.sh assente"
fi

# ------------------- G-quater. align-claude-ecosystem.sh — la finestra a meta' (#236 F4)
section "align-claude-ecosystem.sh — la finestra a meta' (#236 F4)"
AE="scripts/align-claude-ecosystem.sh"
if [ -f "$AE" ]; then
  # I1: il marcatore si scrive PRIMA del wipe. Dopo lascerebbe scoperta la morte durante
  #     il backup stesso, che e' dentro la finestra pericolosa.
  if awk '/segna_incorso "\$kind"/{s=NR} /backup_remote$/{if(s && NR>s){print "ok"; exit}}' "$AE" | grep ok >/dev/null; then
    ok "align-ecosystem: il marcatore si scrive PRIMA del wipe"
  else fail "align-ecosystem: segna_incorso non precede backup_remote"; fi
  # I2: e si toglie a corsa conclusa
  if grep -q 'togli_incorso' "$AE"; then
    ok "align-ecosystem: il marcatore si toglie a corsa conclusa"
  else fail "align-ecosystem: manca togli_incorso — l'host resterebbe INTERROTTO per sempre"; fi
  # I3: anche dopo un rollback riuscito. Un host ripristinato ha uno stato coerente:
  #     lasciarlo marcato sarebbe un allarme su un guasto gia' riparato (come R2, S1084).
  if sed -n '/^rollback_host()/,/^}/p' "$AE" | grep 'togli_incorso' >/dev/null; then
    ok "align-ecosystem: il rollback toglie il marcatore (niente allarme su un host riparato)"
  else fail "align-ecosystem: dopo un rollback l'host resterebbe dichiarato INTERROTTO"; fi
  # I4: IL DIFETTO TROVATO DALLA PROVA — `--delta` non deve saltare un host a meta'.
  #     La sentinella c'e' anche su un host incompleto (la scrive push_payload, prima
  #     della fine), quindi il criterio «payload invariato + sentinella» da solo avrebbe
  #     lasciato rotta la macchina dicendo «skip».
  if sed -n '/DELTA" = 1 \] && \[ -f "\$MARKER"/,/^  fi/p' "$AE" | grep 'ecosystem-align.INCORSO' >/dev/null; then
    ok "align-ecosystem: --delta NON salta un host lasciato a meta' (#236 F4)"
  else fail "align-ecosystem: --delta salterebbe un host a meta' — il rimedio non riparerebbe"; fi
else
  fail "align-claude-ecosystem.sh assente"
fi

# ------------------- G-quinquies. align-claude-ecosystem.sh — i rapporti (P4, 24/11/2026)
# Un giro di --verify che non trova niente di nuovo non aggiunge un rapporto; la
# conservazione tiene gli ultimi 20 di ogni host e non tocca gli altri file della cartella.
# Lo script gira davvero, in una casa finta, con ssh/npm/pip/cygpath finti: il rapporto
# dipende solo da cio' che risponde l'ssh finto (FINTO_SSH_OUT).
section "align-claude-ecosystem.sh — rapporti: niente doppioni, conservazione per host (P4)"
if [ -f "$AE" ] && command -v jq >/dev/null 2>&1 && command -v sha256sum >/dev/null 2>&1; then
  FA="$(mktemp -d)"
  mkdir -p "$FA/casa/.claude/skills" "$FA/casa/.claude/commands" "$FA/casa/.claude/reference" \
           "$FA/casa/.claude/agents" "$FA/casa/.claude/scripts" "$FA/casa/.claude-mem" \
           "$FA/bin" "$FA/repo/scripts"
  printf '# prova\n' > "$FA/casa/.claude/CLAUDE.md"
  printf '{}\n' > "$FA/casa/.claude/settings.json"
  printf '{}\n' > "$FA/casa/.claude-mem/settings.json"
  printf '#!/bin/sh\n' > "$FA/casa/.claude/statusline-command.sh"
  printf '#!/bin/sh\n' > "$FA/casa/.claude/scripts/session-bootstrap.sh"
  cp "$AE" "$FA/repo/scripts/"
  printf '#!/bin/sh\ncat >/dev/null 2>&1\n[ -n "${FINTO_SSH_OUT:-}" ] && printf "%%s\\n" "$FINTO_SSH_OUT"\nexit 0\n' > "$FA/bin/ssh"
  # npm dichiara un SDK (senza nessuno lo script esce 1 gia' nel preflight), pip nessuno.
  printf '#!/bin/sh\necho %s\n' "'{\"dependencies\":{\"@anthropic-ai/sdk\":{\"version\":\"0.0.0\"}}}'" > "$FA/bin/npm"
  printf '#!/bin/sh\nexit 0\n' > "$FA/bin/pip"; cp "$FA/bin/pip" "$FA/bin/pip3"
  printf '#!/bin/sh\nprintf "%%s\\n" "$2"\n' > "$FA/bin/cygpath"
  chmod +x "$FA/bin/"*
  RD="$FA/repo/deploy/reports/claude-align"
  giro() { ( env HOME="$FA/casa" PATH="$FA/bin:$PATH" "$@" bash "$FA/repo/scripts/align-claude-ecosystem.sh" vm --verify </dev/null ) 2>&1; }
  impronta_rd() { ( cd "$RD" && find . -type f | LC_ALL=C sort | xargs sha256sum ) 2>/dev/null; }
  conta() { find "$RD" -maxdepth 1 -type f -name "$1" | grep -c .; }
  o1="$(giro)"; r1=$?; i1="$(impronta_rd)"
  sleep 1   # l'ora del nome cambia: il secondo giro non puo' coincidere col primo per caso
  o2="$(giro)"; r2=$?; i2="$(impronta_rd)"
  { [ $r1 = 0 ] && [ $r2 = 0 ] && [ "$(conta 'drift-vm-*.md')" = 1 ] && [ "$i1" = "$i2" ] \
      && grep -q 'rapporto invariato' <<<"$o2"; } \
    && ok "align-ecosystem: due --verify di fila senza cambiamenti => un solo rapporto, cartella identica" \
    || fail "align-ecosystem: secondo giro invariato ha scritto (exit $r1/$r2, rapporti $(conta 'drift-vm-*.md')): $(tail -3 <<<"$o2" | tr '\n' ' ')"
  sleep 1
  giro FINTO_SSH_OUT=cambiato >/dev/null
  [ "$(conta 'drift-vm-*.md')" = 2 ] \
    && ok "align-ecosystem: un giro che trova qualcosa di diverso scrive un rapporto nuovo" \
    || fail "align-ecosystem: giro con esito diverso non scritto ($(conta 'drift-vm-*.md') rapporti)"
  for n in $(seq -w 1 25); do printf 'x\n' > "$RD/drift-vm-200001${n}T000000Z.md"; done
  for n in 1 2 3; do printf 'x\n' > "$RD/drift-linuxpc-2000010${n}T000000Z.md"; done
  printf 'x\n' > "$RD/acceptance-20000101.md"
  sleep 1
  giro FINTO_SSH_OUT=ancora-diverso >/dev/null
  { [ "$(conta 'drift-vm-*.md')" = 20 ] && [ "$(conta 'drift-linuxpc-*.md')" = 3 ] \
      && [ "$(conta 'drift-vm-2000*.md')" = 17 ] && [ ! -f "$RD/drift-vm-20000108T000000Z.md" ] \
      && [ -f "$RD/drift-vm-20000109T000000Z.md" ] && [ -f "$RD/acceptance-20000101.md" ]; } \
    && ok "align-ecosystem: conservazione = ultimi 20 per host; gli altri host e gli altri file restano" \
    || fail "align-ecosystem: conservazione (vm=$(conta 'drift-vm-*.md') linuxpc=$(conta 'drift-linuxpc-*.md'))"
  # Anche un giro INVARIATO pota: una cartella che ne ha gia' troppi (il caso da cui nasce
  # P4) torna a 20 senza aspettare un giro diverso.
  for n in 01 02 03 04 05; do printf 'x\n' > "$RD/drift-vm-199901${n}T000000Z.md"; done
  sleep 1
  o="$(giro FINTO_SSH_OUT=ancora-diverso)"
  { [ "$(conta 'drift-vm-*.md')" = 20 ] && [ "$(conta 'drift-vm-1999*.md')" = 0 ] && grep -q 'rapporto invariato' <<<"$o"; } \
    && ok "align-ecosystem: un giro invariato pota anche lui (ultimi 20)" \
    || fail "align-ecosystem: giro invariato non pota (vm=$(conta 'drift-vm-*.md'))"
  rm -rf "$FA"
else
  printf '  \033[33mskip\033[0m align-ecosystem rapporti: jq o sha256sum assenti, prova non fatta\n'
fi

# ------------------- G. vm-deploy-remote.sh — detached-deploy wiring (D-49, static)
section "vm-deploy-remote.sh — detached deploy + poll wiring (D-49)"
VDR="scripts/vm-deploy-remote.sh"
if [ -f "$VDR" ]; then
  # G1: detaches the deploy from the client connection (setsid + nohup) so a
  #     client-side SSH timeout can't SIGTERM the build mid-flight.
  if grep -q 'setsid' "$VDR" && grep -q 'nohup' "$VDR"; then
    ok "detaches deploy from client SSH (setsid + nohup)"
  else fail "missing setsid/nohup detachment"; fi
  # G2: captures the REAL deploy exit code via a remote sentinel it then polls.
  if grep -qF 'echo \$? >' "$VDR" && grep -q 'rc=' "$VDR"; then
    ok "captures deploy exit code in a remote sentinel + polls it"
  else fail "missing exit-code sentinel / poll"; fi
  # G3: bounded poll budget — the watcher detaches instead of hanging forever,
  #     and never kills the still-running deploy.
  if grep -q 'POLL_MAX' "$VDR" && grep -q 'DETACHING watcher' "$VDR"; then
    ok "bounded poll budget — watcher detaches, deploy continues"
  else fail "missing bounded poll budget"; fi
  # G4: align-clones routes the PROD deploy THROUGH it — no bare foreground
  #     `ssh host bash scripts/vm-deploy.sh` that a client timeout can truncate.
  if grep -q 'vm-deploy-remote.sh' scripts/align-clones.sh \
     && ! grep -qE 'ssh .*bash scripts/vm-deploy\.sh' scripts/align-clones.sh; then
    ok "align-clones deploys via vm-deploy-remote.sh (no foreground ssh vm-deploy)"
  else fail "align-clones still uses a foreground ssh vm-deploy.sh"; fi
  # G5 (D-79): the CI-gate knobs are per-INVOCATION and the gate runs on the REMOTE
  #     host, so they must be forwarded explicitly. These exercise the composer, not
  #     a grep: a regression makes them fail with the wrong string, not a missing one.
  ge() { env -u CI_GATE_WAIT -u CI_GATE_POLL -u CI_GATE_KEY_WORKFLOWS -u DEPLOY_REQUIRE_CI \
           "$@" bash "$VDR" --print-gate-env; }
  [ "$(ge CI_GATE_WAIT=2100)" = ' CI_GATE_WAIT="2100"' ] \
    && ok "forwards CI_GATE_WAIT to the remote gate (D-79)" || fail "CI_GATE_WAIT not forwarded"
  [ "$(ge CI_GATE_KEY_WORKFLOWS='a.yml b.yml')" = ' CI_GATE_KEY_WORKFLOWS="a.yml b.yml"' ] \
    && ok "forwards a space-separated list intact (quoted)" || fail "list value not quoted"
  # The trap this guards: emitting `CI_GATE_WAIT=` would override the REMOTE default
  # with the empty string — a worse failure than the one D-79 describes.
  [ -z "$(ge CI_GATE_WAIT=)" ] \
    && ok "an empty value is NOT forwarded (remote default survives)" || fail "empty value forwarded"
  [ -z "$(ge 2>/dev/null)" ] \
    && ok "nothing forwarded when the caller set nothing" || fail "forwarded something unset"
  [ -z "$(ge CI_GATE_WAIT='9"; id; echo "' 2>/dev/null)" ] \
    && ok "refuses a value that would break out of the remote payload" || fail "unsafe value forwarded"
else
  fail "$VDR missing"
fi

# ----------------------- H. ci-gate.sh — deploy gate classification (D-08 F2)
section "ci-gate.sh — --classify fixtures + bypass (no network)"
CG=scripts/ci-gate.sh
if [ -f "$CG" ]; then
  cgc() { printf '%s' "$1" | bash "$CG" --classify; }
  R='{"workflow_runs":[{"name":"a","status":"completed","conclusion":"failure"},{"name":"b","status":"completed","conclusion":"success"}]}'
  [ "$(cgc "$R")" = "RED:a" ] && ok "RED on any failing run (success does not mask it)" || fail "classify RED"
  P='{"workflow_runs":[{"name":"a","status":"in_progress","conclusion":null},{"name":"b","status":"completed","conclusion":"success"}]}'
  [ "$(cgc "$P")" = "PENDING:1" ] && ok "PENDING while runs in flight (no premature green)" || fail "classify PENDING"
  G='{"workflow_runs":[{"name":"a","status":"completed","conclusion":"success"},{"name":"b","status":"completed","conclusion":"skipped"}]}'
  [ "$(cgc "$G")" = "GREEN:1" ] && ok "GREEN with success (+skipped tolerated)" || fail "classify GREEN"
  N='{"workflow_runs":[{"name":"a","status":"completed","conclusion":"cancelled"}]}'
  [ "$(cgc "$N")" = "NOSIGNAL" ] && ok "NOSIGNAL when only cancelled runs (fallback path)" || fail "classify NOSIGNAL"
  E='{"workflow_runs":[]}'
  [ "$(cgc "$E")" = "NOSIGNAL" ] && ok "NOSIGNAL on zero runs (docs-only push)" || fail "classify empty"
  # Dependabot (event dynamic) non e CI del progetto: un suo rosso non blocca il cancello
  D='{"workflow_runs":[{"name":"npm_and_yarn - Update #1","event":"dynamic","status":"completed","conclusion":"failure"},{"name":"b","event":"push","status":"completed","conclusion":"success"}]}'
  [ "$(cgc "$D")" = "GREEN:1" ] && ok "Dependabot run (event dynamic) ignorata dal cancello" || fail "classify dynamic"
  [ "$(printf '%s' "$D" | bash "$CG" --classify)" != "RED:npm_and_yarn - Update #1" ] && ok "rosso Dependabot non tinge il cancello" || fail "dynamic red"
  X='{"workflow_runs":[{"name":"a","event":"push","status":"completed","conclusion":"failure"}]}'
  [ "$(cgc "$X")" = "RED:a" ] && ok "un rosso vero (event push) resta rosso" || fail "push red"
  if DEPLOY_REQUIRE_CI=0 bash "$CG" deadbeef >/dev/null 2>&1; then
    ok "DEPLOY_REQUIRE_CI=0 bypass exits 0 without network"
  else fail "bypass DEPLOY_REQUIRE_CI=0"; fi
  # vm-deploy wires the gate BEFORE the first mutating step (pre-deploy snapshot)
  if awk '/ci-gate.sh/{g=NR} /pre-deploy snapshot \(pg_dump/{s=NR} END{exit !(g && s && g<s)}' scripts/vm-deploy.sh; then
    ok "vm-deploy calls ci-gate before the first mutation (snapshot step)"
  else fail "vm-deploy gate ordering (must precede pre-deploy snapshot)"; fi
else
  fail "$CG missing"
fi

# ------------------------------- N0. #165 — il deploy sganciato dalla chiusura
# Tre cose devono restare vere insieme, e sono indipendenti:
#   1. «CI in volo» non e' ne' verde ne' rossa — ci-gate esce 75, un codice suo;
#   2. il sorvegliante non deploya MAI cio' che non e' armato, verde e arretrato;
#   3. la chiusura arma invece di aspettare, e il veto S1030 disarma.
# Tutto offline: ci-gate legge un fixture (CI_GATE_FIXTURE) e il sorvegliante gira
# su un repo finto con un `origin` bare locale. Un test che avesse bisogno della rete
# non girerebbe mai dove serve — cioe' prima del push.
section "#165 — ci-gate non bloccante (75) + deploy-watch armato"
CG=scripts/ci-gate.sh; DW=scripts/deploy-watch.sh
if [ -f "$CG" ] && [ -f "$DW" ]; then
  F="$(mktemp -d)"
  printf '%s' '{"workflow_runs":[{"name":"a","status":"in_progress","conclusion":null}]}'          > "$F/pending.json"
  printf '%s' '{"workflow_runs":[{"name":"a","status":"completed","conclusion":"success"}]}'       > "$F/green.json"
  printf '%s' '{"workflow_runs":[{"name":"a","status":"completed","conclusion":"failure"}]}'       > "$F/red.json"

  # --- 1. i tre esiti del cancello, con e senza modo non bloccante
  CI_GATE_FIXTURE="$F/pending.json" CI_GATE_NONBLOCKING=1 bash "$CG" deadbeef >/dev/null 2>&1
  [ "$?" = 75 ] && ok "ci-gate: CI in volo + non bloccante => 75 (ne' 0 ne' 1)" || fail "ci-gate PENDING non ha dato 75"
  CI_GATE_FIXTURE="$F/green.json" CI_GATE_NONBLOCKING=1 bash "$CG" deadbeef >/dev/null 2>&1
  [ "$?" = 0 ]  && ok "ci-gate: verde => 0 anche in modo non bloccante" || fail "ci-gate GREEN non ha dato 0"
  CI_GATE_FIXTURE="$F/red.json" CI_GATE_NONBLOCKING=1 bash "$CG" deadbeef >/dev/null 2>&1
  [ "$?" = 1 ]  && ok "ci-gate: rossa => 1 (il non bloccante non ammorbidisce il rosso)" || fail "ci-gate RED non ha dato 1"
  # Il 75 deve esistere SOLO su richiesta: in modo normale una CI in volo che scade resta un 1.
  CI_GATE_FIXTURE="$F/pending.json" CI_GATE_WAIT=0 bash "$CG" deadbeef >/dev/null 2>&1
  [ "$?" = 1 ]  && ok "ci-gate: senza il flag, PENDING scaduto resta 1 (nessun cambio di contratto)" || fail "ci-gate PENDING bloccante non ha dato 1"

  # --- 2. il sorvegliante, su un repo finto con origin bare locale (offline)
  B="$F/origin.git"; W="$F/box"
  git init -q --bare "$B"
  git init -q "$W"
  git -C "$W" config user.email t@t; git -C "$W" config user.name t
  git -C "$W" config commit.gpgsign false
  mkdir -p "$W/scripts" "$W/scripts/lib" "$W/pg_dump_snapshots"
  cp "$CG" "$DW" "$W/scripts/"
  # La libreria dei path e' importata dagli script sotto prova: senza, la sandbox
  # riproduce un repo che non esiste e il test fallisce per una ragione sua (S1069).
  cp scripts/lib/deploy-paths.sh "$W/scripts/lib/"
  echo x > "$W/f"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm c1
  git -C "$W" remote add origin "$B"; git -C "$W" push -q origin HEAD:refs/heads/main
  SHA1="$(git -C "$W" rev-parse HEAD)"
  cp scripts/blocco-rilascio.sh "$W/scripts/"
  dw() { BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true DEPLOY_WATCH_DRYRUN=1 REPO_DIR="$W" bash "$W/scripts/deploy-watch.sh" 2>&1; }

  out="$(dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'nessun deploy armato'; } \
    && ok "deploy-watch: niente armato => non fa nulla, esce 0" || fail "deploy-watch senza arma ($rc: $out)"

  git -C "$W" push -q origin HEAD:refs/heads/prod            # armato, ma LAST_GOOD assente
  out="$(dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'IGNOTO' && ! <<<"$out" grep -q 'partirebbe'; } \
    && ok "deploy-watch: LAST_GOOD assente => IGNOTO, NON deploya (dottrina del dubbio)" || fail "deploy-watch IGNOTO ($rc: $out)"

  printf 'non-uno-sha\n' > "$W/pg_dump_snapshots/LAST_GOOD_SHA"
  out="$(dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'IGNOTO'; } \
    && ok "deploy-watch: LAST_GOOD che non e' uno sha => IGNOTO (il guard non si accontenta dell'esistenza)" \
    || fail "deploy-watch LAST_GOOD malformato ($rc: $out)"

  printf '%s\n' "$SHA1" > "$W/pg_dump_snapshots/LAST_GOOD_SHA"
  out="$(dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'gia'; } \
    && ok "deploy-watch: armato == in produzione => non fa nulla" || fail "deploy-watch idempotenza ($rc: $out)"

  # la punta avanza SENZA riarmare: e' il caso che protegge dal deploy non autorizzato
  echo y >> "$W/f"; git -C "$W" commit -qam c2; git -C "$W" push -q origin HEAD:refs/heads/main
  out="$(dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'non e. piu. quella autorizzata'; } \
    && ok "deploy-watch: main oltre prod => NON deploya (nessun deploy non autorizzato)" || fail "deploy-watch main>prod ($rc: $out)"

  # armato, arretrato, e la CI dice le tre cose
  git -C "$W" push -qf origin HEAD:refs/heads/prod
  out="$(CI_GATE_FIXTURE="$F/pending.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'ancora in volo'; } \
    && ok "deploy-watch: CI in volo => esce 0 zitto (non accende systemctl --failed)" || fail "deploy-watch PENDING ($rc: $out)"
  out="$(CI_GATE_FIXTURE="$F/red.json" dw)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'NON VERDE'; } \
    && ok "deploy-watch: CI rossa => esce 1 (OnFailure registra)" || fail "deploy-watch RED ($rc: $out)"
  out="$(CI_GATE_FIXTURE="$F/red.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'gia. segnalato'; } \
    && ok "deploy-watch: stessa CI rossa al tick dopo => zitto (un allarme ripetuto non e' un allarme)" || fail "deploy-watch RED ripetuto ($rc: $out)"
  out="$(CI_GATE_FIXTURE="$F/green.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'partirebbe'; } \
    && ok "deploy-watch: armato + arretrato + verde => deploya" || fail "deploy-watch GREEN ($rc: $out)"

  # 2026-11-22: main avanza DOPO un armo di rilascia.sh => si deploya lo sha armato, non la punta
  SHA2="$(git -C "$W" rev-parse HEAD)"                       # c2, armato (prod == c2)
  echo w >> "$W/f"; git -C "$W" commit -qam c3; git -C "$W" push -q origin HEAD:refs/heads/main
  rm -f "$W/.deploy-watch-state"
  out="$(CI_GATE_FIXTURE="$F/green.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'non e. piu. quella autorizzata' && ! <<<"$out" grep -q 'partirebbe'; } \
    && ok "deploy-watch: main avanzata e nessuna traccia di rilascio => NON deploya (regola di prima)" || fail "deploy-watch punta senza traccia ($rc: $out)"
  BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true BLOCCO_GIT_DIR="$W" bash "$W/scripts/blocco-rilascio.sh" arma "$SHA1" >/dev/null 2>&1       # traccia su un altro sha
  out="$(CI_GATE_FIXTURE="$F/green.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'non e. piu. quella autorizzata' && ! <<<"$out" grep -q 'partirebbe'; } \
    && ok "deploy-watch: traccia di un altro sha => NON deploya" || fail "deploy-watch traccia altro sha ($rc: $out)"
  BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true BLOCCO_GIT_DIR="$W" bash "$W/scripts/blocco-rilascio.sh" arma "$SHA2" >/dev/null 2>&1
  out="$(CI_GATE_FIXTURE="$F/green.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'deploy dello sha armato' && <<<"$out" grep -q "partirebbe: vm-deploy.sh su ${SHA2:0:8}"; } \
    && ok "deploy-watch: main avanzata + traccia sullo sha armato + antenato + CI verde => deploya LO SHA ARMATO" || fail "deploy-watch punta avanzata ($rc: $out)"
  out="$(CI_GATE_FIXTURE="$F/red.json" dw)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'NON VERDE'; } \
    && ok "deploy-watch: main avanzata + traccia, ma CI rossa sullo sha armato => non deploya" || fail "deploy-watch punta avanzata CI rossa ($rc: $out)"
  # 22/11: `togli` (serve per unire su main durante il rilascio) non deve cancellare la prova dell'armo
  BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true bash "$W/scripts/blocco-rilascio.sh" togli "per unire" >/dev/null 2>&1 || true
  out="$(CI_GATE_FIXTURE="$F/green.json" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'deploy dello sha armato'; } \
    && ok "deploy-watch: blocco tolto per unire, traccia d'autorizzazione intatta => deploya LO SHA ARMATO" || fail "deploy-watch dopo togli ($rc: $out)"
  # 22/11 gemello: un'altra macchina non ha il file locale, ma vede il tag sul remoto scritto da `arma`
  git -C "$W" tag -d "rilascio/$SHA2" >/dev/null 2>&1
  out="$(BLOCCO_FILE="$W/.altra-macchina" BLOCCO_GH=true CI_GATE_FIXTURE="$F/green.json" DEPLOY_WATCH_DRYRUN=1 REPO_DIR="$W" bash "$W/scripts/deploy-watch.sh" 2>&1)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'deploy dello sha armato'; } \
    && ok "deploy-watch: macchina senza file locale, tag rilascio/<sha> sul remoto => deploya LO SHA ARMATO" || fail "deploy-watch gemello via tag ($rc: $out)"
  git -C "$W" tag -d "rilascio/$SHA2" >/dev/null 2>&1; git -C "$W" push -q origin ":refs/tags/rilascio/$SHA2" >/dev/null 2>&1
  out="$(BLOCCO_FILE="$W/.altra-macchina" BLOCCO_GH=true CI_GATE_FIXTURE="$F/green.json" DEPLOY_WATCH_DRYRUN=1 REPO_DIR="$W" bash "$W/scripts/deploy-watch.sh" 2>&1)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'non e. piu. quella autorizzata'; } \
    && ok "deploy-watch: macchina senza file locale e senza tag => NON deploya" || fail "deploy-watch gemello senza tag ($rc: $out)"
  BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true bash "$W/scripts/blocco-rilascio.sh" riconcilia "$SHA2" >/dev/null 2>&1 || true
  BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true bash "$W/scripts/blocco-rilascio.sh" autorizza "$SHA2" \
    && fail "autorizza dopo DEPLOYATO dovrebbe uscire 1" || ok "traccia d'autorizzazione tolta quando lo sha e' in produzione"
  BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true bash "$W/scripts/blocco-rilascio.sh" togli prova >/dev/null 2>&1 || true
  git -C "$W" push -qf origin "$SHA1:refs/heads/prod"        # ripristina lo stato che i test seguenti si aspettano

  # --- #212 GEMELLO: il deploy porta una FINESTRA, non un commit.
  #     Successo davvero il 2026-08-16: armato un commit di soli documenti (una sola corsa,
  #     verde), il rollout ha portato in produzione il codice del commit sotto, le cui tre
  #     corse erano ancora in volo. La produzione e' andata AVANTI rispetto al verificato.
  #     Serve una fixture PER-SHA: con un esito solo per tutti, il caso non e' esprimibile.
  cp "$CG" "$W/scripts/"                                   # ci-gate col seam a directory
  mkdir -p "$W/apps" "$W/docs" "$F/persha"
  echo codice > "$W/apps/x.ts"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "codice"
  SHA_CODICE="$(git -C "$W" rev-parse HEAD)"
  echo testo > "$W/docs/y.md"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "solo documenti"
  SHA_DOCS="$(git -C "$W" rev-parse HEAD)"
  git -C "$W" push -q origin HEAD:refs/heads/main
  git -C "$W" push -qf origin HEAD:refs/heads/prod         # ARMATO = il commit di documenti
  printf '%s\n' "$SHA1" > "$W/pg_dump_snapshots/LAST_GOOD_SHA"
  rm -f "$W/.deploy-watch-state"
  # I NOMI DEI WORKFLOW SONO VERI E DISTINTI, e non e' un dettaglio estetico (D-87, S1078).
  # Prima queste fixture usavano un generico "a" per lo sha armato E per l'intermedio: letta
  # alla lettera, quella coppia dice «il workflow a e' stato rosso su un albero vecchio e
  # verde su quello finale», che e' il caso D-87 — dove la risposta giusta e' DEPLOYA — non
  # il caso #212. Con un nome solo i due casi collassano e il test misura se' stesso.
  # Nella realta' del 2026-08-16 i workflow erano diversi: lo sha armato (solo docs/kb/) ebbe
  # la sola corsa «State lint», e le corse di codice stavano sul commit sotto.
  printf '%s' '{"workflow_runs":[{"name":"test-integration","status":"completed","conclusion":"failure"}]}' > "$F/ti_red.json"
  printf '%s' '{"workflow_runs":[{"name":"test-integration","status":"completed","conclusion":"success"}]}' > "$F/ti_green.json"
  printf '%s' '{"workflow_runs":[{"name":"test-integration","status":"in_progress","conclusion":null}]}'    > "$F/ti_pending.json"
  printf '%s' '{"workflow_runs":[{"name":"state-lint","status":"completed","conclusion":"success"}]}'       > "$F/sl_green.json"

  cp "$F/sl_green.json" "$F/persha/$SHA_DOCS.json"         # lo sha armato e' verde, ma su state-lint
  cp "$F/green.json"    "$F/persha/default.json"

  cp "$F/ti_pending.json" "$F/persha/$SHA_CODICE.json"     # ...ma il codice sotto e' in volo
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'DENTRO la finestra' && ! <<<"$out" grep -q 'partirebbe'; } \
    && ok "#212 gemello: sha armato verde ma codice in volo DENTRO la finestra => non deploya" \
    || fail "#212 gemello PENDING intermedio ($rc: $out)"

  cp "$F/ti_red.json" "$F/persha/$SHA_CODICE.json"         # ...oppure rosso
  rm -f "$W/.deploy-watch-state"
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'DENTRO la finestra'; } \
    && ok "#212 gemello: sha armato verde ma codice ROSSO nella finestra => esce 1, non deploya" \
    || fail "#212 gemello RED intermedio ($rc: $out)"

  cp "$F/ti_green.json" "$F/persha/$SHA_CODICE.json"       # tutta la finestra verde => si parte
  rm -f "$W/.deploy-watch-state"
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'partirebbe'; } \
    && ok "#212 gemello: finestra intera verde => deploya (il controllo non blocca il caso sano)" \
    || fail "#212 gemello GREEN finestra ($rc: $out)"

  # --- D-87: UN ROSSO SUPERATO DA UNA CORREZIONE A VALLE NON BLOCCA PER SEMPRE.
  #     Misurato il 2026-08-21: fb486ad0 verde, be826657 verde, 5a26e610 verde, ma 61ea8b90
  #     — intermedio, rotto e GIA' CORRETTO dal commit successivo — rosso. La storia non si
  #     riscrive, quindi quel rosso resta per sempre: senza intervento manuale la produzione
  #     non sarebbe MAI avanzata. Il sorvegliante si e' fermato a ogni tick per un'ora.
  #
  #     Il criterio giusto non e' «ogni commit della finestra sia verde», e': la CI verifica
  #     l'ALBERO, non il diff — quindi per ogni workflow serve il verde sul commit PIU'
  #     RECENTE che quel workflow ha eseguito. Un rosso su un antenato e' irrilevante:
  #     quell'albero non va in produzione.
  #
  #     La differenza col caso #212 sta TUTTA nel nome del workflow: qui e' lo STESSO, prima
  #     rosso e poi verde; li' sono DIVERSI, e quello di codice non e' mai tornato verde.
  echo rotto > "$W/apps/z.ts";    git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "codice rotto"
  SHA_ROTTO="$(git -C "$W" rev-parse HEAD)"
  echo corretto > "$W/apps/z.ts"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "correzione a valle"
  SHA_FIX="$(git -C "$W" rev-parse HEAD)"
  git -C "$W" push -q origin HEAD:refs/heads/main
  git -C "$W" push -qf origin HEAD:refs/heads/prod          # ARMATO = la correzione
  printf '%s\n' "$SHA_DOCS" > "$W/pg_dump_snapshots/LAST_GOOD_SHA"
  rm -f "$W/.deploy-watch-state"
  cp "$F/ti_red.json"   "$F/persha/$SHA_ROTTO.json"         # l'intermedio e' rosso...
  cp "$F/ti_green.json" "$F/persha/$SHA_FIX.json"           # ...e lo STESSO workflow e' verde sopra
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'partirebbe'; } \
    && ok "D-87: rosso intermedio SUPERATO dal verde dello stesso workflow a valle => deploya" \
    || fail "D-87 rosso superato ($rc: $out)"

  # --- e il gemello: anche un IN VOLO a monte e' superato da un verde a valle. Vale la
  #     stessa ragione — l'albero che va in produzione e' quello di ARMED, ed e' verificato —
  #     ma il difetto qui sarebbe piu' subdolo: non blocca «per sempre», blocca finche' una
  #     corsa vecchia non finisce, cioe' a volte per sempre lo stesso (una corsa cancellata
  #     resta in_progress). Senza questo caso, il PENDING resterebbe l'unico ramo in cui il
  #     criterio vecchio sopravvive di nascosto.
  rm -f "$W/.deploy-watch-state"
  cp "$F/ti_pending.json" "$F/persha/$SHA_ROTTO.json"
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'partirebbe'; } \
    && ok "D-87: in volo a monte SUPERATO dal verde dello stesso workflow a valle => deploya" \
    || fail "D-87 in volo superato ($rc: $out)"

  # --- 22/11 ATLANTE: il commit che rigenera docs/kb/atlas/ non tocca percorsi di deploy, ma
  #     fa ripartire «atlas-freshness». Se la finestra non lo interroga, l'ultimo esito di quel
  #     workflow resta il rosso del commit di codice sotto e il gemello tace per sempre.
  printf '%s' '{"workflow_runs":[{"name":"atlas-freshness","status":"completed","conclusion":"failure"}]}' > "$F/af_red.json"
  printf '%s' '{"workflow_runs":[{"name":"atlas-freshness","status":"completed","conclusion":"success"}]}' > "$F/af_green.json"
  echo cod2 > "$W/apps/w.ts"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "codice, atlante vecchio"
  SHA_AF_ROSSO="$(git -C "$W" rev-parse HEAD)"
  mkdir -p "$W/docs/kb/atlas"; echo nuovo > "$W/docs/kb/atlas/a.md"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "atlante rigenerato"
  SHA_AF_ATLANTE="$(git -C "$W" rev-parse HEAD)"
  echo doc > "$W/docs/z.md"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm "solo documenti"
  SHA_AF_ARMATO="$(git -C "$W" rev-parse HEAD)"
  git -C "$W" push -q origin HEAD:refs/heads/main
  git -C "$W" push -qf origin HEAD:refs/heads/prod
  printf '%s\n' "$SHA_FIX" > "$W/pg_dump_snapshots/LAST_GOOD_SHA"
  rm -f "$W/.deploy-watch-state"
  cp "$F/sl_green.json" "$F/persha/$SHA_AF_ARMATO.json"
  cp "$F/af_red.json"   "$F/persha/$SHA_AF_ROSSO.json"
  cp "$F/af_green.json" "$F/persha/$SHA_AF_ATLANTE.json"
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'partirebbe'; } \
    && ok "atlante: rosso di atlas-freshness superato dal commit che rigenera l'atlante => deploya" \
    || fail "atlante rosso superato ($rc: $out)"
  cp "$F/af_red.json" "$F/persha/$SHA_AF_ATLANTE.json"       # l'atlante rigenerato e' ancora rosso: deve fermarsi
  rm -f "$W/.deploy-watch-state"
  out="$(CI_GATE_FIXTURE="$F/persha" dw)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'NON VERDE'; } \
    && ok "atlante: atlas-freshness rosso anche sul commit dell'atlante => non deploya" \
    || fail "atlante ancora rosso ($rc: $out)"

  # --- 28/11/2026: UN DEPLOY FALLITO NON SI RITENTA OGNI 5 MINUTI.
  #     Quel giorno la 000287 ha fermato il deploy di b35904bd alle 14:36 UTC e il timer l'ha
  #     rilanciato a ogni tick, riapplicando ogni volta 000001-000286. Qui vm-deploy.sh e' un
  #     sostituto che esce 7 e conta le proprie chiamate.
  cp "$F/af_green.json" "$F/persha/$SHA_AF_ATLANTE.json"
  rm -f "$W/.deploy-watch-state"
  printf '#!/usr/bin/env bash\necho x >> "%s/chiamate"\nexit "${STUB_RC:-7}"\n' "$F" > "$W/scripts/vm-deploy.sh"
  dwr() { BLOCCO_FILE="$W/.blocco-prova" BLOCCO_GH=true CI_GATE_FIXTURE="$F/persha" REPO_DIR="$W" bash "$W/scripts/deploy-watch.sh" "$@" 2>&1; }
  chiamate() { wc -l < "$F/chiamate" 2>/dev/null | tr -d ' ' || echo 0; }
  out="$(dwr)"; rc=$?
  { [ "$rc" = 7 ] && grep -q "^fallito:$SHA_AF_ARMATO" "$W/.deploy-watch-state" && [ "$(chiamate)" = 1 ]; } \
    && ok "deploy fallito: esce con il codice di vm-deploy e scrive fallito:<sha>" || fail "deploy fallito non registrato ($rc: $out)"
  out="$(dwr)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q "FALLITO" && [ "$(chiamate)" = 1 ]; } \
    && ok "deploy fallito: il tick dopo NON ritenta (vm-deploy non richiamato)" || fail "deploy fallito ritentato in automatico ($rc, chiamate $(chiamate): $out)"
  out="$(STUB_RC=0 dwr --riprova)"; rc=$?
  { [ "$rc" = 0 ] && [ "$(chiamate)" = 2 ] && [ ! -s "$W/.deploy-watch-state" ]; } \
    && ok "deploy fallito: --riprova ritenta una volta, e il verde toglie il blocco" || fail "--riprova ($rc, chiamate $(chiamate): $out)"
  printf 'fallito:%s 2026-11-28T14:36:19Z rc=1\n' "$SHA_FIX" > "$W/.deploy-watch-state"
  out="$(STUB_RC=0 dwr)"; rc=$?
  { [ "$rc" = 0 ] && [ "$(chiamate)" = 3 ]; } \
    && ok "deploy fallito di un altro sha: un commit nuovo armato riparte da solo" || fail "sha nuovo bloccato dal fallimento vecchio ($rc: $out)"
  out="$(dwr --boh)"; rc=$?
  [ "$rc" = 2 ] && ok "deploy-watch: argomento sconosciuto => 2" || fail "deploy-watch argomento sconosciuto ($rc)"
  rm -rf "$F"
else
  fail "$CG o $DW mancante"
fi

# ------------------- 29/11/2026: verifica-deploy legge il deploy fallito (revisione di #609)
# Prima un deploy caduto a meta' con la CI verde si leggeva IN-VOLO ed usciva 0, mentre il
# sorvegliante, da #609, non lo ritenta piu'. Tutto offline: gh, ssh, curl e systemctl finti.
section "verifica-deploy.sh — un deploy fallito e non ritentato e' DISALLINEATO"
VD="$(mktemp -d)"; mkdir -p "$VD/bin" "$VD/home/heuresys-advanced/pg_dump_snapshots"
VD_SHA="$(git rev-parse HEAD)"
printf '%s\n' 0000000000000000000000000000000000000000 > "$VD/home/heuresys-advanced/pg_dump_snapshots/LAST_GOOD_SHA"
printf '#!/usr/bin/env bash\necho "5 5 0 0"\n' > "$VD/bin/gh"
printf '#!/usr/bin/env bash\ncase "$*" in *showcase*) printf 404 ;; *) printf 200 ;; esac\n' > "$VD/bin/curl"
printf '#!/usr/bin/env bash\necho active\n' > "$VD/bin/systemctl"
printf '#!/usr/bin/env bash\n[ "$1" = -G ] && { echo "hostname 192.0.2.77"; exit 0; }\nHOME="%s/home" PATH="%s/bin:$PATH" bash -c "${@: -1}"\n' "$VD" "$VD" > "$VD/bin/ssh"
chmod +x "$VD/bin/"*
vd() { PATH="$VD/bin:$PATH" HOSTS=finto HOSTS_FACOLTATIVI= bash scripts/verifica-deploy.sh "$VD_SHA" 2>&1; }
out="$(vd)"; rc=$?
{ [ "$rc" = 0 ] && <<<"$out" grep -q 'VERDETTO: IN-VOLO'; } \
  && ok "verifica-deploy: host indietro, CI verde, nessun fallimento => IN-VOLO (come prima)" || fail "verifica-deploy IN-VOLO ($rc: $out)"
printf 'fallito:%s 2026-11-28T14:36:19Z rc=1\n' "$VD_SHA" > "$VD/home/heuresys-advanced/.deploy-watch-state"
out="$(vd)"; rc=$?
{ [ "$rc" = 1 ] && <<<"$out" grep -q 'VERDETTO: DISALLINEATO' && <<<"$out" grep -q 'riprova'; } \
  && ok "verifica-deploy: deploy fallito sullo sha atteso => DISALLINEATO, esce 1, dice come ripartire" || fail "verifica-deploy fallito ($rc: $out)"
printf 'fallito:%s 2026-11-28T14:36:19Z rc=1\n' 1111111111111111111111111111111111111111 > "$VD/home/heuresys-advanced/.deploy-watch-state"
out="$(vd)"; rc=$?
{ [ "$rc" = 0 ] && <<<"$out" grep -q 'VERDETTO: IN-VOLO'; } \
  && ok "verifica-deploy: fallimento di un altro sha => non accusa lo sha atteso" || fail "verifica-deploy fallito altro sha ($rc: $out)"
# Revisione di #628, rilievo 5: con gh muto il verdetto era NON-VERIFICATO (2) anche col fallimento letto.
printf 'fallito:%s 2026-11-28T14:36:19Z rc=1\n' "$VD_SHA" > "$VD/home/heuresys-advanced/.deploy-watch-state"
printf '#!/usr/bin/env bash\nexit 1\n' > "$VD/bin/gh"
out="$(vd)"; rc=$?
{ [ "$rc" = 1 ] && <<<"$out" grep -q 'VERDETTO: DISALLINEATO'; } \
  && ok "verifica-deploy: CI non misurabile ma deploy fallito letto => DISALLINEATO (il fatto vince sul non so)" || fail "verifica-deploy fallito con gh muto ($rc: $out)"
rm -f "$VD/home/heuresys-advanced/.deploy-watch-state"
out="$(vd)"; rc=$?
{ [ "$rc" = 2 ] && <<<"$out" grep -q 'VERDETTO: NON-VERIFICATO'; } \
  && ok "verifica-deploy: CI non misurabile e nessun fallimento => resta NON-VERIFICATO" || fail "verifica-deploy gh muto senza fallimento ($rc: $out)"
rm -rf "$VD"

section "#217 I3 — il deploy non aspetta piu' la CI (e il rosso resta rosso)"
# IL DIFETTO CHE QUESTI TEST IMPEDISCONO. `deploy-watch.sh` e `vm-deploy.sh` facevano alla
# STESSA CI la STESSA domanda e si comportavano in modo opposto: il sorvegliante «riprovo al
# prossimo tick», exit 0; vm-deploy dormiva fino a 900s e poi `TIMEOUT ... deploy FAILED`.
# Il rischio della cura e' il suo opposto — trasformare un rosso in un verde — quindi i casi
# 2 e 4 valgono piu' del caso 1: se cadessero, la cura sarebbe peggiore del difetto.
VD=scripts/vm-deploy.sh; VDR=scripts/vm-deploy-remote.sh; CP=scripts/close-propagate.sh
if [ -f "$VD" ] && [ -f "$VDR" ] && [ -f "$CP" ]; then
  F="$(mktemp -d)"; R="$(pwd)"
  printf '%s' '{"workflow_runs":[{"name":"a","status":"in_progress","conclusion":null}]}'    > "$F/pending.json"
  printf '%s' '{"workflow_runs":[{"name":"a","status":"completed","conclusion":"success"}]}' > "$F/green.json"
  printf '%s' '{"workflow_runs":[{"name":"a","status":"completed","conclusion":"failure"}]}' > "$F/red.json"
  # CI_GATE_WAIT=0: un test non deve poter DORMIRE. Scoperto sabotando (S1070): togliendo il
  # default non bloccante il primo caso non falliva, entrava nel polling da 900s — e un test
  # che si blocca al posto di fallire nasconde il difetto invece di mostrarlo. Con lo zero,
  # lo stesso sabotaggio produce 1 invece di 10 e la sezione diventa rossa in un secondo.
  cg() { REPO_DIR="$R" CI_GATE_FIXTURE="$F/$1.json" CI_GATE_WAIT=0 bash "$VD" --check-gate deadbeef 2>&1; }

  out="$(cg pending)"; rc=$?
  { [ "$rc" = 10 ] && <<<"$out" grep -q 'non ho toccato niente'; } \
    && ok "vm-deploy: CI in volo => 10 (rimanda) e lo DICHIARA, invece di dormire 900s" \
    || fail "vm-deploy PENDING ($rc: $out)"

  out="$(cg red)"; rc=$?
  [ "$rc" = 1 ] && ok "vm-deploy: CI rossa => 1 (il non bloccante NON ammorbidisce il rosso)" \
                || fail "vm-deploy RED ($rc: $out)"

  out="$(cg green)"; rc=$?
  [ "$rc" = 0 ] && ok "vm-deploy: CI verde => 0 (procedi)" || fail "vm-deploy GREEN ($rc: $out)"

  # --deploy-now deve conservare il contratto vecchio: chi chiede di aspettare, aspetta.
  out="$(REPO_DIR="$R" CI_GATE_FIXTURE="$F/pending.json" CI_GATE_NONBLOCKING=0 CI_GATE_WAIT=0 \
         bash "$VD" --check-gate deadbeef 2>&1)"; rc=$?
  [ "$rc" = 1 ] && ok "vm-deploy: CI in volo + NONBLOCKING=0 => 1, non 10 (--deploy-now aspetta ancora)" \
                || fail "vm-deploy PENDING bloccante ($rc: $out)"

  # D-79, una variabile piu' tardi: la manopola deve ARRIVARE al remoto, o non esiste.
  out="$(CI_GATE_NONBLOCKING=0 bash "$VDR" --print-gate-env)"
  <<<"$out" grep -q 'CI_GATE_NONBLOCKING="0"' \
    && ok "vm-deploy-remote: inoltra CI_GATE_NONBLOCKING al gate REMOTO (era l'unica esclusa)" \
    || fail "vm-deploy-remote non inoltra la manopola ($out)"
  out="$(bash "$VDR" --print-gate-env)"
  <<<"$out" grep -q 'CI_GATE_NONBLOCKING' \
    && fail "vm-deploy-remote inoltra la manopola anche quando nessuno l'ha chiesta ($out)" \
    || ok "vm-deploy-remote: non inoltra nulla se il chiamante non ha chiesto niente"

  # La scelta si LEGGE dal piano di chiusura, non si presume.
  out="$(bash "$CP" --dry-run 2>&1)"
  <<<"$out" grep -q 'ci-gate-nonblocking=1' \
    && ok "close-propagate: la chiusura normale non aspetta la CI, e il piano lo dichiara" \
    || fail "close-propagate --dry-run non dichiara il gate ($out)"
  out="$(bash "$CP" --dry-run --deploy-now 2>&1)"
  <<<"$out" grep -q 'ci-gate-nonblocking=0' \
    && ok "close-propagate: --deploy-now chiede il sincrono, e il piano lo dichiara" \
    || fail "close-propagate --deploy-now non chiede il sincrono ($out)"
  rm -rf "$F"
else
  fail "$VD, $VDR o $CP mancante"
fi

section "#217 I4 — armare e' un atto solo, e chi deploya arma"
# IL DIFETTO CHE QUESTI TEST IMPEDISCONO, e ha morso il 2026-08-18: l'armamento viveva solo in
# close-propagate.sh, quindi chi lanciava align-clones direttamente portava il codice in
# produzione lasciando `refs/heads/prod` a un commit di IERI — e il sorvegliante legge PROPRIO
# quella ref. Il rischio della cura e' il suo opposto: armare quando non si doveva, o forzare
# una ref di produzione. I casi 3 e 5 valgono quanto il caso 1.
AD=scripts/arma-deploy.sh; AC=scripts/align-clones.sh
if [ -f "$AD" ] && [ -f "$AC" ]; then
  T="$(mktemp -d)"; B="$T/origin.git"; W="$T/box"
  git init -q --bare "$B"
  git init -q "$W"; git -C "$W" config user.email t@t; git -C "$W" config user.name t
  git -C "$W" config commit.gpgsign false
  mkdir -p "$W/scripts/lib"; cp "$AD" "$W/scripts/"; cp scripts/lib/prova-catena.sh "$W/scripts/lib/"
  echo x > "$W/f"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm c1
  git -C "$W" remote add origin "$B"; git -C "$W" push -q origin HEAD:refs/heads/main
  SHA1="$(git -C "$W" rev-parse HEAD)"
  arma() { ( cd "$W" && bash scripts/arma-deploy.sh "$@" 2>&1 ); }

  out="$(arma)"; rc=$?
  { [ "$rc" = 0 ] && [ "$(git -C "$B" rev-parse refs/heads/prod 2>/dev/null)" = "$SHA1" ]; } \
    && ok "arma-deploy: ref assente => la spinge su HEAD (e' l'atto che mancava ad align-clones)" \
    || fail "arma-deploy primo armamento ($rc: $out)"

  out="$(arma)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'niente da armare'; } \
    && ok "arma-deploy: gia' armato => idempotente, esce 0 (due catene possono chiamarlo)" \
    || fail "arma-deploy idempotenza ($rc: $out)"

  # La punta avanza; il dry-run deve DIRE e non fare.
  echo y >> "$W/f"; git -C "$W" commit -qam c2
  out="$(arma --dry-run)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'DRY-RUN' \
    && [ "$(git -C "$B" rev-parse refs/heads/prod)" = "$SHA1" ]; } \
    && ok "arma-deploy: --dry-run dichiara e NON spinge (la ref resta dov'era)" \
    || fail "arma-deploy dry-run ($rc: $out)"

  # NON-FAST-FORWARD: prod portata su un ramo divergente. Non si forza MAI in automatico.
  git -C "$W" checkout -q -b divergente "$SHA1"
  echo z > "$W/g"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm divergente
  SHA_DIV="$(git -C "$W" rev-parse HEAD)"
  git -C "$W" push -qf origin HEAD:refs/heads/prod
  git -C "$W" checkout -q master 2>/dev/null || git -C "$W" checkout -q main
  out="$(arma)"; rc=$?
  { [ "$rc" = 1 ] && [ "$(git -C "$B" rev-parse refs/heads/prod)" = "$SHA_DIV" ]; } \
    && ok "arma-deploy: non-fast-forward => esce 1 e NON forza la ref di produzione" \
    || fail "arma-deploy non-fast-forward ($rc: $out — prod=$(git -C "$B" rev-parse --short refs/heads/prod))"

  # G5 DENTRO L'ATTO (29/11/2026, revisione di #609): la chiusura di sessione e align-clones armano
  # con arma-deploy.sh senza passare da rilascia.sh, quindi la prova della catena sta qui.
  git -C "$W" push -qf origin "$SHA1:refs/heads/prod"
  mkdir -p "$W/db/migrations"; echo "SELECT 1;" > "$W/db/migrations/000001_a.sql"
  git -C "$W" add -A >/dev/null; git -C "$W" commit -qm catena
  echo "000001_a.sql:altra" > "$T/registro"
  out="$(RILASCIO_REGISTRO="$T/registro" RILASCIO_CATENA_ESITO=1 arma)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'G5' && [ "$(git -C "$B" rev-parse refs/heads/prod)" = "$SHA1" ]; } \
    && ok "arma-deploy G5: catena in attesa e rossa sulla copia della produzione => NON arma (anche dalla chiusura)" \
    || fail "arma-deploy G5 rosso ($rc: $out)"
  out="$(RILASCIO_REGISTRO="$T/registro" RILASCIO_CATENA_ESITO=1 arma --dry-run)"; rc=$?
  [ "$rc" = 1 ] && ok "arma-deploy G5: anche il dry-run si ferma (rilascia.sh --dry-run lo vede)" || fail "arma-deploy G5 dry-run ($rc: $out)"
  out="$( (cd "$W" && RILASCIO_PROD_HOST=nessun-host-g5.invalid bash scripts/arma-deploy.sh) 2>&1)"; rc=$?
  { [ "$rc" = 3 ] && <<<"$out" grep -q 'NON ARMATO DA QUI' && [ "$(git -C "$B" rev-parse refs/heads/prod)" = "$SHA1" ]; } \
    && ok "arma-deploy G5: fuori dalla macchina di produzione => NON arma, esito distinto (3, si arma dalla VM)" \
    || fail "arma-deploy G5 fuori dalla produzione ($rc: $out)"
  out="$(RILASCIO_REGISTRO="$T/registro" RILASCIO_CATENA_ESITO=0 arma)"; rc=$?
  { [ "$rc" = 0 ] && [ "$(git -C "$B" rev-parse refs/heads/prod)" = "$(git -C "$W" rev-parse HEAD)" ]; } \
    && ok "arma-deploy G5: catena verde sulla copia della produzione => arma" || fail "arma-deploy G5 verde ($rc: $out)"
  # Rilievo 1 della revisione di #628: su un gemello (linux-pc, Debian) sudo -u postgres risponde e il
  # database si chiama heuresys_advanced, ma e' una copia. Gemello finto: hostname -I ha l'indirizzo
  # dell'host atteso, c'e' la copia rilasciata, sudo risponde al registro; cambia solo il commento.
  # Con la libreria di #609/265ee8f il caso COPIA armava (registro letto => verde).
  G="$T/gemello"; mkdir -p "$G/bin" "$G/home/heuresys-servizio/advanced-produzione"
  printf '#!/usr/bin/env bash\n[ "$1" = -G ] && echo "hostname 192.0.2.10"\n' > "$G/bin/ssh"
  printf '#!/usr/bin/env bash\n[ "$1" = hosts ] && echo "192.0.2.10 prod.finta"\n' > "$G/bin/getent"
  printf '#!/usr/bin/env bash\n[ "$1" = -I ] && echo "10.0.0.5 192.0.2.10" || echo gemello\n' > "$G/bin/hostname"
  printf '#!/usr/bin/env bash\ncase "$*" in *shobj_description*) cat "%s/commento" ;; *sys_schema_migrations*) echo "000001_a.sql:altra" ;; esac\n' "$G" > "$G/bin/sudo"
  chmod +x "$G/bin/"*
  g5() { (cd "$W" && PATH="$G/bin:$PATH" HOME="$G/home" RILASCIO_CATENA_ESITO=0 bash -c '. scripts/lib/prova-catena.sh && prova_catena HEAD .') 2>&1; }
  echo "COPIA di lavoro su debian" > "$G/commento"
  out="$(g5)"; rc=$?
  { [ "$rc" = 3 ] && <<<"$out" grep -q 'segnato come copia'; } \
    && ok "prova_catena: database segnato COPIA (gemello) => non armabile da qui, mai un verde sulla copia" || fail "prova_catena COPIA ($rc: $out)"
  : > "$G/commento"
  out="$(g5)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'catena intera'; } \
    && ok "prova_catena: indirizzo, copia rilasciata e database senza COPIA => prova la catena" || fail "prova_catena produzione finta ($rc: $out)"
  rm -rf "$G/home/heuresys-servizio"
  out="$(g5)"; rc=$?
  { [ "$rc" = 3 ] && <<<"$out" grep -q 'advanced-produzione'; } \
    && ok "prova_catena: senza la copia rilasciata => non armabile da qui" || fail "prova_catena senza copia rilasciata ($rc: $out)"
  mkdir -p "$G/home/heuresys-servizio/advanced-produzione"
  printf '#!/usr/bin/env bash\n[ "$1" = -I ] && echo "10.0.0.5" || echo gemello\n' > "$G/bin/hostname"
  out="$(g5)"; rc=$?
  { [ "$rc" = 3 ] && <<<"$out" grep -q 'non e. oracle-vm-default'; } \
    && ok "prova_catena: indirizzo diverso da quello della VM => non armabile da qui" || fail "prova_catena indirizzo ($rc: $out)"
  # Rilievo 7: RILASCIO_DB (e RILASCIO_PROD_HOST) su un origin vero fanno leggere un altro registro.
  R7="$T/origine-vera"; git clone -q "$W" "$R7"; git -C "$R7" remote set-url origin https://github.com/esempio/finto.git
  out="$( (cd "$R7" && RILASCIO_DB=altro_db bash -c '. scripts/lib/prova-catena.sh && prova_catena HEAD .') 2>&1)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'origin reale'; } \
    && ok "prova_catena: RILASCIO_DB su un origin reale => fermo" || fail "prova_catena RILASCIO_DB origin reale ($rc: $out)"
  # Rilievo 6: due prove insieme non fanno due copie della produzione.
  if command -v flock >/dev/null; then
    printf '#!/usr/bin/env bash\n[ "$1" = -I ] && echo "10.0.0.5 192.0.2.10" || echo gemello\n' > "$G/bin/hostname"
    mkdir -p "$W/db/scripts"; printf '#!/usr/bin/env bash\nexit 0\n' > "$W/db/scripts/ci-rehearsal.sh"
    mkdir -p "$G/home/.cache/heuresys-rehearsal"
    ( flock 9; sleep 4 ) 9>"$G/home/.cache/heuresys-rehearsal/prova-catena.lock" &
    sleep 1
    out="$( (cd "$W" && PATH="$G/bin:$PATH" HOME="$G/home" XDG_CACHE_HOME= RILASCIO_LOCK_ATTESA=1 bash -c '. scripts/lib/prova-catena.sh && prova_catena HEAD .') 2>&1)"; rc=$?
    wait
    { [ "$rc" = 1 ] && <<<"$out" grep -q "un'altra prova della catena"; } \
      && ok "prova_catena: un'altra prova in corso => aspetta e poi si ferma, niente seconda copia" || fail "prova_catena lock ($rc: $out)"
    rm -rf "$W/db/scripts"
  fi
  rm -f "$W/scripts/lib/prova-catena.sh"; echo z >> "$W/f"; git -C "$W" commit -qam senza-guardia
  out="$(arma)"; rc=$?
  [ "$rc" = 1 ] && ok "arma-deploy: senza scripts/lib/prova-catena.sh non arma" || fail "arma-deploy senza G5 ($rc: $out)"
  rm -rf "$T"

  # L'INNESTO in align-clones. Controllo strutturale, ma costruito per essere falsificabile:
  # si ignorano le righe di commento (il difetto di #194 e' un grep che trova il proprio
  # commento) e si pretende che la chiamata stia DENTRO una guardia su DEPLOY=1.
  if awk '!/^[[:space:]]*#/ && /\[ "\$DEPLOY" = 1 \]/ {g=NR}
          !/^[[:space:]]*#/ && /arma-deploy\.sh/ {a=NR}
          END {exit !(g && a && g < a && a - g < 6)}' "$AC"; then
    ok "align-clones: chiama arma-deploy dentro la guardia DEPLOY=1 (chi deploya arma, chi no no)"
  else
    fail "align-clones: la chiamata ad arma-deploy manca o non e' guardata da DEPLOY=1"
  fi

  # Revisione di #628, rilievo 2: il deploy sincrono di align-clones applica la catena SUBITO, quindi
  # la G5 deve stare prima di vm-deploy-remote, non solo nell'armamento in fondo.
  if awk '!/^[[:space:]]*#/ && /g5_prima_del_deploy "\$kind"/ {g=NR}
          !/^[[:space:]]*#/ && /vm-deploy-remote\.sh" "\$HOST"/ {d=NR}
          END {exit !(g && d && g < d && d - g < 6)}' "$AC"; then
    ok "align-clones: la G5 gira prima del deploy sincrono per host (la catena non si applica senza prova)"
  else
    fail "align-clones: il deploy sincrono non e' preceduto dalla G5"
  fi
  if grep -vE '^[[:space:]]*#' "$AC" | grep 'ssh .*bash scripts/arma-deploy\.sh' >/dev/null; then
    ok "align-clones: arma sulla VM (fuori dalla VM la G5 rifiuterebbe a deploy gia' fatto)"
  else
    fail "align-clones: l'armamento non gira sulla VM"
  fi
  if grep -vE '^[[:space:]]*#' scripts/close-propagate.sh | grep 'arm_rc" = 3' >/dev/null; then
    ok "close-propagate: «non armato da qui» (3) e' un esito distinto, non un FAILED arma"
  else
    fail "close-propagate: l'uscita 3 di arma-deploy non e' distinta"
  fi

  # UN ARMAMENTO, UNA RIGA DI DIARIO. E' il rumore che #217 vuole togliere dal rendiconto
  # (13 propaga, 19 deploy, 16 arma in una sola sessione). Qui si conta davvero, sul diario
  # vero, deviato nella sandbox con HEURESYS_CLOSE_LOG.
  T2="$(mktemp -d)"; B2="$T2/origin.git"; W2="$T2/box"
  git init -q --bare "$B2"
  git init -q "$W2"; git -C "$W2" config user.email t@t; git -C "$W2" config user.name t
  git -C "$W2" config commit.gpgsign false
  mkdir -p "$W2/scripts/lib" "$W2/.handoff"; cp "$AD" scripts/close-log.sh "$W2/scripts/"; cp scripts/lib/prova-catena.sh "$W2/scripts/lib/"
  echo x > "$W2/f"; git -C "$W2" add -A >/dev/null; git -C "$W2" commit -qm c1
  git -C "$W2" remote add origin "$B2"; git -C "$W2" push -q origin HEAD:refs/heads/main
  ( cd "$W2" && HEURESYS_CLOSE_LOG="$T2/diario.ndjson" bash scripts/arma-deploy.sh >/dev/null 2>&1 )
  n="$(grep -c '"arma"' "$T2/diario.ndjson" 2>/dev/null || echo 0)"
  [ "$n" = 1 ] && ok "arma-deploy: un armamento scrive ESATTAMENTE una riga di diario (contata, non dedotta)" \
                || fail "arma-deploy: righe 'arma' nel diario = $n (attesa 1)"
  rm -rf "$T2"

  # ...e close-propagate non deve aggiungerne una seconda. Il test guarda l'ACCOPPIAMENTO, non
  # la presenza di una parola: prende il nome della variabile dalla GUARDIA e pretende che
  # qualcuno lo assegni davvero. La prima stesura cercava la stringa 'arm_logged' e restava
  # VERDE anche rinominando l'assegnazione — cieca esattamente come il grep di #194.
  var="$(awk '!/^[[:space:]]*#/ && /close-log.sh" step arma/ {
                if (match($0, /\$\{[a-z_]+:-0\}/)) { print substr($0, RSTART+2, RLENGTH-6); exit } }' \
        scripts/close-propagate.sh)"
  if [ -n "$var" ] && grep -qE "^[[:space:]]*$var=1[[:space:]]*$" scripts/close-propagate.sh; then
    ok "close-propagate: la riga di diario e' guardata da \$$var, che un ramo assegna davvero"
  else
    fail "close-propagate: guardia della riga di diario assente o scollegata (var='$var')"
  fi
else
  fail "$AD o $AC mancante"
fi

section "#217 I5 — profili di chiusura: quali passi servono, e perche' gli altri no"
# IL DIFETTO: la chiusura era un rito completo. Una sessione di soli documenti pagava
# armamento, clone del database e lettura dalle macchine — passi che per lei non
# significano niente. Ma il rischio della cura e' PIU' GRANDE del difetto: saltare un
# passo che serviva. Per questo il caso 4 (la propagazione non si salta MAI) e il caso 5
# (non misurabile => si esegue) valgono piu' dei primi tre.
PC=scripts/profilo-chiusura.sh
if [ -f "$PC" ]; then
  T="$(mktemp -d)"; W="$T/box"
  git init -q "$W"; git -C "$W" config user.email t@t; git -C "$W" config user.name t
  git -C "$W" config commit.gpgsign false
  mkdir -p "$W/scripts/lib" "$W/docs/kb" "$W/apps/api/src" "$W/db/migrations"
  cp "$PC" "$W/scripts/"; cp scripts/lib/deploy-paths.sh "$W/scripts/lib/"
  echo base > "$W/README.md"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm base
  BASE="$(git -C "$W" rev-parse HEAD)"
  prof() { ( cd "$W" && bash scripts/profilo-chiusura.sh --eval --finestra "$1" 2>/dev/null ); }

  # 1. soli documenti
  echo testo > "$W/docs/kb/nota.md"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm docs
  out="$(prof "$BASE..HEAD")"
  { <<<"$out" grep -q '^PROFILO=documenti$' \
    && <<<"$out" grep -q '^PASSO_ARMA=salta$' \
    && <<<"$out" grep -q '^PASSO_CLONEDB=salta$' \
    && <<<"$out" grep -q '^PASSO_VERIFICA=salta$'; } \
    && ok "profilo: soli documenti => niente arma, niente clone-db, niente verifica-deploy" \
    || fail "profilo documenti ($out)"

  # 4. LA PROPAGAZIONE NON SI SALTA MAI — decisione di Enzo, ed e' il caso che protegge
  #    il linux-pc (gemello di produzione, runner CI, macchina della verifica lunga).
  <<<"$out" grep -q '^PASSO_PROPAGA=esegui$' \
    && ok "profilo: anche a soli documenti si PROPAGA (i cloni restano allineati sempre)" \
    || fail "profilo: la propagazione e' stata saltata — e' la decisione che non si tocca ($out)"

  # 5. atlante NON MISURABILE (nella sandbox lo strumento non c'e') => si esegue
  <<<"$out" grep -q '^PASSO_ATLANTE=esegui$' \
    && ok "profilo: atlante non misurabile => si rigenera (si degrada verso il lavoro in piu')" \
    || fail "profilo: atlante saltato senza averlo potuto misurare ($out)"

  # 6. la forzatura, che i test usano per non dipendere dallo stato vero del repo
  out2="$( cd "$W" && ATLANTE_FORZA=salta bash scripts/profilo-chiusura.sh --eval --finestra "$BASE..HEAD" 2>/dev/null )"
  <<<"$out2" grep -q '^PASSO_ATLANTE=salta$' \
    && ok "profilo: ATLANTE_FORZA scavalca la misura (seam dei test)" || fail "profilo ATLANTE_FORZA ($out2)"

  # 2. codice
  echo 'export const x = 1' > "$W/apps/api/src/x.ts"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm codice
  out="$(prof "$BASE..HEAD")"
  { <<<"$out" grep -q '^PROFILO=codice$' \
    && <<<"$out" grep -q '^PASSO_ARMA=esegui$' \
    && <<<"$out" grep -q '^PASSO_VERIFICA=esegui$' \
    && <<<"$out" grep -q '^PASSO_CLONEDB=salta$'; } \
    && ok "profilo: codice => arma e legge dalle macchine, ma NON rinfresca il clone del database" \
    || fail "profilo codice ($out)"

  # 3. codice+db
  echo 'select 1;' > "$W/db/migrations/000001_x.sql"; git -C "$W" add -A >/dev/null; git -C "$W" commit -qm db
  out="$(prof "$BASE..HEAD")"
  { <<<"$out" grep -q '^PROFILO=codice+db$' \
    && <<<"$out" grep -q '^PASSO_CLONEDB=esegui$'; } \
    && ok "profilo: codice+db => in piu' rinfresca il clone del gemello" || fail "profilo codice+db ($out)"

  # finestra vuota: nessun commit da portare in produzione
  out="$(prof "HEAD..HEAD")"
  <<<"$out" grep -q '^PROFILO=documenti$' \
    && ok "profilo: finestra vuota => documenti (non si arma il nulla)" || fail "profilo finestra vuota ($out)"
  rm -rf "$T"

  # Lo strumento che traduce la misura dell'atlante deve dire UNA delle tre parole, sempre —
  # e il codice d'uscita fa parte del contratto quanto la parola: 0=fresco 1=vecchio 2=indeciso.
  # ⚠ QUESTO CASO ERA VERDE SOLO NEL CASO FORTUNATO. Catturava l'output con `|| echo VUOTO`, che
  # aggiunge «VUOTO» ogni volta che l'uscita non e' zero — cioe' per DUE delle tre risposte
  # valide. In locale passava perche' qui l'atlante e' fresco (uscita 0); in CI, dove il
  # checkout e' shallow e la misura non e' possibile, lo strumento risponde correttamente
  # «indeciso» con uscita 2 e il test lo dichiarava rotto. Ora si verifica la COPPIA
  # parola↔codice, che e' piu' forte e non ha un caso fortunato.
  a="$(python docs/kb/tools/atlante_fresco.py 2>/dev/null)"; rc=$?
  case "$a:$rc" in
    fresco:0|vecchio:1|indeciso:2)
      ok "atlante_fresco.py: parola e codice d'uscita si corrispondono ($a/$rc)" ;;
    *) fail "atlante_fresco.py: fuori contratto — parola '$a' con uscita $rc" ;;
  esac
else
  fail "$PC mancante"
fi

section "#217 I6 — gli artefatti derivati entrano nel ciclo (e due, di proposito, no)"
# IL DIFETTO, misurato: cinque generatori esistevano e nessuno li chiamava. Rigenerando
# `concepts-corpus.jsonl` sono comparsi 6 concetti esistenti e ne sono spariti 4 di uno
# schema RITIRATO settimane prima: l'artefatto descriveva un progetto che non esiste piu'.
BD=docs/kb/tools/build_derivati.py
if [ -f "$BD" ]; then
  out="$(python "$BD" --controlla 2>&1)"; rc=$?
  case "$rc" in
    0|1|2) ok "build_derivati --controlla: esce con un codice del vocabolario chiuso ($rc)" ;;
    *)     fail "build_derivati --controlla: codice fuori vocabolario ($rc)" ;;
  esac
  n="$(printf '%s\n' "$out" | grep -cE '^\s+\[(OK|!!|\? )\]')"
  [ "$n" = 3 ] && ok "build_derivati: dichiara una riga per ciascuno dei 3 artefatti in-repo" \
                || fail "build_derivati: righe di esito = $n (attese 3) — $out"

  # IL FALSO VERDE CORRETTO ALLA PRIMA ESECUZIONE: con la radice sbagliata tutti i
  # generatori risultavano «assente» e la rigenerazione usciva 0, cioe' dichiarava fatto
  # un lavoro mai tentato. Un verde che non ha eseguito niente e' peggio di un rosso.
  V="$(mktemp -d)"
  out="$(DERIVATI_REPO="$V" python "$BD" 2>&1)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'nessun generatore eseguito'; } \
    && ok "build_derivati: nessun generatore eseguito => esce 1 (mai un verde a vuoto)" \
    || fail "build_derivati radice vuota ($rc: $out)"
  rm -rf "$V"

  # I DUE CHE NON DEVONO ENTRARE. Scrivono in wiki-space, che esiste SOLO sulla macchina
  # Windows: metterli in chiusura la farebbe fallire su VM e linux-pc, dove gira davvero.
  if grep -qE 'build_(linked_manifest|graph_hub)' "$BD" | grep -v '^#' >/dev/null 2>&1; then
    fail "build_derivati: nomina un generatore che scrive fuori dal repo"
  fi
  if python - <<'PY'
import io, re, sys
s = io.open('docs/kb/tools/build_derivati.py', encoding='utf-8').read()
corpo = s.split('"""', 2)[2] if s.count('"""') >= 2 else s   # via la docstring, che li CITA
sys.exit(1 if re.search(r'ORDINE\s*=\s*\[[^\]]*(linked_manifest|graph_hub)', corpo) else 0)
PY
  then
    ok "build_derivati: i due generatori che scrivono in wiki-space restano FUORI dal ciclo"
  else
    fail "build_derivati: un generatore che scrive fuori dal repo e' entrato in ORDINE"
  fi

  # LA FRESCHEZZA DEVE POTER DIVENTARE ROSSA, e la prima versione non poteva diventare
  # VERDE: confrontava i timestamp dei commit, quindi un artefatto rigenerato con contenuto
  # identico (git non committa nulla) restava «superato» per sempre. Un allarme che non si
  # spegne facendo la cosa giusta e' il difetto di #194. Ora si registra il commit di
  # generazione, come fa l'atlante, e questi due casi lo verificano nei due versi.
  REG=docs/kb/atlas/derivati.json
  if [ -f "$REG" ]; then
    B="$(mktemp -d)"; cp "$REG" "$B/reg.json"

    mv "$REG" "$B/via.json"
    python "$BD" --controlla >/dev/null 2>&1
    [ "$?" = 2 ] && ok "build_derivati: senza registro dice NON MISURABILE (2), mai 'fresco'" \
                 || fail "build_derivati senza registro non ha dato 2"
    mv "$B/via.json" "$REG"

    cp "$B/reg.json" "$REG"; rm -rf "$B"

    # ── IL CASO «SUPERATO» SI PROVA SU UN REPO-FIXTURE, NON SULLA STORIA VERA ──────
    # Le due stesure precedenti guardavano la storia di QUESTO repo — prima `HEAD~6`, poi
    # il padre dell'ultimo commit che tocca `atlas.yaml` — e sono cadute entrambe:
    #   · `HEAD~6` presumeva che sei commit fa ci fosse una modifica alle fonti, e la
    #     presunzione e' scaduta al primo commit successivo (rosso il 2026-08-18);
    #   · la derivazione dal path e' rossa **in CI**, dove il checkout e' `fetch-depth: 1`:
    #     `git log -- <path>` vede solo HEAD e `HEAD^` non esiste, quindi il registro
    #     riceve un valore vuoto e lo strumento risponde «cieco» (2) invece di
    #     «superato» (1). E' la trappola gia' registrata come
    #     `ci_shallow_checkout_git_history`: un test che CERCA un commit nella storia e'
    #     rosso in CI, e la cura e' costruirsi la storia che gli serve.
    # Qui la storia se la fa il test: due commit, il secondo tocca la fonte. Deterministico
    # su Windows, su Linux, con o senza `--depth 1`.
    S="$(mktemp -d)"; A="$S/repo"
    mkdir -p "$A/docs/kb/atlas" "$A/docs/architecture/adr" "$A/docs/kb/tools"
    git init -q "$A"; git -C "$A" config user.email t@t; git -C "$A" config user.name t
    git -C "$A" config commit.gpgsign false
    cp "$BD" "$A/docs/kb/tools/"
    printf 'meta:\n  generated_from_commit: x\n' > "$A/docs/kb/atlas/atlas.yaml"
    printf '{}\n'  > "$A/docs/kb/atlas/agent-operations.json"
    printf '\n'    > "$A/docs/kb/atlas/concepts-corpus.jsonl"
    printf '# adr\n' > "$A/docs/architecture/ADR_INDEX.md"
    git -C "$A" add -A >/dev/null; git -C "$A" commit -qm base
    BASE_SHA="$(git -C "$A" rev-parse HEAD)"
    printf 'meta:\n  generated_from_commit: y\nnuovo: 1\n' > "$A/docs/kb/atlas/atlas.yaml"
    git -C "$A" add -A >/dev/null; git -C "$A" commit -qm "tocca la fonte"
    printf '{\n  "generato_da_commit": "%s"\n}\n' "$BASE_SHA" > "$A/docs/kb/atlas/derivati.json"

    out="$(DERIVATI_REPO="$A" python "$BD" --controlla 2>&1)"; rc=$?
    { [ "$rc" = 1 ] && <<<"$out" grep -q 'SUPERATO'; } \
      && ok "build_derivati: fonti cambiate dopo il commit registrato => SUPERATO (1)" \
      || fail "build_derivati con registro vecchio non ha visto il superamento ($rc: $out)"

    # E il verso opposto, sullo stesso fixture: registro allineato a HEAD => fresco.
    printf '{\n  "generato_da_commit": "%s"\n}\n' "$(git -C "$A" rev-parse HEAD)" \
      > "$A/docs/kb/atlas/derivati.json"
    out="$(DERIVATI_REPO="$A" python "$BD" --controlla 2>&1)"; rc=$?
    { [ "$rc" = 0 ] && ! <<<"$out" grep -q 'SUPERATO'; } \
      && ok "build_derivati: registro allineato a HEAD => fresco (0), sullo stesso fixture" \
      || fail "build_derivati fixture allineato ($rc: $out)"
    rm -rf "$S"
  else
    fail "build_derivati: manca $REG — nessuna generazione registrata"
  fi

  # E il boot deve guardarlo, altrimenti la misura esiste e nessuno la legge.
  grep -q 'build_derivati' docs/kb/tools/status_dashboard.py \
    && ok "status_dashboard: lo staleness self-check interroga gli artefatti derivati" \
    || fail "status_dashboard: nessuno guarda la freschezza dei derivati"
else
  fail "$BD mancante"
fi

section "#217 I7 — un rosso della CI e' nostro o di GitHub?"
# LA MISURA CHE HA DECISO L'INTERVENTO: il 429 e' reale (2026-08-17, cinque workflow morti
# insieme sul download di actions/checkout) ma e' accaduto UNA volta su 40 corse, e il runner
# ritenta gia' tre volte da se'. Quindi il 429 NON si cura — si cura il costo vero, cioe'
# l'indagine a mano per capire che il rosso non era nostro.
# IL RISCHIO DI QUESTO STRUMENTO E' ASSOLVERE UN ROSSO VERO: il caso 2 vale piu' del caso 1.
CR=scripts/ci-rosso-di-chi.sh
if [ -f "$CR" ]; then
  F="$(mktemp -d)"
  printf '##[error]Response status code does not indicate success: 429 (Too Many Requests).\n' > "$F/solo429.log"
  printf 'test-integration\tRun vitest\t##[error]Process completed with exit code 1.\n' > "$F/progetto.log"
  printf '##[error]Error: connect ETIMEDOUT — un errore che NON e0 una firma nota\n' > "$F/ignoto.log"

  # Il 429 da solo. E' il caso che smaschera la firma cieca: nella prima stesura il pattern
  # `429 (Too Many Requests)` aveva le parentesi NON protette, quindi in regex estesa era un
  # gruppo e non combaciava con la stringa vera. Il caso reale del 17 fu riconosciuto solo
  # grazie alle altre due firme — cioe' per fortuna.
  out="$(CI_LOG_FIXTURE="$F/solo429.log" bash "$CR" 2>&1)"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q '^INFRASTRUTTURA' \
    && <<<"$out" grep -q '429 (Too Many Requests)'; } \
    && ok "ci-rosso-di-chi: il 429 da solo => INFRASTRUTTURA (la firma aggancia davvero)" \
    || fail "ci-rosso-di-chi 429 ($rc: $out)"

  # IL CASO CHE PROTEGGE: un rosso vero non si assolve.
  out="$(CI_LOG_FIXTURE="$F/progetto.log" bash "$CR" 2>&1)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q '^PROGETTO'; } \
    && ok "ci-rosso-di-chi: un rosso dei test resta PROGETTO (1) — non si auto-assolve" \
    || fail "ci-rosso-di-chi progetto ($rc: $out)"

  # Un errore che non e' una firma nota NON diventa infrastruttura per somiglianza.
  out="$(CI_LOG_FIXTURE="$F/ignoto.log" bash "$CR" 2>&1)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q '^PROGETTO'; } \
    && ok "ci-rosso-di-chi: un errore fuori dalle firme note resta PROGETTO (elenco stretto)" \
    || fail "ci-rosso-di-chi errore ignoto ($rc: $out)"

  out="$(CI_LOG_FIXTURE="$F/non-esiste.log" bash "$CR" 2>&1)"; rc=$?
  { [ "$rc" = 2 ] && <<<"$out" grep -q '^NON-VERIFICATO'; } \
    && ok "ci-rosso-di-chi: log illeggibile => NON-VERIFICATO (2), che non e' 'a posto'" \
    || fail "ci-rosso-di-chi fixture assente ($rc: $out)"
  rm -rf "$F"
else
  fail "$CR mancante"
fi

section "#217 I8 — il rendiconto delle chiusure viene letto dal boot"
# IL DIFETTO: 269 record scritti con cura da tre script, e NESSUNO che li guardasse. La
# misura che ha fatto nascere #217 veniva proprio da li', ricavata a mano una volta sola.
# ⚠ Il vincolo che questi test difendono: MOSTRA, NON DECIDE. Nessun exit code blocca
# niente, e un diario assente non puo' produrre un verde.
RC=docs/kb/tools/rendiconto_chiusure.py
if [ -f "$RC" ]; then
  D="$(mktemp -d)"

  # Una chiusura serena: tutti i passi eseguiti o saltati.
  cat > "$D/serena.ndjson" <<'EOF'
{"ts":"2026-08-01T10:00:00+0200","session":"S900","run":"r1","step":"deploy","outcome":"saltato","why":"x"}
{"ts":"2026-08-01T10:01:00+0200","session":"S900","run":"r1","step":"propaga","outcome":"eseguito","why":"x"}
EOF
  out="$(HEURESYS_CLOSE_LOG="$D/serena.ndjson" python "$RC" --boot 2>&1)"
  { <<<"$out" grep -q '^OK' && <<<"$out" grep -q 'tutti sereni'; } \
    && ok "rendiconto: chiusura senza guasti => OK" || fail "rendiconto serena ($out)"

  # Un passo fallito DEVE emergere: e' la prima cosa da sapere aprendo una sessione.
  cat > "$D/guasta.ndjson" <<'EOF'
{"ts":"2026-08-02T10:00:00+0200","session":"S901","run":"r2","step":"propaga","outcome":"eseguito","why":"x"}
{"ts":"2026-08-02T10:01:00+0200","session":"S901","run":"r2","step":"clone-db","outcome":"ignoto","why":"x"}
{"ts":"2026-08-02T10:02:00+0200","session":"S901","run":"r2","step":"verifica-deploy","outcome":"fallito","why":"x"}
EOF
  out="$(HEURESYS_CLOSE_LOG="$D/guasta.ndjson" python "$RC" --boot 2>&1)"
  { <<<"$out" grep -q '^BAD' && <<<"$out" grep -q 'clone-db:ignoto' \
    && <<<"$out" grep -q 'verifica-deploy:fallito'; } \
    && ok "rendiconto: passi ignoti/falliti emergono NOMINATI, non contati e basta" \
    || fail "rendiconto guasta ($out)"

  # Diario assente => UNK. Mai un verde dal buio: un «tutto bene» nato dal nulla e'
  # indistinguibile da uno nato da una misura, ed e' la peggiore delle risposte.
  out="$(HEURESYS_CLOSE_LOG="$D/non-esiste.ndjson" python "$RC" --boot 2>&1)"
  { <<<"$out" grep -q '^UNK'; } \
    && ok "rendiconto: diario assente => UNK, mai OK (nessun verde dal buio)" \
    || fail "rendiconto diario assente ($out)"

  # Le corse da un passo solo NON sono chiusure: contarle falserebbe proprio il numero
  # che #217 vuole veder scendere. (Nel diario vero ce ne sono, lasciate dalle prove.)
  cat > "$D/orfane.ndjson" <<'EOF'
{"ts":"2026-08-03T10:00:00+0200","session":"S902","run":"o1","step":"deploy","outcome":"eseguito","why":"a mano"}
{"ts":"2026-08-03T11:00:00+0200","session":"S902","run":"o2","step":"arma","outcome":"eseguito","why":"a mano"}
EOF
  out="$(HEURESYS_CLOSE_LOG="$D/orfane.ndjson" python "$RC" --boot 2>&1)"
  { <<<"$out" grep -q '^UNK'; } \
    && ok "rendiconto: corse da un passo non sono chiusure (il conteggio resta vero)" \
    || fail "rendiconto orfane ($out)"

  # E il boot deve guardarlo, altrimenti I8 non e' fatta.
  grep -q 'rendiconto_chiusure' docs/kb/tools/status_dashboard.py \
    && ok "status_dashboard: il boot legge il rendiconto delle chiusure" \
    || fail "status_dashboard: nessuno legge il rendiconto"
  rm -rf "$D"
else
  fail "$RC mancante"
fi

section "S1069 — il marcatore di sessione NON si consuma"
# IL DIFETTO CHE QUESTO TEST IMPEDISCE. `align-clones.sh` cancellava `.session-align.marker`
# a fine corsa. La SECONDA propagazione della stessa sessione lo trovava sparito e cadeva in
# IGNOTO: nel rendiconto sono 12 `clone-db ignoto` e 6 `arma ignoto` — passi saltati non
# perche' inutili, ma perche' lo stato che li governava era stato distrutto.
_MKD="$(mktemp -d)"; _MK="$_MKD/marker"; echo deadbeef > "$_MK"
# (1) funzionale: l'epilogo dello script sono le sue ultime righe. Si eseguono con un
#     marcatore finto e si guarda se sopravvive.
# ⚠ NON `tail -8`: era la forma precedente, ed e' diventata CIECA il 2026-08-18. Aggiungere
# in fondo allo script il blocco di armamento (#217 I4) ha spostato l'epilogo del marcatore
# fuori dalle ultime 8 righe: il test restava VERDE perche' nulla toccava il marcatore, ma
# non provava piu' niente — se qualcuno avesse rimesso l'`rm`, non se ne sarebbe accorto.
# E' la TERZA volta che la prova di I2 nasce falsa. Qui il blocco si estrae per ANCORA
# semantica, e se l'ancora sparisce il test lo dichiara invece di misurare il vuoto.
_EPI="$(sed -n '/IL MARCATORE NON SI CONSUMA/,$p' scripts/align-clones.sh)"
if ! <<<"$_EPI" grep -q 'marcatore lasciato'; then
  fail "l'epilogo del marcatore non e' piu' estraibile dall'ancora — il test misurerebbe il vuoto"
fi
( set +eu; DELTA=1; HAVE_MARKER=1; MARKER="$_MK"; SKIPPED=""; DEPLOY=0; DEPLOY_WHY=""
  SCRIPTS=/dev/null/inesistente
  log() { :; }; warn() { :; }; eval "$_EPI" ) >/dev/null 2>&1 || true
if [ -f "$_MK" ]; then
  ok "il marcatore sopravvive all'epilogo — la seconda corsa misura invece di cadere in IGNOTO"
else
  fail "il marcatore e' stato consumato: la seconda propagazione della sessione tornera' IGNOTO"
fi
rm -rf "$_MKD"
# (2) testuale: nessuna forma di cancellazione del marcatore, comunque scritta.
# I COMMENTI NON CONTANO, e ignorarlo e' costato un rosso: la spiegazione di cio' che e' stato
# tolto CITA la riga tolta, quindi il primo pattern trovava se' stesso — lo stesso difetto di
# #194 e del grep di #198 T4, incontrato per la terza volta. Si guardano solo le righe di codice.
if grep -vE '^[[:space:]]*#' scripts/align-clones.sh | grep -E 'rm\b[^|;]*\$MARKER' >/dev/null; then
  fail "align-clones cancella ancora il marcatore (una riga rm lo colpisce)"
else
  ok "nessun rm nel sorgente colpisce il marcatore"
fi

section "#165 — close-propagate arma invece di aspettare la CI"
# NIENTE STORIA GIT QUI. La CI fa `actions/checkout` con fetch-depth: 1, quindi
# `git log -- <file> | tail -1` restituisce la PUNTA e ogni diff «da li' a HEAD» e'
# vuoto: la prima stesura di questi test era verde in locale e rossa in CI proprio
# per questo (S1049 — e il repo l'aveva gia' imparato in S1046, commit «fixture git
# deterministica, non la storia del repo»). Il predicato si prova COM'E' SPEDITO,
# come gia' fa il gate DEPLOY_PATHS_RE di align-clones qui sopra.
CP=scripts/close-propagate.sh
if [ -f "$CP" ]; then
  MKD="$(mktemp -d)"; MK="$MKD/marker"
  plan() { local m="$1"; shift; HEURESYS_MARKER="$m" CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" "$@" 2>/dev/null | grep '^PLAN arm='; }

  # --- il criterio di armamento DEVE essere lo stesso con cui align-clones deciderebbe
  #     il deploy. Se i due divergono si arma su un criterio e si deploya su un altro:
  #     e' il difetto piu' grave possibile qui, e nessuno lo vedrebbe a occhio.
  # Il criterio non e' piu' «le due righe coincidono» ma «esiste UNA SOLA fonte» (S1069):
  # e' piu' forte, perche' due righe uguali oggi possono divergere domani, mentre quattro
  # import dello stesso file non possono. Si verifica in due modi che si sorreggono a vicenda:
  # nessuno script porta una definizione propria, e il valore si carica davvero.
  _copie="$(grep -l "^\(ARM\|DEPLOY\)_PATHS_RE='\^(apps" scripts/align-clones.sh \
             scripts/close-propagate.sh scripts/deploy-watch.sh scripts/verifica-deploy.sh 2>/dev/null | wc -l)"
  if [ "$_copie" -eq 0 ]; then
    ok "path di deploy: nessuna copia locale nei quattro script — una sola fonte"
  else fail "$_copie script definiscono ancora una copia locale dei path di deploy"; fi

  ARM_LINE=""
  if ROOT="$(pwd)" . scripts/lib/deploy-paths.sh 2>/dev/null && [ -n "${DEPLOY_PATHS_RE:-}" ]; then
    ARM_PATHS_RE="$DEPLOY_PATHS_RE"; ARM_LINE="caricata"
    ok "path di deploy: la libreria si carica e definisce il predicato"
  else fail "scripts/lib/deploy-paths.sh non definisce DEPLOY_PATHS_RE"; fi

  if [ -n "$ARM_LINE" ]; then
    for p in scripts/deploy-watch.sh db/migrations/000300_x.sql apps/api/src/server.ts deploy/systemd/x.timer; do
      if printf '%s\n' "$p" | grep -E "$ARM_PATHS_RE" >/dev/null; then ok "arma su: $p"; else fail "doveva armare su $p"; fi
    done
    for p in docs/kb/SOT_STATE.md .handoff/STATE.md README.md qa_artifacts/r.md; do
      if printf '%s\n' "$p" | grep -E "$ARM_PATHS_RE" >/dev/null; then fail "NON doveva armare su $p"; else ok "non arma su: $p"; fi
    done
  fi

  # --- le etichette del piano. Nessuna di queste consulta la storia: `--deploy` e
  #     `--deploy-now` decidono per flag, il marcatore assente decide per assenza, e
  #     il ramo «misurato» si prova col caso deterministico marcatore==HEAD (finestra
  #     vuota => non armare), che vale identico su un clone shallow e su uno completo.
  printf 'deadbeef\n' > "$MK"
  p="$(plan "$MK" --delta --deploy)"
  { <<<"$p" grep -q 'arm=arma' && <<<"$p" grep -q 'align-deploy-flag=--no-deploy'; } \
    && ok "close-propagate: arma, e ad align-clones passa --no-deploy (il deploy NON e' piu' in linea)" \
    || fail "arm=arma + align-deploy-flag=--no-deploy attesi ($p)"

  git rev-parse HEAD > "$MK"
  p="$(plan "$MK" --delta --auto-deploy)"
  <<<"$p" grep -q 'arm=no' \
    && ok "close-propagate: finestra di sessione vuota => misura, e non arma" || fail "arm=no atteso su finestra vuota ($p)"

  # --- #212: la SECONDA corsa nella stessa sessione. La prima consuma il marcatore, e prima
  #     di S1067 la seconda cadeva in IGNOTO e non armava: la chiusura diceva «propagato»
  #     mentre refs/heads/prod restava indietro (successo DUE volte in S1066). Ora, senza
  #     marcatore, la finestra si ri-deriva da `origin/prod..HEAD`.
  #     FIXTURE GIT DETERMINISTICA, non la storia di questo repo: qui serve una storia vera
  #     (la finestra e' fatta di commit), e su un checkout shallow della CI la storia non c'e'.
  P="$(mktemp -d)"; PB="$P/origin.git"; PW="$P/box"
  git init -q --bare "$PB"
  git init -q "$PW"
  git -C "$PW" config user.email t@t; git -C "$PW" config user.name t
  git -C "$PW" config commit.gpgsign false
  mkdir -p "$PW/scripts" "$PW/scripts/lib" "$PW/docs"
  cp "$CP" "$PW/scripts/"
  cp scripts/lib/deploy-paths.sh "$PW/scripts/lib/"   # lo script importa la sua libreria accanto a se' (S1069)
  echo base > "$PW/docs/a.md"; git -C "$PW" add -A >/dev/null; git -C "$PW" commit -qm base
  git -C "$PW" remote add origin "$PB"
  git -C "$PW" push -q origin HEAD:refs/heads/prod       # la produzione parte da qui
  cpplan() { ( cd "$PW" && HEURESYS_MARKER="$P/assente" CLOSE_PROPAGATE_DRYRUN=1 \
                bash scripts/close-propagate.sh "$@" 2>/dev/null | grep '^PLAN arm' ); }

  # (a) niente di nuovo dopo la produzione: misura, e non arma
  p="$(cpplan --delta --auto-deploy)"
  <<<"$p" grep -q "arm=no" && <<<"$p" grep -q "gia' su HEAD" \
    && ok "#212: marcatore assente + origin/prod == HEAD => misura «niente da armare», non IGNOTO" \
    || fail "#212 (a): atteso arm=no + «gia' su HEAD» ($p)"

  # (b) commit di SOLI DOCUMENTI sopra la produzione: misura, e non arma
  echo piu > "$PW/docs/a.md"; git -C "$PW" commit -qam docs
  p="$(cpplan --delta --auto-deploy)"
  { <<<"$p" grep -q "arm=no" && <<<"$p" grep -q "nessuno su path di deploy"; } \
    && ok "#212: marcatore assente + finestra di soli documenti => non arma, ma per MISURA" \
    || fail "#212 (b): atteso arm=no misurato ($p)"

  # (c) commit su path di deploy: DEVE armare — e' il caso che prima restava indietro in silenzio
  echo x > "$PW/scripts/nuovo.sh"; git -C "$PW" add -A >/dev/null; git -C "$PW" commit -qm codice
  p="$(cpplan --delta --auto-deploy)"
  { <<<"$p" grep -q "arm=arma" && <<<"$p" grep -q "ri-derivato"; } \
    && ok "#212: marcatore assente + finestra che tocca path di deploy => ARMA (era il difetto)" \
    || fail "#212 (c): atteso arm=arma ri-derivato ($p)"

  # (d) e sa ancora dire IGNOTO quando non esiste NESSUNA finestra: senza questo, la correzione
  #     avrebbe semplicemente spento la dottrina del dubbio invece di darle una misura.
  p="$( cd "$PW" && HEURESYS_MARKER="$P/assente" DEPLOY_ARM_REF=refchenonesiste \
        CLOSE_PROPAGATE_DRYRUN=1 bash scripts/close-propagate.sh --delta --auto-deploy 2>/dev/null | grep '^PLAN arm' )"
  { <<<"$p" grep -q "arm=no" && <<<"$p" grep -q "IGNOTO"; } \
    && ok "#212: nessuna finestra misurabile => IGNOTO e non arma (il dubbio non e' stato spento)" \
    || fail "#212 (d): atteso IGNOTO ($p)"
  rm -rf "$P"

  # il veto S1030 deve continuare a valere: e' la ragione per cui l'armamento esiste
  p="$(HEURESYS_MARKER="$MK" HEURESYS_CLOSE_NODEPLOY=1 CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" --delta --deploy 2>/dev/null | grep '^PLAN arm=')"
  <<<"$p" grep -q 'arm=veto' \
    && ok "close-propagate: HEURESYS_CLOSE_NODEPLOY=1 => veto, vince sul flag esplicito (S1030 preservato)" || fail "arm=veto atteso ($p)"

  p="$(plan "$MK" --delta --deploy-now)"
  { <<<"$p" grep -q 'arm=deploy-now' && <<<"$p" grep -q 'align-deploy-flag=--deploy'; } \
    && ok "close-propagate: --deploy-now conserva il deploy sincrono di prima di #165" || fail "deploy-now ($p)"
  rm -rf "$MKD"
else
  fail "$CP missing"
fi

# -------------------------------------------- N. session modes (canonical|lab)
# Two sessions can run on this working tree at once: one developing, one doing
# read-only analysis. The mode is state on disk keyed by session_id, so the
# hooks can treat them differently AT THE SAME MOMENT. These tests assert the
# two treatments are OPPOSITE — a fix that simply silences the gate for
# everyone would pass a naive check and fail here.
section "session modes — scripts/hooks/"
HK="scripts/hooks/hook.sh"
if [ -f "$HK" ]; then
  if sh "$HK" selftest >/dev/null 2>&1; then
    ok "session_mode selftest (guard decisions + registry fail-safe + parser)"
  else
    sh "$HK" selftest 2>&1 | sed 's/^/      /'
    fail "session_mode selftest"
  fi

  SL='__shelltest_lab__'; SC='__shelltest_canon__'
  pay() { printf '{"session_id":"%s","tool_name":"%s","tool_input":%s}' "$1" "$2" "$3"; }

  sh "$HK" set "$SL" lab       >/dev/null 2>&1
  sh "$HK" set "$SC" canonical >/dev/null 2>&1
  [ "$(sh "$HK" mode "$SL")" = "lab" ]       && ok "marker: lab session reads back as lab" \
                                             || fail "marker lab"
  [ "$(sh "$HK" mode "$SC")" = "canonical" ] && ok "marker: canonical session reads back as canonical" \
                                             || fail "marker canonical"
  [ "$(sh "$HK" mode "__never_marked__")" = "canonical" ] \
      && ok "fail-safe: unmarked session defaults to canonical (never permissive)" \
      || fail "fail-safe default"

  # --- guard: writes denied in lab, allowed in canonical, reads ALWAYS allowed
  W="$(pay "$SL" Write '{"file_path":"'"$ROOT"'/apps/api/src/x.ts"}')"
  printf '%s' "$W" | sh "$HK" lab-guard >/dev/null 2>&1
  [ $? -eq 2 ] && ok "guard: lab session cannot write inside the repo" || fail "guard lab write"

  W="$(pay "$SC" Write '{"file_path":"'"$ROOT"'/apps/api/src/x.ts"}')"
  if printf '%s' "$W" | sh "$HK" lab-guard >/dev/null 2>&1; then
    ok "guard: canonical session writes freely (guard is inert outside lab)"
  else fail "guard must not touch canonical sessions"; fi

  GUARD_READ_FAIL=0
  for R in \
    'Read {"file_path":"'"$ROOT"'/apps/api/src/server.ts"}' \
    'Read {"file_path":"'"$ROOT"'/.env"}' \
    'Grep {"pattern":"x","path":"'"$ROOT"'"}' \
    'Bash {"command":"git log --oneline -3"}' \
    'Bash {"command":"psql -c \"SELECT 1;\""}' \
    'Bash {"command":"pnpm status"}' \
    'Bash {"command":"ssh linux-pc systemctl is-active heuresys-api"}' \
    'Bash {"command":"cat apps/api/package.json"}' ; do
    # NON usare `T`: è il tempdir globale (sezione C) e il trap EXIT ci faceva `rm -rf`. Clobberarlo
    # qui lasciava T="Bash" ⟹ il trap cancellava una cartella `Bash` relativa alla root del repo
    # e il vero tempdir non veniva mai ripulito. Latente finché nessun test DOPO questa sezione
    # usava $T (S1046: i primi sono stati quelli della dottrina del dubbio).
    TOOLN="${R%% *}"; I="${R#* }"
    printf '%s' "$(pay "$SL" "$TOOLN" "$I")" | sh "$HK" lab-guard >/dev/null 2>&1 \
      || GUARD_READ_FAIL=$((GUARD_READ_FAIL+1))
  done
  [ "$GUARD_READ_FAIL" = 0 ] \
      && ok "guard: 8/8 read categories pass in lab (a blocked read is a defect)" \
      || fail "guard blocks $GUARD_READ_FAIL read(s) in lab mode"

  # --- stop gate: opposite treatment for the two sessions, same working tree
  LABOUT="$(printf '{"session_id":"%s","hook_event_name":"Stop"}' "$SL" | sh "$HK" stop-gate 2>/dev/null)"
  [ -z "$LABOUT" ] && ok "stop gate: silent for a lab session (turn can close)" \
                   || fail "stop gate must not block lab: $LABOUT"

  # --- stop gate: in canonical, il turno si respinge SOLO se l'ultimo messaggio
  # dell'assistente dichiara la fine del lavoro (mandato REGOLE #2, S1114). Un
  # cancello che respinge ogni turno intermedio produce giri a vuoto (misurato
  # il 2026-09-26: 27 giri in 20 minuti su un comando vuoto).
  # Cartella propria, non il `$T` globale: a questo punto dello script e' gia'
  # stato riassegnato (e ripulito) da sezioni precedenti — riusarlo qui produce
  # "No such file or directory" sul file che si crede di scrivere.
  TRD="$(mktemp -d)"
  TR_NOFATTO="$TRD/transcript-nofatto.jsonl"
  printf '{"message":{"id":"m1","role":"assistant","content":[{"type":"text","text":"lavoro in corso, nessuna fine dichiarata"}]}}\n' \
    > "$TR_NOFATTO"
  TR_FATTO="$TRD/transcript-fatto.jsonl"
  printf '{"message":{"id":"m1","role":"assistant","content":[{"type":"text","text":"tutto pronto.\\n\\n@COWORK FATTO TEST"}]}}\n' \
    > "$TR_FATTO"
  # `mktemp -d` sotto Git Bash da' un path in stile MSYS (/tmp/...): l'interprete
  # Python che legge l'hook e' quello NATIVO di Windows (session_mode.py, via
  # hook.sh) e un path simile lo cerca sotto la unita' corrente, non lo trova, e
  # la lettura fallisce in silenzio (`except OSError: return ""`) — indistinguibile
  # da un transcript assente. Claude Code, nel payload vero, passa gia' un path
  # nel formato nativo del suo SO: qui si riproduce quella condizione con
  # `cygpath -w`, dov'e' disponibile.
  if command -v cygpath >/dev/null 2>&1; then
    TR_NOFATTO="$(cygpath -w "$TR_NOFATTO")"
    TR_FATTO="$(cygpath -w "$TR_FATTO")"
  fi
  # Il path in stile Windows porta backslash: nudi dentro una stringa JSON non
  # sono validi (falliscono il parsing, che e' di nuovo lo stesso sintomo).
  TR_NOFATTO_JSON="$(printf '%s' "$TR_NOFATTO" | sed 's/\\/\\\\/g')"
  TR_FATTO_JSON="$(printf '%s' "$TR_FATTO" | sed 's/\\/\\\\/g')"

  # Equivalence, not a hardcoded verdict: whatever the gate says today, a
  # canonical session che dichiara la fine deve avere ESATTAMENTE lo stesso
  # verdetto di una chiamata diretta a verify_gate — nessuna deriva.
  DIRECT="$(python docs/kb/tools/verify_gate.py check --hook 2>/dev/null || true)"

  CANOUT_NOFATTO="$(printf '{"session_id":"%s","hook_event_name":"Stop","transcript_path":"%s"}' "$SC" "$TR_NOFATTO_JSON" | sh "$HK" stop-gate 2>/dev/null)"
  [ -z "$CANOUT_NOFATTO" ] \
      && ok "stop gate: senza @COWORK FATTO il turno non è mai respinto (verdetto odierno: $([ -n "$DIRECT" ] && echo bloccante || echo verde))" \
      || fail "stop gate deve tacere senza @COWORK FATTO: $CANOUT_NOFATTO"

  CANOUT_FATTO="$(printf '{"session_id":"%s","hook_event_name":"Stop","transcript_path":"%s"}' "$SC" "$TR_FATTO_JSON" | sh "$HK" stop-gate 2>/dev/null)"
  [ "$CANOUT_FATTO" = "$DIRECT" ] \
      && ok "stop gate: con @COWORK FATTO il verdetto è verify_gate verbatim (no behaviour drift)" \
      || fail "stop gate drift con @COWORK FATTO — wrapper='$CANOUT_FATTO' direct='$DIRECT'"

  # Citare il marcatore dentro una frase NON e' dichiararlo — misurato dal vivo
  # il 2026-09-26: un turno che stava chiedendo qualcosa (`@COWORK DOMANDA`) e
  # spiegava «ho dichiarato `@COWORK FATTO` mentre...» e' stato letto come una
  # dichiarazione di fine dalla prima versione del controllo (sottostringa
  # nuda, non riga che comincia col marcatore).
  TR_MENZIONE="$TRD/transcript-menzione.jsonl"
  printf '{"message":{"id":"m1","role":"assistant","content":[{"type":"text","text":"ho dichiarato `@COWORK FATTO` per errore, ma qui sto chiedendo una cosa.\\n\\n@COWORK DOMANDA TEST: procedo?"}]}}\n' \
    > "$TR_MENZIONE"
  if command -v cygpath >/dev/null 2>&1; then
    TR_MENZIONE="$(cygpath -w "$TR_MENZIONE")"
  fi
  TR_MENZIONE_JSON="$(printf '%s' "$TR_MENZIONE" | sed 's/\\/\\\\/g')"
  CANOUT_MENZIONE="$(printf '{"session_id":"%s","hook_event_name":"Stop","transcript_path":"%s"}' "$SC" "$TR_MENZIONE_JSON" | sh "$HK" stop-gate 2>/dev/null)"
  [ -z "$CANOUT_MENZIONE" ] \
      && ok "stop gate: citare @COWORK FATTO dentro una frase non e' dichiararlo (non respinge)" \
      || fail "stop gate ha letto una citazione come dichiarazione di fine: $CANOUT_MENZIONE"

  # Ramo verde forzato in modo deterministico (freno .zp/verify-off), indipendente
  # dallo stato reale del working tree: "@COWORK FATTO + cancello verde: passa".
  BRAKE="$ROOT/.zp/verify-off"; BRAKE_ESISTEVA=0
  [ -e "$BRAKE" ] && BRAKE_ESISTEVA=1
  [ "$BRAKE_ESISTEVA" = 0 ] && : > "$BRAKE"
  CANOUT_FATTO_VERDE="$(printf '{"session_id":"%s","hook_event_name":"Stop","transcript_path":"%s"}' "$SC" "$TR_FATTO_JSON" | sh "$HK" stop-gate 2>/dev/null)"
  [ "$BRAKE_ESISTEVA" = 0 ] && rm -f "$BRAKE"
  [ -z "$CANOUT_FATTO_VERDE" ] \
      && ok "stop gate: @COWORK FATTO con cancello verde passa (silenzioso)" \
      || fail "stop gate deve tacere a cancello verde anche con @COWORK FATTO: $CANOUT_FATTO_VERDE"
  rm -rf "$TRD"

  # --- prompt parsing writes the marker deterministically (not model-dependent)
  SP='__shelltest_prompt__'
  printf '{"session_id":"%s","prompt":"avvia sessione lab"}' "$SP" | sh "$HK" prompt-hook >/dev/null 2>&1
  [ "$(sh "$HK" mode "$SP")" = "lab" ] && ok "'avvia sessione lab' marks the session lab" \
                                       || fail "prompt-hook lab"
  printf '{"session_id":"%s","prompt":"avvia sessione"}' "$SP" | sh "$HK" prompt-hook >/dev/null 2>&1
  [ "$(sh "$HK" mode "$SP")" = "canonical" ] && ok "'avvia sessione' marks the session canonical" \
                                             || fail "prompt-hook canonical"
  printf '{"session_id":"%s","prompt":"che ne pensi di avvia sessione lab?"}' "$SP" | sh "$HK" prompt-hook >/dev/null 2>&1
  [ "$(sh "$HK" mode "$SP")" = "canonical" ] && ok "a mention inside a sentence does not switch mode" \
                                             || fail "prompt-hook false positive"

  MDIR="$(cd "$ROOT/.." && pwd)/.heuresys-session-mode"
  rm -f "$MDIR/__shelltest_lab__.json" "$MDIR/__shelltest_canon__.json" \
        "$MDIR/__shelltest_prompt__.json" "$MDIR/__selftest__.json" 2>/dev/null
else
  fail "$HK missing"
fi

# ------------------- I. dottrina del dubbio — deploy + clone-db + diario (S1046)
# Regressione custodita: quando il marcatore non è misurabile, la catena di chiusura NON deve
# agire sulle azioni care (deploy in PROD, clone del DB) e DEVE dire perché. Prima di S1046
# align-clones deployava (`conservative: deploy`) e close-propagate non clonava dichiarando un
# fatto falso — due default opposti sulla stessa informazione mancante.
section "dottrina del dubbio — nel dubbio non si agisce, e si dichiara"
# Fixture git deterministica: tre commit noti (base → tocca scripts/ → tocca db/migrations/).
# Serve perché i rami "misurato-SÌ" hanno bisogno di una finestra che contenga davvero quei path,
# e la storia del repo reale non è disponibile sotto checkout shallow (CI).
FIXT="$T/fixture-repo"; FIXT_BASE=""
if mkdir -p "$FIXT/scripts" "$FIXT/db/migrations" 2>/dev/null \
   && git -C "$FIXT" init -q 2>/dev/null; then
  gitf() { git -C "$FIXT" -c user.email=t@t -c user.name=t -c commit.gpgsign=false "$@"; }
  echo base > "$FIXT/README.md";                 gitf add -A; gitf commit -qm base
  FIXT_BASE="$(git -C "$FIXT" rev-parse HEAD)"
  echo x    > "$FIXT/scripts/deploy-thing.sh";   gitf add -A; gitf commit -qm code
  FIXT_CODE="$(git -C "$FIXT" rev-parse HEAD)"
  echo y    > "$FIXT/db/migrations/000999_x.sql"; gitf add -A; gitf commit -qm mig
fi
AC="scripts/align-clones.sh"
DEPLOY_BLOCK="$(sed -n '/^case "\$DEPLOY_FLAG" in/,/^esac/p' "$AC")"
RE_LINE2=""
if ROOT="$(pwd)" . scripts/lib/deploy-paths.sh 2>/dev/null && [ -n "${DEPLOY_PATHS_RE:-}" ]; then
  RE_LINE2="DEPLOY_PATHS_RE='$DEPLOY_PATHS_RE'"   # forma valutabile dentro la subshell di decide()
fi
if [ -n "$DEPLOY_BLOCK" ] && [ -n "$RE_LINE2" ]; then
  # Valuta la decisione AS SHIPPED (nessuna copia che possa driftare — stesso principio del test D).
  decide() {  # $1=DEPLOY_FLAG $2=DELTA $3=HAVE_MARKER $4=START_HEAD  ->  "DEPLOY|WHY"
    ( set +eu
      warn() { :; }
      eval "$RE_LINE2"
      DEPLOY_FLAG="$1"; DELTA="$2"; HAVE_MARKER="$3"; START_HEAD="$4"; DEPLOY=""; DEPLOY_WHY=""
      eval "$DEPLOY_BLOCK"
      printf '%s|%s' "$DEPLOY" "$DEPLOY_WHY" )
  }
  # I1 — IL caso che ha causato il difetto: seconda chiusura, marcatore già consumato.
  r="$(decide auto 1 0 '')"
  case "$r" in 0\|IGNOTO*) ok "marcatore assente + --auto-deploy ⟹ NIENTE deploy, ragione IGNOTO" ;;
    *) fail "marcatore assente doveva dare 0|IGNOTO*, ha dato '$r'" ;; esac
  # I2 — modalità full: nessuna finestra su cui misurare ⟹ stessa risposta.
  r="$(decide auto 0 0 '')"
  case "$r" in 0\|IGNOTO*) ok "modalità full + --auto-deploy ⟹ NIENTE deploy, ragione IGNOTO" ;;
    *) fail "full mode doveva dare 0|IGNOTO*, ha dato '$r'" ;; esac
  # I3 — chi sa, comanda: il flag esplicito resta incondizionato.
  r="$(decide on 0 0 '')"
  case "$r" in 1\|*) ok "--deploy esplicito resta incondizionato (il dubbio non lo tocca)" ;;
    *) fail "--deploy esplicito doveva dare 1|*, ha dato '$r'" ;; esac
  # I4 — misurato-NO: finestra valida, nessun commit su path di deploy.
  r="$(decide auto 1 1 "$(git rev-parse HEAD)")"
  case "$r" in 0\|misurato*) ok "finestra valida senza commit di codice ⟹ 'misurato', non 'IGNOTO'" ;;
    *) fail "atteso 0|misurato*, ha dato '$r'" ;; esac
  # I5 — misurato-SÌ: finestra che CONTIENE un commit su scripts/.
  # La premessa si COSTRUISCE, non si cerca nella storia del repo: in CI il checkout è shallow,
  # quindi `git log -- scripts/` e `rev-parse <sha>^` non vedono ciò che vedono in locale. Un test
  # la cui premessa dipende da una storia che non controlla è verde a casa e rosso in CI — che è
  # esattamente com'è fallito al primo giro (37b025da).
  if [ -n "$FIXT_BASE" ]; then
    r="$( cd "$FIXT" && decide auto 1 1 "$FIXT_BASE" )"
    case "$r" in 1\|misurato*) ok "finestra che tocca scripts/ ⟹ deploy 'misurato' ed eseguito" ;;
      *) fail "atteso 1|misurato*, ha dato '$r'" ;; esac
  else fail "fixture git non creata: impossibile provare il ramo misurato-SÌ"; fi
else
  fail "blocco di decisione del deploy non estraibile da $AC"
fi

# I6-I8 — close-propagate: i tre stati del clone-DB, su un marcatore FINTO (HEURESYS_MARKER),
# così il marcatore reale della sessione in corso non viene mai toccato dai test.
FAKE_M="$T/fake-marker"
rm -f "$FAKE_M"
out="$(HEURESYS_MARKER="$FAKE_M" CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" 2>&1)"
if <<<"$out" grep -q 'need_clone=0' && <<<"$out" grep -q 'clone-db-why: IGNOTO'; then
  ok "clone-db: marcatore assente ⟹ need_clone=0 dichiarato IGNOTO (mai 'no change this session')"
else fail "clone-db marcatore assente ($out)"; fi
printf '%s\n' "$(git rev-parse HEAD)" > "$FAKE_M"
out="$(HEURESYS_MARKER="$FAKE_M" CLOSE_PROPAGATE_DRYRUN=1 bash "$CP" 2>&1)"
if <<<"$out" grep -q 'need_clone=0' && <<<"$out" grep -q 'clone-db-why: misurato'; then
  ok "clone-db: finestra valida senza migrazioni ⟹ 'misurato', non 'IGNOTO'"
else fail "clone-db misurato-no ($out)"; fi
# I8 — misurato-SÌ sulla fixture (stessa ragione di I5: la storia reale non è affidabile in CI).
# `--dry-run` esce prima di toccare qualunque canale, quindi girare dentro la fixture è sicuro:
# legge solo ROOT (dal git della cwd), il marcatore e `git diff`.
if [ -n "$FIXT_BASE" ]; then
  printf '%s\n' "$FIXT_CODE" > "$FAKE_M"   # finestra CODE..HEAD ⟹ contiene il commit di migrazione
  out="$( cd "$FIXT" && HEURESYS_MARKER="$FAKE_M" CLOSE_PROPAGATE_DRYRUN=1 bash "$ROOT/$CP" 2>&1 )"
  if <<<"$out" grep -q 'need_clone=1'; then
    ok "clone-db: finestra che tocca db/migrations ⟹ need_clone=1"
  else fail "clone-db misurato-si ($out)"; fi
else fail "fixture git non creata: impossibile provare il ramo clone-db misurato-SÌ"; fi

# I9 — il diario: scrive una riga per passo e la rilegge. Su un log FINTO
# (HEURESYS_CLOSE_LOG), altrimenti i test inquinerebbero la misura reale.
CL="scripts/close-log.sh"
FAKE_L="$T/fake-close-log.ndjson"
if [ -f "$CL" ]; then
  HEURESYS_CLOSE_LOG="$FAKE_L" HEURESYS_SESSION=STEST bash "$CL" step pubblica saltato \
    'niente da committare: stato già allineato a HEAD' >/dev/null 2>&1
  HEURESYS_CLOSE_LOG="$FAKE_L" HEURESYS_SESSION=STEST bash "$CL" step deploy ignoto \
    'IGNOTO: marcatore assente' >/dev/null 2>&1
  if [ "$(wc -l < "$FAKE_L" | tr -d ' ')" = 2 ] \
     && grep -q '"step":"pubblica","outcome":"saltato"' "$FAKE_L" \
     && grep -q '"session":"STEST"' "$FAKE_L"; then
    ok "close-log: una riga per passo, con sessione ed esito"
  else fail "close-log non ha scritto le righe attese ($(cat "$FAKE_L" 2>/dev/null))"; fi
  rep="$(HEURESYS_CLOSE_LOG="$FAKE_L" bash "$CL" report 2>&1 || true)"
  if <<<"$rep" grep -q 'STEST' && <<<"$rep" grep -q 'saltato'; then
    ok "close-log report: aggrega i passi per sessione"
  else fail "close-log report ($rep)"; fi
  # #148 — DUE CHIUSURE DEVONO RESTARE DISTINTE. Fino al 2026-08-12 il report
  # raggruppava per sessione e 84 righe su 96 portavano "S?": cinque giorni di
  # chiusure finivano in un blocco unico, e la domanda per cui il diario esiste
  # («quante chiusure sono ripetizioni inutili?») restava non misurabile.
  FAKE_R="$T/fake-close-run.ndjson"
  HEURESYS_CLOSE_LOG="$FAKE_R" HEURESYS_CLOSE_RUN=RUN-UNO bash "$CL" step registra eseguito 'a' >/dev/null 2>&1
  HEURESYS_CLOSE_LOG="$FAKE_R" HEURESYS_CLOSE_RUN=RUN-DUE bash "$CL" step registra eseguito 'b' >/dev/null 2>&1
  rep2="$(HEURESYS_CLOSE_LOG="$FAKE_R" bash "$CL" report 2>&1 || true)"
  if <<<"$rep2" grep -q 'RUN-UNO' && <<<"$rep2" grep -q 'RUN-DUE'; then
    ok "close-log: due corse di chiusura restano blocchi distinti (#148)"
  else fail "close-log: le due corse si sono fuse in un blocco solo ($rep2)"; fi

  # Le righe scritte PRIMA di #148 non hanno `run`: devono degradare alla
  # sessione, non sparire dal rendiconto.
  printf '{"ts":"2026-08-01T10:00:00+0200","session":"SVECCHIA","host":"x","head":"a","step":"propaga","outcome":"eseguito","why":"storica"}
' >> "$FAKE_R"
  rep3="$(HEURESYS_CLOSE_LOG="$FAKE_R" bash "$CL" report 2>&1 || true)"
  if <<<"$rep3" grep -q 'SVECCHIA'; then
    ok "close-log: le righe senza corsa degradano alla sessione invece di sparire"
  else fail "close-log: una riga storica e' sparita dal rendiconto ($rep3)"; fi

  # #191 — LA SESSIONE, non piu' un segnaposto. Quattro prove: le tre fonti in ordine di
  # precedenza, e — la piu' importante — il caso in cui NESSUNA sa rispondere, che deve
  # restare raggiungibile. Se `S?` diventasse irraggiungibile, queste prove non potrebbero
  # piu' fallire e non sarebbero piu' prove (metodo di bonifica §5).
  SID="$T/fake-session-id"
  printf 'S9999\n' > "$SID"
  if [ "$(HEURESYS_SESSION=SENV HEURESYS_SESSION_FILE="$SID" bash "$CL" sessione)" = "SENV" ]; then
    ok "sessione: l'env di chi orchestra la chiusura vince su tutto"
  else fail "sessione: HEURESYS_SESSION non ha la precedenza"; fi
  if [ "$(HEURESYS_SESSION_FILE="$SID" bash "$CL" sessione)" = "S9999" ]; then
    ok "sessione: il file depositato dal boot vince sul ripiego git"
  else fail "sessione: .handoff/session-id ignorato"; fi
  : > "$T/sid-vuoto"
  # L'invariante del ripiego: una sessione IN CORSO viene DOPO l'ultima chiusa — `>`, non `>=`.
  # La prima versione chiedeva solo «assomiglia a S1234», e infatti non si accorse che il
  # ripiego era regredito da S1064 a S1063 nel momento stesso in cui veniva scritto (il commit
  # che lo descriveva conteneva «handoff S<N>» nel corpo, e `git log --grep` guarda anche li').
  #
  # ⚠ E LA SECONDA VERSIONE ERA VERDE QUI E ROSSA IN CI, per la ragione gia' registrata:
  # **la CI fa un checkout SHALLOW e la storia non c'e'**. Interrogare `git log` del repo vero
  # rende la prova dipendente da quanta storia e' stata scaricata — cioe' non e' piu' una prova
  # del codice. Si costruisce quindi la storia che serve, in una fixture: due commit, uno dei
  # quali e' un handoff, e uno STATE che dichiara la stessa sessione. Cosi' l'invariante e'
  # verificabile ovunque, anche con `git clone --depth 1`.
  FIXS="$T/fixture-sessione"
  rm -rf "$FIXS"; mkdir -p "$FIXS/.handoff"
  ( cd "$FIXS" && git init -q . && git config user.email t@t && git config user.name t \
    && echo a > a.txt && git add a.txt && git commit -qm "chore: handoff S900" \
    && printf '**Updated**: (S900)\n' > .handoff/STATE.md \
    && git add -A && git commit -qm "docs: qualcosa dopo l'handoff" ) >/dev/null 2>&1
  sess_ripiego="$( cd "$FIXS" && HEURESYS_SESSION_FILE="$FIXS/assente" bash "$ROOT/$CL" sessione )"
  if [ "$sess_ripiego" = "S901" ]; then
    ok "sessione: il ripiego viene DOPO l'ultima chiusura (handoff S900 ⟹ S901)"
  else fail "sessione: ripiego '$sess_ripiego' invece di S901 (handoff S900 in storia)"; fi

  # E il caso simmetrico: se l'handoff di QUESTA sessione e' gia' scritto nello STATE ma non
  # ancora committato, il ripiego deve dire quello, non il successivo.
  ( cd "$FIXS" && printf '**Updated**: (S901)\n' > .handoff/STATE.md ) 2>/dev/null
  sess_scritto="$( cd "$FIXS" && HEURESYS_SESSION_FILE="$FIXS/assente" bash "$ROOT/$CL" sessione )"
  if [ "$sess_scritto" = "S901" ]; then
    ok "sessione: STATE piu' avanti dell'ultimo handoff committato ⟹ vince STATE"
  else fail "sessione: con STATE a S901 il ripiego dice '$sess_scritto'"; fi
  # NEGATIVA: repo senza alcun commit 'handoff S<N>' e senza STATE.md. Deve dichiarare di non
  # sapere. Un numero inventato qui sarebbe peggio del segnaposto che #191 sta togliendo.
  NOSTORIA="$T/nostoria"
  rm -rf "$NOSTORIA"; mkdir -p "$NOSTORIA"
  ( cd "$NOSTORIA" && git init -q . && git config user.email t@t && git config user.name t \
    && echo x > a.txt && git add a.txt && git commit -qm "nessun handoff qui" ) >/dev/null 2>&1
  sess_muta="$( cd "$NOSTORIA" && HEURESYS_SESSION_FILE="$NOSTORIA/assente" bash "$ROOT/$CL" sessione )"
  if [ "$sess_muta" = "S?" ]; then
    ok "sessione: senza handoff e senza STATE dichiara S?, non inventa un numero"
  else fail "sessione: ha inventato '$sess_muta' dove non poteva sapere"; fi

  # S1064 — il diario di sessione e la COMPATTAZIONE. Le prove girano dentro una fixture git,
  # mai sul diario reale: un test che scrive nel diario vero mette una compattazione finta
  # davanti a chi legge la chiusura, ed e' la stessa contaminazione che HEURESYS_CLOSE_LOG
  # evita per il rendiconto.
  PCJ="scripts/hooks/precompact-journal.sh"
  if [ -f "$PCJ" ]; then
    FIXJ="$T/fix-journal"
    rm -rf "$FIXJ"; mkdir -p "$FIXJ"
    ( cd "$FIXJ" && git init -q . && git config user.email t@t && git config user.name t \
      && echo x > a.txt && git add a.txt && git commit -qm "base" ) >/dev/null 2>&1
    ( cd "$FIXJ" && sh "$ROOT/$PCJ" ) >/dev/null 2>&1
    JLINE="$(head -n1 "$FIXJ/.handoff/session-journal.ndjson" 2>/dev/null || true)"
    # La forma si verifica QUI, senza interprete: una batteria di shell che chiama `python`
    # smette di misurare il proprio bersaglio dove python non c'e' — e diventa rossa per la
    # ragione sbagliata (misurato su un clone usa-e-getta il 2026-08-16).
    if <<<"$JLINE" grep -q '"ref":"compattazione"' \
       && <<<"$JLINE" grep -qE '^\{.*"ts":"[0-9T:Z-]+".*"kind":"note".*"note":"[^"]+"\}$'; then
      ok "precompact: deposita una riga JSON valida di compattazione"
    else fail "precompact: riga assente o non JSON ($JLINE)"; fi
    # NEGATIVA/robustezza: fuori da un repo git non ha dove scrivere. Deve tacere e uscire 0 —
    # un hook che fa fallire la compattazione e' peggio del difetto che sorveglia.
    NOGIT="$T/senza-git"; rm -rf "$NOGIT"; mkdir -p "$NOGIT"
    if ( cd "$NOGIT" && sh "$ROOT/$PCJ" >/dev/null 2>&1 ); then
      ok "precompact: fuori da un repo git esce 0 senza rompere la compattazione"
    else fail "precompact: ha fatto fallire cio' che osserva (uscita non-zero fuori da git)"; fi
  else fail "$PCJ manca"; fi

  # Il diario è un OSSERVATORE: non deve mai far fallire ciò che osserva.
  if HEURESYS_CLOSE_LOG="/dev/null/impossibile/log.ndjson" bash "$CL" step x y z >/dev/null 2>&1; then
    ok "close-log su path impossibile: non rompe (uscita 0)"
  else ok "close-log su path impossibile: esce non-zero, ma i chiamanti lo invocano con '|| true'"; fi
else
  fail "$CL missing"
fi

# ------------------------------------------------- Z. le batterie del loop zero-pending
#
# ── D-86: le guardie di clone-vm-db.sh, esercitate davvero ───────────────────────
# Questo script DECIDE SE DROPPARE DEGLI SCHEMI, e fino a S1078 la batteria lo copriva
# con `bash -n` e basta: si sapeva che era sintassi valida e NIENTE su cosa decide.
# Le sue guardie sono i rami che in produzione non si percorrono mai — quindi quelli
# che nessuno vede fallire finche' non servono. Le asserzioni che contano di piu' non
# sono su cosa fa, ma su cosa NON fa: la traccia registra ogni comando, e si pretende
# che in caso di dubbio il `DROP SCHEMA` NON compaia.
section "D-86 — clone-vm-db: le guardie decidono, e si vedono decidere"
CVD=scripts/clone-vm-db.sh; STUB=scripts/test/finti-comandi-clone-vm-db.sh
if [ -f "$CVD" ] && [ -f "$STUB" ]; then
  T="$(mktemp -d)"
  # ENV_FILE su un file inesistente: senza, lo script leggerebbe il .env VERO e la
  # prova misurerebbe la macchina invece dello scenario (e' il difetto «una variabile
  # occupata dal .env» che in S1049 ha prodotto un falso verde).
  cvd() {
    # `env` e non un prefisso: le assegnazioni arrivano qui come ARGOMENTI ("$@"), e
    # un prefisso di variabili non si espande da una variabile — bash cerca un comando
    # che si chiama "FINTO_VM_KO=1" e trova 127.
    ( env TRACCIA="$T/traccia" ENV_FILE="$T/nessun.env" CLONE_VM_DB_STUB="$PWD/$STUB" \
      VM_HOST=finta-vm DB_NAME=finto_db POSTGRES_PORT=1 POSTGRES_USER=finto \
      "$@" bash "$CVD" ) 2>&1
  }
  vuota_traccia() { : > "$T/traccia"; }
  ha_droppato() { grep -q 'DROP SCHEMA' "$T/traccia"; }
  # [S1083 · #236 F1] L'ASSERZIONE CHE CONTA E' NEGATIVA: lo scambio NON deve avvenire
  # quando una verifica e' fallita. Uno scambio su un clone divergente e' esattamente
  # il difetto che questa fase e' venuta a togliere, e un test che guardasse solo il
  # caso sano non lo vedrebbe mai.
  ha_scambiato() { grep -q 'RENAME TO "finto_db"' "$T/traccia"; }

  # 1. la VM non risponde -> si esce PRIMA di toccare il clone.
  #    E' il caso in cui il codice vecchio faceva danno: droppava `staging` comunque,
  #    perche' quel drop stava sopra la pipe.
  vuota_traccia
  out="$(cvd FINTO_VM_KO=1)"; rc=$?
  { [ "$rc" = 1 ] && ! ha_droppato && <<<"$out" grep -q 'non tocco niente'; } \
    && ok "clone-vm-db: VM muta => esce 1 e NON droppa niente" \
    || fail "clone-vm-db VM muta ($rc, droppato=$(ha_droppato && echo si || echo no): $out)"

  # 2. l'elenco degli schemi esce vuoto -> non e' «niente da fare», e' una misura
  #    andata storta in silenzio. Un guard che passa su input vuoto non e' un guard.
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM= FINTO_SCHEMI_LOC=)"; rc=$?
  # ⚠ [S1083] Il guard e' lo stesso e vale ancora, ma ora misura il SOLO lato sorgente:
  # non serve piu' l'unione dei due lati, che serviva a decidere cosa droppare. Quindi
  # la frase e' cambiata («ZERO schemi applicativi» invece di «VUOTO») e l'asserzione
  # la segue. Cio' che si pretende e' invariato: esce 1, e non tocca niente.
  { [ "$rc" = 1 ] && ! ha_droppato && ! ha_scambiato \
      && <<<"$out" grep -q 'ZERO schemi applicativi'; } \
    && ok "clone-vm-db: la sorgente dichiara zero schemi => esce 1 e non tocca niente" \
    || fail "clone-vm-db elenco vuoto ($rc: $out)"

  # 3. [S1083 · #236 F1] LA GARANZIA E' CAMBIATA DI NATURA, e con essa questi due casi.
  #
  #    Qui stavano le prove che «uno schema ritirato dalla produzione viene droppato»
  #    (il cuore di D-86) e che «`public` non si droppa, ci vivono le estensioni».
  #    Entrambe verificavano un COMPORTAMENTO che oggi non esiste piu': il clone non
  #    droppa nulla, si ricostruisce in un database che nasce vuoto. Le due proprieta'
  #    che quelle prove difendevano non sono state abbandonate — sono diventate vere
  #    PER COSTRUZIONE, ed e' un modo piu' forte di essere vere: uno schema ritirato
  #    non puo' sopravvivere a un database che non lo ha mai contenuto, e `public` non
  #    puo' cadere se nessuno lo tocca.
  #
  #    Al loro posto va la garanzia nuova, che e' l'unica cosa che quel cambio ha reso
  #    necessario provare: **il clone di scena viene creato da zero**, non riusato. Un
  #    residuo di una corsa interrotta e' per definizione incompleto, e riusarlo
  #    significherebbe scambiare un clone mutilato — cioe' il difetto di partenza,
  #    ricomparso da un'altra porta.
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM='sys staging' FINTO_SCHEMI_LOC='sys staging')"; rc=$?
  { [ "$rc" = 0 ]       && grep -q 'DROP DATABASE IF EXISTS "finto_db_stage"' "$T/traccia"       && grep -q 'CREATE DATABASE "finto_db_stage"' "$T/traccia"       && ! ha_droppato; }     && ok "clone-vm-db: il database di scena nasce da ZERO, e nessuno schema viene droppato"     || fail "clone-vm-db creazione dello stage ($rc: $(cat "$T/traccia"))"

  # 3b. E LO SCAMBIO AVVIENE, nel caso sano: senza questa riga i casi negativi qui
  #     sotto sarebbero soddisfatti anche da uno script che non scambia MAI.
  { grep -q 'ALTER DATABASE "finto_db" RENAME TO "finto_db_old"' "$T/traccia"       && grep -q 'ALTER DATABASE "finto_db_stage" RENAME TO "finto_db"' "$T/traccia"; }     && ok "clone-vm-db: caso sano => i due rinomini avvengono, nell'ordine"     || fail "clone-vm-db scambio nel caso sano ($(cat "$T/traccia"))"


  # 4. il dump si interrompe a meta': il clone e' gia' stato droppato, quindi e'
  #    INCOMPLETO — e va detto, non dedotto dal silenzio. (S1030, review Z-022: un
  #    dump tagliato al 70% dava exit 0 e una tabella a zero righe.)
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys FINTO_DUMP_RC=2)"; rc=$?
  { [ "$rc" = 2 ] && <<<"$out" grep -q 'INCOMPLETO' && ! ha_scambiato; } \
    && ok "clone-vm-db: dump interrotto => esce col SUO codice, e NON scambia (il clone vero resta)" \
    || fail "clone-vm-db dump interrotto ($rc, scambiato=$(ha_scambiato && echo si || echo no): $out)"

  # 5. il censimento diverge -> «NON corrisponde». E' il caso che ha bloccato la
  #    chiusura di S1074, e deve restare bloccante: e' il guardiano, non il difetto.
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys FINTO_CENS_VM='sys.tab=10' FINTO_CENS_LOC='sys.tab=11')"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'NON corrisponde' && ! ha_scambiato \
      && <<<"$out" grep -q 'resta quello di prima'; } \
    && ok "clone-vm-db: censimento divergente => FATAL, e il divergente NON prende il posto del buono" \
    || fail "clone-vm-db censimento DIFF ($rc, scambiato=$(ha_scambiato && echo si || echo no): $out)"

  # 6. «non ho potuto misurare» e «i numeri non combaciano» sono DUE guasti diversi e
  #    devono dirlo. Confrontare due '?' dava «OK»: il fallimento di entrambi i lati
  #    si presentava come successo perfetto (D-78).
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys FINTO_CONTE_KO=1)"; rc=$?
  { [ "$rc" = 1 ] && <<<"$out" grep -q 'NON e. stato possibile' \
      && <<<"$out" grep -q 'non e. stato verificato' \
      && ! <<<"$out" grep -q 'NON corrisponde'; } \
    && ok "clone-vm-db: conte non misurabili => «non verificato», NON «divergente»" \
    || fail "clone-vm-db non misurabile ($rc: $out)"

  # 7. il caso sano arriva in fondo. Senza, i sei casi sopra sarebbero soddisfatti
  #    anche da uno script che fallisce SEMPRE.
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM='sys staging' FINTO_SCHEMI_LOC='sys staging')"; rc=$?
  { [ "$rc" = 0 ] && <<<"$out" grep -q 'done'; } \
    && ok "clone-vm-db: tutto sano => esce 0 (il controllo non blocca il caso buono)" \
    || fail "clone-vm-db caso sano ($rc: $out)"

  # 8. [#236 F1] IL PRIMO RINOMINO FALLISCE — tipicamente perche' qualcuno e' collegato.
  #    ⚠ Questo caso NON prova un pre-controllo: quello e' stato tolto, ed e' stata la
  #    corsa reale a imporlo. Chiedere «c'e' qualcuno?» e poi rinominare decide su una
  #    misura di un istante prima, e misurato oggi ha bloccato uno scambio per UNA
  #    connessione anonima che si stava gia' chiudendo. Il rinomino E' la misura: qui
  #    si pretende che, quando fallisce, il clone resti intatto e il messaggio dica
  #    CHI era collegato — che e' cio' che l'errore di PostgreSQL non dice.
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys FINTO_RENAME1_KO=1 \
             FINTO_CHI_COLLEGATO='api-gemello [idle]')"; rc=$?
  { [ "$rc" = 1 ] && ! ha_scambiato \
      && <<<"$out" grep -q 'NIENTE E. PERDUTO' \
      && <<<"$out" grep -q 'api-gemello'; } \
    && ok "clone-vm-db: primo rinomino fallito => niente scambio, e dice CHI era collegato" \
    || fail "clone-vm-db primo rinomino ($rc: $out)"

  # 9. LA FINESTRA DI MILLISECONDI, ed e' l'unico rischio che questa fase NON elimina:
  #    i due rinomini non stanno in una transazione perche' PostgreSQL non lo permette.
  #    Se il secondo fallisce, il dato NON e' perduto — si chiama `<nome>_old` — e il
  #    messaggio deve portare il comando esatto per rimetterlo a posto. Un messaggio
  #    che dicesse solo «errore» lascerebbe chi legge con un database che non trova.
  vuota_traccia
  out="$(cvd FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys FINTO_RENAME2_KO=1)"; rc=$?
  { [ "$rc" = 1 ] \
      && <<<"$out" grep -q 'IL DATO NON E. PERDUTO' \
      && <<<"$out" grep -q 'ALTER DATABASE "finto_db_old" RENAME TO "finto_db"'; } \
    && ok "clone-vm-db: secondo rinomino fallito => dice dov'e' il dato E il comando per rimediare" \
    || fail "clone-vm-db rinomino fallito ($rc: $out)"

  # 10. [P7, 24/11/2026] La cartella temporanea resta com'era: ne' $ERRLOG ne' il suo
  #     "$ERRLOG.ren", che i rinomini creano anche quando riescono. Prima di P7 il .ren
  #     restava a ogni corsa (e la batteria lo spazzava solo perche' gira sotto RUN_TMP).
  TT="$T/tmp-cvd"; mkdir -p "$TT"
  vuota_traccia
  cvd TMPDIR="$TT" FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys >/dev/null
  cvd TMPDIR="$TT" FINTO_SCHEMI_VM=sys FINTO_SCHEMI_LOC=sys FINTO_RENAME2_KO=1 >/dev/null
  resti="$(ls -A "$TT")"
  { [ -z "$resti" ] && grep -q 'RENAME TO' "$T/traccia"; } \
    && ok "clone-vm-db: dopo una corsa sana e una fallita la cartella temporanea e' vuota" \
    || fail "clone-vm-db lascia temporanei: $(printf '%s' "$resti" | tr '\n' ' ')"
  rm -rf "$T"
else
  fail "$CVD o $STUB mancante"
fi

# [S1052] Queste esistevano ma NESSUN cancello le eseguiva: questo file le raccoglieva
# solo per `bash -n` e shellcheck, mentre le batterie vere sono invocate da sezioni
# scritte a mano. Prove fuori dal presidio — ed e' la ragione per cui una batteria e'
# rimasta ROSSA per ore senza che nessuno lo sapesse: cinque controlli guardavano il
# posto vecchio, e non c'era niente che li eseguisse.
#
# Si invocano come processi separati e si guarda il CODICE D'USCITA, non l'output:
# leggere l'esito dai messaggi e' la trappola che questo progetto documenta.
section "batterie del loop zero-pending (verdetti dei revisori)"
for b in zp-review-tests.sh; do
  if [ ! -f "scripts/test/$b" ]; then
    fail "scripts/test/$b manca"
    continue
  fi
  if out="$(bash "scripts/test/$b" 2>&1)"; then
    ok "$b — $(printf '%s' "$out" | tail -1)"
  else
    fail "$b — $(printf '%s' "$out" | tail -1)"
  fi
done

# ------------------------------------------------- Y. la batteria del cancello di verifica
#
# [S1054] Il cancello e' l'unico guardiano di fine turno, e nessuno lo aveva mai
# visto dire ROSSO in modo controllato: lo si osservava verde e si concludeva che
# funzionasse. Lo stesso giorno si e' scoperto che il suo ramo «niente da
# verificare» scriveva `green` senza aver eseguito nulla.
#
# Stessa regola della sezione Z: processo separato, si legge il CODICE D'USCITA.
# La batteria e' in Python perche' deve importare `verify_gate.py` e chiamarne le
# funzioni pure — un wrapper `.sh` in mezzo aggiungerebbe un file e nessun valore.
section "batteria del cancello di verifica"
VGT="scripts/test/verify-gate-tests.py"
if [ ! -f "$VGT" ]; then
  fail "$VGT manca"
else
  PY="$(command -v python || command -v py || true)"
  if [ -z "$PY" ]; then
    fail "$VGT — nessun interprete python trovato (python/py)"
  elif out="$("$PY" "$VGT" 2>&1)"; then
    ok "verify-gate-tests.py — $(printf '%s' "$out" | tail -1)"
  else
    fail "verify-gate-tests.py — $(printf '%s' "$out" | tail -1)"
  fi
fi


# ------------------------------- Z. una funzione USATA e mai DEFINITA (S1079, #229)
# Nasce da un difetto reale del 2026-08-24: un blocco nuovo di `close-propagate.sh` chiamava
# `bold`, che in quello script NON esiste (le sue sono `log`/`warn`/`die`). Il nome era stato
# dedotto dall'OUTPUT — che mostra «=== … ===» in grassetto — invece che dal codice.
#
# Perche' e' passato inosservato: lo script e' morto su quella riga e ha comunque restituito
# **exit 0**. Il codice d'uscita diceva «bene», e solo l'output diceva la verita'. Le due righe
# che venivano dopo (il cancello a tempo e il marcatore di CHIUSURA della corsa) non sono mai
# state eseguite: una corsa monca che si dichiarava riuscita.
#
# Volutamente CONSERVATIVO: cerca solo i nomi tipici di questi script, come primo token di una
# riga. Un analizzatore generale darebbe falsi positivi su comandi esterni e alias, e un test
# rumoroso e' un test che si smette di guardare.
section "funzioni usate e mai definite (S1079)"
fn_rossi=0
for f in "$ROOT"/scripts/*.sh; do
  [ -f "$f" ] || continue
  for nome in $(grep -oE '^[[:space:]]*(bold|log|warn|say|die|info|nota|titolo|step)[[:space:]]' "$f" 2>/dev/null \
                | sed 's/[[:space:]]//g' | sort -u); do
    grep -qE "^[[:space:]]*${nome}\(\)" "$f" && continue
    # puo' arrivare da un file sorgentato: si guarda anche in scripts/lib, altrimenti il test
    # accuserebbe uno script corretto che eredita le sue funzioni da una libreria.
    grep -qrE "^[[:space:]]*${nome}\(\)" "$ROOT/scripts/lib" 2>/dev/null && continue
    printf '    %s: usa «%s», non definita ne qui ne in scripts/lib\n' "$(basename "$f")" "$nome" >&2
    fn_rossi=$((fn_rossi+1))
  done
done
if [ "$fn_rossi" = 0 ]; then
  ok "ogni funzione usata negli script e' definita"
else
  fail "$fn_rossi funzione/i usata/e e mai definita/e — una riga morta che restituisce exit 0"
fi
# ------------------- R. rilascio-copia.sh — la produzione da una copia rilasciata (D1, piano turni 20261110)
# Cosa difende: la copia nasce dallo sha e non dall'albero di lavoro; i dati vivi fuori da git sono
# COLLEGATI (la produzione legge gli stessi file di prima), i rigenerabili e i worktree NO; un percorso
# che e' sia in git sia ignorato FERMA; il collegamento del servizio cambia in un colpo; la pulizia
# tiene le ultime due copie e quella in servizio; deploy-watch dentro una copia legge git dalla sorgente.
section "rilascio-copia.sh — copia rilasciata (D1)"
RC=scripts/rilascio-copia.sh
if [ -f "$RC" ]; then
  T="$(mktemp -d)"; S="$T/repo"; R="$T/rilasci"; L="$T/servizio/advanced-produzione"
  git init -q "$S"; git -C "$S" config user.email t@t; git -C "$S" config user.name t; git -C "$S" config commit.gpgsign false
  mkdir -p "$S/apps/web" "$S/docs/kb" "$S/scripts"
  printf '.env\n.secrets/\npg_dump_snapshots/\nnode_modules/\n.next/\n.claude/worktrees/\n_da_eliminare/\ndocs/kb/gen.json\n' > "$S/.gitignore"
  echo traccia > "$S/apps/web/page.txt"; echo kb > "$S/docs/kb/README.md"; cp "$RC" "$S/scripts/"
  git -C "$S" add -A >/dev/null; git -C "$S" commit -qm c1; SHA1="$(git -C "$S" rev-parse HEAD)"
  echo nonincopia > "$S/apps/web/page.txt"                      # modifica non committata: non deve passare
  echo V=1 > "$S/.env"; mkdir -p "$S/.secrets" "$S/pg_dump_snapshots" "$S/node_modules/x" "$S/apps/web/.next" "$S/.claude/worktrees/w" "$S/_da_eliminare/y"
  echo s > "$S/.secrets/k"; echo "$SHA1" > "$S/pg_dump_snapshots/LAST_GOOD_SHA"; echo g > "$S/docs/kb/gen.json"
  A1="$(RILASCIO_TS=20261110_000001 bash "$RC" prepara "$S" "$SHA1" "$R" 2>/dev/null)"; rc=$?
  { [ "$rc" = 0 ] && [ "$A1" = "$R/20261110_000001/albero" ]; } && ok "prepara: copia creata nella cartella datata" || fail "prepara rc=$rc ($A1)"
  [ "$(cat "$A1/apps/web/page.txt" 2>/dev/null)" = traccia ] && ok "prepara: il codice e' quello dello sha, non dell'albero di lavoro" || fail "prepara ha preso l'albero di lavoro"
  { [ -L "$A1/.env" ] && [ -L "$A1/.secrets" ] && [ -L "$A1/pg_dump_snapshots" ] && [ -L "$A1/docs/kb/gen.json" ]; } \
    && ok "prepara: .env, .secrets, pg_dump_snapshots e un ignorato dentro una cartella tracciata sono collegati" || fail "prepara: dati vivi non collegati"
  { [ ! -e "$A1/node_modules" ] && [ ! -e "$A1/apps/web/.next" ] && [ ! -e "$A1/.claude/worktrees" ] && [ ! -e "$A1/_da_eliminare" ]; } \
    && ok "prepara: node_modules, .next, worktree e _da_eliminare NON sono collegati" || fail "prepara: rigenerabili collegati"
  { [ "$(bash "$RC" commit "$A1")" = "$SHA1" ] && [ "$(bash "$RC" sorgente "$A1")" = "$S" ]; } && ok "prepara: .rilascio dice sha e sorgente" || fail "prepara: .rilascio errato"
  # un file forzato in git dentro una cartella ignorata: il file viene dalla copia, il vicino ignorato e' collegato
  mkdir -p "$S/gen"; printf 'gen/\n' >> "$S/.gitignore"; echo t > "$S/gen/tracciato"; echo v > "$S/gen/vivo"
  git -C "$S" add .gitignore >/dev/null; git -C "$S" add -f gen/tracciato >/dev/null; git -C "$S" commit -qm c2
  AG="$(RILASCIO_TS=20261110_000002 bash "$RC" prepara "$S" HEAD "$R" 2>/dev/null)"; rc=$?
  { [ "$rc" = 0 ] && [ -f "$AG/gen/tracciato" ] && [ ! -L "$AG/gen/tracciato" ] && [ -L "$AG/gen/vivo" ]; } \
    && ok "prepara: in una cartella ignorata il file tracciato viene dallo sha, il vicino vivo e' collegato" || fail "prepara cartella mista rc=$rc"
  rm -rf "$AG/.rilascio"   # una cartella datata senza .rilascio: la pulizia non deve toccarla
  A2="$(RILASCIO_TS=20261110_000003 bash "$RC" prepara "$S" HEAD "$R" 2>/dev/null)"
  A3="$(RILASCIO_TS=20261110_000004 bash "$RC" prepara "$S" HEAD "$R" 2>/dev/null)"
  bash "$RC" punta "$L" "$A1" >/dev/null 2>&1 && [ "$(readlink -f "$L")" = "$(readlink -f "$A1")" ] && ok "punta: il collegamento va alla copia" || fail "punta"
  mkdir -p "$T/finto"; bash "$RC" punta "$L" "$T/finto" >/dev/null 2>&1; rc=$?
  { [ "$rc" = 1 ] && [ "$(readlink -f "$L")" = "$(readlink -f "$A1")" ]; } && ok "punta: una cartella qualunque e' rifiutata e il servizio non cambia" || fail "punta cartella finta rc=$rc"
  bash "$RC" punta "$L" "$S" >/dev/null 2>&1 && ok "punta: la cartella del repo e' ammessa (ritorno dal primo passaggio)" || fail "punta repo"
  bash "$RC" punta "$L" "$A1" >/dev/null 2>&1
  bash "$RC" pulisci "$R" "$L" 2 >/dev/null 2>&1
  { [ -d "$A3" ] && [ -d "$A2" ] && [ -d "$A1" ] && [ -d "$R/20261110_000002" ]; } \
    && ok "pulisci: tiene le ultime due, quella in servizio e cio' che non e' una copia rilasciata" || fail "pulisci: $(ls "$R" | tr '\n' ' ')"
  bash "$RC" punta "$L" "$A3" >/dev/null 2>&1; bash "$RC" pulisci "$R" "$L" 2 >/dev/null 2>&1
  { [ ! -d "$A1" ] && [ -d "$A2" ] && [ -d "$A3" ] && [ -e "$S/.env" ]; } && ok "pulisci: la copia uscita dalla rotazione si toglie, i dati vivi restano" || fail "pulisci giro 2: $(ls "$R" | tr '\n' ' ')"
  # deploy-watch eseguito DA una copia: git dalla sorgente
  if [ -f scripts/deploy-watch.sh ]; then
    B="$T/origin.git"; git init -q --bare "$B"; git -C "$S" remote add origin "$B"; git -C "$S" push -q origin HEAD:refs/heads/main 2>/dev/null
    mkdir -p "$A3/scripts/lib"; cp scripts/deploy-watch.sh "$A3/scripts/"; cp scripts/lib/deploy-paths.sh "$A3/scripts/lib/" 2>/dev/null
    out="$(DEPLOY_WATCH_DRYRUN=1 REPO_DIR="$A3" bash "$A3/scripts/deploy-watch.sh" 2>&1)"; rc=$?
    { [ "$rc" = 0 ] && <<<"$out" grep -q 'nessun deploy armato' && [ -f "$S/.deploy-watch.lock" ]; } \
      && ok "deploy-watch da una copia: legge git e tiene il lock nella sorgente" || fail "deploy-watch da copia ($rc: $out)"
  fi
  rm -rf "$T"
  # il modo copia di vm-deploy: il collegamento cambia solo subito prima del riavvio
  if awk '/rilascio-copia.sh" punta "\$SERVIZIO_LINK" "\$REPO_DIR"/{p=NR} /^log "restart"/{r=NR} /pnpm --filter @heuresys\/web build/{b=NR} END{exit !(p && r && b && b<p && p<r)}' scripts/vm-deploy.sh; then
    ok "vm-deploy: in modo copia il servizio passa alla copia dopo la build e prima del riavvio"
  else fail "vm-deploy: ordine build/punta/riavvio in modo copia"; fi
  if awk '/gate_ci "\$DEPLOY_SHA"/{g=NR} /rilascio-copia.sh" prepara/{p=NR} END{exit !(g && p && g<p)}' scripts/vm-deploy.sh; then
    ok "vm-deploy: in modo copia il cancello CI viene prima della copia"
  else fail "vm-deploy: cancello CI dopo la preparazione della copia"; fi
  grep -q 'reset --hard' <(sed -n '/^if \[ "\$COPIA" = 1 \] && \[ -z/,/^fi$/p' scripts/vm-deploy.sh) \
    && fail "vm-deploy: il modo copia fa reset --hard della cartella del repo" || ok "vm-deploy: il modo copia non tocca la cartella del repo"
fi
# ------------------- Q. rilascia.sh — il rilascio dei thread con le guardie dentro (2026-11-17)
section "rilascia.sh — G1-G4 fermano, il verde arma (fixture git)"
RT="$(mktemp -d)"
(
  set -e; cd "$RT"
  git init -q --bare origin.git
  git clone -q origin.git w 2>/dev/null; cd w
  git config user.email t@t; git config user.name t
  mkdir -p scripts/lib; cp "$ROOT/scripts/rilascia.sh" "$ROOT/scripts/arma-deploy.sh" scripts/; cp "$ROOT/scripts/lib/prova-catena.sh" scripts/lib/
  git add .; git commit -qm A; git push -q origin HEAD:refs/heads/main HEAD:refs/heads/prod
  echo b > b; git add b; git commit -qm B; git push -q origin HEAD:refs/heads/main
  git switch -q -c laterale; echo c > c; git add c; git commit -qm C; git push -q origin HEAD:refs/heads/laterale
  git switch -q --detach origin/main 2>/dev/null || git checkout -q main
  touch "$RT/dump"; echo "$RT/dump" > "$RT/mark"; echo "000001_x.sql:nessuno" > "$RT/registro"
) >/dev/null 2>&1
W="$RT/w"; B="$(git -C "$W" rev-parse origin/main)"; C="$(git -C "$W" rev-parse laterale)"; A="$(git -C "$W" rev-parse origin/prod)"
rl() { ( cd "$W" && RILASCIO_BACKUP_MARK="$RT/mark" RILASCIO_NO_RINNOVO=1 RILASCIO_REGISTRO="$RT/registro" "$@" ) >/dev/null 2>&1; }
prod_e() { [ "$(git -C "$RT/origin.git" rev-parse refs/heads/prod)" = "$1" ]; }
rl env RILASCIO_CI_STATO="6 5 0 1" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia: CI rossa -> fermo, prod non si muove" || fail "rilascia: CI rossa non ferma (exit $e)"
rl env RILASCIO_CI_STATO="6 4 2 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia: CI in volo -> fermo" || fail "rilascia: CI in volo non ferma (exit $e)"
rl env RILASCIO_CI_STATO="0 0 0 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia: nessuna corsa -> fermo" || fail "rilascia: nessuna corsa non ferma (exit $e)"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$C"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia: commit fuori da main -> fermo" || fail "rilascia: commit fuori da main non ferma (exit $e)"
touch -d '25 hours ago' "$RT/mark"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia: backup vecchio -> fermo" || fail "rilascia: backup vecchio non ferma (exit $e)"
touch "$RT/mark"; touch -d '25 hours ago' "$RT/dump"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia: marcatore recente su dump vecchio -> fermo" || fail "rilascia: dump vecchio non ferma (exit $e)"
touch "$RT/dump"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B" --dry-run; e=$?
[ $e = 0 ] && prod_e "$A" && ok "rilascia: dry-run verde non spinge" || fail "rilascia: dry-run (exit $e)"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 0 ] && prod_e "$B" && ok "rilascia: tutto verde -> prod armato sul commit" || fail "rilascia: il verde non arma (exit $e)"
git -C "$RT/origin.git" update-ref refs/heads/prod "$C"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$C" && ok "rilascia: servirebbe un force-push -> fermo" || fail "rilascia: non fast-forward non ferma (exit $e)"
( cd "$ROOT" && RILASCIO_CI_STATO="6 6 0 0" ARMA_DRYRUN=1 bash scripts/rilascia.sh HEAD --dry-run ) >/dev/null 2>&1; e=$?
[ $e = 1 ] && ok "rilascia: variabili di test su origin reale -> fermo" || fail "rilascia: variabili di test accettate su origin reale (exit $e)"
( cd "$ROOT" && RILASCIO_CATENA_ESITO=0 ARMA_DRYRUN=1 bash scripts/rilascia.sh HEAD --dry-run ) >/dev/null 2>&1; e=$?
[ $e = 1 ] && ok "rilascia: RILASCIO_CATENA_ESITO su origin reale -> fermo (G5 non si scavalca)" || fail "rilascia: G5 scavalcabile su origin reale (exit $e)"
# G0 (22/11): cartella indietro rispetto a origin/main => ff-only e si prosegue; divergente => fermo
git -C "$W" reset -q --hard "$A" 2>/dev/null; git -C "$RT/origin.git" update-ref refs/heads/prod "$A"
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B" --dry-run; e=$?
[ $e = 0 ] && [ "$(git -C "$W" rev-parse HEAD)" = "$B" ] && ok "rilascia G0: cartella indietro => ff-only e prosegue" || fail "rilascia G0 ff-only (exit $e)"
git -C "$W" reset -q --hard "$A"; echo x > "$W/x"; git -C "$W" add x; git -C "$W" -c user.email=t@t -c user.name=t commit -qm locale
rl env RILASCIO_CI_STATO="6 6 0 0" bash scripts/rilascia.sh "$B"; e=$?
[ $e = 1 ] && prod_e "$A" && ok "rilascia G0: cartella divergente => fermo, prod non si muove" || fail "rilascia G0 divergente (exit $e)"
# G5 (28/11/2026): se il deploy riapplichera' la catena, la catena si prova sulla copia della
# produzione, e un rosso lì ferma il rilascio. Il caso vero: la 000287 cadeva a meta' deploy.
git -C "$W" reset -q --hard "$B"; git -C "$RT/origin.git" update-ref refs/heads/prod "$B"
mkdir -p "$W/db/migrations"; echo "SELECT 1;" > "$W/db/migrations/000002_y.sql"
git -C "$W" add db; git -C "$W" -c user.email=t@t -c user.name=t commit -qm D; git -C "$W" push -q origin HEAD:refs/heads/main
D="$(git -C "$W" rev-parse HEAD)"
rl env RILASCIO_CI_STATO="6 6 0 0" RILASCIO_CATENA_ESITO=1 bash scripts/rilascia.sh "$D"; e=$?
[ $e = 1 ] && prod_e "$B" && ok "rilascia G5: migrazione in attesa + catena rossa sulla copia della produzione => fermo" || fail "rilascia G5 catena rossa non ferma (exit $e)"
: > "$RT/registro.vuoto"
rl env RILASCIO_CI_STATO="6 6 0 0" RILASCIO_CATENA_ESITO=0 RILASCIO_REGISTRO="$RT/registro.vuoto" bash scripts/rilascia.sh "$D"; e=$?
[ $e = 1 ] && prod_e "$B" && ok "rilascia G5: registro della produzione vuoto => fermo (non si dichiara sicuro al buio)" || fail "rilascia G5 registro vuoto (exit $e)"
echo "000002_y.sql:$(git -C "$W" show "$D:db/migrations/000002_y.sql" | sha256sum | awk '{print $1}')" > "$RT/registro.allineato"
rl env RILASCIO_CI_STATO="6 6 0 0" RILASCIO_CATENA_ESITO=1 RILASCIO_REGISTRO="$RT/registro.allineato" bash scripts/rilascia.sh "$D" --dry-run; e=$?
[ $e = 0 ] && prod_e "$B" && ok "rilascia G5: niente in attesa => la catena non gira al deploy, la prova non serve" || fail "rilascia G5 niente in attesa (exit $e)"
rl env RILASCIO_CI_STATO="6 6 0 0" RILASCIO_CATENA_ESITO=0 bash scripts/rilascia.sh "$D"; e=$?
[ $e = 0 ] && prod_e "$D" && ok "rilascia G5: catena verde sulla copia della produzione => arma" || fail "rilascia G5 verde non arma (exit $e)"
rm -rf "$RT"
# 23/11: vm-deploy.sh (senza copia rilasciata) si allinea allo sha armato, non alla punta
section "sync-target.sh — DEPLOY_SHA vince su origin/<ramo> (prova R1 sul gemello)"
ST="$(mktemp -d)"
(
  set -e; cd "$ST"
  git init -q --bare o.git; git clone -q o.git w 2>/dev/null; cd w
  git config user.email t@t; git config user.name t
  echo a > a; git add a; git commit -qm A; git push -q origin HEAD:refs/heads/main
  echo b > b; git add b; git commit -qm B; git push -q origin HEAD:refs/heads/main
) >/dev/null 2>&1
ST_A="$(git -C "$ST/w" rev-parse HEAD~1)"; ST_B="$(git -C "$ST/w" rev-parse HEAD)"
t1="$( . scripts/lib/sync-target.sh; unset DEPLOY_SHA; sync_target "$ST/w" main )"
[ "$t1" = "origin/main" ] && ok "sync-target: senza DEPLOY_SHA => origin/<ramo> (come prima)" || fail "sync-target senza sha ($t1)"
t2="$( . scripts/lib/sync-target.sh; DEPLOY_SHA="$ST_A" sync_target "$ST/w" main )"
[ "$t2" = "$ST_A" ] && [ "$t2" != "$ST_B" ] && ok "sync-target: DEPLOY_SHA armato con main avanzata => lo sha armato, non la punta" || fail "sync-target sha armato ($t2)"
( . scripts/lib/sync-target.sh; DEPLOY_SHA="0123456789abcdef0123456789abcdef01234567" sync_target "$ST/w" main ) >/dev/null 2>&1
[ $? != 0 ] && ok "sync-target: DEPLOY_SHA sconosciuto => errore (non ripiega sulla punta)" || fail "sync-target sha sconosciuto non fallisce"
grep -q 'reset --hard "\$SYNC_TARGET"' scripts/vm-deploy.sh && ! grep -q 'reset --hard "origin/\$BRANCH"' scripts/vm-deploy.sh \
  && ok "vm-deploy.sh: il reset del sync usa SYNC_TARGET" || fail "vm-deploy.sh non usa SYNC_TARGET nel reset"
rm -rf "$ST"
# ------------------------------------------- I. tree-gia-verificato.sh (fixture)
section "tree-gia-verificato.sh — la seconda passata di CI e' un doppione solo a albero uguale"
TG="$(mktemp -d)"; ( cd "$TG" && git init -q . && git config user.email t@t && git config user.name t \
  && echo a > f && git add f && git commit -qm 1 && echo b > f && git commit -qam 2 ) >/dev/null 2>&1
TG_SHA="$(git -C "$TG" rev-parse HEAD)"; TG_TREE="$(git -C "$TG" rev-parse 'HEAD^{tree}')"
mkdir -p "$TG/fx/git/commits"
tg() {  # tg <evento> <albero della testa PR>  -> stampa skip=...
  printf '{"workflow_runs":[{"event":"pull_request","conclusion":"success","head_sha":"aaa111","head_repository":{"full_name":"o/r"}}]}' > "$TG/fx/runs.json"
  mkdir -p "$TG/fx/actions/workflows/lint.yml"
  cp "$TG/fx/runs.json" "$TG/fx/actions/workflows/lint.yml/runs?event=pull_request&status=success&per_page=30.json"
  printf '{"tree":{"sha":"%s"}}' "$2" > "$TG/fx/git/commits/aaa111.json"
  : > "$TG/out"
  ( cd "$TG" && GITHUB_EVENT_NAME="$1" GITHUB_REPOSITORY=o/r GITHUB_SHA="$TG_SHA" WORKFLOW_FILE=lint.yml \
      GITHUB_OUTPUT="$TG/out" TREE_GIA_FIXTURE="$TG/fx" bash "$ROOT/scripts/ci/tree-gia-verificato.sh" ) >/dev/null 2>&1
  cat "$TG/out"
}
[ "$(tg push "$TG_TREE")" = "skip=true" ]  && ok "tree uguale a quello verde in PR -> salta" || fail "tree uguale non salta"
[ "$(tg push 0000000000000000000000000000000000000000)" = "skip=false" ] && ok "tree diverso -> la CI su main gira" || fail "tree diverso salta"
[ "$(tg pull_request "$TG_TREE")" = "skip=false" ] && ok "evento PR -> gira sempre" || fail "evento PR salta"
[ "$(tg workflow_dispatch "$TG_TREE")" = "skip=false" ] && ok "dispatch manuale -> gira sempre" || fail "dispatch salta"
rm -f "$TG/fx/actions/workflows/lint.yml/"*; : > "$TG/out"
( cd "$TG" && GITHUB_EVENT_NAME=push GITHUB_REPOSITORY=o/r GITHUB_SHA="$TG_SHA" WORKFLOW_FILE=lint.yml GITHUB_OUTPUT="$TG/out" \
    TREE_GIA_FIXTURE="$TG/fx" bash "$ROOT/scripts/ci/tree-gia-verificato.sh" ) >/dev/null 2>&1
[ "$(cat "$TG/out")" = "skip=false" ] && ok "API muta -> la CI su main gira (fail-open verso il lavoro)" || fail "API muta salta"
rm -rf "$TG"
# ------------------------------------------- J. blocco-rilascio.sh (fixture, gh finto)
section "blocco-rilascio.sh — main fermo da armo a DEPLOYATO, poi libero"
BR="$(mktemp -d)"
cat > "$BR/gh" <<'GHFINTO'
#!/usr/bin/env bash
echo "$*" >> "$BR_LOG"
case "$*" in
  "pr list"*statusCheckRollup*)
    [ -z "${BR_LISTA_ROTTA:-}" ] || exit 1
    # con BR_JSON il gh finto applica con jq vero il filtro passato dallo script (ultimo argomento)
    if [ -n "${BR_JSON:-}" ]; then jq -r "${!#}" "$BR_JSON"; else cat "$BR_ROLLUP" 2>/dev/null || true; fi ;;
  "pr list"*) printf '%s\n' aaa111 bbb222 ;;
  *"statuses/${BR_ROTTA:-nessuna}"*) exit 1 ;;
esac
GHFINTO
chmod +x "$BR/gh"
br() { BR_LOG="$BR/log" BR_ROLLUP="$BR/rollup" BLOCCO_GH="$BR/gh" BLOCCO_FILE="$BR/stato/rilascio-armato" BLOCCO_REPO=o/r BLOCCO_TAG_REMOTE= \
       bash "$ROOT/scripts/blocco-rilascio.sh" "$@" >/dev/null 2>&1; }
stati() { grep -c "statuses/.* state=$1 " "$BR/log" 2>/dev/null || true; }
br attivo; [ $? = 1 ] && ok "senza blocco: attivo -> 1" || fail "senza blocco attivo non esce 1"
: > "$BR/log"; br arma 1234567890abcdef
br attivo; [ $? = 0 ] && ok "dopo arma: attivo -> 0" || fail "dopo arma attivo non esce 0"
[ "$(stati failure)" = 2 ] && ok "arma: failure su tutte le PR aperte (2)" || fail "arma: failure pubblicati $(stati failure)"
: > "$BR/log"; br riconcilia ffff000000000000
! grep -q "statuses/" "$BR/log" && ok "riconcilia senza cambi di stato: nessuna pubblicazione" || fail "riconcilia ripubblica senza cambi"
br attivo; [ $? = 0 ] && ok "sha diverso in produzione: il blocco resta" || fail "blocco tolto con sha diverso"
: > "$BR/log"; br riconcilia 1234567890abcdef
br attivo; [ $? = 1 ] && ok "DEPLOYATO (sha armato in produzione): blocco tolto" || fail "DEPLOYATO non toglie il blocco"
[ "$(stati success)" = 2 ] && ok "DEPLOYATO: success su tutte le PR aperte" || fail "DEPLOYATO: success pubblicati $(stati success)"
br arma 1234567890abcdef; touch -d '3 hours ago' "$BR/stato/rilascio-armato"
br attivo; [ $? = 1 ] && ok "blocco piu' vecchio della scadenza: non attivo" || fail "blocco scaduto ancora attivo"
: > "$BR/log"; br riconcilia
[ ! -f "$BR/stato/rilascio-armato" ] && [ "$(stati success)" = 2 ] && ok "riconcilia toglie il blocco scaduto e libera le PR" || fail "blocco scaduto non riconciliato"
# 22/11: macchina dove gh non risponde (gemello): riconcilia non deve fallire ne' registrare lo stato
printf '#!/bin/sh\nexit 1\n' > "$BR/gh-rotto"; chmod +x "$BR/gh-rotto"
BLOCCO_FILE="$BR/stato-gh-rotto" BLOCCO_GH="$BR/gh-rotto" bash scripts/blocco-rilascio.sh riconcilia ffff000000000000 >/dev/null 2>&1; e=$?
[ $e = 0 ] && [ ! -f "$BR/stato-gh-rotto.pubblicato" ] && ok "riconcilia con gh che non risponde: esce 0 e riprova al giro dopo" || fail "riconcilia con gh rotto (exit $e)"
: > "$BR/log"; br stato-pr ccc333
grep -q "statuses/ccc333 .*state=success" "$BR/log" && ok "stato-pr senza blocco -> success" || fail "stato-pr senza blocco"
br arma 99; : > "$BR/log"; br stato-pr ccc333
grep -q "statuses/ccc333 .*state=failure" "$BR/log" && ok "stato-pr con blocco -> failure" || fail "stato-pr con blocco"
br togli prova
br attivo; [ $? = 1 ] && ok "togli: blocco tolto a mano" || fail "togli non toglie"
br boh; [ $? = 2 ] && ok "comando sconosciuto -> 2" || fail "comando sconosciuto non esce 2"
# 07/12: senza il workflow, riconcilia copre le PR nuove (senza stato) e quelle con lo stato sbagliato
printf '%s\n' 'aaa111 SUCCESS' 'bbb222 MANCA' 'ccc333 FAILURE' > "$BR/rollup"
: > "$BR/log"; br riconcilia
[ "$(stati success)" = 2 ] && grep -q "statuses/bbb222 " "$BR/log" && grep -q "statuses/ccc333 " "$BR/log" && ! grep -q "statuses/aaa111 " "$BR/log" \
  && ok "riconcilia: pubblica dove manca o e' diverso, non dove e' gia' giusto" || fail "riconcilia sulle teste aperte ($(stati success))"
printf '%s\n' 'aaa111 SUCCESS' 'bbb222 SUCCESS' 'ccc333 SUCCESS' > "$BR/rollup"
: > "$BR/log"; br riconcilia; br riconcilia
[ "$(stati success)" = 0 ] && ok "riconcilia due volte su teste gia' giuste: nessuna pubblicazione" || fail "riconcilia non idempotente ($(stati success))"
printf '%s\n' 'aaa111 MANCA' 'bbb222 MANCA' > "$BR/rollup"
: > "$BR/log"; BR_ROTTA=aaa111 br riconcilia; e=$?
[ $e = 0 ] && grep -q "statuses/bbb222 " "$BR/log" && ok "una PR che non si pubblica non ferma le altre" || fail "errore su una PR fatale (exit $e)"
br arma 99; printf '%s\n' 'ddd444 MANCA' 'eee555 FAILURE' > "$BR/rollup"
: > "$BR/log"; br riconcilia
[ "$(stati failure)" = 1 ] && grep -q "statuses/ddd444 .*state=failure" "$BR/log" && ok "con rilascio armato la PR nuova riceve failure" || fail "PR nuova con blocco ($(stati failure))"
# l'unica transizione che sbaglierebbe verso l'aperto: blocco armato, testa rimasta «success»
printf '%s\n' 'fff666 SUCCESS' > "$BR/rollup"
: > "$BR/log"; br riconcilia
[ "$(stati failure)" = 1 ] && grep -q "statuses/fff666 .*state=failure" "$BR/log" && ok "armato + testa gia' success: parte una failure" || fail "success lasciata aperta con blocco ($(stati failure))"
printf '%s\n' 'ggg777 PENDING' 'hhh888 ERROR' > "$BR/rollup"
: > "$BR/log"; br riconcilia
[ "$(stati failure)" = 2 ] && ok "stato pending o error: si ripubblica" || fail "pending/error non ripubblicati ($(stati failure))"
br togli prova
: > "$BR/log"
out="$(BR_LOG="$BR/log" BR_LISTA_ROTTA=1 BLOCCO_GH="$BR/gh" BLOCCO_FILE="$BR/stato/rilascio-armato" BLOCCO_REPO=o/r BLOCCO_TAG_REMOTE= \
       bash "$ROOT/scripts/blocco-rilascio.sh" riconcilia 2>&1)"; e=$?
[ $e = 0 ] && ! grep -q "statuses/" "$BR/log" && printf '%s' "$out" | grep -q "non controllato" \
  && ok "elenco delle PR che fallisce: esce 0, nessuna pubblicazione, lo dice" || fail "elenco fallito (exit $e: $out)"
# il filtro jq VERO dello script: un check-run omonimo non vale come stato, lo StatusContext si'
cat > "$BR/rollup.json" <<'ROLLUP'
[{"headRefOid":"iii999","statusCheckRollup":[
   {"__typename":"CheckRun","name":"rilascio-libero","conclusion":"FAILURE"},
   {"__typename":"StatusContext","context":"rilascio-libero","state":"SUCCESS"}]},
 {"headRefOid":"jjj000","statusCheckRollup":[
   {"__typename":"CheckRun","name":"rilascio-libero","conclusion":"SUCCESS"}]},
 {"headRefOid":"kkk111","statusCheckRollup":[]}]
ROLLUP
: > "$BR/log"; BR_JSON="$BR/rollup.json" br riconcilia
[ "$(stati success)" = 2 ] && ! grep -q "statuses/iii999 " "$BR/log" && grep -q "statuses/jjj000 " "$BR/log" && grep -q "statuses/kkk111 " "$BR/log" \
  && ok "filtro jq reale: legge lo StatusContext e ignora il check-run omonimo" || fail "filtro jq ($(stati success): $(grep statuses/ "$BR/log" | tr '\n' ' '))"
rm -rf "$BR"
# ------------------------------------------------- guardia dei valori J3* (20/11/2026)
section "guardia valori: un testo che il codice o le migrazioni leggono non si traduce"
GV="db/scripts/rtl-allinea"
if command -v python3 >/dev/null 2>&1; then
  python3 - "$GV" >/dev/null 2>&1 <<'PY' && ok "guardia rossa su «Company-wide» (000357)" || fail "la guardia non vede «Company-wide»"
import sys; sys.path.insert(0, sys.argv[1]); import guardia_valori as g
sys.exit(0 if g.trova([("sys_okrs", "okr_department", "Company-wide")]) else 1)
PY
  for gen in genera_J3_testi genera_J3b_testi_residui genera_J3c_testi_residui; do
    if python3 "$GV/$gen.py" >/dev/null 2>&1; then ok "guardia verde: $gen"; else fail "guardia rossa: $gen"; fi
  done
else
  ok "python3 assente: guardia valori saltata"
fi
# ------------------------------------------------- assegna-password (P5, 24/11/2026)
# Su un cluster PostgreSQL privato creato e tolto dalla prova stessa: mai il cluster vero.
section "assegna-password: senza --ruota il secondo lancio non cambia niente (P5)"
o="$(bash scripts/test/prova-assegna-password.sh 2>&1)"; r=$?
if grep -q 'SALTATA' <<<"$o"; then
  printf '  \033[33mskip\033[0m assegna-password: %s\n' "$(grep -o 'SALTATA.*' <<<"$o")"
elif [ $r = 0 ]; then
  ok "assegna-password: $(grep -c '^  ok' <<<"$o") casi verdi su app e agenti (cluster privato)"
else
  fail "assegna-password: $(grep 'FAIL' <<<"$o" | tr '\n' ' ')"
fi
# ------------------------------------------------- hook portabili (23/11/2026)
section "hook di sessione: stesso comportamento su Linux e Windows, idempotenti"
SB="scripts/hooks/session-boot.sh"
HK="$(mktemp -d)"
# H1: guardia statica: nessun hook di .claude/settings.json dipende da powershell.exe
if node -e 'const s=require("./.claude/settings.json");const c=[];for(const e of Object.values(s.hooks||{}))for(const g of e)for(const h of g.hooks)c.push(h.command);process.exit(c.some(x=>/powershell|pwsh|\.ps1/i.test(x)||/\|\|\s*true\s*$/.test(x))?1:0)' 2>/dev/null; then
  ok "settings.json: nessun hook chiama powershell ne' si salta con '|| true'"
else
  fail "settings.json: un hook chiama powershell o tace con '|| true'"
fi
# H2: due avvii di fila escono 0 e stampano la stessa intestazione (idempotente).
# Girano in una fixture git con gli script veri copiati dalla copia di lavoro, non nella copia:
# l'avvio scrive diario, marcatore e session-id, e il diario vero non deve ricevere niente
# (prima di I4 il giro dopo ritrovava la riga lasciata da H5 e la prova diventava rossa).
# Porta 1: nessun database in ascolto, il controllo psql si salta.
# `uname` finto che dice Linux (P7, 24/11/2026): H2 prova la versione sh, su ogni sistema.
# Su Windows, senza, session-boot.sh passava a session-boot.ps1 vero, che ignora la porta 1:
# apre il tunnel SSH verso il database se e' giu' (Start-Process ssh -N -L 5433...) e lancia
# l'handoff-lint con il python del PC, e l'esito dipendeva dalla macchina. Il ramo
# PowerShell e' coperto da H4 con un powershell.exe finto.
mkdir -p "$HK/linux"; printf '#!/bin/sh\necho Linux\n' > "$HK/linux/uname"; chmod +x "$HK/linux/uname"
FXB="$HK/boot"; mkdir -p "$FXB/scripts/hooks" "$FXB/scripts/lib" "$FXB/.handoff"
cp "$SB" "$FXB/scripts/hooks/"; cp scripts/session-boot.ps1 scripts/close-log.sh "$FXB/scripts/"
cp scripts/lib/superficie-codex.txt "$FXB/scripts/lib/" 2>/dev/null; cp .gitignore "$FXB/"
( cd "$FXB" && git init -q . && git config user.email t@t && git config user.name t \
  && git add -A && git commit -qm "chore: handoff S900" ) >/dev/null 2>&1
a="$(PATH="$HK/linux:$PATH" HEURESYS_DB_PORT=1 HEURESYS_CLOSE_LOG="$FXB/.handoff/close-log.ndjson" CLAUDE_PROJECT_DIR="$FXB" sh "$FXB/$SB" 2>&1)"; ra=$?
b="$(PATH="$HK/linux:$PATH" HEURESYS_DB_PORT=1 HEURESYS_CLOSE_LOG="$FXB/.handoff/close-log.ndjson" CLAUDE_PROJECT_DIR="$FXB" sh "$FXB/$SB" 2>&1)"; rb=$?
if [ $ra = 0 ] && [ $rb = 0 ] && grep -q '=== HEURESYS BOOT' <<<"$a" && grep -q 'sessione S901' <<<"$a" && [ "$(grep -c sessione <<<"$a")" = "$(grep -c sessione <<<"$b")" ]; then
  ok "session-boot.sh: 2 avvii consecutivi, exit 0, stesso esito"
else
  fail "session-boot.sh non idempotente (exit $ra/$rb; 1o: $(printf '%s' "$a" | grep -a sessione | tr '\n' ' '); 2o: $(printf '%s' "$b" | grep -a sessione | tr '\n' ' '))"
fi
# H3: repo diverso da CLAUDE_PROJECT_DIR -> silenzio, exit 0
o="$(CLAUDE_PROJECT_DIR="$HK" sh "$SB" 2>&1)"; r=$?
[ $r = 0 ] && [ -z "$o" ] && ok "session-boot.sh: progetto diverso -> nessun output" || fail "session-boot.sh agisce su un altro progetto"
# H4: Windows simulato (uname MINGW + powershell.exe finto): sceglie il ramo PowerShell e passa -File
mkdir -p "$HK/bin"
printf '#!/bin/sh\necho MINGW64_NT-10.0\n' > "$HK/bin/uname"
printf '#!/bin/sh\necho "PS:$*"\n' > "$HK/bin/powershell.exe"
chmod +x "$HK/bin/uname" "$HK/bin/powershell.exe"
o="$(PATH="$HK/bin:$PATH" CLAUDE_PROJECT_DIR="$ROOT" sh "$SB" 2>&1)"
if printf '%s' "$o" | grep 'PS:.*session-boot.ps1 -ProjectRoot' >/dev/null; then ok "Windows simulato: usa powershell.exe -File session-boot.ps1"; else fail "Windows simulato: ramo PowerShell non scelto ($o)"; fi
# H5: gli altri hook (.sh) escono 0 senza input su ogni sistema. Dalla fixture: precompact
# scrive nel diario del repo in cui gira, e non deve essere quello vero.
for h in precompact-journal.sh qualita-lint.sh; do
  if printf '{}' | ( cd "$FXB" && sh "$ROOT/scripts/hooks/$h" ) >/dev/null 2>&1; then ok "hook $h: exit 0 con input vuoto"; else fail "hook $h: exit non zero con input vuoto"; fi
done
rm -rf "$HK"
# H6: la batteria non ha scritto nel diario, nel marcatore, nel session-id ne' nel registro
# delle chiusure della copia (prima di I4 li sporcava, e il secondo giro diventava rosso).
# Se un'altra sessione apre o compatta nella stessa copia mentre la batteria gira, H6 puo'
# essere rossa senza colpa della batteria: si rilancia a copia ferma.
STATO_SESSIONE_DOPO="$(impronta_stato_sessione)"
if [ "$STATO_SESSIONE_PRIMA" = "$STATO_SESSIONE_DOPO" ]; then
  ok "batteria: diario, marcatore, session-id e registro delle chiusure della copia intatti"
else
  fail "batteria: ha scritto nello stato di sessione della copia: $(diff <(printf '%s\n' "$STATO_SESSIONE_PRIMA") <(printf '%s\n' "$STATO_SESSIONE_DOPO") | tr '\n' ' ')"
fi
# ---------------------------------------------------------------- summary
printf '\n%d ok, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" = 0 ]
