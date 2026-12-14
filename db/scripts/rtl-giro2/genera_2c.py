#!/usr/bin/env python3
"""Giro 2, onda 2c: mansioni, requisiti essenziali e competenze di RTL Bank coerenti fra loro.

Legge la fotografia (dati/posizioni.psv, ruoli.psv, requisiti.psv, competenze.psv, persone.psv,
assegnazioni.psv, valutazioni.psv, talento.psv) e i modelli delle onde 2a e 2b, e scrive
modello/banca_2c.json e 2c_requisiti_competenze.sql (da 2c_requisiti_competenze.sql.in).

Regole:
  C1  Una posizione è legata alla mansione che fa. Chi guida un ufficio, una direzione o una
      funzione non sta sulla mansione di chi ci lavora (il Responsabile Ufficio Sportello e Cassa
      non è un Cassiere, il Responsabile della Direzione Infrastrutture non è un Sistemista): dieci
      mansioni di responsabilità nuove, proprie di RTL, e una posizione rimessa su una mansione
      che esiste già (MANSIONI_NUOVE, RILEGA).
  C2  Le posizioni con lo stesso titolo chiedono le stesse cose. Ogni titolo ha da 5 a 8 requisiti
      essenziali e al più 4 utili, scelti fra quelli che le sue posizioni hanno già, in ordine di
      fonte (corsa del datastore «essenziale», poi catalogo bancario alto, poi derivato dai pari)
      e di diffusione fra le posizioni del titolo. Il livello richiesto è quello più frequente,
      tenuto dentro il tetto della seniorità della mansione (ENTRY fino a COMPETENT, MID e SENIOR
      fino a PROFICIENT, LEAD ed EXECUTIVE fino a EXPERT). Gli altri requisiti escono.
  C3  Chi ricopre una posizione ha nel profilo tutti i suoi requisiti essenziali, al livello che
      gli spetta: quello richiesto; meno uno sulla metà (per difetto) dei requisiti per chi fa quel
      lavoro da meno di 12 mesi; meno uno su due requisiti, fra quelli già abbassati se ce ne sono,
      per chi ha la casella di prestazione 1 nell'annuale 2025; più uno su un requisito per chi ha
      casella 3 e fa quel lavoro da almeno 36 mesi. Le scelte «quale requisito» sono deterministiche
      (impronta di persona e competenza). Fonte MANAGER_OVERRIDE: le valuta il capo.
  C4  Una competenza verificata dice chi e quando: chi l'ha verificata è il valutatore della
      semestrale 2026 della persona (altrimenti il suo capo), quando è la chiusura di quel ciclo
      (31/7/2026). Una verifica già completa resta com'è; un'autodichiarazione «verificata» senza
      chi né quando torna non verificata.
"""
from __future__ import annotations

import hashlib
import os
import json
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

QUI = Path(__file__).resolve().parent

# Impronta della 000096 che l'onda 2c richiede in produzione: quella emendata dalla PR #821 (la 000096
# non rideriva RTL dove esiste staging.rtl_giro2_requisiti). Finché #821 non è su main questo ramo ha la
# 000096 vecchia: si passa il file emendato con G2_000096=<percorso>; dopo, vale il file del repo.
_F096 = os.environ.get("G2_000096") or str(QUI.parent.parent / "migrations" / "000096_derive_position_skill_requirements.sql")
SHA_000096 = hashlib.sha256(Path(_F096).read_bytes()).hexdigest()
DATI = QUI / "dati"
OGGI = date(2026, 12, 13)
VERIFICA_IL = "2026-07-31"
LIV = ["NOVICE", "BASIC", "COMPETENT", "PROFICIENT", "EXPERT"]
RANGO = {l: i + 1 for i, l in enumerate(LIV)}
RANGO["MASTER"] = 5
TETTO = {"ENTRY": 3, "MID": 4, "SENIOR": 4, "LEAD": 5, "EXECUTIVE": 5}

# C1: codice, nome, seniorità, famiglia; poi i titoli che ci vanno.
MANSIONI_NUOVE = [
    ("RTL-ROLE-RESP-SPORTELLO-CASSA", "Responsabile Ufficio Sportello e Cassa", "SENIOR", "RETAIL",
     ["Responsabile Ufficio Sportello e Cassa"]),
    ("RTL-ROLE-RESP-CONSULENZA-FIDI", "Responsabile Ufficio Consulenza Clienti e Fidi", "SENIOR", "RETAIL",
     ["Responsabile Ufficio Consulenza Clienti e Fidi"]),
    ("RTL-ROLE-RESP-CASSA-PAGAMENTI", "Responsabile Gestione Cassa e Pagamenti", "LEAD", "OPS",
     ["Responsabile Gestione Cassa e Pagamenti"]),
    ("RTL-ROLE-RESP-SVILUPPO-FORMAZIONE", "Responsabile Ufficio Sviluppo e Formazione", "LEAD", "HR",
     ["Responsabile dell'Ufficio Sviluppo e Formazione"]),
    ("RTL-ROLE-RESP-INFRASTRUTTURE", "Responsabile Direzione Infrastrutture", "LEAD", "IT",
     ["Responsabile della Direzione Infrastrutture"]),
    ("RTL-ROLE-RESP-SVILUPPO-SOFTWARE", "Responsabile Direzione Sviluppo Software e Canali Digitali", "LEAD", "IT",
     ["Responsabile della Direzione Sviluppo Software e Canali Digitali"]),
    ("RTL-ROLE-RESP-TESORERIA", "Responsabile Direzione Tesoreria e Mercati", "LEAD", "TREAS",
     ["Responsabile della Direzione Tesoreria e Mercati"]),
    ("RTL-ROLE-RESP-MARKETING", "Responsabile Direzione Marketing e Comunicazione", "LEAD", "MKT",
     ["Responsabile della Direzione Marketing e Comunicazione"]),
    ("RTL-ROLE-RESP-COMPLIANCE", "Responsabile Funzione Compliance", "LEAD", "LEGAL",
     ["Responsabile della Funzione Compliance"]),
    ("RTL-ROLE-RESP-INTERNAL-AUDIT", "Responsabile Funzione Internal Audit", "LEAD", "AUDIT",
     ["Responsabile della Funzione Internal Audit"]),
]
# Nome inglese delle mansioni nuove: la catena delle migrazioni (000255) pretende la copertura EN di ogni mansione.
# Gli stessi testi scritti in produzione il 14/12/2026 da 2c_traduzioni_en_20261214.sql (PR #831).
MANSIONI_EN = {
    "RTL-ROLE-RESP-SPORTELLO-CASSA": "Head of Counter and Cash Office",
    "RTL-ROLE-RESP-CONSULENZA-FIDI": "Head of Customer Advisory and Lending Office",
    "RTL-ROLE-RESP-CASSA-PAGAMENTI": "Head of Cash and Payments Management",
    "RTL-ROLE-RESP-SVILUPPO-FORMAZIONE": "Head of Development and Training Office",
    "RTL-ROLE-RESP-INFRASTRUTTURE": "Head of Infrastructure Directorate",
    "RTL-ROLE-RESP-SVILUPPO-SOFTWARE": "Head of Software Development and Digital Channels Directorate",
    "RTL-ROLE-RESP-TESORERIA": "Head of Treasury and Markets Directorate",
    "RTL-ROLE-RESP-MARKETING": "Head of Marketing and Communication Directorate",
    "RTL-ROLE-RESP-COMPLIANCE": "Head of Compliance Function",
    "RTL-ROLE-RESP-INTERNAL-AUDIT": "Head of Internal Audit Function",
}
DESCRIZIONE_EN = "RTL Bank management role: leads the unit, does not perform its operational work."
RILEGA = {"Specialista Assistenza Clienti e Gestione Reclami": "RTL-ROLE-SPECIALISTA-SUPPORTO-RETE"}


def leggi(nome):
    return [r.split("|") for r in (DATI / nome).read_text(encoding="utf-8").splitlines() if r.strip()]


def sq(s):
    return "NULL" if s is None or s == "" else "'" + str(s).replace("'", "''") + "'"


def impronta(*parti) -> int:
    return int(hashlib.sha256(":".join(parti).encode()).hexdigest()[:8], 16)


def scegli(chiavi, n, *sale):
    return sorted(chiavi, key=lambda k: (impronta(*sale, k), k))[:n]


def mesi(da: str) -> int:
    d = date.fromisoformat(da)
    return (OGGI.year - d.year) * 12 + OGGI.month - d.month - (1 if OGGI.day < d.day else 0)


def main() -> int:
    P = {p[0]: p for p in leggi("posizioni.psv")}
    ruoli = {r[1]: r for r in leggi("ruoli.psv")}
    REQ = leggi("requisiti.psv")
    US = leggi("competenze.psv")
    persone = {p[0]: p for p in leggi("persone.psv")}
    ASS = leggi("assegnazioni.psv")
    V = leggi("valutazioni.psv")
    T = leggi("talento.psv")
    m2b = json.loads((QUI / "modello" / "banca_2b.json").read_text(encoding="utf-8"))
    capo_di = {t[1]: (t[2] if t[2] != t[1] else t[3]) for t in T if t[0] == "capo"}

    # C1 mansioni
    attive = {k: p for k, p in P.items() if p[3] == "t"}
    ruolo_di = {k: p[5] for k, p in attive.items()}
    seniorita = {c: r[3] for c, r in ruoli.items()}
    for codice, nome, sen, fam, titoli in MANSIONI_NUOVE:
        seniorita[codice] = sen
        for k, p in attive.items():
            if p[2] in titoli:
                ruolo_di[k] = codice
    for k, p in attive.items():
        if p[2] in RILEGA:
            ruolo_di[k] = RILEGA[p[2]]
    rilegate = {k: (attive[k][5], ruolo_di[k]) for k in attive if ruolo_di[k] != attive[k][5]}

    # C2 requisiti per titolo
    per_pos = defaultdict(list)
    nome_skill = {}
    for r in REQ:
        if r[11] != "true" or r[1] not in attive:
            continue
        per_pos[r[1]].append(r)
        nome_skill[r[2]] = r[7]

    def priorita(r):
        if r[6] == "vuoto":
            return 2.0 if r[5] in ("HIGH", "CRITICAL") and r[4] == "1.000" else 0.5
        if r[6] == "banking-seed-v1":
            return 2.0 if r[5] in ("HIGH", "CRITICAL") else 1.0
        if r[6] == "peer-group-prevalence-v1":
            return 1.0 if r[5] == "CRITICAL" else 0.5
        return 1.0

    us_per_utente = defaultdict(set)
    for u in US:
        us_per_utente[u[1]].add(u[2])
    pos_per_codice = {p[1]: p[0] for p in P.values()}
    titolari = defaultdict(list)
    for u, pe in persone.items():
        if pe[4] == "ACTIVE" and pe[9] in pos_per_codice:
            titolari[pos_per_codice[pe[9]]].append(u)
    ruolo_orig_pos = defaultdict(list)
    for k, p in attive.items():
        ruolo_orig_pos[p[5]].append(k)

    per_titolo = defaultdict(list)
    for k, p in attive.items():
        per_titolo[p[2]].append(k)
    modello_titolo = {}
    for titolo, pos in sorted(per_titolo.items()):
        punti = defaultdict(float)
        livelli = defaultdict(Counter)
        quante = Counter()
        fonti = [k for k in pos if per_pos.get(k)]
        if not fonti:  # titolo senza requisiti: quelli delle posizioni della stessa mansione
            fonti = [k2 for k in pos for k2 in ruolo_orig_pos[attive[k][5]] if per_pos.get(k2)]
        for k in fonti:
            for r in per_pos.get(k, []):
                pr = priorita(r)
                punti[r[2]] = max(punti[r[2]], pr)
                quante[r[2]] += 1
                livelli[r[2]][RANGO[r[3]] + (0.1 if r[6] == "vuoto" else 0)] += 1
        if len(punti) < 5:  # pochi requisiti: si aggiungono quelli delle posizioni della stessa famiglia di mansioni
            fam = {ruoli[attive[k][5]][4] for k in pos if attive[k][5] in ruoli}
            for k2, p2 in attive.items():
                if k2 in fonti or p2[5] not in ruoli or ruoli[p2[5]][4] not in fam or ruoli[p2[5]][3] not in ("LEAD", "EXECUTIVE", seniorita.get(attive[pos[0]][5])):
                    continue
                fonti.append(k2)
                for r in per_pos.get(k2, []):
                    punti[r[2]] = max(punti[r[2]], priorita(r))
                    quante[r[2]] += 1
                    livelli[r[2]][RANGO[r[3]] + (0.1 if r[6] == "vuoto" else 0)] += 1
        chi = [u for k in pos for u in titolari[k]]
        if not punti:  # ultima via: ciò che chi ricopre il titolo sa già fare
            for u in chi:
                for x in US:
                    if x[1] == u:
                        punti[x[2]] = 2.0
                        quante[x[2]] += 1
                        livelli[x[2]][RANGO[x[3]]] += 1
                        nome_skill[x[2]] = x[12]
            fonti = pos
        tenuta = {s: (sum(1 for u in chi if s in us_per_utente[u]) / len(chi) if chi else 0.0) for s in punti}
        diff = {s: quante[s] / max(1, len(fonti)) for s in punti}
        voto = {s: punti[s] + 3 * tenuta[s] + diff[s] for s in punti}
        ordine = sorted(punti, key=lambda s: (-voto[s], nome_skill.get(s, ""), s))
        forti = [s for s in ordine if voto[s] >= 3.0]
        n_ess = min(8, max(5, len(forti)))
        essenziali = ordine[:n_ess]
        utili = [s for s in ordine[n_ess:] if punti[s] >= 1.0][:4]
        sen = Counter(seniorita.get(ruolo_di[k], "MID") for k in pos).most_common(1)[0][0]
        tetto = TETTO.get(sen, 4)

        def livello(s):
            modale = sorted(livelli[s].items(), key=lambda x: (-x[1], -x[0]))[0][0]
            return LIV[max(2, min(tetto, int(modale))) - 1]
        modello_titolo[titolo] = {
            "posizioni": len(pos), "seniorita": sen,
            "essenziali": [{"skill": s, "nome": nome_skill.get(s, ""), "livello": livello(s),
                            "criticita": "CRITICAL" if i < 3 else "HIGH"} for i, s in enumerate(essenziali)],
            "utili": [{"skill": s, "nome": nome_skill.get(s, ""), "livello": livello(s), "criticita": "MEDIUM"} for s in utili],
        }

    requisiti = {}  # (posizione, skill) -> dict
    for k, p in attive.items():
        mt = modello_titolo[p[2]]
        for x in mt["essenziali"]:
            requisiti[(k, x["skill"])] = {"livello": x["livello"], "peso": "1.000", "criticita": x["criticita"], "ruolo": "essenziale"}
        for x in mt["utili"]:
            requisiti[(k, x["skill"])] = {"livello": x["livello"], "peso": "0.500", "criticita": "MEDIUM", "ruolo": "utile"}

    # C3 competenze di chi ricopre
    mid26 = {v[1]: v for v in V if v[3] == "MID_YEAR" and v[4].startswith("2026")}
    ann25 = {v[1]: v[0] for v in V if v[3] == "ANNUAL" and v[4].startswith("2025")}
    m2a = json.loads((QUI / "modello" / "banca_2a.json").read_text(encoding="utf-8"))
    inizio_ass = {a[0]: a[6] for a in ASS}
    attiva_di = {a[1]: a[0] for a in ASS if a[8] == "ACTIVE"}
    entrata = {k: v for k, v in m2a["movimenti"].items()}

    def inizio_lavoro(u):
        """Da quando la persona fa questo lavoro: si risale la catena degli incarichi finché il passaggio è una riorganizzazione."""
        a = attiva_di.get(u)
        visti = set()
        while a in entrata and entrata[a]["movimento"] == "RIORGANIZZAZIONE" and a not in visti:
            visti.add(a)
            a = entrata[a]["da_assegnazione"]
        return inizio_ass.get(a)
    us = {(u[1], u[2]): u for u in US}
    competenze = {}  # (utente, skill) -> dict
    persone_c3 = {}
    for u, pe in sorted(persone.items()):
        if pe[4] != "ACTIVE" or not pe[9] or pe[9] not in pos_per_codice:
            continue
        pid = pos_per_codice[pe[9]]
        if pid not in attive:
            continue
        titolo = attive[pid][2]
        ess = [x for x in modello_titolo[titolo]["essenziali"]]
        assunto = pe[3]
        da = max(inizio_lavoro(u) or assunto, assunto)
        anz = mesi(da)
        box = None
        if u in ann25 and ann25[u] in m2b["caselle"]:
            box = m2b["caselle"][ann25[u]][0]
        delta = {x["skill"]: 0 for x in ess}
        abbassate = []
        if anz < 12:
            abbassate = scegli(list(delta), len(delta) // 2, u, "nuovo")
            for s in abbassate:
                delta[s] -= 1
        if box == 1:
            base = abbassate if len(abbassate) >= 2 else list(delta)
            for s in scegli(base, 2, u, "prestazione"):
                delta[s] -= 1
                if s not in abbassate:
                    abbassate.append(s)
        if box == 3 and anz >= 36:
            for s in scegli([s for s in delta if delta[s] == 0], 1, u, "forza"):
                delta[s] += 1
        m = mid26.get(u)
        verificatore = (m[2] if m and m[2] else None) or capo_di.get(u) or None
        if verificatore == u:
            verificatore = None
        for x in ess:
            liv = LIV[max(1, min(5, RANGO[x["livello"]] + delta[x["skill"]])) - 1]
            competenze[(u, x["skill"])] = {"livello": liv, "verificatore": verificatore, "anni": round(anz / 12, 1),
                                          "esiste": (u, x["skill"]) in us}
        persone_c3[u] = {"posizione": pid, "titolo": titolo, "mesi_nel_lavoro": anz, "casella": box,
                         "sotto_livello": sorted(s for s in delta if delta[s] < 0)}

    # C4 verifiche senza chi o quando sulle altre righe
    verifiche = {}
    for (u, s), x in us.items():
        if (u, s) in competenze or x[6] != "true" or (x[7] and x[8]):
            continue
        if x[9] == "SELF_DECLARATION":
            verifiche[x[0]] = {"verificata": False, "verificatore": None}
        else:
            m = mid26.get(u)
            ver = (m[2] if m and m[2] else None) or capo_di.get(u) or None
            if ver == u:
                ver = None
            verifiche[x[0]] = {"verificata": ver is not None, "verificatore": ver}

    (QUI / "modello").mkdir(exist_ok=True)
    (QUI / "modello" / "banca_2c.json").write_text(json.dumps(
        {"onda": "2c", "mansioni_nuove": [list(m[:4]) + [m[4]] for m in MANSIONI_NUOVE], "rilegate": rilegate,
         "titoli": modello_titolo, "persone": persone_c3,
         "competenze": {f"{u}:{s}": v for (u, s), v in sorted(competenze.items())}, "verifiche": verifiche},
        ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    assert set(MANSIONI_EN) == {m[0] for m in MANSIONI_NUOVE}, "ogni mansione nuova ha il nome inglese"
    r_mans = ",\n".join(f"  ({sq(c)}, {sq(n)}, {sq(s)}, {sq(f)}, {sq(MANSIONI_EN[c])}, {sq(DESCRIZIONE_EN)})"
                         for c, n, s, f, _ in MANSIONI_NUOVE)
    r_rileg = ",\n".join(f"  ('{k}'::uuid, {sq(a)}, {sq(b)})" for k, (a, b) in sorted(rilegate.items()))
    r_req = ",\n".join(f"  ('{k}'::uuid, '{s}'::uuid, {sq(x['livello'])}, {x['peso']}, {sq(x['criticita'])}, {sq(x['ruolo'])})"
                       for (k, s), x in sorted(requisiti.items()))
    r_comp = ",\n".join(f"  ('{u}'::uuid, '{s}'::uuid, {sq(x['livello'])}, {sq(x['verificatore'])}::uuid, {x['anni']})"
                        for (u, s), x in sorted(competenze.items()))
    r_ver = ",\n".join(f"  ('{k}'::uuid, {str(x['verificata']).lower()}, {sq(x['verificatore'])}::uuid)" for k, x in sorted(verifiche.items()))
    t = (QUI / "2c_requisiti_competenze.sql.in").read_text(encoding="utf-8")
    for a, b in {"@@MANSIONI@@": r_mans, "@@RILEGA@@": r_rileg, "@@REQUISITI@@": r_req, "@@COMPETENZE@@": r_comp,
                 "@@VERIFICHE@@": r_ver or "  (NULL::uuid, NULL::boolean, NULL::uuid)", "@@N_ATTIVE@@": str(len(attive)),
                 "@@N_RILEGATE@@": str(len(rilegate)), "@@N_PERSONE@@": str(len(persone_c3)),
                 "@@VERIFICA_IL@@": VERIFICA_IL,
                 "@@SHA096@@": SHA_000096}.items():
        t = t.replace(a, b)
    (QUI / "2c_requisiti_competenze.sql").write_text(t, encoding="utf-8")
    ness = Counter(len(m["essenziali"]) for m in modello_titolo.values())
    sotto = sum(1 for p in persone_c3.values() if p["sotto_livello"])
    print(f"titoli {len(modello_titolo)} (essenziali per titolo {dict(sorted(ness.items()))}), posizioni {len(attive)}, "
          f"rilegate {len(rilegate)}, requisiti {len(requisiti)}, persone {len(persone_c3)} (con almeno un requisito sotto livello {sotto}), "
          f"competenze {len(competenze)} (nuove {sum(1 for x in competenze.values() if not x['esiste'])}), verifiche corrette {len(verifiche)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
