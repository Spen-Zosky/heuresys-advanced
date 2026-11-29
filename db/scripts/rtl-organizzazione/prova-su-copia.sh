#!/usr/bin/env bash
# ============================================================================
# db/scripts/rtl-organizzazione/prova-su-copia.sh — la prova degli script di organigramma di RTL su una
# copia FRESCA della produzione, con le impronte di tutte le tabelle prima e dopo.
#
# PERCHÉ. Gli script fuori catena di questa cartella toccano l'organigramma di un tenant in produzione:
# la regola di Enzo è «prova applica, annulla e riapplica sulla copia, e confronta tutto». Lo strumento
# che fa la copia (ci-rehearsal.sh --from-prod) la distrugge a fine corsa e non lascia infilare uno
# script in mezzo, quindi qui c'è il pezzo che manca: crea la copia, la tiene, e misura.
#
# DOVE GIRA. Sulla macchina della produzione (la VM), con `sudo -n -u postgres` non interattivo.
#
# USO (dalla radice del repo)
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh crea              copia fresca della produzione
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh nome               stampa il nome della copia
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh sql  <file> [-v k=v ...]
#                                                                 lancia un file SQL sulla copia, col ruolo del runtime
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh super <file> [-v k=v ...]
#                                                                 lo stesso, da superuser (verifiche, letture)
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh impronta <etichetta>
#                                                                 conteggio e impronta di OGNI tabella dei
#                                                                 database applicativi (sys, staging, audit, …)
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh confronta <a> <b> [tabella-da-ignorare ...]
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh catena             applica la catena delle migrazioni alla copia
#   bash db/scripts/rtl-organizzazione/prova-su-copia.sh togli              toglie la copia (l'ha creata questa prova)
#
# La copia si chiama heuresys_rehearsal_dirhr_<ora>: il prefisso heuresys_rehearsal_ è lo spazio in cui gli
# strumenti di prova si riconoscono e cancellano. Il nome sta in ~/.cache/heuresys-rehearsal/dirhr.nome.
# ============================================================================
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
ENV_FILE="${ENV_FILE:-$HOME/heuresys-advanced/.env}"
PGPORT_LOCAL="${REHEARSAL_PGPORT:-5432}"
STATO_DIR="$HOME/.cache/heuresys-rehearsal"
NOME_FILE="$STATO_DIR/dirhr.nome"
mkdir -p "$STATO_DIR"; chmod 700 "$STATO_DIR"

die() { printf '[FATALE] %s\n' "$*" >&2; exit 1; }
say() { printf '[prova-copia] %s\n' "$*"; }

sudo -n -u postgres psql -p "$PGPORT_LOCAL" -tAc 'SELECT 1' >/dev/null 2>&1 \
  || die "'sudo -n -u postgres psql' non funziona: la prova gira sulla VM"
[ -f "$ENV_FILE" ] || die ".env non trovato in $ENV_FILE (serve solo per ruolo e password del runtime)"
set -a; . "$ENV_FILE"; set +a
ROLE="${POSTGRES_USER:?POSTGRES_USER assente dal .env}"
PROD_DB="${POSTGRES_DB:?POSTGRES_DB assente dal .env}"

nome() { [ -s "$NOME_FILE" ] || die "nessuna copia: lancia prima «crea»"; cat "$NOME_FILE"; }

super() { sudo -n -u postgres psql -p "$PGPORT_LOCAL" -d "$(nome)" -v ON_ERROR_STOP=1 "$@"; }
runtime() { PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -p "$PGPORT_LOCAL" -U "$ROLE" -d "$(nome)" -v ON_ERROR_STOP=1 "$@"; }

copia_acl() {
  local DB="$1"
  sudo -n -u postgres psql -p "$PGPORT_LOCAL" -qc "
    DO \$\$
    DECLARE g record;
    BEGIN
      FOR g IN
        SELECT a.grantee, a.privilege_type
          FROM pg_database d, LATERAL aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a
         WHERE d.datname = '$PROD_DB'
      LOOP
        IF g.grantee = 0 THEN
          EXECUTE format('GRANT %s ON DATABASE %I TO PUBLIC', g.privilege_type, '$DB');
        ELSE
          EXECUTE format('GRANT %s ON DATABASE %I TO %I', g.privilege_type, '$DB',
                          (SELECT rolname FROM pg_roles WHERE oid = g.grantee));
        END IF;
      END LOOP;
    END \$\$;"
}

cmd="${1:-}"; shift || true
case "$cmd" in
  crea)
    [ ! -s "$NOME_FILE" ] || die "esiste già una copia ($(cat "$NOME_FILE")): «togli» prima"
    DB="heuresys_rehearsal_dirhr_$(date -u +%Y%m%d_%H%M%S)"
    DUMP="$(umask 077; mktemp "$STATO_DIR/produzione.XXXXXX.dump")"
    say "fotografia di $PROD_DB (la produzione non si ferma e non si tocca)"
    sudo -n -u postgres pg_dump -p "$PGPORT_LOCAL" -Fc "$PROD_DB" > "$DUMP" || { rm -f "$DUMP"; die "pg_dump fallito"; }
    sudo -n -u postgres createdb -p "$PGPORT_LOCAL" -O "$ROLE" "$DB"
    echo "$DB" > "$NOME_FILE"
    sudo -n -u postgres pg_restore -p "$PGPORT_LOCAL" --exit-on-error -d "$DB" < "$DUMP" || { rm -f "$DUMP"; die "pg_restore fallito: la copia $DB non è fedele (si toglie con «togli»)"; }
    rm -f "$DUMP"
    copia_acl "$DB"
    say "copia pronta: $DB"
    ;;
  nome) nome ;;
  sql)   f="${1:?serve un file (o - per lo standard input)}"; shift
         if [ "$f" = "-" ]; then runtime "$@"; else runtime -f "$f" "$@"; fi ;;
  super) f="${1:?serve un file (o - per lo standard input)}"; shift
         if [ "$f" = "-" ]; then super "$@"; else super -f "$f" "$@"; fi ;;
  impronta)
    et="${1:?serve un etichetta}"
    out="$STATO_DIR/impronta_$et.tsv"
    # Una riga per tabella: conteggio e somma delle impronte delle righe (commutativa: non dipende dall'ordine).
    super -tA -F $'\t' > "$out" <<'SQL'
SELECT string_agg(format('SELECT %L AS tab, count(*) AS n, coalesce(sum(hashtextextended(t::text, 0)::numeric), 0) AS h FROM %I.%I t',
                         n.nspname || '.' || c.relname, n.nspname, c.relname), E'\nUNION ALL\n' ORDER BY n.nspname, c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition
   AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast') AND n.nspname NOT LIKE 'pg_temp%'
\gset
SELECT * FROM (:string_agg) x ORDER BY 1;
SQL
    ;;
  confronta)
    a="${1:?serve la prima etichetta}"; b="${2:?serve la seconda}"; shift 2
    fa="$STATO_DIR/impronta_$a.tsv"; fb="$STATO_DIR/impronta_$b.tsv"
    [ -s "$fa" ] && [ -s "$fb" ] || die "impronte mancanti ($fa, $fb)"
    ignora="$(printf '%s\n' "$@")"
    diff <(sort "$fa") <(sort "$fb") | grep -E '^[<>]' | awk -F'\t' '{print substr($1,3) "\t" $2 "\t" substr($1,1,1)}' \
      | awk -F'\t' -v ign="$ignora" 'BEGIN{n=split(ign,a,"\n"); for(i=1;i<=n;i++) if(a[i]!="") s[a[i]]=1} !($1 in s) {print}' \
      | sort -k1,1 -k3,3 | awk -F'\t' '{t[$1]=t[$1] " " $3 ":" $2} END{for(k in t) print k "\t" t[k]}' | sort
    ;;
  catena)
    ENV_TMP="$(umask 077; mktemp "$STATO_DIR/catena.XXXXXX")"
    trap 'rm -f "$ENV_TMP"' EXIT
    { printf 'POSTGRES_HOST=127.0.0.1\nPOSTGRES_PORT=%s\nPOSTGRES_DB=%s\nPOSTGRES_USER=%s\nPOSTGRES_PASSWORD=%s\n' \
        "$PGPORT_LOCAL" "$(nome)" "$ROLE" "$POSTGRES_PASSWORD"; } > "$ENV_TMP"
    ENV_FILE="$ENV_TMP" bash "$ROOT/db/scripts/migrate.sh"
    ;;
  togli)
    DB="$(nome)"
    case "$DB" in heuresys_rehearsal_dirhr_*) ;; *) die "nome fuori dallo spazio consentito: $DB" ;; esac
    sudo -n -u postgres dropdb -p "$PGPORT_LOCAL" --force --if-exists "$DB"
    rm -f "$NOME_FILE" "$STATO_DIR"/impronta_*.tsv
    say "copia $DB tolta"
    ;;
  *) sed -n 2,28p "$0"; exit 1 ;;
esac
