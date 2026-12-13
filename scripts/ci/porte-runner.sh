#!/usr/bin/env bash
# scripts/ci/porte-runner.sh — le porte dei servizi effimeri di un job CI, derivate dal runner.
#
# Perche': sulla VM girano piu' runner pesanti insieme (oracle-vm-runner-2, oracle-vm-runner-3, ...)
# e i job off-prod (playwright-smoke, playwright-integrale) avviano API e web effimeri. Con porte
# fisse (3001/3187) il secondo job cadeva con «porta gia' occupata». Un runner esegue un job alla
# volta, quindi basta una coppia di porte per runner.
#
# Regola: il numero N in coda a RUNNER_NAME (oracle-vm-runner-3 -> 3) da' API=3300+N e web=3400+N.
# Senza numero in coda (oracle-vm-default-runner, linux-pc-runner) restano le porte storiche
# 3001/3187. Mai 3012/3013/3100/3200 (evo, produzione advanced, altri progetti): vedi la
# «Mappa porte VM» in deploy/README.md. N va da 1 a 99.
#
# Uso:  bash scripts/ci/porte-runner.sh            -> scrive su $GITHUB_ENV (o stampa se non c'e')
#       bash scripts/ci/porte-runner.sh --stampa   -> stampa soltanto
# Variabili scritte: PORT (API), PLAYWRIGHT_WEB_PORT, NEXT_PUBLIC_API_PROXY_BASE_URL,
#       NEXT_PUBLIC_API_BASE_URL, ADMIN_ORIGIN, WEBAUTHN_ORIGINS, CI_API_PORT, CI_WEB_PORT.
# NEXT_PUBLIC_API_BASE_URL va scritta anche lei: tests/e2e/fixtures.ts (API_BASE) la legge PRIMA
# del proxy, e l'ambiente del runner della VM la porta a :3001/v1. Senza, su oracle-vm-runner-N
# le spec che chiamano l'API direttamente cadevano con ECONNREFUSED :3001 (#780, 13/12/2026).
# Esce 1 se una delle due porte e' gia' in ascolto: non uccide nulla, non cerca un'altra porta.
# Per le prove: RUNNER_NAME e CI_PORTE_SENZA_CONTROLLO=1 (salta il controllo di porta libera).
set -euo pipefail

nome="${RUNNER_NAME:-}"
if [[ "$nome" =~ ([0-9]+)$ ]] && [ "$((10#${BASH_REMATCH[1]}))" -ge 1 ] && [ "$((10#${BASH_REMATCH[1]}))" -le 99 ]; then
  n=$((10#${BASH_REMATCH[1]}))
  api=$((3300 + n)); web=$((3400 + n))
else
  api=3001; web=3187
fi

in_ascolto() {
  local p="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -H -ltn "sport = :$p" 2>/dev/null | grep -q .
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null
  fi
}

if [ "${CI_PORTE_SENZA_CONTROLLO:-}" != "1" ]; then
  for p in "$api" "$web"; do
    if in_ascolto "$p"; then
      echo "porta $p gia' in ascolto sul runner '${nome:-?}': la lascio stare (non e' mia)" >&2
      ss -ltnp "sport = :$p" 2>/dev/null >&2 || true
      exit 1
    fi
  done
fi

righe=(
  "PORT=$api"
  "PLAYWRIGHT_WEB_PORT=$web"
  "NEXT_PUBLIC_API_PROXY_BASE_URL=http://localhost:$api"
  "NEXT_PUBLIC_API_BASE_URL=http://localhost:$api/v1"
  "ADMIN_ORIGIN=http://localhost:$web"
  "WEBAUTHN_ORIGINS=http://localhost:$web"
  "CI_API_PORT=$api"
  "CI_WEB_PORT=$web"
)
if [ "${1:-}" != "--stampa" ] && [ -n "${GITHUB_ENV:-}" ]; then
  printf '%s\n' "${righe[@]}" >> "$GITHUB_ENV"
fi
echo "runner '${nome:-?}': API :$api, web :$web"
if [ "${1:-}" = "--stampa" ]; then printf '%s\n' "${righe[@]}"; fi
exit 0
