# scripts/lib/prova-catena.sh — la guardia G5: la catena del commit sulla copia della produzione.
#
# Da includere con `.`; definisce prova_catena <sha> <root>, che esce 0 se l'armamento puo'
# procedere e 1 se no, scrivendo su stderr il perche'. La chiama arma-deploy.sh, che e' l'unico
# atto che arma (#217 I4): cosi' la guardia vale per rilascia.sh, per la chiusura di sessione
# (close-propagate.sh) e per align-clones.sh, senza che nessuno possa armare da una strada che
# non la passa (rilievo della revisione indipendente di #609, 29/11/2026).
#
# Regola di Enzo del 2026-11-28: i cambi di popolazione si provano su tutta la catena relazionale
# prima del rilascio. Il criterio di «la catena girera' al deploy» e' quello di
# db/scripts/migrate-if-pending.sh: un file di db/migrations/ del commit che non ha nel registro
# sys.sys_schema_migrations la stessa coppia nome:sha256 fa ripartire migrate.sh, che riapplica
# TUTTA la catena. Allora la catena del commit si prova intera, due volte, su una copia fresca
# della produzione (db/scripts/ci-rehearsal.sh --from-prod). Se niente e' in attesa, al deploy la
# catena non gira e non c'e' niente da provare.
#
# Gira dove sta la produzione (la VM): altrove il registro non si legge e la guardia ferma
# l'armamento, che va fatto dalla VM con scripts/rilascia.sh.
#
# Env: RILASCIO_DB (default heuresys_advanced).
# Per i test, solo con un origin locale (su un origin vero fermano l'armamento):
#   RILASCIO_REGISTRO=<file di righe nome:sha256>   RILASCIO_CATENA_ESITO=<0|1>

prova_catena() {
  local sha="$1" root="$2" short dbp registro in_attesa="" f h rc
  short="$(git -C "$root" rev-parse --short "$sha")"
  dbp="${RILASCIO_DB:-heuresys_advanced}"
  if [ -n "${RILASCIO_REGISTRO:-}${RILASCIO_CATENA_ESITO:-}" ]; then
    case "$(git -C "$root" remote get-url origin 2>/dev/null)" in
      /*|file://*) : ;;
      *) echo "[G5] FERMO — variabili RILASCIO_* di test presenti su un origin reale" >&2; return 1 ;;
    esac
  fi
  # Un albero senza catena (i repo finti dei test) non ha niente da riapplicare.
  if [ -z "$(git -C "$root" ls-tree -r --name-only "$sha" -- db/migrations/ 2>/dev/null)" ]; then
    echo "[G5] ok — $short non ha una catena di migrazioni"
    return 0
  fi
  if [ -n "${RILASCIO_REGISTRO:-}" ]; then registro="$(cat "$RILASCIO_REGISTRO")"
  else
    registro="$(sudo -n -u postgres psql -d "$dbp" -tAc "SELECT file_name || ':' || sha256 FROM sys.sys_schema_migrations" 2>/dev/null)" || {
      echo "[G5] FERMO — registro delle migrazioni di $dbp non leggibile qui (serve sudo -u postgres sulla macchina di produzione): non so se il deploy riapplichera' la catena. Arma dalla VM con scripts/rilascia.sh" >&2
      return 1; }
  fi
  if [ -z "$registro" ]; then
    echo "[G5] FERMO — registro delle migrazioni di $dbp vuoto: il deploy riapplicherebbe tutta la catena, e non lo dichiaro sicuro al buio" >&2
    return 1
  fi
  while IFS= read -r f; do
    case "$f" in db/migrations/*.sql) : ;; *) continue ;; esac
    h="$(git -C "$root" show "$sha:$f" | sha256sum | awk '{print $1}')"
    grep -qxF "$(basename "$f"):$h" <<<"$registro" || in_attesa="$in_attesa $(basename "$f")"
  done < <(git -C "$root" ls-tree -r --name-only "$sha" -- db/migrations/)
  if [ -z "$in_attesa" ]; then
    echo "[G5] ok — nessuna migrazione nuova o cambiata: al deploy la catena non gira"
    return 0
  fi
  echo "[G5] in attesa${in_attesa} — provo la catena intera di $short su una copia fresca di $dbp"
  if [ -n "${RILASCIO_CATENA_ESITO:-}" ]; then rc="$RILASCIO_CATENA_ESITO"
  else
    rc=0
    CI_REHEARSAL_PROD_DB="$dbp" bash "$root/db/scripts/ci-rehearsal.sh" --from-prod --migrations-from "$sha" || rc=$?
  fi
  if [ "$rc" != 0 ]; then
    echo "[G5] FERMO — la catena di $short non regge sulla copia della produzione (vedi sopra): il deploy si fermerebbe a meta'. Si corregge la guardia o il dato, poi si arma" >&2
    return 1
  fi
  echo "[G5] ok — catena intera di $short verde sulla copia della produzione"
}
