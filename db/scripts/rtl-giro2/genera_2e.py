#!/usr/bin/env python3
"""Giro 2, onda 2e: la voce della persona, la successione, la carriera e le uscite di RTL Bank coerenti coi fatti.

Legge la fotografia (dati/valutazioni.psv, testi_valutazioni.psv, raccomandazioni_compenso.psv,
obiettivi_carriera.psv, successione.psv, uscite.psv, assegnazioni.psv, persone.psv, posizioni.psv, unita.psv,
requisiti.psv) e i modelli delle onde 2a, 2b, 2c e 2d, e scrive modello/banca_2e.json e
2e_voce_successione_uscite.sql (da 2e_voce_successione_uscite.sql.in).

Regole:
  E1  Ogni valutazione chiusa ha testi che vengono dai fatti della persona in quel periodo: punti di forza e
      aree di miglioramento dalle competenze del suo ruolo di allora (sopra o sotto il livello richiesto,
      onda 2c) e dai voti «obiettivi» e «competenze»; il commento del capo dal voto complessivo e dal
      potenziale (nine box dell'onda 2b); il piano di sviluppo dalle competenze sotto livello, dagli obblighi
      formativi aperti (onda 2d, solo nel semestrale 2026) e dall'obiettivo di carriera; le aspirazioni
      dall'obiettivo di carriera approvato o proposto e dal piano di successione (annuale 2025 e semestrale
      2026), altrimenti dal ruolo. Tutto in italiano. Non cambia voti, caselle, date e stati.
  E2  Ogni raccomandazione di compenso dice il suo perché: aumento, importo, esito e la valutazione annuale
      su cui poggia (l'ultima chiusa prima dell'inizio del periodo). Non cambia esiti e importi.
  E3  Un obiettivo di carriera approvato o in attesa è una crescita (regola di Enzo del 7/12): una posizione
      con fascia più bassa di quella attuale non lo è, e nemmeno una di pari fascia per chi è già
      responsabile (fasce MG ed EX). Questi diventano «respinti», con la ragione scritta.
  E4  La prontezza di un candidato alla successione segue i fatti: quanti gradini di famiglia separano la sua
      fascia da quella della posizione (professionale, quadro direttivo, dirigente) e il talento
      dell'annuale 2025 (voto complessivo e potenziale). Due gradini: al massimo «entro due anni»; potenziale
      basso: al massimo «entro un anno». Chi cambia
      prontezza ha una valutazione nuova della prontezza, del 10/12/2026 (revisione annuale dei piani).
  E5  Ogni uscita ha il suo giudizio (sys_employment_exit_assessments) PROPOSTO: categoria dal motivo di
      cessazione, rimpianta se volontaria con l'ultima valutazione annuale da 3,5 in su (senza valutazione
      non si dice), con la ragione scritta. Lo conferma una persona dalla piattaforma (ADR-0063 D3: un giudizio nasce proposto, e la
      conferma la scrive il database con chi e quando): lo script non conferma niente.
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
DATA_PRONTEZZA = "2026-12-10"

FAMIGLIA = {"SP": 0, "PR": 0, "IT": 0, "MG": 1, "EX": 2}
LIVELLI = ["NOT_READY", "READY_2_YEARS", "READY_1_YEAR", "READY_6_MONTHS", "READY_NOW"]
PAROLA_PRONTEZZA = {"READY_NOW": "pronto ora", "READY_6_MONTHS": "pronto entro sei mesi", "READY_1_YEAR": "pronto entro un anno",
                    "READY_2_YEARS": "pronto entro due anni", "NOT_READY": "non ancora pronto"}
PUNTEGGIO = {"READY_NOW": 90, "READY_6_MONTHS": 80, "READY_1_YEAR": 70, "READY_2_YEARS": 55, "NOT_READY": 35}
LIV_REQ = {"NOVICE": "base", "BASIC": "base", "COMPETENT": "competente", "PROFICIENT": "esperto", "EXPERT": "avanzato", "MASTER": "avanzato"}
CATEGORIA = {"DIMISSIONI_VOLONTARIE": "VOLONTARIA", "PENSIONAMENTO": "PENSIONE", "RISOLUZIONE_CONSENSUALE": "ALTRO",
             "LICENZIAMENTO": "INVOLONTARIA", "FINE_CONTRATTO": "FINE_TERMINE"}
MOTIVO = {"DIMISSIONI_VOLONTARIE": "dimissioni volontarie", "PENSIONAMENTO": "pensionamento", "RISOLUZIONE_CONSENSUALE": "risoluzione consensuale",
          "LICENZIAMENTO": "licenziamento", "FINE_CONTRATTO": "fine del contratto a termine"}

AMBITO = {
    "SPORTELLO": "operatività di sportello", "UFFICIO_FILIALE": "coordinamento dell'ufficio di filiale", "FILIALE": "guida della filiale",
    "AREA": "coordinamento delle filiali dell'area", "PROFESSIONALE": "attività specialistica", "INFORMATICA": "sviluppo dei sistemi",
    "UFFICIO": "gestione dell'ufficio", "DIREZIONE": "guida della direzione", "DIVISIONE": "guida della divisione",
    "FUNZIONE_CONTROLLO": "presidio della funzione di controllo", "VERTICE": "guida della banca",
}
POT = {1: "LOW", 2: "MEDIUM", 3: "HIGH"}
NELL = {
    "SPORTELLO": "nell'operatività di sportello", "UFFICIO_FILIALE": "nel coordinamento dell'ufficio di filiale", "FILIALE": "nella guida della filiale",
    "AREA": "nel coordinamento delle filiali dell'area", "PROFESSIONALE": "nell'attività specialistica", "INFORMATICA": "nello sviluppo dei sistemi",
    "UFFICIO": "nella gestione dell'ufficio", "DIREZIONE": "nella guida della direzione", "DIVISIONE": "nella guida della divisione",
    "FUNZIONE_CONTROLLO": "nel presidio della funzione di controllo", "VERTICE": "nella guida della banca",
}


def leggi(nome: str) -> list[list[str]]:
    with open(DATI / nome, encoding="utf-8") as f:
        return [r.rstrip("\n").split("|") for r in f if r.strip()]


def sq(s):
    return "NULL" if s is None or s == "" else "'" + str(s).replace("'", "''") + "'"


def h(*parti) -> int:
    return int(hashlib.sha256(":".join(parti).encode()).hexdigest()[:8], 16)


def scegli(lista, *parti):
    return lista[h(*parti) % len(lista)]


def v(x: float) -> str:
    return f"{x:.2f}".replace(".", ",")


def euro(x: float) -> str:
    s = f"{x:,.2f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def cap(s: str) -> str:
    return s[:1].upper() + s[1:]


def it_data(d: str) -> str:
    a, m, g = d.split("-")
    return f"{int(g)}/{int(m)}/{a}"


def main() -> int:
    b2a = json.loads((QUI / "modello" / "banca_2a.json").read_text(encoding="utf-8"))
    b2b = json.loads((QUI / "modello" / "banca_2b.json").read_text(encoding="utf-8"))
    b2c = json.loads((QUI / "modello" / "banca_2c.json").read_text(encoding="utf-8"))
    b2d = json.loads((QUI / "modello" / "banca_2d.json").read_text(encoding="utf-8"))
    P2 = b2a["posizioni"]
    F = b2a["fasce_keur"]
    POS = {p[0]: p for p in leggi("posizioni.psv")}
    persone = {p[0]: p for p in leggi("persone.psv")}
    nome_skill = {r[2]: r[7] for r in leggi("requisiti.psv")}
    titoli = b2c["titoli"]

    incarichi = defaultdict(list)
    for a in leggi("assegnazioni.psv"):
        incarichi[a[1]].append(a)
    attiva = {u: next((a[2] for a in l if a[8] == "ACTIVE"), None) for u, l in incarichi.items()}

    def codice_al(uid: str, giorno: str) -> str | None:
        ok = [a for a in incarichi.get(uid, []) if a[6] <= giorno and (not a[7] or a[7] >= giorno)]
        if not ok:
            ok = [a for a in incarichi.get(uid, []) if a[6] <= giorno]
        return max(ok, key=lambda a: a[6])[2] if ok else None

    VAL = [r for r in leggi("valutazioni.psv")]
    TESTI = {t[0]: t for t in leggi("testi_valutazioni.psv")}
    caselle = b2b["caselle"]
    stato_dopo = b2b["stato_valutazione"]
    per_persona = defaultdict(dict)
    for r in VAL:
        per_persona[r[1]][(r[3], r[5])] = r

    # E3: obiettivi di carriera
    tgt_rows = [o for o in leggi("obiettivi_carriera.psv") if o[0] == "target"]
    unita = {u[1]: u for u in leggi("unita.psv")}
    tgt_nuovi, crescita = {}, defaultdict(list)
    for o in tgt_rows:
        uid, tp = o[2], POS[o[3]][1]
        cp = attiva.get(uid)
        if not cp or o[4] == "REJECTED":
            continue
        fa, fb = P2[cp]["fascia"], P2[tp]["fascia"]
        a, b = F[fa][1], F[fb][1]
        if b < a * 0.95:
            nota = (f"Non è una crescita: «{P2[tp]['titolo']}» è in fascia {fb}, sotto la fascia attuale {fa}. "
                    "In carriera si propone solo crescita professionale e retributiva.")
        elif b <= a * 1.05 and fa[:2] in ("MG", "EX"):
            nota = (f"Non è una crescita: «{P2[tp]['titolo']}» è in fascia {fb}, pari alla fascia attuale {fa}; per chi è "
                    "già responsabile si propone solo il ruolo superiore.")
        else:
            crescita[uid].append((o[4] == "APPROVED", b, tp, o[3]))
            continue
        tgt_nuovi[o[1]] = {"stato": "REJECTED", "nota": nota, "revisore": o[5] or None}

    # E4: successione
    S = leggi("successione.psv")
    pools = {s[1]: s for s in S if s[0] == "pool"}
    pronti_ultimi = {}
    for s in S:
        if s[0] == "ready":
            if s[2] not in pronti_ultimi or s[5] > pronti_ultimi[s[2]][0]:
                pronti_ultimi[s[2]] = (s[5], s[4])
    cand_nuovi, nel_pool = {}, defaultdict(list)
    for c in (s for s in S if s[0] == "cand"):
        uid = c[3]
        cp = attiva.get(uid)
        pp = POS[pools[c[2]][2]][1]
        a25 = per_persona[uid].get(("ANNUAL", "2025-12-31"))
        voto = float(a25[7]) if a25 and a25[7] else 0.0
        pot = POT[caselle[a25[0]][1]] if a25 else "LOW"
        gradini = FAMIGLIA[P2[pp]["fascia"][:2]] - FAMIGLIA[P2[cp]["fascia"][:2]] if cp else 9
        if P2[pp]["fascia"] == "EX-1" and P2[cp]["fascia"] == "EX-2":
            gradini = 1
        punti = voto + {"HIGH": 0.5, "MEDIUM": 0.0, "LOW": -0.5}[pot]
        liv = ("READY_NOW" if punti >= 4.3 else "READY_6_MONTHS" if punti >= 3.8 else "READY_1_YEAR" if punti >= 3.3
               else "READY_2_YEARS" if punti >= 2.8 else "NOT_READY")
        if gradini >= 2 and LIVELLI.index(liv) > LIVELLI.index("READY_2_YEARS"):
            liv = "READY_2_YEARS" if punti >= 3.3 else "NOT_READY"
        if pot == "LOW" and LIVELLI.index(liv) > LIVELLI.index("READY_1_YEAR"):
            liv = "READY_1_YEAR"
        if gradini <= 0:
            liv = "NOT_READY"
        motivo = (f"Annuale 2025: voto {v(voto)}, potenziale {pot.lower().replace('high', 'alto').replace('medium', 'medio').replace('low', 'basso')}; "
                  f"da {P2[cp]['fascia']} a {P2[pp]['fascia']} ({gradini} {'gradino' if gradini == 1 else 'gradini'} di famiglia)")
        nel_pool[uid].append((P2[pp]["titolo"], liv))
        if liv != c[5] or (pronti_ultimi.get(c[1], ("", ""))[1] != liv):
            cand_nuovi[c[1]] = {"prima": c[5], "dopo": liv, "motivo": motivo, "persona": uid}

    # dati per i testi
    obblighi_aperti = defaultdict(list)
    for k, o in b2d["obblighi_persona"].items():
        if o["stato"] != "COMPLETED":
            uid, cod = k.split(":")
            obblighi_aperti[uid].append((o["scadenza"], b2d["obblighi"][cod]["nome"]))

    def obiettivo(uid):
        c = sorted(crescita.get(uid, []), key=lambda x: (not x[0], x[1]))
        return c[0] if c else None

    testi = {}
    for r in VAL:
        rid, uid, tipo, fine = r[0], r[1], r[3], r[5]
        if stato_dopo.get(rid, r[6]) != "COMPLETED" or fine > OGGI.isoformat():
            continue
        cod = codice_al(uid, fine) or attiva.get(uid)
        tit = P2[cod]["titolo"] if cod else "ruolo attuale"
        nat = P2[cod]["natura"] if cod else "PROFESSIONALE"
        voto = float(r[7] or 0)
        ob = float(r[8] or voto)
        co = float(r[9] or voto)
        pot = POT[caselle[rid][1]]
        req = titoli.get(tit, {}).get("essenziali", [])
        recente = fine >= "2025-12-31"
        sotto = set(b2c["persone"].get(uid, {}).get("sotto_livello", [])) if recente and attiva.get(uid) == cod else set()
        forti = [q for q in req if q["skill"] not in sotto]
        deboli = [q for q in req if q["skill"] in sotto]
        if not deboli and req and co < 3.2:
            deboli = [scegli(req, "debole", rid)]
            forti = [q for q in forti if q is not deboli[0]]
        f1 = scegli(forti, "f1", rid)["nome"] if forti else AMBITO[nat]
        f2 = scegli([q for q in forti if q["nome"] != f1] or [{"nome": AMBITO[nat]}], "f2", rid)["nome"]
        # punti di forza
        if co >= 4.2:
            cl = scegli(["è un punto di riferimento per i colleghi", "porta qualità oltre ciò che il ruolo chiede", "lavora con piena autonomia"], "cf", rid)
        elif co >= 3.5:
            cl = scegli(["padronanza piena e costante", "affidabilità nelle situazioni complesse", "autonomia nelle attività del ruolo"], "cf", rid)
        elif co >= 2.8:
            cl = scegli(["solidità nelle attività quotidiane", "precisione nelle attività ricorrenti", "continuità nel lavoro"], "cf", rid)
        else:
            cl = scegli(["una base su cui costruire", "impegno costante", "disponibilità verso i colleghi"], "cf", rid)
        forza = f"{cap(f1)} e {f2}: {cl}. Obiettivi raggiunti a {v(ob)} su 5."
        # aree di miglioramento
        if deboli:
            d = deboli[0]
            area = f"Portare «{d['nome']}» al livello {LIV_REQ.get(d['livello'], 'richiesto')} che il ruolo di {tit} chiede."
        elif ob < co:
            area = scegli([f"Tradurre le competenze in risultati più misurabili sugli obiettivi ({v(ob)} su 5).",
                           f"Pianificare meglio il lavoro per chiudere gli obiettivi nei tempi ({v(ob)} su 5)."], "am", rid)
        else:
            area = scegli(["Allargare lo sguardo oltre il proprio ambito, con più iniziativa verso le altre strutture.",
                           f"Condividere di più ciò che sa con la squadra, {NELL[nat]}.",
                           "Delegare di più e dare più spazio ai colleghi meno esperti."], "am", rid)
        # commento del capo
        anno = "semestre" if tipo == "MID_YEAR" else "anno"
        if voto < 2.5:
            com = f"Un {anno} sotto le attese ({v(voto)}). Serve un piano di recupero con verifiche frequenti, a partire dalle aree indicate."
        elif voto < 3.2:
            com = scegli([f"Un {anno} in linea con le attese ({v(voto)}), con margini chiari di crescita nel ruolo.",
                          f"Prestazione in linea con le attese ({v(voto)}): continuità sul lavoro ordinario, da rafforzare sugli obiettivi."], "cm", rid)
        elif voto < 4.0:
            com = scegli([f"Un buon {anno} ({v(voto)}), sopra le attese su più obiettivi.",
                          f"Prestazione sopra le attese ({v(voto)}), con risultati costanti nel {anno}."], "cm", rid)
        else:
            com = scegli([f"Un {anno} eccellente ({v(voto)}): risultati oltre le attese e un contributo visibile alla struttura.",
                          f"Prestazione eccellente ({v(voto)}), tra le migliori della struttura nel {anno}."], "cm", rid)
        com += " " + {"HIGH": "Potenziale alto: pronto per responsabilità più ampie.",
                      "MEDIUM": "Potenziale da consolidare nel ruolo attuale.",
                      "LOW": "Potenziale da sviluppare, con obiettivi vicini al ruolo."}[pot]
        # piano di sviluppo e aspirazioni
        voci = []
        if deboli:
            voci.append(f"formazione e affiancamento su «{deboli[0]['nome']}»")
        else:
            voci.append(f"consolidare «{f1}» e farne un riferimento per la squadra")
        if tipo == "MID_YEAR" and fine == "2026-06-30":
            for scad, nome in sorted(obblighi_aperti.get(uid, []))[:2]:
                voci.append(f"completare la formazione obbligatoria «{nome}» entro il {it_data(scad)}")
        obj = obiettivo(uid) if recente else None
        pool = nel_pool.get(uid, []) if recente else []
        if obj:
            voci.append(f"prepararsi al ruolo di «{P2[obj[2]]['titolo']}» con un progetto in affiancamento al suo responsabile")
        elif pot == "HIGH":
            voci.append("un progetto trasversale con un'altra struttura, per misurare il potenziale")
        piano = "; ".join(f"{i}) {x}" for i, x in enumerate(voci, 1)) + "."
        piano = cap(piano)
        if obj:
            asp = f"Crescere verso «{P2[obj[2]]['titolo']}» (fascia {P2[obj[2]]['fascia']})."
        elif pot == "HIGH" and nat not in ("VERTICE",):
            asp = f"Assumere più responsabilità {NELL[nat]}, verso un ruolo di coordinamento."
        else:
            asp = scegli([f"Consolidare il ruolo di {tit} e approfondire «{f1}».",
                          f"Restare nel ruolo di {tit}, crescendo in autonomia e competenza."], "as", rid)
        if pool:
            t, liv = pool[0]
            asp += f" È nel piano di successione per «{t}» ({PAROLA_PRONTEZZA[liv]})."
        testi[rid] = {"forza": forza, "migliorare": area, "commento": com, "piano": piano, "aspirazioni": asp}

    # E2: raccomandazioni di compenso
    racc = {}
    for c in leggi("raccomandazioni_compenso.psv"):
        uid, inizio, esito, imp = c[1], c[3], c[5], c[6]
        try:
            pct = json.loads(c[8]).get("legacy", {}).get("increase_percent")
        except json.JSONDecodeError:
            pct = None
        prec = sorted((k[1], r) for k, r in per_persona[uid].items() if k[0] == "ANNUAL" and k[1] < inizio)
        cosa = f"Aumento di merito del {v(float(pct))}%" if pct is not None else "Aumento di merito"
        if pct is not None and float(pct) == 0:
            cosa = "Nessun aumento di merito"
        elif imp:
            cosa += f" ({euro(float(imp))} euro l'anno)"
        esiti = {"APPROVED": "approvato", "PROPOSED": "proposto dal capo, in attesa di decisione", "REJECTED": "respinto",
                 "ADJUSTED": "approvato con un importo corretto", "SUPPRESSED_BY_GATE": "fermato dai controlli"}
        base = (f"sulla base dell'annuale {prec[-1][0][:4]} (voto {v(float(prec[-1][1][7]))})" if prec and prec[-1][1][7]
                else "senza una valutazione annuale chiusa prima del periodo")
        testo = f"{cosa}, dal {it_data(inizio)}: {esiti.get(esito, esito.lower())}, {base}."
        if esito == "REJECTED" and prec and prec[-1][1][7] and float(prec[-1][1][7]) < 3.0:
            testo += " Il voto è sotto le attese."
        elif esito == "REJECTED":
            testo += " Il budget di merito del periodo era esaurito."
        racc[c[0]] = testo

    # E5: uscite
    uscite = {}
    for u in leggi("uscite.psv"):
        uid, data, motivo = u[0], u[2], u[3]
        ann = sorted((k[1], r) for k, r in per_persona[uid].items() if k[0] == "ANNUAL" and k[1] <= data)
        ult = float(ann[-1][1][7]) if ann and ann[-1][1][7] else None
        cat = CATEGORIA.get(motivo, "ALTRO")
        rimp = (ult >= 3.5) if (cat == "VOLONTARIA" and ult is not None) else None
        ragione = f"Cessazione per {MOTIVO.get(motivo, motivo.lower())} il {it_data(data)}."
        ragione += (f" Ultima valutazione annuale {v(ult)}." if ult is not None else " Nessuna valutazione annuale prima dell'uscita.")
        if rimp is not None:
            ragione += " Uscita rimpianta." if rimp else " Uscita non rimpianta."
        elif cat == "VOLONTARIA":
            ragione += " Se sia rimpianta lo decide chi conferma il giudizio."
        uscite[uid] = {"data": data, "categoria": cat, "rimpianta": rimp, "ragione": ragione}

    modello = {"onda": "2e", "oggi": OGGI.isoformat(), "testi": testi, "raccomandazioni": racc, "obiettivi_carriera": tgt_nuovi,
               "successione": cand_nuovi, "uscite": uscite}
    (QUI / "modello" / "banca_2e.json").write_text(json.dumps(modello, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    r_rev = ",\n".join(f"  ({sq(k)}::uuid, {sq(t['forza'])}, {sq(t['migliorare'])}, {sq(t['commento'])}, {sq(t['piano'])}, {sq(t['aspirazioni'])})"
                       for k, t in sorted(testi.items()))
    r_racc = ",\n".join(f"  ({sq(k)}::uuid, {sq(t)})" for k, t in sorted(racc.items()))
    r_tgt = ",\n".join(f"  ({sq(k)}::uuid, {sq(t['stato'])}, {sq(t['nota'])})" for k, t in sorted(tgt_nuovi.items())) or "  (NULL::uuid, NULL, NULL)"
    r_cand = ",\n".join(f"  ({sq(k)}::uuid, {sq(t['dopo'])}, {PUNTEGGIO[t['dopo']]}, {sq(t['motivo'])})" for k, t in sorted(cand_nuovi.items())) \
        or "  (NULL::uuid, NULL, NULL, NULL)"
    r_usc = ",\n".join(f"  ({sq(k)}::uuid, DATE {sq(t['data'])}, {sq(t['categoria'])}, {'NULL' if t['rimpianta'] is None else str(t['rimpianta']).lower()}, "
                       f"{sq(t['ragione'])})" for k, t in sorted(uscite.items()))
    testo = (QUI / "2e_voce_successione_uscite.sql.in").read_text(encoding="utf-8")
    for a, b in {"@@TESTI@@": r_rev, "@@RACCOMANDAZIONI@@": r_racc, "@@OBIETTIVI@@": r_tgt, "@@CANDIDATI@@": r_cand, "@@USCITE@@": r_usc,
                 "@@N_TESTI@@": str(len(testi)), "@@N_RACC@@": str(len(racc)), "@@N_USCITE@@": str(len(uscite)),
                 "@@DATA_PRONTEZZA@@": DATA_PRONTEZZA}.items():
        testo = testo.replace(a, b)
    (QUI / "2e_voce_successione_uscite.sql").write_text(testo, encoding="utf-8")

    print(f"testi di {len(testi)} valutazioni ({len({t['commento'] for t in testi.values()})} commenti diversi, "
          f"{len({t['piano'] for t in testi.values()})} piani diversi), raccomandazioni {len(racc)}, obiettivi di carriera respinti {len(tgt_nuovi)}, "
          f"candidati con prontezza nuova {len(cand_nuovi)} ({dict(Counter((c['prima'], c['dopo']) for c in cand_nuovi.values()))}), uscite {len(uscite)} "
          f"(rimpiante {sum(1 for u in uscite.values() if u['rimpianta'])})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
