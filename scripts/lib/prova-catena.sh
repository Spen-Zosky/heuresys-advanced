# scripts/lib/prova-catena.sh — la guardia G5: la catena del commit sulla copia della produzione.
#
# Da includere con `.`; definisce prova_catena <sha> <root> (esiti qui sotto), scrivendo su
# stderr il perche'. La chiama arma-deploy.sh, che e' l'unico atto che arma (#217 I4): cosi' la
# guardia vale per rilascia.sh e per la chiusura di sessione (close-propagate.sh), senza che
# nessuno possa armare da una strada che non la passa (revisione indipendente di #609, 29/11/2026).
# La chiama anche align-clones.sh, sulla VM, PRIMA del suo deploy sincrono (--deploy, e quindi
# close-propagate.sh --deploy-now): li' il deploy applica la catena subito, e la prova
# nell'armamento arriverebbe a danno fatto (revisione di #628).
#
# Regola di Enzo del 2026-11-28: i cambi di popolazione si provano su tutta la catena relazionale
# prima del rilascio. Il criterio di «la catena girera' al deploy» e' quello di
# db/scripts/migrate-if-pending.sh: un file di db/migrations/ del commit che non ha nel registro
# sys.sys_schema_migrations la stessa coppia nome:sha256 fa ripartire migrate.sh, che riapplica
# TUTTA la catena. Allora la catena del commit si prova intera, due volte, su una copia fresca
# della produzione (db/scripts/ci-rehearsal.sh --from-prod). Se niente e' in attesa, al deploy la
# catena non gira e non c'e' niente da provare.
#
# Gira solo dove sta la produzione, e lo accerta in positivo (rilievo 1 della revisione di #628):
# il linux-pc e la Debian hanno anche loro `sudo -u postgres` e un database `heuresys_advanced`,
# ma e' una copia, e una prova sulla copia e' la stessa cecita' del 28/11. Tre condizioni:
#   1. questa macchina ha l'indirizzo di RILASCIO_PROD_HOST (default oracle-vm-default), lo stesso
#      confronto di scripts/verifica-deploy.sh (host_locale);
#   2. c'e' la copia rilasciata ~/heuresys-servizio/advanced-produzione, da cui gira la produzione;
#   3. il database non porta il segno di copia (COMMENT 'COPIA ...' di scripts/turno/dopo-presa-debian.sh).
# Se una manca, prova_catena esce 3, «non armabile da qui»: non e' un rosso della catena, e il
# chiamante lo dice come tale (si arma dalla VM con scripts/rilascia.sh).
#
# Due prove insieme (il rilascio di un thread e la chiusura di un altro) farebbero due copie della
# produzione sulla VM, che ha poco disco: la prova della catena si prende un flock e la seconda
# aspetta (fino a RILASCIO_LOCK_ATTESA secondi, default 1800), poi si ferma.
#
# Esce: 0 si puo' armare · 1 FERMO (catena rossa, registro vuoto o illeggibile) · 3 non armabile da qui.
# Per i test, solo con un origin locale (su un origin vero fermano l'armamento):
#   RILASCIO_REGISTRO=<file di righe nome:sha256>   RILASCIO_CATENA_ESITO=<0|1>
#   RILASCIO_DB=<nome>   RILASCIO_PROD_HOST=<alias ssh>

# 0 se questa macchina e' la produzione, 1 (con il perche' su stderr) se no.
_g5_produzione_qui() {
  local dbp="$1" host="${RILASCIO_PROD_HOST:-oracle-vm-default}" nome ip l qui=1 commento
  nome="$(ssh -G "$host" 2>/dev/null | awk '/^hostname /{print $2; exit}')"
  ip="$(getent hosts "${nome:-$host}" 2>/dev/null | awk '{print $1; exit}')"
  if [ -n "$ip" ]; then
    for l in $(hostname -I 2>/dev/null) $(tailscale ip 2>/dev/null); do
      [ "$l" = "$ip" ] && qui=0
    done
  fi
  if [ "$qui" != 0 ]; then
    echo "[G5] questa macchina ($(hostname 2>/dev/null)) non e' $host${ip:+ ($ip)}" >&2; return 1
  fi
  if [ ! -d "$HOME/heuresys-servizio/advanced-produzione" ]; then
    echo "[G5] manca ~/heuresys-servizio/advanced-produzione: qui non gira la produzione" >&2; return 1
  fi
  commento="$(sudo -n -u postgres psql -d "$dbp" -tAc "SELECT coalesce(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = current_database()" 2>/dev/null)" || {
    echo "[G5] il database $dbp non risponde a sudo -u postgres su questa macchina" >&2; return 1; }
  case "$commento" in
    COPIA*) echo "[G5] il database $dbp e' segnato come copia («${commento:0:60}»)" >&2; return 1 ;;
  esac
  return 0
}

prova_catena() {
  local sha="$1" root="$2" short dbp registro in_attesa="" f h rc lock
  short="$(git -C "$root" rev-parse --short "$sha")"
  dbp="${RILASCIO_DB:-heuresys_advanced}"
  if [ -n "${RILASCIO_REGISTRO:-}${RILASCIO_CATENA_ESITO:-}${RILASCIO_DB:-}${RILASCIO_PROD_HOST:-}" ]; then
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
    if ! _g5_produzione_qui "$dbp"; then
      echo "[G5] NON ARMABILE DA QUI — la prova della catena si fa solo sulla macchina di produzione: arma dalla VM con bash scripts/rilascia.sh $short" >&2
      return 3
    fi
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
    lock="${XDG_CACHE_HOME:-$HOME/.cache}/heuresys-rehearsal/prova-catena.lock"
    mkdir -p "$(dirname "$lock")"
    rc=0
    (
      flock -w "${RILASCIO_LOCK_ATTESA:-1800}" 9 || {
        echo "[G5] FERMO — un'altra prova della catena tiene $lock da oltre ${RILASCIO_LOCK_ATTESA:-1800} s" >&2; exit 1; }
      CI_REHEARSAL_PROD_DB="$dbp" bash "$root/db/scripts/ci-rehearsal.sh" --from-prod --migrations-from "$sha"
    ) 9>"$lock" || rc=$?
  fi
  if [ "$rc" != 0 ]; then
    echo "[G5] FERMO — la catena di $short non regge sulla copia della produzione (vedi sopra): il deploy si fermerebbe a meta'. Si corregge la guardia o il dato, poi si arma" >&2
    return 1
  fi
  echo "[G5] ok — catena intera di $short verde sulla copia della produzione"
}
