#!/usr/bin/env bash
#
# scripts/verifica-deploy.sh — legge dalle MACCHINE se il deploy è avvenuto (S1054).
#
# PERCHÉ ESISTE. Dal #165 la chiusura non aspetta più la CI: **arma** il ramo `prod`
# e ritorna, e il deploy lo esegue da sé `heuresys-advanced-deploy-watch.timer` sui
# due host quando la CI diventa verde. La regola è che alla chiusura si annuncia
# «armato», mai «deployato» — perché «deployato» è un fatto che vive sulle macchine,
# non nella conversazione. Questo script è la LETTURA di quel fatto: non aspetta e
# non deploya, fotografa e dichiara.
#
# I cinque stati, vocabolario chiuso, così «chiuso» significa lo stesso in giorni diversi:
#   DEPLOYATO      LAST_GOOD_SHA == atteso su TUTTI gli host, servizi attivi, produzione 200
#   IN-VOLO        CI in corso, o verde da poco e il sorvegliante non ha ancora propagato
#   CI-ROSSA       la CI ha bocciato lo sha: il deploy NON avverrà, c'è da correggere
#   DISALLINEATO   un servizio è giù o la produzione non risponde ⟹ guasto vero
#   NON-VERIFICATO non è stato possibile misurare (rete, `gh` assente, host giù).
#                  NON è sinonimo di «a posto»: dice che non si sa, ed è il motivo
#                  per cui vale la pena avere uno script invece di un comando a memoria.
#
# Uso:  bash scripts/verifica-deploy.sh [sha]            # una fotografia (default: HEAD)
#       ATTESA_MAX=1800 bash scripts/verifica-deploy.sh  # ripassa finché è IN-VOLO
#
# Uscita: 0 = DEPLOYATO o IN-VOLO · 1 = CI-ROSSA o DISALLINEATO · 2 = NON-VERIFICATO
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 2
# Lo sha di riferimento e' l'ULTIMO ARMATO, non HEAD (S1054, seconda stesura).
#
# Perche' il cambio: con `HEAD` un commit di sola documentazione — non armato
# apposta, perche' non c'e' niente da mandare in produzione — faceva dire
# «0/2 host allineati», cioe' un allarme su una domanda che per quel commit non ha
# senso porre. La domanda giusta e': gli host sono sull'ultimo sha che abbiamo
# DECISO di mandare in produzione? Quella decisione ha un nome ed e' `refs/heads/prod`.
#
# Si legge dal remoto (`ls-remote`) e non da un `origin/prod` locale, che sarebbe
# vecchio quanto l'ultimo fetch: qui si vuole la verita' di adesso, non il ricordo.
# Uno sha passato a mano vince sempre — serve a interrogare il passato.
ARM_REF="${ARM_REF:-prod}"
SHA="${1:-}"
SHA_ORIGINE="argomento esplicito"
if [ -z "$SHA" ]; then
  SHA="$(git ls-remote origin "refs/heads/$ARM_REF" 2>/dev/null | awk '{print $1}')"
  SHA_ORIGINE="ultimo armato (origin/$ARM_REF)"
fi
if [ -z "$SHA" ]; then
  SHA="$(git rev-parse HEAD 2>/dev/null)"
  SHA_ORIGINE="HEAD — ATTENZIONE: refs/heads/$ARM_REF non leggibile, il confronto puo' essere improprio"
fi
# Uno sha corto passato a mano (`verifica-deploy.sh 767b8c3b`, come lo stampa rilascia.sh) si
# espande nello sha completo: la CI e gli host lo confrontano per intero, e un prefisso dava
# «0 corse» e «fermo su» su un rilascio gia' in produzione, cioe' un falso IN-VOLO (20/11/2026).
if [ -n "$SHA" ] && [ "${#SHA}" -lt 40 ]; then
  _pieno="$(git rev-parse --verify --quiet "${SHA}^{commit}" 2>/dev/null || true)"
  if [ -z "$_pieno" ]; then
    git fetch --quiet origin main "$ARM_REF" 2>/dev/null || true
    _pieno="$(git rev-parse --verify --quiet "${SHA}^{commit}" 2>/dev/null || true)"
  fi
  if [ -z "$_pieno" ]; then
    echo "verifica-deploy: lo sha «$SHA» non si risolve in un commit (serve lo sha completo o un fetch)" >&2
    exit 2
  fi
  SHA="$_pieno"
fi
SHORT="${SHA:0:8}"
ATTESA_MAX="${ATTESA_MAX:-0}"
PROD_URL="${PROD_URL:-https://www.heuresys.com}"
HOSTS="${HOSTS:-oracle-vm-default}"
# Il gemello e' FACOLTATIVO dal 2026-10-24: si lavora solo sulla VM, e dalla VM il gemello
# (oggi enzo-s550cm, raggiungibile solo via Tailscale) non accetta la chiave. Se risponde
# conta come gli altri host; se tace lo si dice, ma non rende la lettura NON-VERIFICATO.
HOSTS_FACOLTATIVI="${HOSTS_FACOLTATIVI:-linux-pc}"
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=8)

# Un host che risolve a un indirizzo di QUESTA macchina si legge in locale: misurato il
# 2026-10-24, la VM non entra in ssh su se stessa (Permission denied), e senza questo la
# verifica lanciata dalla VM dava sempre NON-VERIFICATO.
host_locale() {
  local nome ip l
  nome="$(ssh -G "$1" 2>/dev/null | awk '/^hostname /{print $2; exit}')"
  ip="$(getent hosts "${nome:-$1}" 2>/dev/null | awk '{print $1; exit}')"
  [ -n "$ip" ] || ip="${nome:-$1}"
  for l in $(hostname -I 2>/dev/null) $(tailscale ip 2>/dev/null); do
    [ "$l" = "$ip" ] && return 0
  done
  return 1
}
su_host() {
  if host_locale "$1"; then bash -c "$2"; else ssh "${SSH_OPTS[@]}" "$1" "$2"; fi
}
VERDETTO=""
# Dove la produzione gira da una copia rilasciata (la VM), il sorvegliante si rilancia da li':
# dalla cartella del repo leggerebbe il LAST_GOOD_SHA e deployerebbe dalla cartella sbagliata.
RIPROVA_COME="correggi e arma il commit nuovo, oppure, capita la causa, sull'host: bash ~/heuresys-servizio/advanced-produzione/scripts/deploy-watch.sh --riprova (dove la copia rilasciata non c'e', dalla cartella del repo: bash scripts/deploy-watch.sh --riprova)"

esito() { printf '  %-22s %s\n' "$1" "$2"; }

# Si contano TUTTE le corse dello sha, non le «ultime N»: un `--limit 5` mostrerebbe
# cinque verdi mentre la sesta è rossa (misurato: 10 corse per un solo sha).
ci_conta() {
  command -v gh >/dev/null || return 1
  # `--commit`: le ultime 30 corse di main coprono pochi commit (circa 10 workflow per commit),
  # e uno sha di tre commit fa ne usciva, con lo stesso falso «nessuna corsa».
  gh run list --branch main --commit "$SHA" --limit 100 --json status,conclusion,headSha \
    --jq "[.[] | select(.headSha==\"$SHA\")] | \"\(length) \([.[]|select(.conclusion==\"success\")]|length) \([.[]|select(.status!=\"completed\")]|length) \([.[]|select(.conclusion==\"failure\")]|length)\"" 2>/dev/null
}

# Il marcatore lo scrive `vm-deploy.sh` in `pg_dump_snapshots/` — accanto al dump
# di sicurezza che prende prima di migrare, non in una cartella `.deploy/`. Il path
# si CERCA invece di darlo per noto: indovinarlo produrrebbe «host giù?» su un host
# perfettamente sano, cioè un falso allarme che somiglia a un guasto (misurato
# scrivendo questo script: la prima stesura diceva esattamente quello).
sha_host() {
  su_host "$1" "find ~/heuresys-advanced -maxdepth 3 -name LAST_GOOD_SHA -print0 2>/dev/null        | xargs -0 -r cat 2>/dev/null | head -1" 2>/dev/null
}
# Dal 28/11/2026 il sorvegliante non ritenta un deploy fallito: scrive `fallito:<sha> <ora> rc=<n>`
# nel suo stato, accanto al repo da cui nasce la copia rilasciata. Senza leggerlo, un deploy caduto
# a meta' con la CI verde si leggeva IN-VOLO («il sorvegliante propaga entro ~5 min») ed usciva 0,
# mentre il sorvegliante non avrebbe propagato piu' niente (rilievo della revisione di #609).
watch_host() {
  su_host "$1" "head -1 ~/heuresys-advanced/.deploy-watch-state 2>/dev/null" 2>/dev/null
}
# Un clone in corso ferma api e web DI PROPOSITO e li riaccende a lavoro finito
# (`ExecStopPost` di heuresys-advanced-clonedb.service). Misurato in S1084: clone concluso
# 16:02:37 con `Result=success`, API ripartita 16:02:41 - quattro secondi dopo. Chiedere
# «sono attivi?» senza chiedere «sta girando un clone?» dichiara DISALLINEATO un gemello
# sano; e da `#236` F2 la chiusura ARMA il clone, quindi quella finestra cade esattamente
# dove questo strumento guarda. Il criterio non e' nuovo: `verifica-cloni.sh` dichiara gia'
# `IN-CORSO` sulla stessa unita' - due strumenti non devono dire cose diverse dello stesso
# fatto, quindi si legge la stessa variabile d'ambiente (#238).
CLONE_UNIT="${CLONE_ARM_UNIT:-heuresys-advanced-clonedb.service}"
servizi_host() {
  su_host "$1" "printf '%s/%s %s' \
    \"\$(systemctl is-active heuresys-advanced-api.service 2>/dev/null)\" \
    \"\$(systemctl is-active heuresys-advanced-web.service 2>/dev/null)\" \
    \"\$(systemctl is-active '$CLONE_UNIT' 2>/dev/null)\"" 2>/dev/null
}

giro() {
  local totali ok in_corso rosse ci_line verdetto="IN-VOLO" motivo="" \
        allineati=0 host_tot=0 servizi_ko="" cloni_in_corso="" falliti="" prod_readyz prod_login

  ci_line="$(ci_conta || true)"
  if [ -z "$ci_line" ]; then
    esito "CI ($SHORT)" "non misurabile (gh assente o rete giù)"
    verdetto="NON-VERIFICATO"; motivo="CI non misurabile"
    totali=0; in_corso=0; rosse=0
  else
    read -r totali ok in_corso rosse <<<"$ci_line"
    esito "CI ($SHORT)" "$totali corse · $ok verdi · $in_corso in corso · $rosse rosse"
    if   [ "${rosse:-0}"    -gt 0 ]; then verdetto="CI-ROSSA"; motivo="$rosse corse bocciate: il deploy non avverrà"
    elif [ "${in_corso:-0}" -gt 0 ]; then verdetto="IN-VOLO";  motivo="CI ancora in corso ($in_corso)"
    elif [ "${totali:-0}"   -eq 0 ]; then verdetto="IN-VOLO";  motivo="nessuna corsa ancora registrata per questo sha"
    fi
  fi

  for h in $HOSTS $HOSTS_FACOLTATIVI; do
    local s sv sv_raw w clone clone_nota="" facoltativo=""
    case " $HOSTS_FACOLTATIVI " in *" $h "*) facoltativo=1 ;; esac
    s="$(sha_host "$h")"
    if [ -z "$s" ] && [ -n "$facoltativo" ]; then
      esito "$h" "non raggiungibile (facoltativo: non conta nel verdetto)"
      continue
    fi
    host_tot=$((host_tot + 1))
    sv_raw="$(servizi_host "$h")"
    # `printf '%s/%s %s'` -> "api/web clone". Se la risposta e' vuota o senza il terzo campo
    # (host giu', systemd muto), `clone` resta vuoto e NON si nasconde nessun allarme.
    sv="${sv_raw%% *}"; clone="${sv_raw##* }"
    [ "$clone" = "$sv" ] && clone=""
    case "$clone" in active|activating|reloading) clone_nota=" - clone in corso" ;; *) clone="" ;; esac
    if [ -z "$s" ]; then
      esito "$h" "LAST_GOOD_SHA non leggibile (host giù?)"
      verdetto="NON-VERIFICATO"; motivo="${motivo:-}${motivo:+ · }$h non leggibile"
      continue
    fi
    if [ "${s:0:40}" = "${SHA:0:40}" ]; then
      allineati=$((allineati + 1)); esito "$h" "deployato ${s:0:8} · servizi $sv$clone_nota"
    else
      esito "$h" "fermo su ${s:0:8} (atteso $SHORT) · servizi $sv$clone_nota"
      w="$(watch_host "$h")"
      case "$w" in
        "fallito:${SHA:0:40}"*) falliti="$falliti $h"; esito "$h" "DEPLOY FALLITO (${w#fallito:${SHA:0:40} }): il sorvegliante non ritenta" ;;
      esac
    fi
    case "$sv" in
      *inactive*|*failed*)
        if [ -n "$clone" ]; then cloni_in_corso="$cloni_in_corso $h"
        else                     servizi_ko="$servizi_ko $h"; fi ;;
    esac
  done

  # ⚠ `-4` NON e' una precauzione teorica: senza, questo controllo ha dichiarato la produzione
  # IRRAGGIUNGIBILE (`000` su entrambe le sonde) il 2026-08-16 mentre era sana. Misurato subito
  # dopo: `https://80.225.82.207/login` rispondeva **200 in 0,12 s**, la VM rispondeva 200 a se'
  # stessa, tutte le porte in ascolto — e `curl -4 https://www.heuresys.com/login` **200 in
  # 0,57 s**. A impiantarsi era la risoluzione del NOME sul router di casa, che interroga il DNS
  # via IPv6; il dominio non ha nemmeno un record AAAA, quindi IPv4 e' l'unica strada vera e
  # forzarla non nasconde nulla.
  #
  # Il difetto vero non era il timeout: era che uno STRUMENTO DI MISURA dichiarava rotto un
  # sistema sano. Un allarme falso costa piu' di nessun allarme, perche' insegna a non
  # guardarlo — ed e' la stessa specie dei falsi verdi che questo progetto continua a trovare,
  # vista dal lato opposto.
  # UN SOLO TENTATIVO NON DISTINGUE UN GUASTO DA UN INCIAMPO. Anche con `-4` la rete di casa
  # ha picchi che superano i 12 s: misurato il 2026-08-16, tre giri consecutivi dello stesso
  # comando hanno dato 200 / 200 / 200 con la risoluzione a 0,02 s, e uno intermedio 000. Un
  # secondo tentativo costa al massimo altri 12 s e toglie di mezzo il transitorio; se anche il
  # secondo tace, allora e' un fatto e va detto.
  sonda() {
    local url="$1" code
    code="$(curl -4 -s -o /dev/null -w '%{http_code}' --max-time 12 "$url" 2>/dev/null)"
    if [ "$code" = "000" ]; then
      code="$(curl -4 -s -o /dev/null -w '%{http_code}' --max-time 12 "$url" 2>/dev/null)"
    fi
    printf '%s' "$code"
  }
  prod_readyz="$(sonda "$PROD_URL/api/readyz")"
  prod_login="$(sonda "$PROD_URL/login")"
  esito "produzione" "readyz=$prod_readyz login=$prod_login"
  # S-4 (piano interfacce 2026-11-03): la vetrina dei componenti (/showcase) e' spenta in
  # produzione solo da una variabile d'ambiente (showcase/layout.tsx). Nessun controllo lo
  # garantiva: qui si misura. Atteso 404; un 200 vuol dire che la variabile e' stata accesa.
  prod_vetrina="$(sonda "$PROD_URL/showcase")"
  esito "vetrina spenta" "showcase=$prod_vetrina (atteso 404)"

  # DEPLOYATO chiede che TUTTO torni: un solo host allineato non basta — i due gemelli
  # devono raccontare la stessa storia, o la prossima verifica girerebbe su un codice
  # diverso da quello che serve il pubblico.
  if [ "$verdetto" != "CI-ROSSA" ] && [ "$verdetto" != "NON-VERIFICATO" ]; then
    if [ "$allineati" -eq "$host_tot" ] && [ -z "$servizi_ko" ] && [ -z "$cloni_in_corso" ] \
       && [ "$prod_readyz" = "200" ] && [ "$prod_login" = "200" ]; then
      verdetto="DEPLOYATO"; motivo="$host_tot host su $SHORT, servizi attivi, produzione 200"
    elif [ "${in_corso:-0}" -eq 0 ] && [ "${totali:-0}" -gt 0 ] && [ "$allineati" -lt "$host_tot" ]; then
      verdetto="IN-VOLO"
      motivo="CI verde, $allineati/$host_tot host allineati — il sorvegliante propaga entro ~5 min"
    fi
    if [ -n "$falliti" ]; then
      verdetto="DISALLINEATO"; motivo="deploy di $SHORT fallito su:$falliti e non ritentato: $RIPROVA_COME"
    elif [ -n "$servizi_ko" ]; then
      verdetto="DISALLINEATO"; motivo="servizi non attivi su:$servizi_ko"
    elif [ "$prod_vetrina" = "200" ]; then
      verdetto="DISALLINEATO"; motivo="la vetrina /showcase e' accesa in produzione (NEXT_PUBLIC_ENABLE_SHOWCASE)"
    elif [ "$prod_readyz" != "200" ] && [ "${totali:-0}" -gt 0 ] && [ "${in_corso:-0}" -eq 0 ]; then
      verdetto="DISALLINEATO"; motivo="produzione non risponde (readyz=$prod_readyz) a CI conclusa"
    elif [ -n "$cloni_in_corso" ]; then
      verdetto="IN-VOLO"
      motivo="rifacimento del clone in corso su:$cloni_in_corso - api e web sono fermi di proposito, ripassare fra un minuto"
    fi
  fi

  # Un fallimento LETTO vince su «non so» (revisione di #628, rilievo 5): se gh non risponde o un
  # altro host tace, il deploy caduto su un host misurato resta un fatto, e va detto.
  if [ "$verdetto" = "NON-VERIFICATO" ] && [ -n "$falliti" ]; then
    verdetto="DISALLINEATO"; motivo="deploy di $SHORT fallito su:$falliti e non ritentato (${motivo}): $RIPROVA_COME"
  fi

  VERDETTO="$verdetto"
  printf '\n  VERDETTO: %s — %s\n' "$verdetto" "$motivo"
  case "$verdetto" in
    DEPLOYATO|IN-VOLO) return 0 ;;
    NON-VERIFICATO)    return 2 ;;
    *)                 return 1 ;;
  esac
}

echo "verifica-deploy — sha atteso $SHORT ($SHA_ORIGINE) · host: $HOSTS${HOSTS_FACOLTATIVI:+ (facoltativi: $HOSTS_FACOLTATIVI)}"
# Se HEAD e' andato avanti senza essere armato, lo si dice. Ma NON si dice se quei commit
# riguardino o no la produzione senza averlo guardato (#212, S1067): la riga stampava
# «non riguardano la produzione» in modo INCONDIZIONATO, cioe' una rassicurazione data per
# vera. Dopo una sessione che ha toccato apps/ e scripts/ quella frase era falsa, e la
# falsita' arrivava proprio nel momento in cui uno legge per sapere se e' a posto.
# La regex e' la stessa dell'armamento (close-propagate.sh ARM_PATHS_RE): se divergessero,
# questa riga rassicurerebbe su un criterio e il deploy partirebbe su un altro.
_head="$(git rev-parse HEAD 2>/dev/null)"
if [ -n "$_head" ] && [ "$_head" != "$SHA" ]; then
  _avanti="$(git rev-list --count "$SHA..$_head" 2>/dev/null || echo '?')"
  if [ "$_avanti" != "0" ] && [ "$_avanti" != "?" ]; then
    . "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/deploy-paths.sh"; _re="$DEPLOY_PATHS_RE"
    _tocchi="$(git diff --name-only "$SHA..$_head" 2>/dev/null | grep -cE "$_re" || true)"
    if [ "${_tocchi:-0}" -gt 0 ]; then
      echo "  ⚠ HEAD ${_head:0:8} e' avanti di $_avanti commit NON armati, e $_tocchi file toccano path di DEPLOY:"
      echo "    la produzione e' indietro rispetto al codice. Armare con: bash scripts/rilascia.sh <sha>"
    else
      echo "  (HEAD ${_head:0:8} e' avanti di $_avanti commit NON armati — misurato: nessun file su path di deploy)"
    fi
  fi
fi
t0=$(date +%s)
while :; do
  giro; rc=$?
  # Si ripassa SOLO mentre lo stato è IN-VOLO: su DEPLOYATO non c'è altro da sapere,
  # e su un guasto aspettare non ripara nulla — ritarda soltanto chi deve agire.
  [ "$ATTESA_MAX" -gt 0 ] || break
  [ "$VERDETTO" = "IN-VOLO" ] || break
  if [ $(( $(date +%s) - t0 )) -ge "$ATTESA_MAX" ]; then
    echo "  (attesa esaurita dopo ${ATTESA_MAX}s: lo stato resta IN-VOLO)"; break
  fi
  sleep 60; echo
done
exit $rc
