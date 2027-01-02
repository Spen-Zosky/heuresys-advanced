#!/usr/bin/env bash
# ============================================================================
# scripts/anteprima.sh — l'ANTEPRIMA dal vivo di heuresys-advanced sulla VM (ADR-0068).
#
# PERCHE' (Enzo, 2026-12-01). Ogni correzione si vuole vedere SUBITO, sui dati veri, senza aprire una
# PR e far girare la CI a ogni modifica. La CI e la coda dei rilasci restano, ma alla fine: quando Enzo
# approva un blocco di cose gia' viste. L'anteprima e' una seconda istanza dell'applicazione, accanto
# alla produzione e separata da lei in ogni punto che scrive:
#
#   codice    una copia propria (rilascio-copia.sh prepara) del ramo pubblicato, in ~/rilasci/advanced-anteprima,
#             servita dal collegamento ~/heuresys-servizio/advanced-anteprima
#   database  heuresys_advanced_anteprima, ripristinato dall'ultimo backup verificato della produzione e
#             segnato COPIA; le migrazioni del ramo si applicano SOLO li', dopo un'istantanea
#   segreti   .env e chiavi JWT proprie (un gettone dell'anteprima non vale in produzione), niente posta,
#             niente SMS, niente Voyage, niente gateway degli agenti della produzione: l'anteprima ha il
#             suo (porta 8791, dal 2026-12-07), che parla solo con l'API e il database dell'anteprima
#   servizi   heuresys-anteprima-{api,web,gateway,registro}, porte 8023/3023/8791/3024; web e registro solo sull'indirizzo
#             Tailscale, l'API su 0.0.0.0 come in produzione (UFW la chiude al pubblico);
#             nessun timer: i lavori pianificati girano solo in produzione
#   CI        nessuna: un ramo spinto senza PR non fa partire nessun workflow (on: push su main e pull_request)
#
# Sottocomandi:
#   installa --da <rif>              (una volta, e a ogni aggiornamento dello strumento) copia questo script,
#                                    registro.py e i modelli delle unita' da <rif> in $BASE/bin, prepara .env e
#                                    chiavi dell'anteprima se mancano, rende e installa le tre unita'
#   db-rinfresca                     ricrea il database dell'anteprima dall'ultimo backup verificato
#   pubblica <ramo|sha> --chi <thread> [--voce A-001[,A-002]] [--sostituisci]
#                                    porta il ramo in anteprima: copia, dipendenze, migrazioni (con istantanea
#                                    prima), build (salta next build se il web non e' cambiato), riavvio, prova
#   torna [--db]                     rimette in servizio la copia di prima; con --db ripristina anche il
#                                    database dall'istantanea presa prima delle ultime migrazioni
#   stato                            che cosa gira, da chi, su quale database; aggiorna le voci applicate
#   registro <comando> ...           il registro delle modifiche (scripts/anteprima/registro.py)
#   spegni                           ferma le quattro unita' (il database e le copie restano)
#
# Codici: 0 bene · 1 fermato (niente cambiato in servizio, salvo dove detto) · 2 uso sbagliato.
# Non tocca mai: heuresys_advanced, ~/heuresys-servizio/advanced-produzione, refs/heads/prod, le unita'
# heuresys-advanced-*, i runner, la coda dei rilasci.
# ============================================================================
set -uo pipefail

SORGENTE="${ANTEPRIMA_SORGENTE:-$HOME/heuresys-advanced}"
BASE="${ANTEPRIMA_BASE:-$HOME/heuresys-servizio/anteprima}"
LINK="${ANTEPRIMA_LINK:-$HOME/heuresys-servizio/advanced-anteprima}"
RILASCI="${ANTEPRIMA_RILASCI:-$HOME/rilasci/advanced-anteprima}"
PROD_LINK="$HOME/heuresys-servizio/advanced-produzione"
DB="heuresys_advanced_anteprima"          # fisso: le guardie di cancellazione lo confrontano alla lettera
PROD_DB="heuresys_advanced"
DUMP_DIR="${ANTEPRIMA_DUMP_DIR:-$SORGENTE/pg_dump_snapshots/scheduled}"
API_PORT=8023; WEB_PORT=3023; REG_PORT=3024; GATEWAY_PORT=8791
NODE_MAJOR=22
TIENI=2                                   # copie conservate: quella in servizio e quella prima (per torna)
UNITA=(heuresys-anteprima-api heuresys-anteprima-web heuresys-anteprima-gateway heuresys-anteprima-registro)
SERVONO=(heuresys-anteprima-api heuresys-anteprima-web heuresys-anteprima-gateway)   # girano solo con una copia in servizio
QUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "$BASE/bin")"

say()  { printf '[anteprima] %s\n' "$*"; }
err()  { printf '[anteprima] %s\n' "$*" >&2; }
ferma(){ err "FERMO: $*"; exit 1; }
uso()  { sed -n '/^# Sottocomandi:/,/^# Codici/p' "$0" >&2; exit 2; }
pg()   { sudo -n -u postgres psql -X -v ON_ERROR_STOP=1 -tA "$@"; }

host_pub() {
  local h="${ANTEPRIMA_HOST:-}"
  [ -n "$h" ] || h="$(tailscale ip -4 2>/dev/null | head -1)"
  [ -n "$h" ] || ferma "indirizzo Tailscale non trovato (ANTEPRIMA_HOST per forzarlo)"
  printf '%s' "$h"
}
indirizzo() { printf 'http://%s:%s' "$(host_pub)" "$WEB_PORT"; }

registro() { python3 "$QUI/anteprima/registro.py" --base "$BASE" "$@"; }

usa_node() {
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  set +u; . "$NVM_DIR/nvm.sh" >/dev/null 2>&1; nvm use "$NODE_MAJOR" >/dev/null 2>&1; set -u
  NODE_BIN="$(dirname "$(command -v node)")"
  [ -x "$NODE_BIN/node" ] || ferma "Node $NODE_MAJOR non risolto con nvm"
  export PATH="$NODE_BIN:$PATH"
}

blocca() {
  mkdir -p "$BASE"
  exec 9>"$BASE/.blocco"
  flock -n 9 || ferma "un'altra operazione sull'anteprima e' in corso ($(cat "$BASE/.blocco.chi" 2>/dev/null))"
  printf '%s %s pid %s\n' "$1" "$(date -u +%FT%TZ)" "$$" > "$BASE/.blocco.chi"
}

# ── LA GUARDIA DEL DATABASE ────────────────────────────────────────────────────────────────
# Tutto cio' che scrive su un database passa di qui. Il nome e' quello fisso, il commento dice COPIA
# anteprima, e il .env che le migrazioni leggeranno punta proprio li'. Una sola condizione falsa e
# non si scrive niente.
guardia_db() {
  local env_file="${1:-}" com nome
  [ "$DB" = heuresys_advanced_anteprima ] && [ "$DB" != "$PROD_DB" ] || ferma "nome del database alterato: $DB"
  com="$(pg -d postgres -c "SELECT coalesce(shobj_description(oid,'pg_database'),'') FROM pg_database WHERE datname='$DB'")" \
    || ferma "non riesco a leggere il database $DB"
  case "$com" in "COPIA anteprima"*) ;; *) ferma "$DB non porta il segno «COPIA anteprima» (commento: «${com:0:60}»)";; esac
  if [ -n "$env_file" ]; then
    nome="$(sed -n 's/^POSTGRES_DB=//p' "$env_file" | tail -1 | tr -d '"'"'"' ')"
    [ "$nome" = "$DB" ] || ferma "$env_file punta a «$nome», non a $DB"
  fi
}

# risolvi <rif>: uno sha. Un ramo si prende fresco da origin; uno sha (o FETCH_HEAD) si risolve
# PRIMA di qualunque fetch, perche' un fetch fallito svuota FETCH_HEAD (misurato il 2026-12-01).
risolvi() {
  local r="$1" s
  case "$r" in
    FETCH_HEAD|[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]*)
      s="$(git -C "$SORGENTE" rev-parse -q --verify "$r^{commit}")" && { printf '%s' "$s"; return 0; } ;;
  esac
  if git -C "$SORGENTE" fetch -q origin "refs/heads/$r:refs/remotes/origin/$r" 2>/dev/null; then
    git -C "$SORGENTE" rev-parse -q --verify "refs/remotes/origin/$r^{commit}"; return $?
  fi
  git -C "$SORGENTE" rev-parse -q --verify "$r^{commit}"
}

# ── installa ───────────────────────────────────────────────────────────────────────────────
imposta() {  # imposta <file> <CHIAVE> <valore>: sostituisce o aggiunge
  local f="$1" k="$2" v="$3"
  if grep -q "^$k=" "$f"; then sed -i "s#^$k=.*#$k=$v#" "$f"; else printf '%s=%s\n' "$k" "$v" >> "$f"; fi
}
togli() { sed -i "/^$2=/d" "$1"; }

prepara_env() {
  local h="$1" e="$BASE/.env"
  if [ -f "$e" ] && [ "${RIFAI_ENV:-0}" != 1 ]; then
    # correzioni idempotenti che non toccano i segreti (le sessioni aperte restano valide)
    imposta "$e" WEBAUTHN_RP_NAME "\"Heuresys anteprima\""
    say ".env dell'anteprima gia' presente, riallineato (RIFAI_ENV=1 per rifarlo)"; return 0
  fi
  [ -f "$SORGENTE/.env" ] || ferma "manca $SORGENTE/.env da cui partire"
  install -m 600 "$SORGENTE/.env" "$e"
  imposta "$e" POSTGRES_DB "$DB"
  imposta "$e" PORT "$API_PORT"
  imposta "$e" HOST 0.0.0.0
  imposta "$e" ADMIN_ORIGIN "http://$h:$WEB_PORT"
  imposta "$e" COOKIE_SECURE false
  imposta "$e" TRUST_PROXY false
  imposta "$e" WEBAUTHN_ORIGINS "http://$h:$WEB_PORT"
  imposta "$e" WEBAUTHN_RP_ID "$h"
  imposta "$e" WEBAUTHN_RP_NAME "\"Heuresys anteprima\""  # tra virgolette: migrate-if-pending.sh carica il .env con la shell
  imposta "$e" MEDIA_STORAGE_DIR "$BASE/dati/media"
  imposta "$e" PROM_METRICS_ENABLED false
  imposta "$e" AGENT_GATEWAY_PORT "$GATEWAY_PORT"
  imposta "$e" COOKIE_SECRET "$(openssl rand -hex 32)"
  # niente che esca dalla macchina o costi: posta, SMS, embedding a pagamento, avanzamento della storia
  for k in SMTP_HOST SMTP_PORT SMTP_SECURE SMTP_USER SMTP_PASSWORD MAIL_FROM SMS_PROVIDER SMS_FROM \
           VOYAGE_API_KEY STORIA36_AVANZAMENTO BACKUP_OFFHOST_SSH JWT_PRIVATE_KEY JWT_PUBLIC_KEY; do togli "$e" "$k"; done
  say ".env dell'anteprima scritto in $e (database $DB, porta $API_PORT, origine http://$h:$WEB_PORT)"
}

prepara_segreti() {
  local s="$BASE/.secrets"
  mkdir -p "$s" && chmod 700 "$s"
  # gli altri segreti della produzione servono (lettura delle chiavi cifrate); le chiavi JWT no
  if [ -d "$SORGENTE/.secrets" ]; then
    find "$SORGENTE/.secrets" -maxdepth 1 -type f ! -name 'jwt_*' -exec cp -n {} "$s/" \;
  fi
  if [ ! -f "$s/jwt_private.pem" ]; then
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$s/jwt_private.pem" 2>/dev/null \
      && openssl rsa -in "$s/jwt_private.pem" -pubout -out "$s/jwt_public.pem" 2>/dev/null \
      || ferma "generazione delle chiavi JWT non riuscita"
    say "chiavi JWT proprie dell'anteprima generate: un gettone dell'anteprima non vale in produzione"
  fi
  chmod 600 "$s"/*
}

installa() {
  local rif="" h t tmp d
  while [ $# -gt 0 ]; do case "$1" in --da) rif="${2:?}"; shift 2;; *) uso;; esac; done
  [ -n "$rif" ] || uso
  blocca installa
  h="$(host_pub)"
  rif="$(risolvi "$rif")" || ferma "riferimento sconosciuto"
  mkdir -p "$BASE/bin" "$BASE/dati/media" "$BASE/istantanee" "$BASE/pg_dump_snapshots" "$BASE/pubblico" "$RILASCI"
  tmp="$(mktemp -d)"
  git -C "$SORGENTE" archive "$rif" scripts/anteprima.sh scripts/anteprima deploy/anteprima | tar -x -C "$tmp" \
    || ferma "lo strumento non c'e' in $rif"
  install -m 755 "$tmp/scripts/anteprima.sh" "$BASE/bin/anteprima.sh"
  mkdir -p "$BASE/bin/anteprima" "$BASE/bin/modelli"
  install -m 755 "$tmp/scripts/anteprima/registro.py" "$BASE/bin/anteprima/registro.py"
  cp "$tmp"/deploy/anteprima/*.service "$BASE/bin/modelli/"
  printf '%s\n' "$rif" > "$BASE/bin/VERSIONE"
  prepara_env "$h"
  prepara_segreti
  [ -f "$BASE/pubblico/index.html" ] || python3 "$BASE/bin/anteprima/registro.py" --base "$BASE" rigenera
  usa_node
  # chi parla con l'assistente in anteprima: le stesse persone e gli stessi tenant della produzione,
  # letti dalla sua unita' (drop-in compresi). Vuoto = nessuno (fail-closed, src/limiti.ts).
  local amb pers ten
  amb="$(systemctl show -p Environment --value heuresys-agent-gateway 2>/dev/null | tr ' ' '\n')"
  pers="$(printf '%s\n' "$amb" | sed -n 's/^AGENT_GATEWAY_ALLOWED_USER_IDS=//p' | tail -1)"
  ten="$(printf '%s\n' "$amb" | sed -n 's/^AGENT_GATEWAY_ALLOWED_TENANT_IDS=//p' | tail -1)"
  [ -n "$pers$ten" ] || err "nessuna persona ammessa all'assistente letta dalla produzione: in anteprima l'assistente rifiutera' tutti"
  for t in "$BASE"/bin/modelli/*.service; do
    d="$tmp/$(basename "$t")"
    sed -e "s#@@UTENTE@@#$(id -un)#g" -e "s#@@GRUPPO@@#$(id -gn)#g" -e "s#@@LINK@@#$LINK#g" \
        -e "s#@@BASE@@#$BASE#g" -e "s#@@NODE_BIN@@#$NODE_BIN#g" -e "s#@@HOST@@#$h#g" \
        -e "s#@@API_PORT@@#$API_PORT#g" -e "s#@@WEB_PORT@@#$WEB_PORT#g" -e "s#@@REG_PORT@@#$REG_PORT#g" \
        -e "s#@@GATEWAY_PORT@@#$GATEWAY_PORT#g" -e "s#@@AMMESSI_PERSONE@@#$pers#g" -e "s#@@AMMESSI_TENANT@@#$ten#g" "$t" > "$d"
    grep -qE '@@[A-Z_]+@@' "$d" && ferma "segnaposto non reso in $(basename "$t")"
    sudo -n install -m 644 "$d" "/etc/systemd/system/$(basename "$t")" || ferma "installazione di $(basename "$t") non riuscita (sudo)"
  done
  rm -rf "$tmp"
  sudo -n systemctl daemon-reload
  sudo -n systemctl enable --now heuresys-anteprima-registro >/dev/null 2>&1 || err "registro non avviato"
  # api, web e gateway si abilitano solo quando esiste una copia da servire; il gateway si (ri)avvia
  # subito, perche' un'installazione nuova del suo modello non aspetti la prossima pubblicazione
  if [ -L "$LINK" ]; then
    sudo -n systemctl enable "${SERVONO[@]}" >/dev/null 2>&1
    sudo -n systemctl restart heuresys-anteprima-gateway || err "gateway dell'anteprima non avviato"
  fi
  say "strumento ${rif:0:8} installato in $BASE/bin; registro su http://$h:$REG_PORT/"
  say "d'ora in poi: bash $BASE/bin/anteprima.sh <comando>"
}

# ── db-rinfresca ───────────────────────────────────────────────────────────────────────────
ultimo_dump() { ls -1t "$DUMP_DIR"/*.dump 2>/dev/null | head -1; }

db_rinfresca() {
  local dump esiste com proprietario vuoto=0
  blocca db-rinfresca
  [ -x "$HOME/.claude/tools/backup-verificato.sh" ] && { bash "$HOME/.claude/tools/backup-verificato.sh" "$PROD_DB" >/dev/null \
    || ferma "backup di $PROD_DB non verificato (meno di 24 ore): non ricreo la copia da un backup incerto"; }
  dump="$(ultimo_dump)"; [ -n "$dump" ] || ferma "nessun dump in $DUMP_DIR"
  sudo -n -u postgres test -r "$dump" 2>/dev/null || [ -r "$dump" ] || ferma "dump illeggibile: $dump"
  proprietario="$(pg -d postgres -c "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='$PROD_DB'")"
  esiste="$(pg -d postgres -c "SELECT count(*) FROM pg_database WHERE datname='$DB'")"
  if [ "$esiste" = 1 ]; then
    com="$(pg -d postgres -c "SELECT coalesce(shobj_description(oid,'pg_database'),'') FROM pg_database WHERE datname='$DB'")"
    if [ -z "$com" ] && [ "$(pg -d "$DB" -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'")" = 0 ]; then
      # un database con quel nome, vuoto e senza segno: lo ha lasciato un tentativo interrotto prima del
      # commento. Non si toglie (niente DROP su un database non segnato): si adotta e ci si ripristina dentro.
      say "adotto $DB, vuoto e senza segno (tentativo interrotto)"; vuoto=1
    else
      guardia_db
      sudo -n systemctl stop heuresys-anteprima-api 2>/dev/null || true
      say "tolgo la copia precedente $DB (segnata COPIA anteprima)"
      pg -d postgres -c "DROP DATABASE \"$DB\" WITH (FORCE)" >/dev/null || ferma "non riesco a togliere $DB"
    fi
  fi
  [ "$vuoto" = 1 ] || pg -d postgres -c "CREATE DATABASE \"$DB\" OWNER \"$proprietario\"" >/dev/null || ferma "CREATE DATABASE non riuscito"
  # il segno si mette SUBITO, prima del ripristino: un ripristino interrotto lascia una copia riconoscibile
  segna "COPIA anteprima di $PROD_DB dal dump $(basename "$dump"), creata il $(date -u +%FT%TZ): non e' la produzione"
  connessioni_come_produzione
  say "ripristino $(basename "$dump") ($(du -h "$dump" | cut -f1)) in $DB ..."
  local t0=$SECONDS
  sudo -n -u postgres pg_restore -d "$DB" --exit-on-error < "$dump" || ferma "pg_restore non riuscito: $DB e' INCOMPLETO (rilancia db-rinfresca)"
  say "ripristino concluso in $((SECONDS - t0)) s; dimensione $(pg -d postgres -c "SELECT pg_size_pretty(pg_database_size('$DB'))")"
  rm -f "$BASE"/istantanee/*.dump
  guardia_db "$BASE/.env"
  [ -L "$LINK" ] && sudo -n systemctl restart heuresys-anteprima-api
  mkdir -p "$BASE/registro"
  printf '%s\t%s\n' "$(date -u +%FT%TZ)" "$(basename "$dump")" >> "$BASE/registro/db-rinfreschi.tsv"
}

# segna <testo>: il commento COPIA sul database dell'anteprima (apostrofi raddoppiati per SQL)
segna() {
  local t="$1"; t="${t//\'/\'\'}"
  pg -d postgres -c "COMMENT ON DATABASE \"$DB\" IS '$t'" >/dev/null || ferma "non riesco a segnare $DB come copia"
}

connessioni_come_produzione() {
  pg -d postgres -c "REVOKE CONNECT ON DATABASE \"$DB\" FROM PUBLIC" >/dev/null
  pg -d postgres -c "DO \$\$DECLARE r record; BEGIN FOR r IN SELECT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END g FROM pg_database d, aclexplode(d.datacl) a WHERE d.datname='$PROD_DB' AND a.privilege_type='CONNECT' LOOP EXECUTE format('GRANT CONNECT ON DATABASE %I TO %s', '$DB', r.g); END LOOP; END\$\$" >/dev/null \
    || ferma "permessi di connessione non copiati dalla produzione"
}

# ── pubblica ───────────────────────────────────────────────────────────────────────────────
ledger_pending() {  # quante migrazioni della copia $1 non sono nel registro del database dell'anteprima
  local albero="$1" applied f n=0
  applied="$(pg -d "$DB" -c "SELECT file_name || ':' || sha256 FROM sys.sys_schema_migrations")" || return 2
  for f in "$albero"/db/migrations/*.sql; do
    grep -qxF "$(basename "$f"):$(sha256sum "$f" | cut -d' ' -f1)" <<<"$applied" || n=$((n + 1))
  done
  printf '%s' "$n"
}

ricollega() {  # i percorsi fuori da git che in anteprima devono essere dell'anteprima, non della produzione
  local albero="$1" p
  for p in .env .secrets .data pg_dump_snapshots; do
    if [ -d "$albero/$p" ] && [ ! -L "$albero/$p" ]; then ferma "$albero/$p e' una cartella vera: non la ricollego alla cieca"; fi
  done
  ln -sfn "$BASE/.env" "$albero/.env"
  ln -sfn "$BASE/.secrets" "$albero/.secrets"
  ln -sfn "$BASE/dati" "$albero/.data"
  ln -sfn "$BASE/pg_dump_snapshots" "$albero/pg_dump_snapshots"
  # anche le .data annidate (apps/api/.data con i media, apps/agent-gateway/.data, ...): ognuna ha la sua
  # cartella nell'anteprima, mai quella della produzione
  local l rel
  while IFS= read -r l; do
    rel="${l#"$albero"/}"; [ "$rel" = .data ] && continue
    mkdir -p "$BASE/dati-annidate/$rel" && ln -sfn "$BASE/dati-annidate/$rel" "$l"
  done < <(find "$albero" -name node_modules -prune -o -type l -name .data -print)
  # i file fuori da git che non servono a far girare l'applicazione e che appartengono alla produzione o
  # alle sessioni non si collegano affatto: copie di .env, blocchi e stati del deploy, giornali di sessione,
  # artefatti di prova, credenziali dei test (misurato sulla prima pubblicazione del 2026-12-01: 220 link)
  local tolti=0 rel
  # Elenco di ammessi, non di esclusi: restano collegati solo i dati in sola lettura che l'applicazione
  # legge (db/, apps/, docs/, graphify-out/), e anche li' mai copie di .env, credenziali di prova o
  # stati di sessione. Tutto il resto (.zp, .programmi, qa_artifacts, audit, .handoff, .codex*, .agents,
  # archivi, ...) si scollega: misurato il 2026-12-01, un elenco di esclusi ne lasciava 135 su 160.
  while IFS= read -r l; do
    rel="${l#"$albero"/}"
    case "$rel" in
      */.env*|*/.auth|*/.auth/*|*/.e2e-*|*/.commit_msg*|*/.scratch_*) ;;
      db/*|apps/*|docs/*|graphify-out|graphify-out/*) continue ;;
    esac
    unlink "$l" && tolti=$((tolti + 1))
  done < <(find "$albero" -name node_modules -prune -o -type l -lname "$SORGENTE/*" -print)
  ln -sfn "$BASE/.env" "$albero/.env"
  say "collegamenti alla produzione tolti dalla copia: $tolti"
  # nessun collegamento che scrive puo' restare verso la produzione: si elencano quelli rimasti
  say "collegamenti alla sorgente rimasti (sola lettura attesa): $(find "$albero" -name node_modules -prune -o -type l -lname "$SORGENTE/*" -print | wc -l)"
}

prova_viva() {
  local h="$1" code
  curl -fs --retry 45 --retry-delay 1 --retry-connrefused --retry-all-errors -m 8 "http://localhost:$API_PORT/readyz" >/dev/null || return 1
  code="$(curl -s -o /dev/null -m 30 -w '%{http_code}' "http://$h:$WEB_PORT/login" || echo ERR)"
  [ "$code" = 200 ] || { err "il web risponde $code su /login"; return 1; }
  # il gateway dell'assistente: senza, la finestra dell'assistente risponde HTTP 500 (caso del 7/12).
  # Un avviso e non un fermo: l'anteprima resta utile per tutto il resto.
  curl -fs --retry 20 --retry-delay 1 --retry-connrefused --retry-all-errors -m 5 "http://127.0.0.1:$GATEWAY_PORT/healthz" >/dev/null \
    || err "ATTENZIONE: il gateway dell'assistente (porta $GATEWAY_PORT) non risponde: l'assistente in anteprima non funziona"
}

pubblica() {
  local rif="" chi="" voci="" sost=0 sha prev prev_sha albero h pend t0=$SECONDS web_cambiato=1
  while [ $# -gt 0 ]; do
    case "$1" in
      --chi) chi="${2:?}"; shift 2;; --voce) voci="${2:?}"; shift 2;; --sostituisci) sost=1; shift;;
      -*) uso;; *) [ -z "$rif" ] && rif="$1" || uso; shift;;
    esac
  done
  [ -n "$rif" ] && [ -n "$chi" ] || uso
  blocca "pubblica $rif ($chi)"
  [ -f "$BASE/.env" ] || ferma "anteprima non installata: prima bash scripts/anteprima.sh installa --da <rif>"
  h="$(host_pub)"
  sha="$(risolvi "$rif")" || ferma "$rif non si trova ne' su origin ne' in locale"
  # un'anteprima e' una sola: chi pubblica sopra il ramo di un altro thread lo dice
  if [ -f "$BASE/in-servizio" ]; then
    local chi_prima rif_prima
    chi_prima="$(sed -n 's/^chi=//p' "$BASE/in-servizio")"; rif_prima="$(sed -n 's/^rif=//p' "$BASE/in-servizio")"
    if [ "$chi_prima" != "$chi" ] && [ "$rif_prima" != "$rif" ] && [ "$sost" != 1 ]; then
      ferma "in anteprima c'e' $rif_prima di «$chi_prima»: per sostituirlo --sostituisci (e diglielo), oppure pubblica un ramo di blocco che contenga entrambi"
    fi
  fi
  prev="$(readlink -f "$LINK" 2>/dev/null || true)"
  prev_sha="$(cat "$prev/.rilascio/commit" 2>/dev/null || true)"
  say "pubblico $rif = ${sha:0:8} (prima: ${prev_sha:0:8})"
  albero="$(bash "$SORGENTE/scripts/rilascio-copia.sh" prepara "$SORGENTE" "$sha" "$RILASCI")" || ferma "copia non preparata"
  ricollega "$albero"
  printf 'rif=%s\nchi=%s\nvoci=%s\nhost=%s\n' "$rif" "$chi" "$voci" "$h" > "$albero/.rilascio/anteprima"
  usa_node
  cd "$albero" || ferma "cd $albero"
  say "dipendenze"; pnpm install --frozen-lockfile --prefer-offline >/dev/null || ferma "pnpm install non riuscito (in servizio resta ${prev_sha:0:8})"

  # migrazioni: solo sulla copia, e con un'istantanea prima per poter tornare indietro
  guardia_db "$albero/.env"
  pend="$(ledger_pending "$albero")" || ferma "non riesco a leggere il registro delle migrazioni di $DB"
  if [ "$pend" -gt 0 ]; then
    rm -f "$BASE"/istantanee/*.dump
    say "$pend migrazioni da applicare: istantanea di $DB prima"
    sudo -n -u postgres pg_dump -Fc -d "$DB" > "$BASE/istantanee/prima-di-${sha:0:8}.dump" || ferma "istantanea non riuscita: non migro"
    printf '%s\n' "$prev_sha" > "$BASE/istantanee/codice-di-allora"
    DB_MIGRATE=auto bash "$albero/db/scripts/migrate-if-pending.sh" "$albero/.env" \
      || ferma "migrazioni del ramo FALLITE su $DB (in servizio resta ${prev_sha:0:8}). Per tornare: anteprima.sh torna --db"
  else
    say "nessuna migrazione nuova"
  fi

  say "build"
  rm -rf "$albero/packages/shared/dist" "$albero/packages/shared/tsconfig.tsbuildinfo"
  nice -n 10 pnpm --filter @heuresys/shared build >/dev/null || ferma "build di shared non riuscita"
  nice -n 10 pnpm --filter @heuresys/api build >/dev/null || ferma "build dell'API non riuscita"
  if [ -n "$prev_sha" ] && [ -d "$prev/apps/web/.next/server" ] && [ "$(sed -n 's/^host=//p' "$prev/.rilascio/anteprima" 2>/dev/null)" = "$h" ] \
     && git -C "$SORGENTE" diff --quiet "$prev_sha" "$sha" -- apps/web packages package.json pnpm-lock.yaml; then
    web_cambiato=0
    cp -al "$prev/apps/web/.next" "$albero/apps/web/.next" && say "web invariato da ${prev_sha:0:8}: riuso la sua build (niente next build)"
  else
    if [ -d "$prev/apps/web/.next/cache" ]; then mkdir -p "$albero/apps/web/.next" && mv "$prev/apps/web/.next/cache" "$albero/apps/web/.next/cache"; fi
    NODE_ENV=production NEXT_PUBLIC_API_PROXY_BASE_URL="http://localhost:$API_PORT" \
    NEXT_PUBLIC_API_BASE_URL="http://$h:$API_PORT/v1" NEXT_PUBLIC_ENABLE_AGENT_DEV=1 \
    NEXT_PUBLIC_AGENT_GATEWAY_URL="/agent-gateway" AGENT_GATEWAY_PROXY_BASE_URL="http://127.0.0.1:$GATEWAY_PORT" \
      nice -n 10 pnpm --filter @heuresys/web build >/dev/null || ferma "next build non riuscita (in servizio resta ${prev_sha:0:8})"
  fi

  bash "$SORGENTE/scripts/rilascio-copia.sh" punta "$LINK" "$albero" >/dev/null || ferma "collegamento non spostato"
  sudo -n systemctl enable "${SERVONO[@]}" >/dev/null 2>&1
  sudo -n systemctl restart "${SERVONO[@]}" || ferma "riavvio non riuscito"
  if ! prova_viva "$h"; then
    err "la prova dal vivo e' FALLITA su ${sha:0:8}"
    if [ -n "$prev" ] && [ -f "$prev/.rilascio/commit" ]; then
      bash "$SORGENTE/scripts/rilascio-copia.sh" punta "$LINK" "$prev" >/dev/null && sudo -n systemctl restart "${SERVONO[@]}"
      err "torno a ${prev_sha:0:8}. Se le migrazioni del ramo hanno cambiato $DB: anteprima.sh torna --db"
    fi
    registro anteprima --rif "$rif" --sha "$sha" --chi "$chi" --esito "fallita, tornata a ${prev_sha:0:8}" --indirizzo "$(indirizzo)" >/dev/null
    exit 1
  fi
  printf 'rif=%s\nsha=%s\nchi=%s\nvoci=%s\nil=%s\n' "$rif" "$sha" "$chi" "$voci" "$(date -u +%FT%TZ)" > "$BASE/in-servizio"
  bash "$SORGENTE/scripts/rilascio-copia.sh" pulisci "$RILASCI" "$LINK" "$TIENI" >/dev/null
  [ -n "$voci" ] && registro in-test ${voci//,/ } --sha "$sha" --rif "$rif"
  registro anteprima --rif "$rif" --sha "$sha" --chi "$chi" --esito "in servizio, $pend migrazioni, web $([ $web_cambiato = 1 ] && echo ricostruito || echo riusato)" --indirizzo "$(indirizzo)" >/dev/null
  say "IN ANTEPRIMA: $rif ${sha:0:8} in $((SECONDS - t0)) s — $(indirizzo)  (registro: http://$h:$REG_PORT/)"
}

# ── torna ──────────────────────────────────────────────────────────────────────────────────
torna() {
  local con_db=0 att prev d ist
  [ "${1:-}" = --db ] && con_db=1
  blocca torna
  att="$(readlink -f "$LINK" 2>/dev/null || true)"
  prev=""
  for d in $(ls -1d "$RILASCI"/*/albero 2>/dev/null | sort -r); do
    [ "$(readlink -f "$d")" = "$att" ] && continue
    [ -f "$d/.rilascio/commit" ] && { prev="$d"; break; }
  done
  [ -n "$prev" ] || ferma "nessuna copia precedente da rimettere in servizio"
  if [ "$con_db" = 1 ]; then
    ist="$(ls -1t "$BASE"/istantanee/*.dump 2>/dev/null | head -1)"
    [ -n "$ist" ] || ferma "nessuna istantanea: usa db-rinfresca per ripartire dal backup della produzione"
    guardia_db
    sudo -n systemctl stop "${SERVONO[@]}"
    pg -d postgres -c "DROP DATABASE \"$DB\" WITH (FORCE)" >/dev/null || ferma "non riesco a togliere $DB"
    pg -d postgres -c "CREATE DATABASE \"$DB\" OWNER \"$(pg -d postgres -c "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='$PROD_DB'")\"" >/dev/null
    segna "COPIA anteprima ripristinata dall'istantanea $(basename "$ist") il $(date -u +%FT%TZ): non e' la produzione"
    connessioni_come_produzione
    sudo -n -u postgres pg_restore -d "$DB" --exit-on-error < "$ist" || ferma "ripristino dell'istantanea non riuscito: usa db-rinfresca"
    say "database riportato a prima delle migrazioni di ${ist##*prima-di-}"
  fi
  bash "$SORGENTE/scripts/rilascio-copia.sh" punta "$LINK" "$prev" || ferma "collegamento non spostato"
  sudo -n systemctl restart "${SERVONO[@]}"
  prova_viva "$(host_pub)" || err "la copia di prima non risponde: controlla con stato"
  printf 'rif=%s\nsha=%s\nchi=%s\nvoci=%s\nil=%s\n' "$(sed -n 's/^rif=//p' "$prev/.rilascio/anteprima" 2>/dev/null)" \
    "$(cat "$prev/.rilascio/commit")" "$(sed -n 's/^chi=//p' "$prev/.rilascio/anteprima" 2>/dev/null)" \
    "$(sed -n 's/^voci=//p' "$prev/.rilascio/anteprima" 2>/dev/null)" "$(date -u +%FT%TZ) (torna)" > "$BASE/in-servizio"
  registro anteprima --rif "$(sed -n 's/^rif=//p' "$prev/.rilascio/anteprima" 2>/dev/null)" --sha "$(cat "$prev/.rilascio/commit")" \
    --chi "torna" --esito "copia di prima rimessa in servizio$([ $con_db = 1 ] && echo ', database dall istantanea')" --indirizzo "$(indirizzo)" >/dev/null
  say "in anteprima di nuovo $(cut -c1-8 "$prev/.rilascio/commit")"
}

# ── stato ──────────────────────────────────────────────────────────────────────────────────
stato() {
  local u dep
  for u in "${UNITA[@]}"; do printf '  %-30s %s\n' "$u" "$(systemctl is-active "$u" 2>/dev/null)"; done
  [ -f "$BASE/in-servizio" ] && sed 's/^/  /' "$BASE/in-servizio"
  printf '  copia: %s\n' "$(readlink -f "$LINK" 2>/dev/null || echo nessuna)"
  printf '  database: %s\n' "$(pg -d postgres -c "SELECT datname||' '||pg_size_pretty(pg_database_size(datname))||' — '||left(coalesce(shobj_description(oid,'pg_database'),''),70) FROM pg_database WHERE datname='$DB'" 2>/dev/null || echo '?')"
  printf '  istantanea: %s\n' "$(ls -1 "$BASE"/istantanee/*.dump 2>/dev/null | head -1 || echo nessuna)"
  printf '  indirizzo: %s   registro: http://%s:%s/\n' "$(indirizzo)" "$(host_pub)" "$REG_PORT"
  dep="$(cat "$PROD_LINK/.rilascio/commit" 2>/dev/null || true)"
  [ -n "$dep" ] && registro verifica-applicati --repo "$SORGENTE" --deployato "$dep" | sed 's/^/  /'
  registro mostra | sed 's/^/  /'
}

cmd="${1:-}"; shift || true
case "$cmd" in
  installa)     installa "$@" ;;
  db-rinfresca) db_rinfresca ;;
  pubblica)     pubblica "$@" ;;
  torna)        torna "$@" ;;
  stato)        stato ;;
  registro)     registro "$@" ;;
  spegni)       sudo -n systemctl stop "${UNITA[@]}"; say "anteprima spenta (database e copie restano)" ;;
  *) uso ;;
esac
