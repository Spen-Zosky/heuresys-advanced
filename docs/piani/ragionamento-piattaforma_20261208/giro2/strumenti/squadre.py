#!/usr/bin/env python3
"""Giro 0: per ogni capo del campione, la sua squadra dall'organico (unità guidate, unità figlie, divisione).
Scrive sistema/squadra_<cognome-nome>.tsv. Per la Direzione Generale la squadra è tutto l'organico."""
import csv
from pathlib import Path
QUI = Path(__file__).resolve().parent.parent
righe = list(csv.DictReader((QUI / "sistema/organico.tsv").read_text(encoding="utf-8").splitlines(), delimiter="\t"))
capi = ["Gatti, Alessandro", "Serra, Claudia", "Fiore, Tommaso", "Martini, Riccardo", "Bianchi, Luca", "Esposito, Alice", "Conti, Valentina", "Marchetti, Federica"]
for capo in capi:
    r = next(x for x in righe if x["persona"] == capo)
    unita = {u.strip() for u in r["guida_unita"].split(";") if u.strip()}
    tutto = "Direzione Generale" in unita
    squadra = [x for x in righe if x["persona"] != capo and (tutto or x["unita"] in unita or x["unita_madre"] in unita or x["divisione"] in unita)]
    slug = capo.lower().replace(", ", "-").replace(" ", "-")
    with open(QUI / f"sistema/squadra_{slug}.tsv", "w", encoding="utf-8", newline="\n") as f:
        w = csv.DictWriter(f, fieldnames=list(righe[0].keys()), delimiter="\t", lineterminator="\n")
        w.writeheader(); w.writerows(squadra)
    print(capo, len(squadra))
