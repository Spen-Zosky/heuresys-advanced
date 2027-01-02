#!/usr/bin/env bash
# ============================================================================
# db/scripts/rtl-giro2/prova-su-copia.sh — giro 2 del ragionamento, onde 2a0, 2a, 2b, 2c, 2d, 2e, 2f, e onda 3d del giro 3
#
# Uno strumento solo per le due cose che il giro 2 deve fare sulla VM, con gli stessi meccanismi
# di db/scripts/ci-rehearsal.sh (postgres via `sudo -n -u postgres`, copia con pg_dump/pg_restore,
# credenziali solo dal .env della macchina e da deploy/postgres/env-proprietario.sh, mai stampate).
#
#   bash db/scripts/rtl-giro2/prova-su-copia.sh                 # PROVA: copia fresca della produzione
#   bash db/scripts/rtl-giro2/prova-su-copia.sh --keep          # PROVA, e la copia resta (per guardarla)
#   bash db/scripts/rtl-giro2/prova-su-copia.sh --solo-storia   # PROVA senza le onde: copia, catena, custodia, avanzamento
#   bash db/scripts/rtl-giro2/prova-su-copia.sh --produzione    # SCRIVE la produzione (vedi sotto)
#   bash db/scripts/rtl-giro2/prova-su-copia.sh --produzione --onde 2a0,2a   # solo alcune onde
#
# PROVA (predefinita), tutto sulla copia, la produzione si legge soltanto (pg_dump):
#   1. copia fresca della produzione in heuresys_rehearsal_giro2_<ora>_<pid>;
#   2. la catena delle migrazioni dell'albero di lavoro sulla copia (migrate.sh, come al deploy): così
#      la copia ha la 000096 emendata (PR #821) registrata, che l'onda 2c pretende;
#   2b. se la copia ha già le onde (la produzione di dopo il 13/12/2026), le toglie con i ritorni committati, dall'ultima:
#      il «prima» diventa lo stato senza onde, e i ritorni si provano anche sui dati veri di oggi;
#      Se nel frattempo sono uscite buste dopo novembre 2026 (dal 1/1/2027 è così) e fra le onde c'è la 2a0, la prova
#      finisce qui, verde sui ritorni: la 2a0 è misurata su novembre e si rifiuta di riscrivere sopra buste più recenti;
#   3. per ogni onda: guardie prima, corsa, guardie dopo (ogni riga a 0; la V10 non sopra il prima);
#   4. seconda corsa di tutte le onde: il giornale staging.rtl_giro2_undo non cambia, e nemmeno l'impronta md5 delle
#      tabelle che i ritorni toccano (idempotenza);
#   5. custodia della storia RTL a 36 mesi (db/scripts/storia36.sh custodia) sulla copia, con il rapporto nel
#      registro della corsa e non fra quelli della produzione;
#   6. ritorno (3d, 2f, 2e, 2d, 2c, 2b, 2a in quest'ordine): subito dopo il ritorno di ogni onda le sue guardie
#      tornano ai numeri di prima di quell'onda; alla fine il giornale è vuoto e ogni tabella che i ritorni
#      toccano ha la stessa impronta md5 di prima delle onde (giro 3, G3-6). L'impronta lascia fuori le colonne
#      *updated_at e *updated_by: il giornale non le conserva e il ritorno non le rimette;
#   7. la copia si elimina (anche se qualcosa fallisce), salvo --keep.
#   Con --solo-storia (2/1/2027) si fermano al passo 2 le cose delle onde: sulla copia, con i dati di oggi, girano la
#   custodia e poi l'avanzamento, cioè ciò che fa ogni notte heuresys-advanced-storia36-avanzamento, due volte.
#   L'albero di lavoro deve contenere sia gli script di #820 sia la 000096 di #821 (per esempio il merge
#   dei due rami in un worktree): lo script lo controlla prima di copiare.
#
# PRODUZIONE (--produzione): scrive il database POSTGRES_DB del .env, solo se
#   - backup-verificato.sh di quel database risponde 0 (backup verificato da meno di 24 ore);
#   - la 000096 registrata in produzione è quella che l'onda 2c pretende (se 2c è fra le onde);
#   - la prenotazione migrazione-advanced del governo: lo script la prende da sé a nome di GIRO2_CHI
#     (predefinito «giro2-prova-su-copia») e la rilascia all'uscita; se è OCCUPATA da altri non scrive (G3-6).
#   Per ogni onda: guardie prima, corsa, guardie dopo; al primo rosso si ferma e stampa il ritorno.
#   Alla fine la custodia della storia RTL (sola verifica): se è rossa lo dice, senza tornare indietro.
#   Niente ritorno automatico: in produzione il ritorno è una decisione.
#
# GIRO2_MIGRATE_SH sostituisce migrate.sh solo per provare lo strumento su uno schema ridotto, fuori dalla VM.
# Registro delle corse: ~/.local/state/heuresys-giro2/<ora>/ (uscite di psql e delle guardie).
# Esce 0 se tutto è verde, 1 altrimenti.
# ============================================================================
set -euo pipefail

QUI="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$QUI/../../.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
# In un worktree (.claude/worktrees/<nome>) il .env non c'è: si legge quello del checkout principale,
# che sta accanto alla cartella .git comune. Il file non si copia e non si stampa.
if [ ! -f "$ENV_FILE" ] && COMUNE="$(git -C "$ROOT" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"; then
  [ -f "$(dirname "$COMUNE")/.env" ] && ENV_FILE="$(dirname "$COMUNE")/.env"
fi
PGPORT_LOCAL="${REHEARSAL_PGPORT:-5432}"
MODO="prova"; KEEP=0; SOLO_STORIA=0; ONDE="2a0,2a,2b,2c,2d,2e,2f,3d"

while [ $# -gt 0 ]; do
  case "$1" in
    --keep)        KEEP=1 ;;
    --solo-storia) SOLO_STORIA=1 ;;
    --produzione)  MODO="produzione" ;;
    --onde)        ONDE="${2:?--onde vuole un elenco, es. 2a0,2a}"; shift ;;
    -h|--help)     sed -n '2,44p' "$0"; exit 0 ;;
    *) echo "argomento sconosciuto: $1" >&2; exit 1 ;;
  esac
  shift
done

[ "$SOLO_STORIA" = 0 ] || [ "$MODO" = "prova" ] || { echo "--solo-storia è una prova: non si usa con --produzione" >&2; exit 1; }

log()  { printf '\n=== %s ===\n' "$*"; }
say()  { printf '[giro2] %s\n' "$*"; }
die()  { printf '[FATALE] %s\n' "$*" >&2; exit 1; }

file_onda() {
  case "$1" in
    2a0) echo 2a0_nessuno_scende.sql ;;
    2a)  echo 2a_carriera_fasce.sql ;;
    2b)  echo 2b_valutazioni_obiettivi.sql ;;
    2c)  echo 2c_requisiti_competenze.sql ;;
    2d)  echo 2d_vigilanza_formazione.sql ;;
    2e)  echo 2e_voce_successione_uscite.sql ;;
    2f)  echo 2f_selezione_assunti.sql ;;
    3d)  echo 3d_dati_giro3.sql ;;
    *)   return 1 ;;
  esac
}
verifica_onda() { case "$1" in 2a0|2a) echo verifica_2a.sql ;; 2b) echo verifica_2b.sql ;; 2c) echo verifica_2c.sql ;; 2d) echo verifica_2d.sql ;; 2e) echo verifica_2e.sql ;; 2f) echo verifica_2f.sql ;; 3d) echo verifica_3d.sql ;; esac; }

IFS=',' read -r -a RICHIESTE <<< "$ONDE"
for o in "${RICHIESTE[@]}"; do file_onda "$o" >/dev/null || die "onda sconosciuta: $o (ammesse 2a0, 2a, 2b, 2c, 2d, 2e, 2f, 3d)"; done
# Le onde girano sempre nell'ordine canonico, qualunque sia l'ordine di --onde.
ELENCO=()
for o in 2a0 2a 2b 2c 2d 2e 2f 3d; do case ",$ONDE," in *",$o,"*) ELENCO+=("$o") ;; esac; done
ONDE="$(IFS=,; echo "${ELENCO[*]}")"
# Si esegue solo ciò che è committato: niente modifiche locali agli script del giro 2 e ai seed della storia.
# Se git non risponde lo stato non si sa, e non si parte (giro 3, G3-6: prima un errore di git passava per «pulito»).
SPORCO="$(git -C "$ROOT" status --porcelain -- db/scripts/rtl-giro2 db/seeds/storia36 db/scripts/verify-storia36.sql)" \
  || die "git status non risponde in $ROOT: non si sa se gli script sono committati, non si parte"
if [ -n "$SPORCO" ]; then
  die "ci sono modifiche non committate in db/scripts/rtl-giro2, db/seeds/storia36 o verify-storia36.sql: si lancia solo codice committato"
fi
# I ritorni portano le guardie generate da guardie_ritorno.py: un ritorno ritoccato a mano senza rigenerarle non parte.
python3 "$QUI/guardie_ritorno.py" --check || die "le guardie dei ritorni non sono quelle generate: python3 $QUI/guardie_ritorno.py"


command -v sudo >/dev/null || die "serve sudo (per parlare come postgres)"
sudo -n -u postgres psql -p "$PGPORT_LOCAL" -tAc 'SELECT 1' >/dev/null 2>&1 \
  || die "'sudo -n -u postgres psql' non funziona qui: lo strumento gira sulla VM."
[ -f "$ENV_FILE" ] || die ".env non trovato in $ENV_FILE"
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
# shellcheck disable=SC1091
[ -f "$ROOT/deploy/postgres/env-proprietario.sh" ] && . "$ROOT/deploy/postgres/env-proprietario.sh"
ROLE="${POSTGRES_USER:?POSTGRES_USER assente dal .env}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD assente dal .env}"
PROD_DB="${GIRO2_PROD_DB:-${POSTGRES_DB:?POSTGRES_DB assente dal .env}}"
case "$PROD_DB" in heuresys_rehearsal_*) die "la produzione non può chiamarsi come una prova: '$PROD_DB'" ;; esac

ORA="$(date -u +%Y%m%d_%H%M%S)"
REG="$HOME/.local/state/heuresys-giro2/$ORA-$MODO"
mkdir -p "$REG"; chmod 700 "$REG"
say "registro della corsa: $REG"

# Impronta della 000096 che l'onda 2c pretende (scritta nello script dal generatore).
SHA_ATTESA="$(grep -o "sha256 = '[0-9a-f]\{64\}'" "$QUI/2c_requisiti_competenze.sql" | head -1 | grep -o '[0-9a-f]\{64\}')"
[ -n "$SHA_ATTESA" ] || die "impronta della 000096 non trovata in 2c_requisiti_competenze.sql"

DB=""; ENV_TMP=""; DUMP_TMP=""; PRENOTATA=0
GOVERNO="${GIRO2_GOVERNO:-$HOME/.claude/tools/governo.py}"; CHI="${GIRO2_CHI:-giro2-prova-su-copia}"
cleanup() {
  rm -f "${ENV_TMP:-}" "${DUMP_TMP:-}" 2>/dev/null || true
  if [ "$PRENOTATA" = 1 ]; then python3 "$GOVERNO" prenota rilascia migrazione-advanced "$CHI" >/dev/null 2>&1 || say "prenotazione migrazione-advanced da rilasciare a mano"; fi
  if [ "$MODO" = "prova" ] && [ -n "$DB" ]; then
    if [ "$KEEP" = 1 ]; then
      say "copia CONSERVATA: $DB (si elimina rilanciando senza --keep, o con: sudo -u postgres dropdb $DB)"
    else
      case "$DB" in heuresys_rehearsal_giro2_*) sudo -u postgres dropdb --force --if-exists -p "$PGPORT_LOCAL" "$DB" >/dev/null 2>&1 || true ;; esac
    fi
  fi
  return 0
}
trap cleanup EXIT

PSQL() { sudo -n -u postgres psql -X -p "$PGPORT_LOCAL" -d "$DB" -v ON_ERROR_STOP=1 "$@"; }

# guardie: scrive «nome|conteggio» in $2; esce 1 se una riga (salvo la V10) non è 0, o se la V10 supera $3
guardie() {
  local v="$1" out="$2" prima="${3:-}"
  PSQL -At -f - < "$QUI/$v" > "$out" 2>&1 || { say "le guardie $v non girano (vedi $out)"; return 1; }
  local rosso=0
  if [ "${4:-}" = "prima" ]; then
    say "${v%.sql} prima: $(awk -F'|' '$1 !~ /^V10/ {s += $2} END {print s+0}' "$out") rilievi (righe in $out)"
    return 0
  fi
  while IFS='|' read -r nome n; do
    [ -z "$nome" ] && continue
    case "$nome" in
      V10*) if [ -n "$prima" ]; then
              local p; p="$(grep '^V10' "$prima" | cut -d'|' -f2)"
              [ "${n:-0}" -le "${p:-0}" ] || { say "ROSSO  $nome: $n (prima $p)"; rosso=1; }
            fi ;;
      *)    [ "$n" = 0 ] || { say "ROSSO  $nome: $n"; rosso=1; } ;;
    esac
  done < "$out"
  return $rosso
}

giornale() {
  PSQL -At -c "SELECT CASE WHEN to_regclass('staging.rtl_giro2_undo') IS NULL THEN '0|-' ELSE
    (SELECT count(*) || '|' || coalesce(md5(string_agg(onda||tabella||chiave||campo||coalesce(prima::text,'')||coalesce(dopo::text,''), ',' ORDER BY onda, tabella, chiave, campo)), '-')
       FROM staging.rtl_giro2_undo) END" 2>/dev/null || echo "?"
}

# Impronta md5 di ogni tabella che i ritorni toccano, senza le colonne *updated_at e *updated_by (il giornale
# non le conserva): «tabella|righe|md5», una riga per tabella, nell'ordine dei nomi. Le tabelle si leggono dai
# ritorni stessi, così una tabella nuova in un ritorno entra da sola.
impronte() {
  local t
  for t in $(grep -ho 'sys\.sys_[a-z_]*' "$QUI"/[23]*_ritorno.sql | sort -u); do
    PSQL -At -c "SELECT '$t|' || count(*) || '|' || coalesce(md5(string_agg(r, E'\n' ORDER BY r)), '-')
                   FROM (SELECT (SELECT jsonb_object_agg(k, v) FROM jsonb_each(to_jsonb(x)) e(k, v)
                                  WHERE k !~ '(^|_)updated_(at|by)\$')::text AS r FROM $t x) s" || echo "$t|?|?"
  done
}

# Lo script arriva a psql dallo standard input (postgres non legge l'albero di lavoro): una riga
# «\ir <percorso>» si sostituisce qui con il file che nomina, relativo a questa cartella; una riga
# «\ir_senza_transazione <percorso>» lo stesso, ma senza le righe «BEGIN;» e «COMMIT;» del file, così
# il file incluso gira dentro la transazione di chi lo include (onda 2f: seed e giornale insieme).
# psql non conosce \ir_senza_transazione: lanciato a mano, il file si ferma lì.
espandi() {
  awk -v qui="$QUI" '
    /^\\ir(_senza_transazione)? / {
      senza = ($1 != "\\ir"); f = qui "/" $2; n = 0; b = 0; c = 0
      while ((getline l < f) > 0) {
        n++; sub(/\r$/, "", l)
        if (senza && l == "BEGIN;") { b++; continue }
        if (senza && l == "COMMIT;") { c++; continue }
        print l
      }
      close(f)
      if (n == 0) { print "\\echo FILE MANCANTE " f; print "SELECT 1/0;" }
      # Una transazione sola vuol dire un BEGIN e un COMMIT tolti, non di più e non di meno (G3-6, rilievo N1).
      if (senza && (b != 1 || c != 1)) { print "\\echo " f ": tolti " b " BEGIN e " c " COMMIT invece di uno e uno"; print "SELECT 1/0;" }
      next
    }
    { print }' "$1"
}

corri_onda() {
  local o="$1" tag="$2" f; f="$(file_onda "$o")"
  espandi "$QUI/$f" | PSQL -f - > "$REG/$o-$tag.out" 2>&1 || { say "ROSSO: $f è caduto (vedi $REG/$o-$tag.out)"; tail -5 "$REG/$o-$tag.out" >&2; return 1; }
  say "$f: fatto ($(grep -c . "$REG/$o-$tag.out") righe di uscita)"
}

# --------------------------------------------------------------------------------------------
if [ "$MODO" = "produzione" ]; then
  log "PRODUZIONE: $PROD_DB"
  bash "$HOME/.claude/tools/backup-verificato.sh" "$PROD_DB" > "$REG/backup.out" 2>&1 \
    || die "backup di $PROD_DB non verificato da meno di 24 ore (vedi $REG/backup.out): non si scrive"
  say "backup verificato: $(tail -1 "$REG/backup.out")"
  python3 "$GOVERNO" prenota prendi migrazione-advanced "$CHI" "giro 2: onde $ONDE in produzione" > "$REG/prenota.out" 2>&1 \
    || die "prenotazione migrazione-advanced non presa (vedi $REG/prenota.out): se è OCCUPATA si aspetta, non si scrive"
  PRENOTATA=1
  say "prenotazione migrazione-advanced presa a nome di $CHI"
  DB="$PROD_DB"
  if [[ ",$ONDE," == *",2c,"* ]]; then
    reg="$(PSQL -At -c "SELECT sha256 FROM sys.sys_schema_migrations WHERE file_name = '000096_derive_position_skill_requirements.sql'")"
    [ "$reg" = "$SHA_ATTESA" ] || die "in produzione la 000096 non è quella emendata (${reg:0:12} invece di ${SHA_ATTESA:0:12}): rilasciare prima la PR #821"
  fi
  # 2a0 e 2a condividono le guardie (verifica_2a.sql): si leggono prima della prima delle due e dopo l'ultima.
  ultima_di() { local v="$1" u=""; for x in "${ELENCO[@]}"; do [ "$(verifica_onda "$x")" = "$v" ] && u="$x"; done; echo "$u"; }
  ritorno_di() { case "$1" in 2a0|2a) echo 2a_ritorno.sql ;; *) echo "$1_ritorno.sql" ;; esac; }
  for o in "${ELENCO[@]}"; do
    v="$(verifica_onda "$o")"
    log "onda $o"
    [ -f "$REG/${v%.sql}-prima.txt" ] || guardie "$v" "$REG/${v%.sql}-prima.txt" "" prima
    corri_onda "$o" corsa || { say "ci si ferma. Ritorno, se serve: $QUI/$(ritorno_di "$o")"; exit 1; }
    if [ "$(ultima_di "$v")" = "$o" ]; then
      guardie "$v" "$REG/${v%.sql}-dopo.txt" "$REG/${v%.sql}-prima.txt" \
        || { say "guardie rosse dopo l'onda $o: ci si ferma. Ritorno, se serve: $QUI/$(ritorno_di "$o")"; exit 1; }
      say "$v: tutte a 0"
    fi
  done
  say "giornale: $(giornale)"
  log "custodia della storia RTL a 36 mesi (sola verifica)"
  if ENV_FILE="$ENV_FILE" bash "$ROOT/db/scripts/storia36.sh" custodia > "$REG/custodia.out" 2>&1; then
    say "custodia verde"
  else
    say "custodia ROSSA (vedi $REG/custodia.out): le onde restano scritte, il ritorno è una decisione"
    tail -10 "$REG/custodia.out" >&2
    log "ESITO: ROSSO — onde ${ONDE} scritte in $PROD_DB con le guardie a 0, ma la custodia è rossa"
    exit 1
  fi
  log "ESITO: VERDE — onde ${ONDE} scritte in $PROD_DB, guardie a 0, custodia verde"
  exit 0
fi

# --------------------------------------------------------------------------------------------
# PROVA
SHA_ALBERO="$(sha256sum "$ROOT/db/migrations/000096_derive_position_skill_requirements.sql" | cut -c1-64)"
[ "$SHA_ALBERO" = "$SHA_ATTESA" ] || die "la 000096 dell'albero di lavoro (${SHA_ALBERO:0:12}) non è quella che l'onda 2c pretende (${SHA_ATTESA:0:12}): serve il merge di #820 e #821"

DB="heuresys_rehearsal_giro2_${ORA}_$$"
case "$DB" in heuresys_rehearsal_giro2_*) ;; *) die "nome della copia fuori dallo spazio consentito: '$DB'" ;; esac
sudo -u postgres psql -p "$PGPORT_LOCAL" -tAc "SELECT 1 FROM pg_database WHERE datname='$PROD_DB'" | grep -q 1 \
  || die "$PROD_DB non esiste qui: la prova gira dove sta la produzione (la VM)."

log "1. copia fresca di $PROD_DB in $DB"
DUMP_DIR="$HOME/.cache/heuresys-rehearsal"; mkdir -p "$DUMP_DIR"; chmod 700 "$DUMP_DIR"
DUMP_TMP="$(umask 077; mktemp "$DUMP_DIR/giro2.XXXXXX.dump")"
t0=$(date +%s)
sudo -u postgres pg_dump -p "$PGPORT_LOCAL" -Fc "$PROD_DB" > "$DUMP_TMP" || die "pg_dump di $PROD_DB fallito"
sudo -u postgres createdb -p "$PGPORT_LOCAL" -O "$ROLE" "$DB"
sudo -u postgres pg_restore -p "$PGPORT_LOCAL" --exit-on-error -d "$DB" < "$DUMP_TMP" \
  || die "pg_restore in $DB fallito: la copia non è fedele, la prova non si fa"
rm -f "$DUMP_TMP"; DUMP_TMP=""
sudo -u postgres psql -p "$PGPORT_LOCAL" -qc "
  DO \$\$ DECLARE g record; BEGIN
    FOR g IN SELECT a.grantee, a.privilege_type FROM pg_database d,
             LATERAL aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a WHERE d.datname = '$PROD_DB'
    LOOP
      IF g.grantee = 0 THEN EXECUTE format('GRANT %s ON DATABASE %I TO PUBLIC', g.privilege_type, '$DB');
      ELSE EXECUTE format('GRANT %s ON DATABASE %I TO %I', g.privilege_type, '$DB', (SELECT rolname FROM pg_roles WHERE oid = g.grantee));
      END IF;
    END LOOP; END \$\$;"
say "copia pronta in $(( $(date +%s) - t0 ))s"

log "2. catena delle migrazioni dell'albero di lavoro sulla copia (porta la 000096 di #821)"
ENV_DIR="$HOME/.cache/heuresys-rehearsal"
ENV_TMP="$(umask 077; mktemp "$ENV_DIR/giro2-env.XXXXXX")"
{
  printf 'POSTGRES_HOST=%s\n' "127.0.0.1"
  printf 'POSTGRES_PORT=%s\n' "$PGPORT_LOCAL"
  printf 'POSTGRES_DB=%s\n'   "$DB"
  printf 'POSTGRES_USER=%s\n' "$ROLE"
  printf 'POSTGRES_PASSWORD=%s\n' "$POSTGRES_PASSWORD"
} > "$ENV_TMP"
bash "${GIRO2_MIGRATE_SH:-$ROOT/db/scripts/migrate.sh}" "$ENV_TMP" > "$REG/catena.out" 2>&1 || { tail -15 "$REG/catena.out" >&2; die "la catena non passa sulla copia (vedi $REG/catena.out)"; }
reg="$(PSQL -At -c "SELECT sha256 FROM sys.sys_schema_migrations WHERE file_name = '000096_derive_position_skill_requirements.sql'")"
[ "$reg" = "$SHA_ATTESA" ] || die "dopo la catena la copia non registra la 000096 emendata (${reg:0:12})"
say "catena applicata, 000096 emendata registrata"

if [ "$SOLO_STORIA" = 1 ]; then
  ROSSO=0
  # Il bersaglio è la copia (ENV_TMP) e i rapporti vanno nel registro della corsa, mai fra quelli della produzione.
  storia() {
    if ENV_FILE="$ENV_TMP" STORIA36_REPORT_DURABLE_DIR="$REG/storia36-$1" bash "$ROOT/db/scripts/storia36.sh" "${@:2}" > "$REG/$1.out" 2>&1; then
      # Il rapporto ripete le righe nel log grezzo: si contano solo quelle prima di <details>.
      say "$1: verde ($(sed '/<details>/,$d' "$REG/storia36-$1"/custodia-*.md | grep -c '\[OK\] ' || true) controlli e autotest [OK])"
    else
      ROSSO=1; say "ROSSO: $1 (vedi $REG/$1.out)"; tail -10 "$REG/$1.out" >&2
      grep -h -E '\[ROSSO\]|ERROR' "$REG/storia36-$1"/custodia-*.md 2>/dev/null | sort -u | head -20 >&2 || true
    fi
  }
  log "3. custodia della storia RTL sulla copia, con i dati di oggi"
  storia custodia custodia
  log "4. avanzamento notturno sulla copia, due volte"
  storia avanzamento1 avanzamento --forza
  storia avanzamento2 avanzamento --forza
  if [ "$ROSSO" = 0 ]; then log "ESITO: VERDE — catena, custodia e avanzamento (due corse) sulla copia fresca della produzione"; exit 0; fi
  log "ESITO: ROSSO — vedi $REG"
  exit 1
fi

# Una copia della produzione di dopo il 13/12/2026 ha già le onde, con il loro giornale: il «prima» delle impronte
# sarebbe lo stato con le onde e il ritorno finale lo smonterebbe senza poterlo confrontare con niente (prova del
# governatore del 14/12/2026). Qui si tolgono prima con i ritorni committati, dall'ultima onda: è anche la prova
# che i ritorni girano sui dati veri di oggi, con le loro guardie. Se una guardia si ferma, la prova si ferma.
G0="$(giornale)"
case "$G0" in
  0\|*) ;;
  *)
    log "2b. la copia ha già le onde (giornale $G0): si tolgono con i ritorni, così il «prima» è lo stato senza onde"
    for r in 3d 2f 2e 2d 2c 2b 2a; do
      n="$(PSQL -At -c "SELECT count(*) FROM staging.rtl_giro2_undo WHERE onda IN ('$r', '${r}0')")"
      [ "$n" = 0 ] && continue
      PSQL -f - < "$QUI/${r}_ritorno.sql" > "$REG/ritorno-ereditato-$r.out" 2>&1 \
        || { tail -5 "$REG/ritorno-ereditato-$r.out" >&2; die "il ritorno ereditato di $r si è fermato (vedi $REG/ritorno-ereditato-$r.out)"; }
      say "ritorno ereditato $r: tolte $n righe del giornale"
    done
    G0="$(giornale)"
    case "$G0" in 0\|*) ;; *) die "dopo i ritorni ereditati il giornale non è vuoto: $G0" ;; esac
    recenti="$(PSQL -At -c "SELECT count(*) FROM sys.sys_user_pay_slips WHERE user_pay_slip_period > '2026-11'")"
    if [ "$recenti" != 0 ] && [[ ",$ONDE," == *",2a0,"* ]]; then
      log "ESITO: VERDE SUI RITORNI — tutti i ritorni girano sui dati di oggi e il giornale è vuoto; le onde NON sono state rifatte: ci sono $recenti buste dopo novembre 2026, su cui la 2a0 si rifiuta di scrivere"
      exit 0
    fi
    ;;
esac

impronte > "$REG/impronte-prima.txt"
say "impronte di $(grep -c . "$REG/impronte-prima.txt") tabelle prese prima delle onde"

ROSSO=0
log "3. onde ${ONDE}: guardie prima, corsa, guardie dopo"
for o in "${ELENCO[@]}"; do
  v="$(verifica_onda "$o")"
  [ -f "$REG/${v%.sql}-prima.txt" ] || guardie "$v" "$REG/${v%.sql}-prima.txt" "" prima
  corri_onda "$o" corsa1 || { ROSSO=1; break; }
done
if [ "$ROSSO" = 0 ]; then
  for v in $(for o in "${ELENCO[@]}"; do verifica_onda "$o"; done | sort -u); do
    guardie "$v" "$REG/${v%.sql}-dopo1.txt" "$REG/${v%.sql}-prima.txt" && say "$v: tutte a 0" || ROSSO=1
  done
fi
G1="$(giornale)"; say "giornale dopo la prima corsa: $G1"
impronte > "$REG/impronte-corsa1.txt"

if [ "$ROSSO" = 0 ]; then
  log "4. seconda corsa (idempotenza)"
  for o in "${ELENCO[@]}"; do corri_onda "$o" corsa2 || { ROSSO=1; break; }; done
  G2="$(giornale)"; say "giornale dopo la seconda corsa: $G2"
  [ "$G1" = "$G2" ] || { say "ROSSO: la seconda corsa ha cambiato il giornale"; ROSSO=1; }
  # Anche i dati, non solo il giornale: un'onda che al secondo giro riscrive senza giornale si vede qui (rilievo 6).
  impronte > "$REG/impronte-corsa2.txt"
  if cmp -s "$REG/impronte-corsa1.txt" "$REG/impronte-corsa2.txt"; then say "impronte: la seconda corsa non ha cambiato nessuna tabella"
  else say "ROSSO: la seconda corsa ha cambiato dei dati"; diff "$REG/impronte-corsa1.txt" "$REG/impronte-corsa2.txt" >&2 || true; ROSSO=1; fi
  for v in $(for o in "${ELENCO[@]}"; do verifica_onda "$o"; done | sort -u); do
    guardie "$v" "$REG/${v%.sql}-dopo2.txt" "$REG/${v%.sql}-prima.txt" || ROSSO=1
  done
fi

if [ "$ROSSO" = 0 ]; then
  log "5. custodia della storia RTL a 36 mesi sulla copia"
  # Il rapporto della copia va nel registro della corsa: senza questa riga sovrascrive quello della produzione.
  if ENV_FILE="$ENV_TMP" STORIA36_REPORT_DURABLE_DIR="$REG/storia36" bash "$ROOT/db/scripts/storia36.sh" custodia > "$REG/custodia.out" 2>&1; then
    say "custodia verde"
  else
    say "ROSSO: custodia (vedi $REG/custodia.out)"; tail -10 "$REG/custodia.out" >&2; ROSSO=1
  fi
fi
rm -f "$ENV_TMP"; ENV_TMP=""

log "6. ritorno, onda per onda dall'ultima"
# Le guardie di un'onda si leggono subito dopo il suo ritorno, quando le onde successive sono già
# tornate indietro e quelle precedenti sono ancora applicate: è lo stato in cui si era letto il «prima».
# (Leggerle tutte alla fine confronta il prima di 2e, letto dopo 2a-2d, con la copia senza 2a-2d.)
for r in 3d 2f 2e 2d 2c 2b 2a; do
  case ",$ONDE," in *",$r,"*|*",${r}0,"*) ;; *) continue ;; esac
  PSQL -f - < "$QUI/${r}_ritorno.sql" > "$REG/ritorno-$r.out" 2>&1 || { say "ROSSO: ${r}_ritorno.sql (vedi $REG/ritorno-$r.out)"; ROSSO=1; continue; }
  v="$(verifica_onda "$r")"
  PSQL -At -f - < "$QUI/$v" > "$REG/${v%.sql}-ritorno.txt" 2>&1 || true
  if cmp -s "$REG/${v%.sql}-prima.txt" "$REG/${v%.sql}-ritorno.txt"; then say "ritorno $r: $v uguale al prima"
  else say "ROSSO: ritorno $r, $v diversa dal prima"; diff "$REG/${v%.sql}-prima.txt" "$REG/${v%.sql}-ritorno.txt" >&2 || true; ROSSO=1; fi
done
G3="$(giornale)"; say "giornale dopo il ritorno: $G3"
case "$G3" in 0\|*) ;; *) say "ROSSO: dopo il ritorno il giornale non è vuoto"; ROSSO=1 ;; esac
impronte > "$REG/impronte-ritorno.txt"
if cmp -s "$REG/impronte-prima.txt" "$REG/impronte-ritorno.txt"; then
  say "impronte: le $(grep -c . "$REG/impronte-ritorno.txt") tabelle dei ritorni sono identiche a prima delle onde"
else
  say "ROSSO: dopo il ritorno alcune tabelle non sono identiche a prima delle onde"
  diff "$REG/impronte-prima.txt" "$REG/impronte-ritorno.txt" >&2 || true; ROSSO=1
fi

if [ "$ROSSO" = 0 ]; then
  log "ESITO: VERDE — onde ${ONDE} sulla copia fresca della produzione: guardie a 0, seconda corsa identica, custodia verde, ritorno esatto"
  exit 0
fi
log "ESITO: ROSSO — vedi $REG"
exit 1
