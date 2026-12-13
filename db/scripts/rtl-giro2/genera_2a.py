#!/usr/bin/env python3
"""Giro 2, onda 2a: dal modello della banca allo script 2a_carriera_fasce.sql.

Legge la fotografia in sola lettura della produzione (dati/*.psv, prodotta da fotografia.sql)
e scrive:
  - modello/banca_2a.json  la «risposta giusta» dell'onda 2a: natura, fascia e livelli attesi
                           di ogni posizione, eccezioni dichiarate di ogni persona, movimento
                           di ogni incarico;
  - 2a_carriera_fasce.sql  lo script idempotente con giornale che porta il database a quello stato.

Regole (dichiarate qui, una volta sola; il dettaglio in LEGGIMI.md):
  R1  La retribuzione è un fatto: busta paga e contratto non si toccano. Il livello CCNL resta
      quello del contratto (allineamento A1 dell'11/11/2026).
  R2  La fascia è della posizione (I1). La natura della posizione (vertice, divisione, funzione
      di controllo, direzione, ufficio, filiale, sportello, professionale, informatica) fissa la
      famiglia di fasce e l'intervallo di livelli atteso. Per le posizioni di responsabilità la
      fascia è fissa; per quelle professionali il grado della famiglia è quello che contiene la
      retribuzione di chi la ricopre (o l'ha ricoperta), con il punto medio più vicino.
  R3  Quando livello o retribuzione della persona non stanno in ciò che la posizione attende,
      non si corregge niente: si dichiara l'eccezione con il motivo (contratto, metadata giro2).
  R4  Ogni passaggio da un incarico al successivo ha un movimento (riorganizzazione, promozione,
      laterale, discesa) misurato sulla natura dell'incarico e sulla retribuzione della persona prima
      e dopo (più dell'8%), e un evento di carriera datato.
  R5  Un incarico non comincia prima dell'assunzione; l'evento HIRE porta la data di assunzione.

Deterministico: nessun numero casuale. Rieseguire con la stessa fotografia dà gli stessi file.
"""
from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

QUI = Path(__file__).resolve().parent
DATI = QUI / "dati"

# Fasce di RTL in migliaia di euro (min, medio, max), misurate il 13/12/2026; lo script
# controlla che coincidano con il database prima di scrivere.
FASCE = {
    "SP-2": (24, 28, 34), "SP-1": (28, 34, 42),
    "PR-3": (32, 40, 50), "PR-2": (42, 52, 65), "PR-1": (55, 67, 82),
    "IT-3": (35, 45, 58), "IT-2": (50, 65, 85), "IT-1": (75, 95, 120),
    "MG-2": (65, 80, 100), "MG-1": (85, 105, 130),
    "EX-2": (120, 150, 190), "EX-1": (180, 220, 280),
}
LIVELLI = ["3A1L", "3A2L", "3A3L", "3A4L", "QD1", "QD2", "QD3", "QD4", "Dirigente"]

# Natura -> (fasce candidate, livello minimo, livello massimo, descrizione)
NATURE = {
    "VERTICE": (["EX-1"], "Dirigente", "Dirigente", "Direzione generale"),
    "DIVISIONE": (["EX-2"], "Dirigente", "Dirigente", "Responsabile di divisione"),
    "FUNZIONE_CONTROLLO": (["EX-2"], "Dirigente", "Dirigente", "Responsabile di funzione aziendale di controllo"),
    "DIREZIONE": (["MG-2"], "QD3", "Dirigente", "Responsabile di direzione"),
    "AREA": (["MG-2"], "QD3", "Dirigente", "Coordinamento territoriale"),
    "FILIALE": (["MG-2"], "QD3", "QD4", "Direzione di filiale"),
    "UFFICIO": (["MG-2"], "QD2", "QD4", "Responsabile di ufficio"),
    "UFFICIO_FILIALE": (["PR-1"], "QD1", "QD3", "Responsabile di ufficio di filiale"),
    "SPORTELLO": (["SP-1", "PR-3"], "3A1L", "3A2L", "Sportello e operatività di base"),
    "INFORMATICA": (["IT-3", "IT-2", "IT-1"], None, None, "Professionale informatica"),
    "PROFESSIONALE": (["PR-3", "PR-2", "PR-1"], None, None, "Professionale"),
}
# Livelli attesi per grado, per le nature a grado variabile.
LIVELLI_GRADO = {
    "SP-1": ("3A1L", "3A2L"), "PR-3": ("3A1L", "3A3L"), "PR-2": ("3A2L", "3A4L"), "PR-1": ("3A3L", "QD2"),
    "IT-3": ("3A1L", "3A3L"), "IT-2": ("3A3L", "QD2"), "IT-1": ("QD2", "QD4"),
}
RANGO_NATURA = {"SPORTELLO": 1, "PROFESSIONALE": 1, "INFORMATICA": 1, "UFFICIO_FILIALE": 2, "UFFICIO": 3,
                "FILIALE": 4, "AREA": 4, "DIREZIONE": 4, "FUNZIONE_CONTROLLO": 5, "DIVISIONE": 5, "VERTICE": 6}
INFORMATICA = re.compile(r"^(Sistemista|Sviluppatore)")
SPORTELLO = re.compile(r"^(Cassiere|Operatore di Sportello|Addetto)")


def natura(titolo: str, tipo_unita: str) -> str:
    t = titolo.strip()
    if t == "Direttore Generale":
        return "VERTICE"
    if t.startswith("Responsabile della Divisione") or (t.startswith("Direttore ") and t != "Direttore di Filiale"):
        return "DIVISIONE"
    if t.startswith("Responsabile della Funzione"):
        return "FUNZIONE_CONTROLLO"
    if t.startswith("Responsabile della Direzione"):
        return "DIREZIONE"
    if t.startswith("Coordinatore territoriale"):
        return "AREA"
    if t == "Direttore di Filiale":
        return "FILIALE"
    if t.startswith("Responsabile") and tipo_unita == "BRANCH":
        return "UFFICIO_FILIALE"
    if t.startswith("Responsabile"):
        return "UFFICIO"
    if INFORMATICA.match(t):
        return "INFORMATICA"
    if SPORTELLO.match(t):
        return "SPORTELLO"
    return "PROFESSIONALE"


def grado(candidate: list[str], ral: float | None) -> tuple[str, bool]:
    """Fascia per la retribuzione (euro). Restituisce (fascia, contiene)."""
    if len(candidate) == 1 or ral is None:
        f = candidate[len(candidate) // 2] if ral is None and len(candidate) > 1 else candidate[0]
        lo, _, hi = FASCE[f]
        return f, ral is not None and lo * 1000 <= ral <= hi * 1000
    k = ral / 1000
    dentro = [f for f in candidate if FASCE[f][0] <= k <= FASCE[f][2]]
    if dentro:
        return min(dentro, key=lambda f: (abs(FASCE[f][1] - k), f)), True
    return min(candidate, key=lambda f: (min(abs(FASCE[f][0] - k), abs(FASCE[f][2] - k)), f)), False


def leggi(nome: str) -> list[list[str]]:
    return [r.rstrip("\n").split("|") for r in (DATI / nome).read_text(encoding="utf-8").splitlines() if r.strip()]


def sql_str(s: str | None) -> str:
    return "NULL" if s is None else "'" + s.replace("'", "''") + "'"


def main() -> int:
    persone = {r[0]: r for r in leggi("persone.psv")}
    # Blocco 2a0 (decisione di Enzo del 13/12/2026): chi l'allineamento A1 dell'11/11 ha fatto scendere di
    # livello torna a livello e retribuzione di prima. Il modello parte dallo stato dopo 2a0.
    for r in leggi("a1_giornale.psv"):
        uid, liv_prima, ral_prima, liv_ora, ral_ora = r[0], r[1], float(r[2]), r[5], float(r[6])
        if uid in persone and LIVELLI.index(liv_ora) < LIVELLI.index(liv_prima):
            persone[uid][5] = liv_prima
            persone[uid][6] = f"{max(ral_prima, ral_ora):.2f}"
    posizioni = {r[1]: r for r in leggi("posizioni.psv")}
    assegnazioni = leggi("assegnazioni.psv")
    ral_ass = {r[0]: (int(r[1]) if r[1] else None) for r in leggi("ral_assegnazioni.psv")}

    # Retribuzione di riferimento di ogni posizione: chi la ricopre oggi; per le storiche, chi
    # l'ha ricoperta, alla busta paga precedente alla fine dell'incarico (mediana se più d'uno).
    ral_pos: dict[str, list[float]] = defaultdict(list)
    ral_attivi: dict[str, list[float]] = defaultdict(list)  # chi la ricopre oggi vale da solo
    for a in assegnazioni:
        aid, uid, codice, stato = a[0], a[1], a[2], a[8]
        p = persone.get(uid)
        if stato == "ACTIVE" and p and p[6]:
            ral_pos[codice].append(float(p[6]))
            ral_attivi[codice].append(float(p[6]))
        elif ral_ass.get(aid):
            ral_pos[codice].append(float(ral_ass[aid]))
        elif p and p[6]:
            ral_pos[codice].append(float(p[6]))

    # Posizioni vacanti professionali: grado più frequente fra le posizioni con lo stesso titolo.
    modello_pos: dict[str, dict] = {}
    for codice, p in sorted(posizioni.items()):
        titolo, attiva, tipo = p[2], p[3] == "t", p[8]
        nat = natura(titolo, tipo)
        cand, lmin, lmax, descr = NATURE[nat]
        valori = sorted(ral_attivi.get(codice) or ral_pos.get(codice, []))
        ral = valori[len(valori) // 2] if valori else None
        f, _ = grado(cand, ral)
        if lmin is None:
            lmin, lmax = LIVELLI_GRADO[f]
        modello_pos[codice] = {
            "titolo": titolo, "attiva": attiva, "natura": nat, "natura_descrizione": descr,
            "fascia": f, "livello_min": lmin, "livello_max": lmax,
            "fascia_prima": p[4] or None, "ral_riferimento": ral,
        }
    vacanti = [c for c, m in modello_pos.items() if m["ral_riferimento"] is None]
    per_titolo: dict[str, list[str]] = defaultdict(list)
    for c, m in modello_pos.items():
        if m["ral_riferimento"] is not None:
            per_titolo[m["titolo"]].append(m["fascia"])
    for c in vacanti:
        m = modello_pos[c]
        cand = NATURE[m["natura"]][0]
        simili = per_titolo.get(m["titolo"])
        if simili and len(cand) > 1:
            f = max(sorted(set(simili)), key=simili.count)
            m["fascia"] = f
            m["livello_min"], m["livello_max"] = LIVELLI_GRADO[f]
        m["regola_vacante"] = "grado più frequente fra le posizioni con lo stesso titolo" if simili else "grado centrale della famiglia"

    # Eccezioni dichiarate delle persone attive (R3).
    eccezioni: dict[str, list[dict]] = {}
    for uid, p in sorted(persone.items()):
        if p[4] != "ACTIVE" or not p[9]:
            continue
        m = modello_pos[p[9]]
        livello, ral = p[5], float(p[6])
        lista = []
        i, lo, hi = LIVELLI.index(livello), LIVELLI.index(m["livello_min"]), LIVELLI.index(m["livello_max"])
        if i < lo:
            lista.append({"codice": "INQUADRAMENTO_INFERIORE_AL_RUOLO",
                          "motivo": f"Il livello {livello} è sotto il minimo {m['livello_min']} atteso da «{m['titolo']}»: incarico di responsabilità senza inquadramento corrispondente."})
        elif i > hi:
            lista.append({"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO",
                          "motivo": f"Il livello {livello} è sopra il massimo {m['livello_max']} atteso da «{m['titolo']}»: inquadramento ad personam."})
        lo_e, _, hi_e = FASCE[m["fascia"]]
        if ral < lo_e * 1000:
            lista.append({"codice": "RETRIBUZIONE_SOTTO_FASCIA",
                          "motivo": f"La retribuzione annua {int(ral)} euro è sotto il minimo della fascia {m['fascia']} ({lo_e * 1000} euro)."})
        elif ral > hi_e * 1000:
            lista.append({"codice": "RETRIBUZIONE_SOPRA_FASCIA",
                          "motivo": f"La retribuzione annua {int(ral)} euro è sopra il massimo della fascia {m['fascia']} ({hi_e * 1000} euro)."})
        if lista:
            eccezioni[uid] = lista

    # Movimenti (R4).
    per_persona: dict[str, list[list[str]]] = defaultdict(list)
    for a in assegnazioni:
        per_persona[a[1]].append(a)
    movimenti: dict[str, dict] = {}
    for uid, lista in per_persona.items():
        lista.sort(key=lambda a: (a[6], a[0]))
        for prima, dopo in zip(lista, lista[1:]):
            mp, md = modello_pos[prima[2]], modello_pos[dopo[2]]
            # Il movimento si misura sui fatti della persona: la natura dell'incarico (responsabilità) e la
            # retribuzione prima e dopo il passaggio. La fascia della posizione storica non basta: i titoli
            # ereditati dal sistema precedente sono pochi e grossolani.
            r_p, r_d = RANGO_NATURA[mp["natura"]], RANGO_NATURA[md["natura"]]
            paga_p = ral_ass.get(prima[0])
            paga_d = (float(persone[uid][6]) if dopo[8] == "ACTIVE" and persone.get(uid) else ral_ass.get(dopo[0]))
            sale = paga_p is not None and paga_d is not None and paga_d > paga_p * 1.08
            scende = paga_p is not None and paga_d is not None and paga_d < paga_p * 0.92
            riordino = dopo[6] == "2026-08-04"
            if r_d > r_p or sale:
                mov, evento = "PROMOZIONE", "PROMOTION"
            elif r_d < r_p and scende:
                mov, evento = "DISCESA", "ROLE_CHANGE"
            elif riordino:
                mov, evento = "RIORGANIZZAZIONE", "ROLE_CHANGE"
            else:
                mov, evento = "LATERALE", "ROLE_CHANGE"
            parole = {"PROMOZIONE": "Promozione", "DISCESA": "Passaggio a una fascia inferiore",
                      "RIORGANIZZAZIONE": "Riorganizzazione del 4/8/2026", "LATERALE": "Cambio di incarico"}[mov]
            if mp["titolo"] == md["titolo"] and mov == "RIORGANIZZAZIONE":
                testo = f"{parole}: stesso incarico, «{md['titolo']}», nella nuova struttura (fascia {md['fascia']})."
            else:
                testo = f"{parole}: da «{mp['titolo']}» (fascia {mp['fascia']}) a «{md['titolo']}» (fascia {md['fascia']})."
            movimenti[dopo[0]] = {
                "persona": uid, "da_assegnazione": prima[0], "da_posizione": prima[2], "a_posizione": dopo[2],
                "data": dopo[6], "movimento": mov, "evento": evento, "da_fascia": mp["fascia"], "a_fascia": md["fascia"],
                "testo": testo,
            }

    (QUI / "modello").mkdir(exist_ok=True)
    modello = {
        "onda": "2a", "fotografia": "dati/*.psv del 13/12/2026", "fasce_keur": FASCE,
        "nature": {k: {"fasce": v[0], "livello_min": v[1], "livello_max": v[2], "descrizione": v[3]} for k, v in NATURE.items()},
        "posizioni": modello_pos, "eccezioni": eccezioni, "movimenti": movimenti,
    }
    (QUI / "modello" / "banca_2a.json").write_text(json.dumps(modello, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    righe_pos = ",\n".join(
        f"  ({sql_str(c)}, {sql_str(m['fascia'])}, {sql_str(m['natura'])}, {sql_str(m['livello_min'])}, {sql_str(m['livello_max'])})"
        for c, m in sorted(modello_pos.items()))
    righe_ecc = ",\n".join(
        f"  ('{u}'::uuid, {sql_str(json.dumps(l, ensure_ascii=False))}::jsonb)" for u, l in sorted(eccezioni.items()))
    righe_mov = ",\n".join(
        f"  ('{a}'::uuid, '{m['persona']}'::uuid, DATE '{m['data']}', {sql_str(m['movimento'])}, {sql_str(m['evento'])}, "
        f"{sql_str(m['da_posizione'])}, {sql_str(m['a_posizione'])}, {sql_str(m['da_fascia'])}, {sql_str(m['a_fascia'])}, {sql_str(m['testo'])})"
        for a, m in sorted(movimenti.items()))
    modello_sql = (QUI / "2a_carriera_fasce.sql.in").read_text(encoding="utf-8")
    out = (modello_sql.replace("@@POSIZIONI@@", righe_pos).replace("@@ECCEZIONI@@", righe_ecc)
           .replace("@@MOVIMENTI@@", righe_mov)
           .replace("@@N_POSIZIONI@@", str(len(modello_pos))).replace("@@N_ECCEZIONI@@", str(len(eccezioni)))
           .replace("@@N_MOVIMENTI@@", str(len(movimenti))))
    (QUI / "2a_carriera_fasce.sql").write_text(out, encoding="utf-8")

    cont = defaultdict(int)
    for m in movimenti.values():
        cont[m["movimento"]] += 1
    tipi = defaultdict(int)
    for l in eccezioni.values():
        for e in l:
            tipi[e["codice"]] += 1
    print(f"posizioni {len(modello_pos)} (vacanti {len(vacanti)}), persone con eccezioni {len(eccezioni)} {dict(tipi)}, movimenti {dict(cont)}")
    cambi = sum(1 for m in modello_pos.values() if m["fascia"] != m["fascia_prima"])
    print(f"fasce che cambiano o nascono: {cambi}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
