#!/usr/bin/env python3
"""Giro 2, onda 2d: la vigilanza nel dato e la formazione obbligatoria per ruolo, in RTL Bank.

Legge la fotografia (dati/posizioni.psv, unita.psv, persone.psv, assegnazioni.psv, moduli.psv, formazione.psv,
evidenze.psv, percorsi.psv) e i modelli delle onde 2a e 2c, e scrive modello/banca_2d.json e
2d_vigilanza_formazione.sql (da 2d_vigilanza_formazione.sql.in).

Regole:
  D1  Ogni posizione attiva dice che cosa ne pensa la vigilanza (position_metadata.giro2_regolamentare):
      la funzione aziendale di controllo a cui appartiene (dall'unità o dalle unità sopra), se è personale
      più rilevante (Reg. delegato UE 923/2021: vertice, responsabili di divisione, responsabili delle
      funzioni di controllo), se è soggetta a requisiti di idoneità (DM 169/2020: direttore generale,
      responsabili delle funzioni di controllo, responsabile della divisione Finanza), e gli obblighi
      formativi del ruolo. Chi sta in una funzione di controllo porta il vincolo di indipendenza.
  D2  «Obbligatoria» vale solo per gli obblighi di legge o di vigilanza del ruolo (OBBLIGHI qui sotto, con la
      norma e la validità). Ogni altra assegnazione è formazione di sviluppo: non obbligatoria.
  D3  Ogni persona in forza ha un'assegnazione obbligatoria per ogni obbligo del suo ruolo, sul percorso
      dell'obbligo. È completata se c'è un completamento valido (di un modulo equivalente, entro la
      validità); altrimenti, per una persona su undici circa (scelta deterministica), resta aperta con una
      scadenza, passata per poco meno della metà di queste; per gli altri c'è un completamento nuovo, entro la
      validità e non prima dell'ingresso nel ruolo. Chi è entrato nel ruolo da meno di sei mesi e non ha un
      completamento valido di un obbligo del ruolo ha sei mesi dall'ingresso; chi è nel ruolo da più tempo l'ha già
      completato più spesso (in proporzione ai giorni passati).
  D4  I requisiti formativi delle posizioni seguono la stessa matrice: obbligatori solo i percorsi degli
      obblighi del ruolo; gli altri restano come consigliati.
"""
from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

QUI = Path(__file__).resolve().parent
DATI = QUI / "dati"
OGGI = date(2026, 12, 13)
RTL = "86ba7a65-217f-48ba-8ce5-5c09b40a66b0"

TESTE = {"VERTICE", "DIVISIONE", "DIREZIONE", "FUNZIONE_CONTROLLO", "UFFICIO", "UFFICIO_FILIALE", "FILIALE", "AREA"}
VENDITA = ("Consulente", "Gestore Piccole", "Gestore Clientela", "Private", "Ufficio Consulenza", "Direttore di Filiale",
           "Coordinatore territoriale")


def vende(p):
    return any(t in p["titolo"] for t in VENDITA)


# codice, nome del percorso, norma, validità in mesi, modulo da assegnare, moduli equivalenti, a chi tocca, legato al ruolo
OBBLIGHI = [
    ("AML_GENERALE", "Antiriciclaggio: formazione periodica", "D.Lgs. 231/2007, art. 16; Disposizioni Banca d'Italia del 26/3/2019",
     12, "TJB-FOR_AML_FORMAZIONE_GENERALE", ["CRS-rtl-bank-9", "BANK-LM-AML", "BANK-CL-AML"], lambda p: True, False),
    ("PRIVACY", "Protezione dei dati personali", "Reg. UE 2016/679, artt. 29 e 32",
     24, "TJB-FOR_PRIVACY_GDPR", ["CRS-rtl-bank-5", "GDPR-BANK-001"], lambda p: True, False),
    ("SICUREZZA_LAVORO", "Sicurezza sul lavoro: formazione generale e specifica", "D.Lgs. 81/2008, art. 37; Accordo Stato-Regioni",
     60, "TJB-FOR_SICUREZZA_GENERALE", ["CRS-rtl-bank-3", "TJB-FOR_SICUREZZA_SPECIFICA_RISCHIO_BASSO"], lambda p: True, False),
    ("SICUREZZA_ICT", "Consapevolezza sui rischi informatici", "Reg. UE 2022/2554 (DORA), art. 13, c. 6",
     12, "CRS-rtl-bank-12", ["CYBER-FIN-001", "BANK-LM-CYBFIN", "BANK-CL-CYBFIN"], lambda p: True, False),
    ("MOG231", "Modello di organizzazione e controllo 231", "D.Lgs. 231/2001, artt. 6 e 7",
     36, "TJB-FOR_MOG231_ODV", [], lambda p: True, False),
    ("AML_SPORTELLO", "Antiriciclaggio operativo per la rete", "D.Lgs. 231/2007, artt. 17-24 (adeguata verifica)",
     12, "TJB-FOR_ANTIRICICLAGGIO_OPERATIVO_SPORTELLO", ["AML-102", "KYC-101"], lambda p: p["rete"] or p["natura"] == "SPORTELLO", True),
    ("ANTIRAPINA", "Sicurezza fisica e comportamento in caso di rapina", "Protocollo d'intesa ABI-Prefetture sulla sicurezza anticrimine",
     36, "TJB-FOR_ANTIRAPINA_SICUREZZA_FISICA", [], lambda p: p["rete"], True),
    ("MIFID", "MiFID II: conoscenze e competenze per la consulenza", "Orientamenti ESMA 2015/1886; Reg. Consob 20307/2018, artt. 78-82",
     12, "TJB-FOR_MIFID_CONSULENZA_INVESTIMENTI", ["BANK-CL-MIFID", "BANK-LM-MIFID", "MIFID2-001"], vende, True),
    ("IVASS", "Distribuzione assicurativa: aggiornamento professionale", "Reg. IVASS 40/2018, art. 89 (aggiornamento di 30 ore)",
     12, "TJB-FOR_IVASS_SEZ_E_RUI", [], vende, True),
    ("PREPOSTO", "Formazione del preposto", "D.Lgs. 81/2008, art. 37, c. 7 e 7-ter",
     24, "TJB-FOR_PREPOSTO", [], lambda p: p["natura"] in TESTE, True),
    ("CONTROLLI_INTERNI", "Sistema dei controlli interni e funzioni di controllo", "Circ. Banca d'Italia 285/2013, Parte I, Tit. IV, Cap. 3",
     36, "TJB-FOR_SISTEMA_CONTROLLI_INTERNI", ["BANK-CL-AUDIT", "BANK-LM-AUDIT"], lambda p: bool(p["cf"]), True),
    ("AML_RESPONSABILE", "Antiriciclaggio specialistico per il responsabile della funzione", "Disposizioni Banca d'Italia del 26/3/2019, Parte I, Sez. III",
     12, "TJB-FOR_AML_RESPONSABILE_FUNZIONE", ["CAMS-001"], lambda p: p["cf"] == "ANTIRICICLAGGIO" and p["natura"] in TESTE, True),
    ("RESILIENZA_ICT", "Resilienza operativa digitale per il personale IT", "Reg. UE 2022/2554 (DORA), artt. 5-13",
     12, "TJB-FOR_DORA_ICT_RISK", ["TJB-FOR_CYBERSECURITY_IT"], lambda p: p["it"], True),
    ("AML_ESPONENTE", "Antiriciclaggio per l'esponente con funzioni di gestione", "Disposizioni Banca d'Italia del 26/3/2019, Parte I, Sez. II",
     12, "TJB-FOR_AML_ESPONENTE_ORGANO", [], lambda p: p["natura"] == "VERTICE", True),
]


def leggi(nome):
    return [r.split("|") for r in (DATI / nome).read_text(encoding="utf-8").splitlines() if r.strip()]


def sq(s):
    return "NULL" if s is None or s == "" else "'" + str(s).replace("'", "''") + "'"


def impronta(*parti) -> int:
    return int(hashlib.sha256(":".join(parti).encode()).hexdigest()[:8], 16)


def piu_mesi(d: date, m: int) -> date:
    y, mm = divmod(d.month - 1 + m, 12)
    giorno = min(d.day, 28)
    return date(d.year + y, mm + 1, giorno)


def main() -> int:
    b2a = json.loads((QUI / "modello" / "banca_2a.json").read_text(encoding="utf-8"))
    b2c = json.loads((QUI / "modello" / "banca_2c.json").read_text(encoding="utf-8"))
    U = {u[0]: u for u in leggi("unita.psv")}
    Ucod = {u[1]: u for u in leggi("unita.psv")}
    POS = {p[0]: p for p in leggi("posizioni.psv")}
    MOD = {m[1]: m[0] for m in leggi("moduli.psv")}
    persone = {p[0]: p for p in leggi("persone.psv")}

    def catena(cod):
        u = Ucod.get(cod)
        out = []
        while u is not None and len(out) < 20:
            out.append(u)
            u = U.get(u[4])
        return out

    # D1: posizioni attive
    pos = {}
    for pid, r in POS.items():
        if r[3] != "t":
            continue
        m = b2a["posizioni"].get(r[1])
        if m is None:
            print(f"posizione {r[1]} senza modello 2a", file=sys.stderr)
            return 1
        ch = catena(r[7])
        cf = next((u[5] for u in ch if u[5]), "")
        p = {"id": pid, "codice": r[1], "titolo": m["titolo"], "natura": m["natura"], "cf": cf,
             "rete": any(u[3] == "BRANCH" for u in ch), "it": any(u[1] == "DIV-IT" for u in ch)}
        p["piu_rilevante"] = p["natura"] in {"VERTICE", "DIVISIONE", "FUNZIONE_CONTROLLO"}
        p["idoneita"] = p["natura"] in {"VERTICE", "FUNZIONE_CONTROLLO"} or p["titolo"] == "Responsabile della Divisione Finanza e Amministrazione"
        p["obblighi"] = [o[0] for o in OBBLIGHI if o[6](p)]
        pos[pid] = p
    for o in OBBLIGHI:
        for c in [o[4], *o[5]]:
            if c not in MOD:
                print(f"modulo {c} assente dal catalogo", file=sys.stderr)
                return 1

    # completamenti per persona e modulo
    ev = defaultdict(list)
    for e in leggi("evidenze.psv"):
        if e[3] and e[3] <= OGGI.isoformat():
            ev[(e[1], e[2])].append(e[3])
    # ingresso nel ruolo, per obbligo: si risale la catena degli incarichi contigui finché anche l'incarico
    # precedente portava lo stesso obbligo (il riordino del 4/8/2026 non è un ruolo nuovo, regola di 2a)
    def obblighi_di(cod_pos, cod_unita):
        m = b2a["posizioni"].get(cod_pos)
        if m is None:
            return set()
        ch = catena(cod_unita)
        q = {"natura": m["natura"], "titolo": m["titolo"], "cf": next((u[5] for u in ch if u[5]), ""),
             "rete": any(u[3] == "BRANCH" for u in ch), "it": any(u[1] == "DIV-IT" for u in ch)}
        return {o[0] for o in OBBLIGHI if o[6](q)}

    incarichi = defaultdict(list)
    for a in leggi("assegnazioni.psv"):
        incarichi[a[1]].append(a)

    def nel_ruolo_per(uid, cod):
        ins = sorted(incarichi.get(uid, []), key=lambda a: a[6])
        att = [a for a in ins if a[8] == "ACTIVE"]
        if not att:
            return None
        cur = att[-1]
        while True:
            d = date.fromisoformat(cur[6])
            prima = [a for a in ins if a[7] and date.fromisoformat(a[7]) in (d, d - timedelta(days=1)) and a is not cur]
            prec = next((a for a in prima if cod in obblighi_di(a[2], a[11])), None)
            if prec is None:
                return d
            cur = prec

    OB = {o[0]: o for o in OBBLIGHI}
    righe_obbl, nuove_evid = [], []
    stati = Counter()
    for uid, info in sorted(b2c["persone"].items()):
        p = pos.get(info["posizione"])
        if p is None:
            print(f"persona {uid} su una posizione non attiva", file=sys.stderr)
            return 1
        assunta = date.fromisoformat(persone[uid][3])
        for cod in p["obblighi"]:
            _, nome, norma, val, mod, equiv, _, di_ruolo = OB[cod]
            nel_ruolo = nel_ruolo_per(uid, cod) or assunta
            dal = max(assunta, nel_ruolo) if di_ruolo else assunta
            soglia = piu_mesi(OGGI, -val)
            validi = sorted(d for c in [mod, *equiv] for d in ev.get((uid, MOD[c]), []) if d > soglia.isoformat())
            h = impronta("2d", uid, cod) % 1000
            h2 = impronta("2d-data", uid, cod)
            evid = None
            if validi:
                stato, fatto, scad = "COMPLETED", validi[-1], validi[-1]
            elif di_ruolo and (OGGI - dal).days < 183 and h >= (OGGI - dal).days * 700 // 183:
                # ruolo nuovo: entro 6 mesi dall'ingresso; chi è nel ruolo da più tempo l'ha già fatto più spesso
                stato, fatto, scad = ("IN_PROGRESS" if h2 % 2 else "ASSIGNED"), None, piu_mesi(dal, 6).isoformat()
            elif di_ruolo and (OGGI - dal).days < 183:
                giorno = dal + timedelta(days=14 + h2 % max(1, (OGGI - dal).days - 20))
                stato, fatto, scad = "COMPLETED", giorno.isoformat(), piu_mesi(dal, 6).isoformat()
                evid = "nuova"
                nuove_evid.append((uid, cod, MOD[mod], fatto, 80 + h2 % 21))
            elif h < 90:
                fatto = None
                if h < 40:
                    stato, scad = "OVERDUE", (OGGI - timedelta(days=3 + h2 % 55)).isoformat()
                else:
                    stato, scad = ("IN_PROGRESS" if h2 % 2 else "ASSIGNED"), (OGGI + timedelta(days=12 + h2 % 100)).isoformat()
            else:
                finestra = max(20, min(val * 30 - 20, (OGGI - dal).days - 10))
                giorno = OGGI - timedelta(days=10 + h2 % finestra)
                stato, fatto, scad = "COMPLETED", giorno.isoformat(), giorno.isoformat()
                evid = "nuova"
                nuove_evid.append((uid, cod, MOD[mod], fatto, 80 + h2 % 21))
            stati[(cod, "SCADUTA" if stato == "OVERDUE" else stato)] += 1
            righe_obbl.append((uid, cod, stato, scad, fatto, evid))

    # D2: assegnazioni esistenti oggi obbligatorie
    da_sviluppo = [a[0] for a in leggi("formazione.psv") if a[4] == "true"]
    # D4: requisiti formativi delle posizioni oggi obbligatori
    plr_spenti = [r[1] for r in leggi("percorsi.psv") if r[0] == "plr" and r[4] == "true"]

    modello = {
        "onda": "2d", "oggi": OGGI.isoformat(),
        "obblighi": {o[0]: {"nome": o[1], "norma": o[2], "validita_mesi": o[3], "modulo": o[4], "equivalenti": o[5],
                            "di_ruolo": o[7]} for o in OBBLIGHI},
        "posizioni": {p["codice"]: {k: p[k] for k in ("titolo", "natura", "cf", "rete", "it", "piu_rilevante", "idoneita", "obblighi")}
                      for p in pos.values()},
        "obblighi_persona": {f"{u}:{c}": {"stato": s, "scadenza": d, "fatto": f, "evidenza": e} for u, c, s, d, f, e in righe_obbl},
    }
    (QUI / "modello" / "banca_2d.json").write_text(json.dumps(modello, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    r_ob = ",\n".join(f"  ({sq(o[0])}, {sq(o[1])}, {sq(o[2])}, {o[3]}, {sq(MOD[o[4]])}::uuid, {sq(json.dumps(o[5]))})" for o in OBBLIGHI)
    r_pos = ",\n".join(
        f"  ({sq(p['id'])}::uuid, {sq(json.dumps({'funzione_controllo': p['cf'] or None, 'personale_piu_rilevante': p['piu_rilevante'], 'requisiti_idoneita': p['idoneita'], 'indipendenza': bool(p['cf']), 'obblighi_formativi': p['obblighi'], 'onda': '2d'}, ensure_ascii=False, sort_keys=True))}::jsonb)"
        for p in sorted(pos.values(), key=lambda x: x["codice"]))
    r_plr = ",\n".join(f"  ({sq(p['id'])}::uuid, {sq(c)})" for p in sorted(pos.values(), key=lambda x: x["codice"]) for c in p["obblighi"])
    r_per = ",\n".join(f"  ({sq(u)}::uuid, {sq(c)}, {sq(s)}, DATE {sq(d)}, {'NULL::date' if f is None else 'DATE ' + sq(f)}, {'true' if e else 'false'})"
                       for u, c, s, d, f, e in righe_obbl)
    r_ev = ",\n".join(f"  ({sq(u)}::uuid, {sq(c)}, {sq(m)}::uuid, DATE {sq(d)}, {s})" for u, c, m, d, s in nuove_evid)
    r_svi = ",\n".join(f"  ({sq(i)}::uuid)" for i in da_sviluppo) or "  (NULL::uuid)"
    r_plrs = ",\n".join(f"  ({sq(i)}::uuid)" for i in plr_spenti) or "  (NULL::uuid)"

    testo = (QUI / "2d_vigilanza_formazione.sql.in").read_text(encoding="utf-8")
    for a, b in {"@@OBBLIGHI@@": r_ob, "@@POSIZIONI@@": r_pos, "@@PLR@@": r_plr, "@@PERSONE@@": r_per, "@@EVIDENZE@@": r_ev,
                 "@@SVILUPPO@@": r_svi, "@@PLR_SPENTI@@": r_plrs, "@@N_ATTIVE@@": str(len(pos)),
                 "@@N_PERSONE@@": str(len(b2c["persone"])), "@@N_SVILUPPO@@": str(len(da_sviluppo))}.items():
        testo = testo.replace(a, b)
    (QUI / "2d_vigilanza_formazione.sql").write_text(testo, encoding="utf-8")

    aperti = sum(n for (c, s), n in stati.items() if s != "COMPLETED")
    print(f"posizioni {len(pos)} (più rilevanti {sum(p['piu_rilevante'] for p in pos.values())}, idoneità {sum(p['idoneita'] for p in pos.values())}, "
          f"funzione di controllo {sum(bool(p['cf']) for p in pos.values())}), obblighi persona {len(righe_obbl)} "
          f"(aperti {aperti}, di cui scaduti {sum(n for (c, s), n in stati.items() if s == 'SCADUTA')}), completamenti nuovi {len(nuove_evid)}, "
          f"assegnazioni che diventano di sviluppo {len(da_sviluppo)}, requisiti formativi non più obbligatori {len(plr_spenti)}")
    per = Counter(c for _, c, *_ in righe_obbl)
    print("per obbligo:", dict(sorted(per.items())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
