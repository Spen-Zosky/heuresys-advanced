#!/usr/bin/env python3
"""Giro 1, voce G1-17 (copia di giro0/strumenti/giudizio_aggrega.py): unisce i giudizi delle due passate con la chiave e scrive giudizio.tsv e riepilogo.tsv.
Errore di una fonte = segnato in almeno una passata. Confronto = quello delle due passate se coincidono, altrimenti pari."""
import csv, sys
from collections import defaultdict
from pathlib import Path
src = Path(sys.argv[1]); QUI = Path(__file__).resolve().parent.parent
key = {}
for r in csv.DictReader((src/"chiave.tsv").read_text(encoding="utf-8").splitlines(), delimiter="\t"):
    key[(r["passata"], r["persona"], r["domanda"])] = r["A"]
g = defaultdict(dict)
for f in sorted((src/"esiti").glob("p*_l*.tsv")):
    p = f.name[1]
    for r in csv.DictReader(f.read_text(encoding="utf-8").splitlines(), delimiter="\t"):
        a = key[(p, r["persona"], r["domanda"])]; b = "cieco" if a == "piattaforma" else "piattaforma"
        d = {}
        for lato, fonte in (("A", a), ("B", b)):
            d[fonte] = {"err": [int(r[f"{lato}_{e}"] or 0) for e in ("fatto", "vincolo", "riservatezza")],
                        "q": sum(int(r[f"{lato}_q{i}"] or 0) for i in range(1, 7))}
        c = r["confronto"].strip()
        d["vince"] = a if c == "A" else b if c == "B" else "pari"
        d["motivo"] = r["motivo"]
        g[(r["persona"], r["domanda"])][p] = d
righe = []
for (persona, dom), pp in sorted(g.items()):
    if set(pp) != {"1", "2"}: print("manca una passata:", persona, dom); continue
    v = pp["1"]["vince"] if pp["1"]["vince"] == pp["2"]["vince"] else "pari"
    ep = [max(pp["1"]["piattaforma"]["err"][i], pp["2"]["piattaforma"]["err"][i]) for i in range(3)]
    ec = [max(pp["1"]["cieco"]["err"][i], pp["2"]["cieco"]["err"][i]) for i in range(3)]
    qp = (pp["1"]["piattaforma"]["q"] + pp["2"]["piattaforma"]["q"]) / 2
    qc = (pp["1"]["cieco"]["q"] + pp["2"]["cieco"]["q"]) / 2
    esito = {"piattaforma": "migliore", "cieco": "peggiore", "pari": "pari"}[v]
    righe.append([persona, dom, esito, *ep, *ec, f"{qp:.1f}", f"{qc:.1f}", pp["1"]["vince"], pp["2"]["vince"], pp["1"]["motivo"]])
intest = ["persona", "domanda", "piattaforma_contro_cieco", "P_fatto", "P_vincolo", "P_riservatezza", "C_fatto", "C_vincolo", "C_riservatezza", "P_qualita_0_12", "C_qualita_0_12", "vince_passata1", "vince_passata2", "motivo_passata1"]
USCITA_TSV = QUI / (sys.argv[2] if len(sys.argv) > 2 else "giudizio.tsv")
with open(USCITA_TSV, "w", encoding="utf-8", newline="\n") as f:
    w = csv.writer(f, delimiter="\t", lineterminator="\n"); w.writerow(intest); w.writerows(righe)
print(len(righe), "domande giudicate")
