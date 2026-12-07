#!/usr/bin/env python3
"""scripts/qa-web/registro_collaudo.py — il registro del processo B della skill collaudo-frontend.

Il processo B giudica ogni pagina con ogni criterio di `.claude/skills/collaudo-frontend/CRITERI.md`.
Chi giudica scrive, per ogni pagina, un file `verdetti/<gruppo>/<pagina>.json` nella cartella del
collaudo (`docs/piani/collaudo-frontend_<AAAAMMGG>/`); questo strumento ne fa `REGISTRO.tsv` con le
colonne della skill e controlla che il collaudo sia completo:

- ogni pagina ha almeno un verdetto per ogni criterio attivo della lista, e nessun criterio sconosciuto;
- ogni verdetto ha un valore ammesso e porta l'evidenza (file:riga, misura o motivo);
- un DIFETTO porta gravità, classe e proposta; un DA-VERIFICARE porta la misura da fare;
- con `--chiusura`, nessun DA-VERIFICARE resta aperto: alla chiusura un numero o è stato visto
  (OK o DIFETTO) o è dichiarato NON-VERIFICATO.

Forma di un file di verdetti:

    {"rotta": "/positions", "gruppo": "Organizzazione", "sottogruppo": "Struttura",
     "voce": "Posizioni", "file": "apps/web/src/app/(authenticated)/positions/page.tsx",
     "data": "2026-12-07", "processo": "B",
     "verdetti": [
       {"criteri": ["PC-01", "PC-02"], "verdetto": "OK", "sezione": "tutte", "evidenza": "page.tsx:40 …"},
       {"criteri": ["VA-03"], "verdetto": "DIFETTO", "sezione": "Riquadri", "evidenza": "page.tsx:88 …",
        "gravita": "grave", "classe": "contatore-senza-confronto", "proposta": "…"},
       {"criteri": ["VD-01"], "verdetto": "DA-VERIFICARE", "sezione": "Titolo", "evidenza": "…", "misura": "…"}
     ]}

Uso: python3 scripts/qa-web/registro_collaudo.py <cartella del collaudo> [--chiusura]
Esce 0 se il registro è completo, 1 se no; scrive comunque REGISTRO.tsv con ciò che c'è.
"""
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

CRITERI = Path(__file__).resolve().parents[2] / ".claude/skills/collaudo-frontend/CRITERI.md"
CRITERIO_RE = re.compile(r"^### ([A-Z]{2}-\d{2}) · (\S.*)$")
VERDETTI = ("OK", "DIFETTO", "NON-APPLICABILE", "DA-VERIFICARE", "NON-VERIFICATO")
GRAVITA = ("bloccante", "grave", "media", "lieve")
COLONNE = ("id", "data", "processo", "gruppo", "sottogruppo", "rotta", "sezione", "criterio",
           "verdetto", "evidenza", "gravità", "classe", "proposta")


def criteri_attivi(percorso=CRITERI):
    ids = []
    for riga in percorso.read_text(encoding="utf-8").splitlines():
        m = CRITERIO_RE.match(riga)
        if m and "RITIRATO" not in m.group(2):
            ids.append(m.group(1))
    return ids


def pulito(v):
    return " ".join(str(v or "").split())


def main():
    argomenti = [a for a in sys.argv[1:] if not a.startswith("--")]
    chiusura = "--chiusura" in sys.argv
    if not argomenti:
        print(__doc__)
        return 2
    cartella = Path(argomenti[0])
    attivi = criteri_attivi()
    noti = set(attivi)
    errori, righe = [], []
    pagine = sorted((cartella / "verdetti").rglob("*.json"))
    if not pagine:
        print(f"ROSSO nessun file di verdetti in {cartella / 'verdetti'}")
        return 1
    per_pagina = {}
    for f in pagine:
        nome = f.relative_to(cartella)
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            errori.append(f"{nome}: JSON non valido ({e})")
            continue
        for campo in ("rotta", "gruppo", "verdetti"):
            if not d.get(campo):
                errori.append(f"{nome}: manca «{campo}»")
        visti = Counter()
        esiti = defaultdict(set)
        for i, v in enumerate(d.get("verdetti", []), 1):
            ids = v.get("criteri") or ([v["criterio"]] if v.get("criterio") else [])
            dove = f"{nome} verdetto {i}"
            if not ids:
                errori.append(f"{dove}: nessun criterio")
            verdetto = v.get("verdetto")
            if verdetto not in VERDETTI:
                errori.append(f"{dove}: verdetto «{verdetto}» non ammesso")
            if not pulito(v.get("evidenza")):
                errori.append(f"{dove}: senza evidenza")
            if verdetto == "DIFETTO":
                if v.get("gravita") not in GRAVITA:
                    errori.append(f"{dove}: DIFETTO senza gravità ammessa")
                for campo in ("classe", "proposta"):
                    if not pulito(v.get(campo)):
                        errori.append(f"{dove}: DIFETTO senza «{campo}»")
            if verdetto == "DA-VERIFICARE":
                if not pulito(v.get("misura")):
                    errori.append(f"{dove}: DA-VERIFICARE senza la misura da fare")
                if chiusura:
                    errori.append(f"{dove}: DA-VERIFICARE ancora aperto alla chiusura")
            for c in ids:
                if c not in noti:
                    errori.append(f"{dove}: criterio {c} sconosciuto o ritirato")
                visti[c] += 1
                esiti[c].add(verdetto)
                evidenza = pulito(v.get("evidenza"))
                if verdetto == "DA-VERIFICARE":
                    evidenza = f"{evidenza} | misura: {pulito(v.get('misura'))}"
                righe.append({
                    "data": d.get("data", ""), "processo": d.get("processo", "B"),
                    "gruppo": d.get("gruppo", ""), "sottogruppo": d.get("sottogruppo", ""),
                    "rotta": d.get("rotta", ""), "sezione": pulito(v.get("sezione")) or "tutte",
                    "criterio": c, "verdetto": verdetto, "evidenza": evidenza,
                    "gravità": v.get("gravita", "") if verdetto == "DIFETTO" else "",
                    "classe": pulito(v.get("classe")) if verdetto == "DIFETTO" else "",
                    "proposta": pulito(v.get("proposta")) if verdetto == "DIFETTO" else "",
                })
        mancanti = [c for c in attivi if c not in visti]
        if mancanti:
            errori.append(f"{nome}: {len(mancanti)} criteri senza verdetto ({', '.join(mancanti[:12])}{' …' if len(mancanti) > 12 else ''})")
        for c, e in esiti.items():
            if "OK" in e and "DIFETTO" in e:
                errori.append(f"{nome}: {c} è insieme OK e DIFETTO; un criterio con un difetto in una sezione non è OK nella pagina")
        per_pagina[d.get("rotta", str(nome))] = (d.get("gruppo", ""), esiti)

    righe.sort(key=lambda r: (r["gruppo"], r["sottogruppo"], r["rotta"], attivi.index(r["criterio"]) if r["criterio"] in noti else 999))
    for n, r in enumerate(righe, 1):
        r["id"] = f"B{n:05d}"
    with open(cartella / "REGISTRO.tsv", "w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=COLONNE, delimiter="\t", lineterminator="\n", quoting=csv.QUOTE_MINIMAL)
        w.writeheader()
        w.writerows(righe)

    # Conto per pagina e criterio: un criterio con un DIFETTO in qualunque sezione è un DIFETTO della pagina.
    def esito(e):
        for v in ("DIFETTO", "DA-VERIFICARE", "NON-VERIFICATO", "OK", "NON-APPLICABILE"):
            if v in e:
                return v
        return "?"
    conto = Counter()
    per_gruppo = defaultdict(Counter)
    per_famiglia = defaultdict(Counter)
    for rotta, (gruppo, esiti) in per_pagina.items():
        for c, e in esiti.items():
            x = esito(e)
            conto[x] += 1
            per_gruppo[gruppo][x] += 1
            per_famiglia[c[:2]][x] += 1
    classi = Counter(r["classe"] for r in righe if r["verdetto"] == "DIFETTO")
    print(f"{len(per_pagina)} pagine, {len(righe)} righe, {sum(conto.values())} verdetti pagina×criterio: " +
          ", ".join(f"{k} {v}" for k, v in conto.most_common()))
    for g, c in sorted(per_gruppo.items()):
        print(f"  gruppo {g}: " + ", ".join(f"{k} {v}" for k, v in c.most_common()))
    print("  difetti per famiglia: " + ", ".join(f"{f} {c['DIFETTO']}" for f, c in sorted(per_famiglia.items()) if c["DIFETTO"]))
    print(f"  {len(classi)} classi di difetto; le prime: " + ", ".join(f"{k} ({v})" for k, v in classi.most_common(12)))
    for e in errori:
        print(f"ROSSO {e}")
    if errori:
        print(f"{len(errori)} rilievi: registro non completo")
        return 1
    print(f"VERDE registro completo ({cartella / 'REGISTRO.tsv'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
