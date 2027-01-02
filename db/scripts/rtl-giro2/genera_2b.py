#!/usr/bin/env python3
"""Giro 2, onda 2b: valutazioni, calibrazione, nine box, talento e obiettivi di RTL Bank coerenti fra loro.

Legge la fotografia (dati/valutazioni.psv, obiettivi.psv, talento.psv, sessioni.psv) e scrive
modello/banca_2b.json e 2b_valutazioni_obiettivi.sql (da 2b_valutazioni_obiettivi.sql.in).

Regole:
  B1  Ogni valutazione appartiene a un ciclo: annuali 2023, 2024, 2025 e semestrale 2026 chiusi
      (FINALIZED), annuale 2026 in corso. L'unica annuale 2026 già «completata» a dicembre torna
      IN_PROGRESS: il ciclo 2026 non si è chiuso.
  B2  Una discussione di calibrazione sta dentro la sua sessione: le 40 discussioni sono nelle quattro
      sessioni di ottobre-dicembre 2024 e riguardano l'annuale 2024 della stessa persona (com'erano
      legate). Cambia la data, che era di novembre-dicembre 2025, e diventa quella della sessione; il
      voto di partenza è il complessivo di quella valutazione, lo scarto deciso in calibrazione resta
      lo stesso, «corretto» vuol dire voto o potenziale cambiato. Chi è discusso in due sessioni
      parte, nella seconda, dall'esito della prima. Il voto calibrato e quello di prima
      si scrivono sulla valutazione. Ogni sessione appartiene al ciclo annuale del suo anno; una
      sessione con la data passata non è più SCHEDULED ma COMPLETED; il numero di correzioni della
      sessione è quello delle sue discussioni corrette.
  B3  Nine box con una regola sola: casella di prestazione dal voto calibrato (o complessivo)
      (sotto 2,5 = 1, sotto 3,75 = 2, altrimenti 3), casella di potenziale dal potenziale
      (LOW 1, MEDIUM 2, HIGH 3).
  B4  Il talento (sys_talent_scores) è l'annuale 2025 calibrata, con la sua data (31/1/2026):
      prestazione = voto x 20, potenziale LOW 30 / MEDIUM 60 / HIGH 90, fascia STAR se entrambe le
      caselle sono 3, HIGH_PERFORMER se una delle due è 3, CORE altrimenti.
  B5  Obiettivi: i pesi di ogni persona e anno (escluso l'annullato) sommano 1,00. Un obiettivo
      scaduto e ancora aperto si chiude COMPLETED alla sua scadenza, con il raggiungimento
      misurato; il raggiungimento degli anni 2023-2025 viene dal voto «obiettivi» dell'annuale
      di quell'anno (1 = 0%, 5 = 100%), con uno scarto per obiettivo deterministico che lascia
      la media pesata uguale. Gli obiettivi 2026 di una persona si appendono a quelli del suo capo
      (stesso tipo, altrimenti il più pesante del capo).
"""
from __future__ import annotations

import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

QUI = Path(__file__).resolve().parent
DATI = QUI / "dati"
OGGI = "2026-12-13"


def leggi(nome):
    return [r.split("|") for r in (DATI / nome).read_text(encoding="utf-8").splitlines() if r.strip()]


def sq(s):
    return "NULL" if s is None or s == "" else "'" + str(s).replace("'", "''") + "'"


def scarto(chiave: str, ampiezza: float) -> float:
    h = int(hashlib.sha256(chiave.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    return (h * 2 - 1) * ampiezza


def box_prest(v: float) -> int:
    return 1 if v < 2.5 else (2 if v < 3.75 else 3)


POT = {"LOW": 1, "MEDIUM": 2, "HIGH": 3}
POT_PUNTI = {"LOW": 30, "MEDIUM": 60, "HIGH": 90}
CICLI = [  # codice, tipo, inizio, fine, stato, chiuso_il
    ("RTL-2023-ANNUAL", "ANNUAL", "2023-01-01", "2023-12-31", "FINALIZED", "2024-01-31"),
    ("RTL-2024-ANNUAL", "ANNUAL", "2024-01-01", "2024-12-31", "FINALIZED", "2025-01-31"),
    ("RTL-2025-ANNUAL", "ANNUAL", "2025-01-01", "2025-12-31", "FINALIZED", "2026-01-31"),
    ("RTL-2026-MID_YEAR", "MID_YEAR", "2026-01-01", "2026-06-30", "FINALIZED", "2026-07-31"),
]


def main() -> int:
    V = leggi("valutazioni.psv")
    G = leggi("obiettivi.psv")
    T = leggi("talento.psv")
    cal = [t for t in T if t[0] == "cal"]
    tal = [t for t in T if t[0] == "tal"]
    capo_di = {t[1]: (t[2] if t[2] != t[1] else t[3]) for t in T if t[0] == "capo"}

    rev = {v[0]: v for v in V}
    ann = {(v[1], v[4][:4]): v for v in V if v[3] == "ANNUAL"}

    # B1 cicli
    ciclo_rev = {}
    stato_rev = {}
    for v in V:
        anno = v[4][:4]
        if v[3] == "ANNUAL" and anno in ("2023", "2024", "2025"):
            ciclo_rev[v[0]] = f"RTL-{anno}-ANNUAL"
        elif v[3] == "MID_YEAR" and anno == "2026":
            ciclo_rev[v[0]] = "RTL-2026-MID_YEAR"
        elif v[3] == "ANNUAL" and anno == "2026":
            ciclo_rev[v[0]] = "RTL-2026-ANNUAL"
            if v[6] == "COMPLETED":
                stato_rev[v[0]] = "IN_PROGRESS"

    # B2 calibrazione
    S = {x[0]: x for x in leggi("sessioni.psv")}
    calib = {}
    cal_rev = {}
    ordine = defaultdict(int)
    for c in sorted(cal, key=lambda c: (S[c[10]][3], c[1])):
        r_old = rev.get(c[2])
        if not r_old or r_old[1] != c[3] or not r_old[7]:
            continue
        ses = S[c[10]]
        delta = (float(c[5]) - float(c[4])) if c[4] and c[5] else 0.0
        prec = cal_rev.get(r_old[0])  # una persona discussa in due sessioni: la seconda parte dall'esito della prima
        orig = prec["cal"] if prec else float(r_old[7])
        calibrato = min(5.0, max(1.0, round(orig + delta, 2)))
        pot_o = prec["pot"] if prec else (r_old[12] or c[6])
        pot_c = c[7] or pot_o
        minuti = 20 * ordine[ses[0]]
        ordine[ses[0]] += 1
        calib[c[1]] = {"review": r_old[0], "orig": orig, "cal": calibrato, "pot_o": pot_o, "pot_c": pot_c,
                       "adj": calibrato != orig or pot_c != pot_o, "sessione": ses[0], "data": ses[3], "minuti": minuti}
        cal_rev[r_old[0]] = {"cal": calibrato, "pre": prec["pre"] if prec else orig, "pot": pot_c, "data": ses[3]}
    sessioni = {}
    for k, x in S.items():
        anno = x[3][:4]
        corrette = sum(1 for c in calib.values() if c["sessione"] == k and c["adj"])
        stato = "COMPLETED" if x[4] == "SCHEDULED" and x[3] < OGGI else x[4]
        sessioni[k] = {"ciclo": f"RTL-{anno}-ANNUAL", "stato": stato, "correzioni": corrette}

    # B3 nine box
    boxes = {}
    for v in V:
        voto = cal_rev[v[0]]["cal"] if v[0] in cal_rev else (float(v[7]) if v[7] else None)
        pot = cal_rev[v[0]]["pot"] if v[0] in cal_rev else v[12]
        boxes[v[0]] = (box_prest(voto) if voto is not None else None, POT.get(pot))

    # B4 talento
    talenti = {}
    for (u, anno), v in ann.items():
        if anno != "2025":
            continue
        voto = cal_rev[v[0]]["cal"] if v[0] in cal_rev else float(v[7])
        pot = cal_rev[v[0]]["pot"] if v[0] in cal_rev else v[12]
        pb, qb = box_prest(voto), POT[pot]
        fascia = "STAR" if (pb, qb) == (3, 3) else ("HIGH_PERFORMER" if 3 in (pb, qb) else "CORE")
        talenti[u] = {"prestazione": round(voto * 20, 2), "potenziale": POT_PUNTI[pot], "fascia": fascia, "review": v[0]}
    tal_id = {t[3]: t[1] for t in tal}

    # B5 obiettivi
    per = defaultdict(list)
    for g in G:
        if g[4]:
            per[(g[1], g[4][:4])].append(g)
    obiettivi = {}
    for (u, anno), lista in sorted(per.items()):
        vivi = [g for g in lista if g[5] != "CANCELLED"]
        tot = sum(float(g[7] or 0) for g in vivi) or len(vivi)
        pesi = {g[0]: (float(g[7] or 0) / tot if tot else 1 / len(vivi)) for g in vivi}
        arr = {k: round(p, 2) for k, p in pesi.items()}
        if arr:
            resto = round(1 - sum(arr.values()), 2)
            k_max = max(sorted(arr), key=lambda k: arr[k])
            arr[k_max] = round(arr[k_max] + resto, 2)
        r = ann.get((u, anno))
        obiettivo_anno = None
        if anno in ("2023", "2024", "2025") and r and r[8]:
            obiettivo_anno = (float(r[8]) - 1) / 4 * 100
        if obiettivo_anno is not None and vivi:
            sc = {g[0]: scarto(g[0], 12) for g in vivi}
            media = sum(arr[k] * sc[k] for k in sc)
            avanz = {k: int(min(100, max(0, round(obiettivo_anno + sc[k] - media)))) for k in sc}
        else:
            avanz = {g[0]: int(g[6] or 0) for g in vivi}
        for g in lista:
            stato, prog, completato = g[5], int(g[6] or 0), g[10] or None
            peso = arr.get(g[0], float(g[7] or 0))
            if g[5] != "CANCELLED":
                prog = avanz[g[0]]
                scaduto = g[4] < OGGI
                if scaduto:
                    stato, completato = "COMPLETED", g[4]
            obiettivi[g[0]] = {"utente": u, "anno": anno, "tipo": g[8], "stato": stato, "avanzamento": prog,
                               "peso": peso, "completato_il": completato, "genitore": g[9] or None}
    # cascata 2026
    per_utente_2026 = defaultdict(list)
    for k, o in obiettivi.items():
        if o["anno"] == "2026" and o["stato"] != "CANCELLED":
            per_utente_2026[o["utente"]].append(k)
    for u, ks in per_utente_2026.items():
        capo = capo_di.get(u)
        if not capo or capo == u or capo not in per_utente_2026:
            continue
        del_capo = per_utente_2026[capo]
        for k in ks:
            stessi = [c for c in del_capo if obiettivi[c]["tipo"] == obiettivi[k]["tipo"]]
            scelto = sorted(stessi or del_capo, key=lambda c: (-obiettivi[c]["peso"], c))[0]
            obiettivi[k]["genitore"] = scelto

    (QUI / "modello").mkdir(exist_ok=True)
    (QUI / "modello" / "banca_2b.json").write_text(json.dumps(
        {"onda": "2b", "cicli": CICLI, "ciclo_valutazione": ciclo_rev, "stato_valutazione": stato_rev,
         "calibrazioni": calib, "sessioni": sessioni, "caselle": {k: list(v) for k, v in boxes.items()}, "talento": talenti,
         "obiettivi": obiettivi}, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    r_cicli = ",\n".join(f"  ({sq(c[0])}, {sq(c[1])}, DATE {sq(c[2])}, DATE {sq(c[3])}, {sq(c[4])}, DATE {sq(c[5])})" for c in CICLI)
    r_rev = ",\n".join(
        f"  ('{k}'::uuid, {sq(ciclo_rev.get(k))}, {sq(stato_rev.get(k, rev[k][6]))}, {boxes[k][0] or 'NULL'}, {boxes[k][1] or 'NULL'}, "
        f"{cal_rev[k]['cal'] if k in cal_rev else 'NULL'}, {cal_rev[k]['pre'] if k in cal_rev else 'NULL'}, "
        f"{sq(cal_rev[k]['pot'] if k in cal_rev else rev[k][12])}, {('DATE ' + sq(cal_rev[k]['data'])) if k in cal_rev else 'NULL'})"
        for k in sorted(rev))
    r_cal = ",\n".join(
        f"  ('{k}'::uuid, '{c['review']}'::uuid, {c['orig']}, {c['cal']}, {sq(c['pot_o'])}, {sq(c['pot_c'])}, {str(c['adj']).lower()}, "
        f"DATE {sq(c['data'])}, {c['minuti']})"
        for k, c in sorted(calib.items()))
    r_ses = ",\n".join(
        f"  ('{k}'::uuid, {sq(x['ciclo'])}, {sq(x['stato'])}, {x['correzioni']})" for k, x in sorted(sessioni.items()))
    r_tal = ",\n".join(
        f"  ('{u}'::uuid, {sq(tal_id.get(u))}::uuid, {t['prestazione']}, {t['potenziale']}, {sq(t['fascia'])}, '{t['review']}'::uuid)"
        for u, t in sorted(talenti.items()))
    r_ob = ",\n".join(
        f"  ('{k}'::uuid, {sq(o['stato'])}, {o['avanzamento']}, {o['peso']:.2f}, {('DATE ' + sq(o['completato_il'])) if o['completato_il'] else 'NULL'}, {sq(o['genitore'])}::uuid)"
        for k, o in sorted(obiettivi.items()))
    t = (QUI / "2b_valutazioni_obiettivi.sql.in").read_text(encoding="utf-8")
    for a, b in {"@@CICLI@@": r_cicli, "@@VALUTAZIONI@@": r_rev, "@@CALIBRAZIONI@@": r_cal, "@@SESSIONI@@": r_ses, "@@N_SESSIONI@@": str(len(sessioni)), "@@TALENTO@@": r_tal,
                 "@@OBIETTIVI@@": r_ob, "@@N_VALUTAZIONI@@": str(len(rev)), "@@N_CALIBRAZIONI@@": str(len(calib)),
                 "@@N_OBIETTIVI@@": str(len(obiettivi))}.items():
        t = t.replace(a, b)
    (QUI / "2b_valutazioni_obiettivi.sql").write_text(t, encoding="utf-8")
    fasce = defaultdict(int)
    for x in talenti.values():
        fasce[x["fascia"]] += 1
    chiusi = sum(1 for k, o in obiettivi.items() if o["stato"] == "COMPLETED")
    casc = sum(1 for o in obiettivi.values() if o["genitore"])
    print(f"valutazioni {len(rev)}, calibrazioni {len(calib)}, talento {dict(fasce)}, obiettivi {len(obiettivi)} (completati {chiusi}, a cascata {casc})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
