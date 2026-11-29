#!/usr/bin/env python3
"""
db_health.py — cruscotto di salute del DBMS, con esito binario.

Perche' esiste
--------------
Lo schema `sys` contiene viste sentinella `v_*` (scoperte DINAMICAMENTE da pg_views, mai contate a mano qui) che segnalano anomalie
strutturali (sconfinamenti di tenant, assegnazioni orfane, doppi primari...).
Misurato in sessione lab il 2026-08-03: sono tutte a zero, e **nessuno strumento
del progetto le interroga** — non compaiono in session_start.py ne' in
verify_gate.py. Erano un cruscotto costruito e mai acceso.

Questo script le accende, e aggiunge le sonde che nessuna vista copriva:
duplicazione delle chiavi naturali, colonne dichiarate e mai riempite, chiavi
esterne senza indice, tuple morte, statistiche mancanti, freschezza del dato,
copertura per persona.

Esito binario: exit 1 se una sentinella si accende o una soglia e' superata,
exit 2 se il database non e' raggiungibile (non misurato != tutto bene).
Nessun numero e' scritto a mano: tutto si ri-deriva dal catalogo e dai dati.

Uso:
    python docs/kb/tools/db_health.py               # cruscotto completo
    python docs/kb/tools/db_health.py --sentinelle  # solo le viste (veloce, per il boot)
    python docs/kb/tools/db_health.py --compatto    # una riga di sintesi + i soli allarmi
    python docs/kb/tools/db_health.py --json <file>

E' invocato in-process da session_start.py (--sentinelle --compatto) e come gate
pieno da verify_gate.py sui commit che toccano db/**.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _pg_agenti  # noqa: E402,F401  B2: il database si legge come heuresys_agenti

PSQL = ["psql", "-h", os.environ.get("PGHOST", "localhost"),
        "-p", os.environ.get("PGPORT", "5433"),
        "-U", os.environ.get("PGUSER", "heuresys"),
        "-d", os.environ.get("PGDATABASE", "heuresys_advanced"),
        "-At", "-F", "\t"]

# Viste `v_*` che NON sono sentinelle: contano stato, non anomalie. Una vista
# elencata qui non fa mai fallire il cruscotto — e senza motivo non e' una deroga.
INFORMATIVE = {
    "v_titoli_responsabili_fuori_forma":
        "mig 000537, decisione di Enzo del 2026-11-28: i titoli dei responsabili fuori dalla forma del "
        "tipo d'unita'. RTL e' a zero dal 2026-11-29; le 2 righe di Heuresys System (HS-PROD, HS-MGMT) "
        "sono fuori da quella decisione e aspettano Enzo. Quando il tenant di piattaforma e' deciso, "
        "si toglie da qui e deve stare a zero",
    "v_critical_role_coverage_live":
        "cockpit dei ruoli ghost, mig 000529: la copertura dei ruoli critici calcolata dal vivo, "
        "una riga per posizione critica attiva (candidati in forza per orizzonte di prontezza). "
        "Conta stato, non anomalie: la usano il giro notturno e gli agenti, e la maschera dei "
        "piccoli numeri resta all'API",
    "v_ghost_units_derivate":
        "ADR-0063 D2, mig 000523: l'organizzazione ghost derivata dall'albero vivo delle unita', "
        "una riga per unita' ghost di ogni tenant. Conta stato, non anomalie: lo scarto fra la "
        "vista e la storia lo misura GET /v1/ghost-units (campo allineata) e lo pretende a zero "
        "la post-condizione della 000523 a ogni deploy",
    "v_ghost_filiali_servite":
        "ADR-0063 D2 emendamento E1, mig 000523: le filiali sotto il secondo livello che il ruolo "
        "ghost di Capo filiale serve, una riga per filiale. Conta stato, non anomalie",
    "v_reconciliation_status": "registro delle decisioni di riconciliazione, non un difetto",
    "v_reference_translation_coverage": "copertura traduzioni per entita', metrica",
    "v_pip_completeness": "elenca i PIP incompleti: informativa, ha una soglia propria",
    "v_persona_senza_secondo_fattore":
        "S1091: elenca le persone ATTIVE senza alcun fattore MFA. Conta STATO, non anomalie, e "
        "NON pretende zero righe: due persone sono escluse dalla derivazione per decisione di "
        "Enzo (S1032) e la colonna `attesa_per_decisione` le marca. Bloccante dovrebbe "
        "escluderle ricopiando qui l'elenco REAL_PERSON_EMAILS che vive in derive-access.mjs — "
        "due verita' sullo stesso fatto — e l'elenco delle esenzioni MFA non le puo' accogliere "
        "(il trigger della 000118 ammette SOLO utenze SERVICE). Nasce da un residuo vero, una "
        "persona con identita' e credenziale ma senza fattore, sopravvissuta dieci mesi perche' "
        "nessuna vista lo misurava",
    "v_organization_unit_integrity":
        "una riga per unita' con le bandiere di violazione, non una riga per violazione: "
        "l'allarme dell'organigramma e' la sonda su fn_organization_integrity_violations()",
    "v_quota_contratti_a_termine":
        "#246 F4: una riga per AZIENDA con la quota di rapporti a termine sul totale attivo. "
        "Conta stato, non anomalie — una riga per tenant c'e' sempre, anche a zero contratti a "
        "termine. Nasce perche' il difetto di #246 (un terzo dell'organico a tempo determinato) "
        "e' sopravvissuto due anni non essendo mai stato un numero che qualcuno guardava; le "
        "violazioni della regola le presidiano le due sentinelle della 000376",
    "v_valutazione_condivisione_eccezioni_coperte":
        "mig. 000396, decisione di Enzo (2026-09-09): quante valutazioni COMPLETED-non-"
        "condivise sono coperte da un'eccezione dichiarata (sys_valutazione_condivisione_"
        "eccezioni, una riga per valutazione con motivo e condizione di chiusura). Conta "
        "copertura, non anomalie — ma il numero resta visibile qui apposta: il debito non "
        "deve sparire dal cruscotto solo perche' e' stato dichiarato invece che risolto.",
    "v_positions_with_critical_skill_gap":
        "E25 (P4/T5): una riga per POSIZIONE OCCUPATA, non per anomalia. Lo scostamento fra i "
        "requisiti CRITICAL e le competenze dell'occupante e' la condizione normale di un'azienda "
        "vera — misurato su RTL: 60 persone su 97, peggior caso 2 — quindi righe qui NON sono un "
        "difetto, sono informazione di governo. Porta la colonna `cieca` per distinguere «nessuno "
        "scostamento» da «non c'era niente da controllare»",
    "v_registro_provenienza_orfano":
        "mandato K S-3 (mig 000419): tabelle in cui il registro di provenienza ha PIU' righe della "
        "tabella (orfani noti: 11 tabelle, 15.054 righe il 2026-09-15 — righe importate e poi "
        "cancellate). Nasce ROSSA per costruzione ed e' qui finche' X-6 non spiega gli orfani; poi "
        "si toglie da INFORMATIVE e deve stare a zero. Non si riscrive il registro (V5)",
    "v_source_lineage_normalizzata":
        "mandato K X-3 (mig 000445): il registro di provenienza INTERO, con tabella_norm = "
        "replace(target_table_name,'sys.',''). Conta stato (righe del registro), non anomalie — "
        "e' l'intera tabella sys_source_lineage_records riesposta con un nome normalizzato, non "
        "una sonda su un difetto. La sentinella vera di X-3 e' l'altra vista nata dalla stessa "
        "migrazione, v_registro_provenienza_prefisso_nuovo, che quella si' deve stare a zero.",
    "v_direzione_del_dato_violata":
        "mandato K X-5 (mig 000447): nasce con 20 righe su sys_leave_balance_transactions "
        "(classificata 'nativo' in X-1, ma le sue 20 righe di oggi sono TUTTE seed storico — "
        "verificato in X-2, 'dire il vero' — non un vero scrittore di importazione che viola "
        "la direzione dichiarata). Resta INFORMATIVE finche' quelle 20 non sono l'unica "
        "spiegazione: una violazione su QUALUNQUE altra tabella, o un conteggio diverso da 20 "
        "su questa, e' un progresso o un regresso vero da guardare (post-condizione della "
        "000447 lo verifica gia' alla nascita).",
    "v_valore_decisioni_tracciabili":
        "mig. 000470 (F0-3): LA definizione di decisione tracciabile, una riga per decisione presa "
        "da una persona o da un agente. Conta stato, non anomalie: la migrazione la dichiara "
        "INFORMATIVA nel commento della vista.",
    "v_valore_settimana":
        "mig. 000470 (F0-3): il test del valore come misura, una riga per tenant e settimana con "
        "le decisioni tracciabili e chi le ha prese. Conta stato, non anomalie: la migrazione la "
        "dichiara INFORMATIVA. Accendeva il rosso della prova generale appena c'era una decisione.",
    "v_agente_persone_per_conversazione":
        "#253 (mig 000452): una riga per conversazione CHIUSA dell'agente, col totale finale "
        "di persone distinte lette (ADR-0040 R2, #251/#252). Conta stato, non anomalie: zero "
        "righe e' l'atteso finche' il gateway non scrive nel database (FileAuditSink resta il "
        "fallback, server.ts sceglie in base a POSTGRES_HOST); righe con numeri alti non sono "
        "un difetto, sono il freno di #252 che ha gia' fatto il suo lavoro se serviva.",
    "v_agent_capability_activations_current":
        "ADR-0053 A1 (mig 000480): il modo in vigore (CONFERMA o LIBERA) per tenant e capacita' "
        "dell'agente. Conta stato, non anomalie: una riga per ogni capacita' su cui un tenant ha "
        "deciso. Senza questa voce la prima decisione del Direttore HR avrebbe acceso il rosso. "
        "La sentinella vera del registro e' v_agente_scritture_senza_per_conto_di (000482).",
    "v_mandato_da_riconfermare":
        "ADR-0050 D4 (mig 000475): concessioni di mandato attive nate prima dell'atto, senza "
        "un atto approvato. Non pretende zero alla nascita: l'ADR chiede di elencarle e "
        "riconfermarle una per una (atto CONFIRM), e si svuota man mano. Le utenze di collaudo "
        "vi compaiono sempre, perche' i loro ruoli li scrive il provisioning e non un atto. Le "
        "sentinelle vere della stessa migrazione sono v_mandati_incompatibili (D7) e "
        "v_mandato_revisione_scaduta, che restano a zero.",
    "v_ruoli_di_comando_attesi":
        "ADR-0057 R2 (mig 000495): il ruolo di comando che l'organigramma ASSEGNA, una riga per "
        "titolare di unita' attiva. Conta stato, non anomalie: righe qui sono l'atteso (40 su RTL "
        "il 2026-11-26), non un difetto. Lo scarto fra atteso e concesso lo misura "
        "v_ruoli_fuori_modello.",
}

# Soglie: superate = allarme. Derivano dalla misura del 2026-08-03, non da teoria.
SOGLIE = {
    "duplicati_chiave_naturale": 0,
    "tuple_morte_pct": 20.0,
    "righe_minime_per_bloat": 1000,
    "tabelle_mai_analizzate": 0,
    # La freschezza si misura con il metro della CADENZA del dato, non con uno
    # solo per tutti. Le presenze sono giornaliere: sette giorni di silenzio
    # sono un ritardo vero. Le buste paga sono MENSILI, e quella del mese in
    # corso non puo' esistere finche' il mese non e' finito: con la soglia a 7
    # questo controllo sarebbe rosso circa tre settimane su quattro, ogni mese —
    # e un controllo quasi sempre rosso smette di segnalare qualcosa. Misurato
    # il 2026-08-08: buste all'ultimo periodo chiuso (31 luglio), storia
    # avanzata a ieri, nessun ritardo reale.
    "giorni_senza_dato_fresco": 7,
    "giorni_senza_dato_fresco_mensile": 40,
    # Misurato dopo il ri-aggancio dei QUATTRO cataloghi (mig 000260 e 000261, S1043):
    # 226 righe restano su posizioni disattivate, e sono spiegate — appartengono alle 20
    # posizioni gia' vacanti PRIMA della ricostruzione (nessuno le occupava, quindi non
    # hanno una posizione successore) piu' i casi in cui la posizione nuova dichiarava
    # gia' lo stesso requisito. La soglia e' il valore REALE e non una cifra tonda piu'
    # larga: se cresce, qualcuno ha disattivato posizioni lasciandosi dietro il catalogo.
    "requisiti_su_posizioni_spente": 226,
}


class DbNonRaggiungibile(RuntimeError):
    """psql ha fallito. E' un'eccezione e non un sys.exit perche' questo modulo
    viene invocato in-process dal boot di sessione, che e' una vista e non deve
    morire quando il tunnel e' giu'."""


# ── UNA CONNESSIONE SOLA, NON QUINDICI ────────────────────────────────────────
# Misurato sul tunnel SSH (S1043): APRIRE una connessione costa ~1,12 s, mentre
# eseguire una query su una connessione gia' aperta ne costa ~0,08 — quattordici
# volte meno. Questo modulo faceva 15 chiamate, ognuna con la sua `psql`: ~22
# secondi di sola apertura di canale, pagati A OGNI AVVIO DI SESSIONE, per un
# lavoro che ne vale meno di due.
#
# Ora le query passano tutte da UNA psql tenuta aperta. Ogni domanda termina con
# un marcatore stampato da \echo: e' cosi' che si sa dove finisce una risposta e
# comincia la successiva, senza chiudere il canale.
#
# Se la sessione persistente non si apre o si rompe, si torna da soli al vecchio
# comportamento (una psql per query): uno strumento di diagnosi non deve smettere
# di funzionare per colpa dell'ottimizzazione che lo rende veloce.
_FINE = "\u00a7FINE-RISPOSTA\u00a7"
_sessione = None
_persistente_ko = False


def _sessione_aperta():
    global _sessione, _persistente_ko
    if _persistente_ko:
        return None
    if _sessione is not None and _sessione.poll() is None:
        return _sessione
    try:
        _sessione = subprocess.Popen(
            PSQL + ["-q"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True, bufsize=1,
            encoding="utf-8", errors="replace")
        _sessione.stdin.write(chr(92) + "set ON_ERROR_STOP off" + chr(10))
        _sessione.stdin.flush()
        return _sessione
    except Exception:
        _persistente_ko = True
        return None


def _una_tantum(sql):
    """Il vecchio comportamento: una psql per query. Riserva, non strada maestra."""
    e = subprocess.run(PSQL + ["-c", sql], capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    if e.returncode != 0:
        raise DbNonRaggiungibile(e.stderr.strip() or "psql ha fallito senza messaggio")
    return [r.split("\t") for r in e.stdout.strip().splitlines() if r]


def q(sql: str) -> list[list[str]]:
    global _persistente_ko
    ses = _sessione_aperta()
    if ses is None:
        return _una_tantum(sql)
    try:
        ses.stdin.write(sql.rstrip().rstrip(";") + ";\n")
        ses.stdin.write(chr(92) + "echo " + _FINE + chr(10))
        ses.stdin.flush()
        righe = []
        while True:
            riga = ses.stdout.readline()
            if riga == "":                      # la sessione e' morta a meta' domanda
                _persistente_ko = True
                return _una_tantum(sql)
            riga = riga.rstrip("\n")
            if riga == _FINE:
                break
            righe.append(riga)
    except (BrokenPipeError, OSError):
        _persistente_ko = True
        return _una_tantum(sql)
    # Gli errori arrivano su stdout (stderr e' unito): un errore SQL continua a
    # sollevare come prima, cosi' chi chiama non si accorge del cambio.
    for r in righe:
        if r.startswith("ERROR:") or r.startswith("ERRORE:"):
            raise DbNonRaggiungibile(r)
    return [r.split("\t") for r in righe if r]


def uno(sql: str) -> str:
    r = q(sql)
    return r[0][0] if r and r[0] else "0"


def sentinelle() -> list[tuple[str, int, bool]]:
    """(vista, righe, e_un_allarme) per ogni v_* dello schema sys."""
    righe = q("""
        SELECT viewname,
               (xpath('/table/row/c/text()', query_to_xml(
                  format('SELECT count(*) AS c FROM sys.%I', viewname),
                  false, false, '')))[1]::text::bigint
        FROM pg_views WHERE schemaname='sys' AND viewname LIKE 'v!_%' ESCAPE '!'
        ORDER BY 1
    """)
    esito = []
    for vista, n in righe:
        n = int(n)
        esito.append((vista, n, vista not in INFORMATIVE and n != 0))
    return esito


def sonde() -> list[tuple[str, str, bool]]:
    """(nome, valore, e_un_allarme) — le verifiche che nessuna vista copriva."""
    out = []

    dup = q("""
        SELECT 'learning_path_code', count(*)-count(DISTINCT learning_path_code) FROM sys.sys_learning_paths
        UNION ALL SELECT 'learning_module_code', count(*)-count(DISTINCT learning_module_code) FROM sys.sys_learning_modules
        UNION ALL SELECT 'skill_code', count(*)-count(DISTINCT skill_code) FROM sys.sys_skills
        UNION ALL SELECT 'job_role_code', count(*)-count(DISTINCT job_role_code) FROM sys.sys_job_roles
        UNION ALL SELECT 'position_code', count(*)-count(DISTINCT position_code) FROM sys.sys_positions
        UNION ALL SELECT 'user_email', count(*)-count(DISTINCT user_email) FROM sys.sys_users
    """)
    for chiave, n in dup:
        out.append((f"duplicati su {chiave}", n,
                    int(n) != SOGLIE["duplicati_chiave_naturale"]))

    # L'organigramma. La funzione la crea la migrazione 000251 e restituisce una riga
    # per regola col numero di violazioni aperte.
    #
    # [S1052] L'esenzione e' STATA TOLTA. «persone attive senza posizione» era esclusa dal
    # conteggio perche' valeva 1 per via di `admin@heuresys.com`, utenza di servizio e non
    # persona dell'organigramma. Quell'account e' stato rimosso dalla migrazione `000295`
    # (`#139`) e la regola ora vale **0**, misurato — quindi l'esenzione era diventata un
    # punto cieco: nessuno guardava piu' quella regola, e una persona lasciata senza
    # posizione sarebbe passata inosservata. Ora si sorvegliano tutte e otto.
    if uno("""SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
              WHERE n.nspname='sys' AND p.proname='fn_organization_integrity_violations'""") != "0":
        strutt = q("""SELECT coalesce(sum(violazioni),0)
                        FROM sys.fn_organization_integrity_violations()""")
        n_strutt = strutt[0][0] if strutt and strutt[0] else "0"
        out.append(("violazioni dell'organigramma (tutte e 8 le regole)", n_strutt, int(n_strutt) != 0))
    else:
        out.append(("violazioni strutturali dell'organigramma", "n/d (funzione assente)", False))

    # La guardia che e' mancata alla ricostruzione dell'organigramma. Le otto migrazioni
    # avevano 64 auto-verifiche e nessuna guardava i cataloghi agganciati per
    # `position_id`: 1521 requisiti di competenza su 1678 sono rimasti appesi a posizioni
    # disattivate, e l'effetto peggiore non era il rumore ma la CECITA' — la verifica dei
    # divari di competenza e' scesa da 635 a 53 perche' l'universo era crollato, non
    # perche' i divari fossero stati colmati. Un numero che migliora perche' ha perso i
    # dati e' peggio di un numero rosso.
    orfani_req = uno("""
        SELECT (SELECT count(*) FROM sys.sys_position_skill_requirements r
                 JOIN sys.sys_positions p ON p.position_id=r.position_id WHERE NOT p.position_is_active)
             + (SELECT count(*) FROM sys.sys_position_learning_requirements r
                 JOIN sys.sys_positions p ON p.position_id=r.position_id WHERE NOT p.position_is_active)
             + (SELECT count(*) FROM sys.sys_position_kpi_requirements r
                 JOIN sys.sys_positions p ON p.position_id=r.position_id WHERE NOT p.position_is_active)
             + (SELECT count(*) FROM sys.sys_position_compensation_profiles r
                 JOIN sys.sys_positions p ON p.position_id=r.position_id WHERE NOT p.position_is_active)""")
    out.append(("requisiti agganciati a posizioni disattivate", orfani_req,
                int(orfani_req) > SOGLIE["requisiti_su_posizioni_spente"]))

    morte = uno("SELECT count(*) FROM pg_stats WHERE schemaname='sys' AND null_frac=1")
    out.append(("colonne dichiarate e mai riempite", morte, False))  # da triage, non blocca

    fk = uno("""SELECT count(*) FROM pg_constraint c
                JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
                WHERE n.nspname='sys' AND c.contype='f'
                  AND NOT EXISTS (SELECT 1 FROM pg_index i
                                  WHERE i.indrelid=c.conrelid AND i.indkey[0]=c.conkey[1])""")
    out.append(("chiavi esterne senza indice", fk, False))

    nonval = uno("""SELECT count(*) FROM pg_constraint c
                    JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
                    WHERE n.nspname='sys' AND c.contype='f' AND NOT c.convalidated""")
    out.append(("vincoli FK non validati", nonval, int(nonval) != 0))

    # Solo tabelle con massa reale: una tabella vuota con 50 tuple morte da' 5000%
    # e non e' bloat. La soglia va applicata dove lo spazio conta davvero.
    peggio = q(f"""SELECT relname, round(100.0*n_dead_tup/n_live_tup,1)
                   FROM pg_stat_user_tables WHERE schemaname='sys'
                     AND n_live_tup - {SOGLIE['righe_minime_per_bloat']} = abs(n_live_tup - {SOGLIE['righe_minime_per_bloat']})
                   ORDER BY 100.0*n_dead_tup/n_live_tup DESC LIMIT 1""")
    if peggio:
        tab, pct = peggio[0]
        out.append((f"tuple morte, peggior tabella ({tab})", f"{pct}%",
                    float(pct) - SOGLIE["tuple_morte_pct"] > 0))

    mai = uno("""SELECT count(*) FROM pg_stat_user_tables WHERE schemaname='sys'
                 AND last_analyze IS NULL AND last_autoanalyze IS NULL AND n_live_tup != 0""")
    out.append(("tabelle popolate mai analizzate", mai,
                int(mai) != SOGLIE["tabelle_mai_analizzate"]))

    fresco = q("""SELECT 'presenze', CURRENT_DATE - max(attendance_date) FROM sys.sys_attendance
                  UNION ALL SELECT 'buste paga', CURRENT_DATE - max(user_pay_slip_period_end)
                  FROM sys.sys_user_pay_slips""")
    # Un dato a cadenza mensile porta la sua soglia: vedi la nota su SOGLIE.
    CADENZA_MENSILE = {"buste paga"}
    for nome, giorni in fresco:
        soglia = SOGLIE["giorni_senza_dato_fresco_mensile" if nome in CADENZA_MENSILE
                        else "giorni_senza_dato_fresco"]
        out.append((f"giorni dall'ultimo dato: {nome}", giorni, int(giorni) - soglia > 0))

    cop = q("""SELECT round(100.0*count(DISTINCT a.user_position_assignment_user_id)/
                            GREATEST((SELECT count(*) FROM sys.sys_users),1),1)
               FROM sys.sys_user_position_assignments a""")
    out.append(("copertura utenti con posizione", f"{cop[0][0]}%", False))

    return out


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--sentinelle", action="store_true")
    p.add_argument("--compatto", action="store_true",
                   help="una riga di sintesi + i soli allarmi (per il boot di sessione)")
    p.add_argument("--json")
    a = p.parse_args()

    allarmi = []
    if not a.compatto:
        print("SENTINELLE  (viste v_* dello schema sys)")
    try:
        righe_s = sentinelle()
    except DbNonRaggiungibile as e:
        print(f"  [? ] sentinelle non misurate — database non raggiungibile ({e})")
        return 2
    for vista, n, allarme in righe_s:
        if not a.compatto:
            if vista in INFORMATIVE:
                print(f"  [i ] {vista:44s} {n:6d}   {INFORMATIVE[vista]}")
            else:
                print(f"  [{'!!' if allarme else 'ok'}] {vista:44s} {n:6d}")
        if allarme:
            allarmi.append(f"{vista}: {n} righe")

    righe_p = []
    if not a.sentinelle:
        if not a.compatto:
            print("\nSONDE  (verifiche che nessuna vista copriva)")
        try:
            righe_p = sonde()
        except DbNonRaggiungibile as e:
            print(f"  [? ] sonde non misurate — database non raggiungibile ({e})")
            return 2
        for nome, valore, allarme in righe_p:
            if not a.compatto:
                print(f"  [{'!!' if allarme else 'ok'}] {nome:44s} {valore}")
            if allarme:
                allarmi.append(f"{nome}: {valore}")

    if a.compatto:
        vigilate = sum(1 for _, _, x in righe_s if True) - len(INFORMATIVE)
        pulite = vigilate - sum(1 for v, _, x in righe_s if x)
        stato = "!!" if allarmi else "OK"
        print(f"  [{stato}] sentinelle  {pulite}/{vigilate} a zero"
              + (f" · {len(allarmi)} allarmi" if allarmi else ""))
        for x in allarmi:
            print(f"  [!!] {x}")
    else:
        print()
        if allarmi:
            print(f"ESITO: {len(allarmi)} ALLARMI")
            for x in allarmi:
                print(f"  - {x}")
        else:
            print("ESITO: tutto nei limiti")

    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump({"sentinelle": [{"vista": v, "righe": n, "allarme": x} for v, n, x in righe_s],
                       "sonde": [{"nome": n, "valore": v, "allarme": x} for n, v, x in righe_p],
                       "allarmi": allarmi}, f, indent=2, ensure_ascii=False)
    return 1 if allarmi else 0


if __name__ == "__main__":
    sys.exit(main())
