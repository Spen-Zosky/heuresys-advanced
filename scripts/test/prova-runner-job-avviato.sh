#!/usr/bin/env bash
# scripts/test/prova-runner-job-avviato.sh — il controllo del runner della VM ferma il codice vecchio e
# lascia passare quello nuovo. Gira ovunque: repo finto in locale, `sudo` finto al posto di PostgreSQL.
# I workflow e lo script provati sono quelli di QUESTA copia: se un job leggero comincia a parlare con il
# database, o se ci-db-usa-e-getta.sh perde l'interlock, la prova diventa rossa qui e non sulla macchina.
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel)"
HOOK="$ROOT/scripts/ci/runner-job-avviato.sh"
S=db/scripts/ci-db-usa-e-getta.sh
BANCO="$(mktemp -d)" && [ -n "$BANCO" ] || exit 1
trap 'rm -rf "$BANCO"' EXIT
KO=0

# `sudo` finto: risponde solo sulla 5436 (cluster pulito) e sulla 5499 (cluster con la produzione).
mkdir -p "$BANCO/bin" "$BANCO/repo"
cat > "$BANCO/bin/sudo" <<'FINTO'
#!/bin/sh
case " $* " in *" -p 5436 "*) echo 0 ;; *" -p 5499 "*) echo 1 ;; *) exit 2 ;; esac
FINTO
chmod +x "$BANCO/bin/sudo"

r() { git -C "$BANCO/repo" -c user.email=t@t -c user.name=t -c core.autocrlf=false "$@"; }
commit() { r add -A && r commit -qm "$1" && r rev-parse HEAD; }
r init -q .
mkdir -p "$BANCO/repo/.github/workflows" "$BANCO/repo/db/scripts"
cp "$ROOT"/.github/workflows/*.yml "$BANCO/repo/.github/workflows/"
cp "$ROOT/$S" "$BANCO/repo/$S"
NUOVO="$(commit nuovo)"
sed -i 's/ interlock;//' "$BANCO/repo/$S"; SENZA_INTERLOCK="$(commit senza-interlock)"
cp "$ROOT/$S" "$BANCO/repo/$S"
sed -i 's/ -p "\$PORTA"//' "$BANCO/repo/$S"; SENZA_PORTA="$(commit senza-porta)"
cp "$ROOT/$S" "$BANCO/repo/$S"
sed -i 's/-p "\$POSTGRES_PORT"/-p 5432/' "$BANCO/repo/.github/workflows/playwright-smoke.yml"; PORTA_A_MANO="$(commit porta-a-mano)"
cp "$ROOT/.github/workflows/playwright-smoke.yml" "$BANCO/repo/.github/workflows/"
printf '      - run: psql -c "SELECT 1"\n' >> "$BANCO/repo/.github/workflows/lint.yml"
LINT_COL_DB_E_INTERLOCK="$(commit lint-col-db-e-interlock)"
# variante <nome> <espressione sed>: il commit con quella sola modifica al workflow dello smoke.
F=.github/workflows/playwright-smoke.yml
variante() {
  cp "$ROOT/$F" "$BANCO/repo/$F"; sed -i "$2" "$BANCO/repo/$F"
  if cmp -s "$ROOT/$F" "$BANCO/repo/$F"; then echo "variante $1 senza effetto" >&2; return 1; fi
  commit "$1"
}
VARIANTI="$(variante porta-apici "s/-p \"\\\$POSTGRES_PORT\"/-p '5432'/")
$(variante porta-lunga 's/-p "\$POSTGRES_PORT"/--port 5432/')
$(variante senza-porta-psql 's/-p "\$POSTGRES_PORT"//')
$(variante porta-ridefinita 's/^      POSTGRES_DB: heuresys_ci$/&\n      POSTGRES_PORT: "5499"/')
$(variante porta-in-testa 's/^jobs:$/env:\n  PGPORT: 5499\njobs:/')
$(variante come-postgres 's/^        run: pnpm db:seed-test-admin$/        run: sudo -u postgres psql -p "$POSTGRES_PORT" -c x/')
$(variante senza-controlla '/ci-db-usa-e-getta.sh controlla/d')
$(variante prima-di-crea 's/^        run: bash db.scripts.ci-db-usa-e-getta.sh crea .*/        run: pnpm db:seed-test-admin/')"
cp "$ROOT/$F" "$BANCO/repo/$F"
cp "$ROOT/.github/workflows/lint.yml" "$BANCO/repo/.github/workflows/"
sed -i 's/^jobs:$/env:\n  POSTGRES_DB: heuresys_advanced\njobs:/' "$BANCO/repo/.github/workflows/lint.yml"; LINT_ENV_IN_TESTA="$(commit lint-env-in-testa)"
cp "$ROOT/.github/workflows/lint.yml" "$BANCO/repo/.github/workflows/"
printf '      - run: psql -c "SELECT 1"\n' >> "$BANCO/repo/.github/workflows/lint.yml"
r rm -q --cached "$S"; mv "$BANCO/repo/$S" "$BANCO/tolto"; LINT_COL_DB="$(commit lint-col-db)"

# prova <esito atteso> <descrizione> <commit> <workflow:job> [porta] [repo]
prova() {
  local env out rc origine="${6:-file://$BANCO/repo}" porta="${5-5436}"
  env="$BANCO/env"; : > "$env"
  out="$(PATH="$BANCO/bin:$PATH" GITHUB_ENV="$env" GITHUB_REPOSITORY=Spen-Zosky/heuresys-advanced GITHUB_SHA="$3" \
    GITHUB_WORKFLOW_SHA="$3" GITHUB_WORKFLOW_REF="Spen-Zosky/heuresys-advanced/.github/workflows/${4%:*}.yml@refs/heads/x" \
    GITHUB_JOB="${4#*:}" CI_PG_PORT="$porta" POSTGRES_PORT="$porta" bash -e -o pipefail "$HOOK" "$origine" 2>&1)"; rc=$?
  if [ "$1" = passa ] && [ $rc = 0 ] && ! grep -q '=1$' "$env"; then return 0; fi
  # Un rifiuto vale solo se lascia anche l'ambiente disarmato per i passi `if: always()`.
  if [ "$1" = ferma ] && [ $rc = 1 ] && grep -qx 'CI_PG_PORT=1' "$env" && grep -qx 'CI_DB_CORSA=' "$env"; then return 0; fi
  KO=$((KO + 1)); echo "$2: atteso $1, exit $rc — $(printf '%s' "$out" | tail -1)"
}

for j in playwright-smoke:playwright-smoke playwright-integrale:playwright-integrale test-integration:test-integration-meta; do
  prova passa "nuovo $j" "$NUOVO" "$j"
  prova ferma "senza interlock $j" "$SENZA_INTERLOCK" "$j"
  prova ferma "senza porta $j" "$SENZA_PORTA" "$j"
  prova ferma "script assente $j" "$LINT_COL_DB" "$j"
  for p in "" 5432 5435 6432 5499 5999 abc; do prova ferma "porta '$p' $j" "$NUOVO" "$j" "$p"; done
done
prova ferma "porta scritta a mano nel workflow" "$PORTA_A_MANO" playwright-smoke:playwright-smoke
prova ferma "GitHub non risponde" "$NUOVO" lint:lint 5436 "file://$BANCO/non-esiste"
prova ferma "job leggero che comincia a usare il database" "$LINT_COL_DB" lint:lint
prova ferma "job leggero col database e interlock presente" "$LINT_COL_DB_E_INTERLOCK" lint:lint
prova ferma "database nell'env di testa di un job leggero" "$LINT_ENV_IN_TESTA" lint:lint
[ "$(grep -cE '^[0-9a-f]{40}$' <<<"$VARIANTI")" = 8 ] || { KO=$((KO + 1)); echo "varianti: attese 8"; }
while read -r v; do prova ferma "smoke $(r log -1 --format=%s "$v")" "$v" playwright-smoke:playwright-smoke; done <<<"$VARIANTI"
prova ferma "job sconosciuto" "$NUOVO" lint:inesistente
# Un ramo vecchio può comunque fare i lavori leggeri, anche senza porta di CI nell'ambiente.
for j in atlas-freshness:atlas-freshness attese-bloccanti:censimento build-web:build-web copertura-agente:copertura-agente \
  file-generati:file-generati i18n-parity:i18n-parity lint:lint livello-agentico:livello-agentico shell-tests:shell-tests \
  state-lint:state-lint state-lint:avviso test-integration:test-integration typecheck:typecheck \
  test-integration:tree playwright-smoke:tree; do
  prova passa "leggero $j" "$SENZA_INTERLOCK" "$j" ""
done
[ "$KO" = 0 ]
