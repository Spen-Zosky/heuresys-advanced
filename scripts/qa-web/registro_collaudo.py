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
  (OK o DIFETTO) o è dichiarato NON-VERIFICATO; e nessun RINVIATO resta aperto;
- un NON-VERIFICATO dice perché (`motivo`); se nasce da un DA-VERIFICARE rimandato conserva la `misura`
  e la sua `via` (pagina aperta, dato), e il registro le riporta, così il collaudo che segue le ritrova;
- con `--base <cartella>`, ogni citazione `file:riga` dell'evidenza punta a un file del codice giudicato
  e a una riga che esiste (un nome nudo come `page.tsx:40` si cerca prima accanto al file della pagina).

Se nella cartella c'è `MACROCLASSI.tsv` (colonne `macroclasse`, `classe`), il conto raggruppa le classi di
difetto nelle macroclassi, cioè nelle cause comuni, per gruppo: pagine toccate, righe e gravità. Una classe
che non ha macroclasse si elenca, perché il rapporto non la perda.

RINVIATO vale solo per un criterio aggiunto a CRITERI.md dopo il giudizio della pagina: lo giudica il
ripasso finale. `--rinvia-nuovi` lo scrive da sé, nei file delle pagine, per ogni criterio attivo che
manca, con la data di oggi; alla chiusura non ne deve restare nessuno.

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

Uso: python3 scripts/qa-web/registro_collaudo.py <cartella del collaudo> [--chiusura] [--rinvia-nuovi] [--base <codice>]
Esce 0 se il registro è completo, 1 se no; scrive comunque REGISTRO.tsv con ciò che c'è.
"""
import csv
import datetime
import json
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

CRITERI = Path(__file__).resolve().parents[2] / ".claude/skills/collaudo-frontend/CRITERI.md"
CRITERIO_RE = re.compile(r"^### ([A-Z]{2}-\d{2}) · (\S.*)$")
VERDETTI = ("OK", "DIFETTO", "NON-APPLICABILE", "DA-VERIFICARE", "NON-VERIFICATO", "RINVIATO")
CITAZIONE_RE = re.compile(r"([A-Za-z0-9_.\[\]()@-]+(?:/[A-Za-z0-9_.\[\]()@-]+)*\.(?:tsx?|json|sql|py|sh|md|css|mjs)):(\d+)(?:-(\d+))?")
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


class Codice:
    """I file del codice giudicato, per controllare che una citazione file:riga esista."""

    def __init__(self, base):
        self.base = Path(base)
        elenco = subprocess.run(["git", "-C", str(self.base), "ls-files"], capture_output=True, text=True, check=True)
        self.file = elenco.stdout.splitlines()
        self.righe = {}

    def quante(self, rel):
        if rel not in self.righe:
            try:
                self.righe[rel] = len((self.base / rel).read_text(encoding="utf-8", errors="replace").splitlines())
            except OSError:
                self.righe[rel] = -1
        return self.righe[rel]

    def controlla(self, citato, riga, file_pagina):
        """None se la citazione regge, altrimenti il motivo."""
        # Una parentesi aperta nel testo («(page.tsx:40)») non è un gruppo di rotte di Next («(authenticated)/»).
        while citato.startswith("(") and ")" not in citato.split("/")[0]:
            citato = citato[1:]
        if citato.startswith("dist/") or "/dist/" in citato:
            return None  # codice di un pacchetto pubblicato (per esempio @heuresys/ui), fuori dal repo
        candidati = []
        if "/" not in citato and file_pagina:
            vicino = str(Path(file_pagina).parent / citato)
            if vicino in self.file:
                candidati = [vicino]
        if not candidati:
            candidati = [f for f in self.file if f == citato or f.endswith("/" + citato)]
        if not candidati:
            return f"{citato} non esiste nel codice giudicato"
        if any(self.quante(f) >= riga for f in candidati):
            return None
        return f"{citato}:{riga} oltre la fine del file ({max(self.quante(f) for f in candidati)} righe)"


def rinvia_nuovi(pagine, attivi):
    """Per ogni pagina, i criteri attivi senza verdetto diventano RINVIATO: li giudica il ripasso finale."""
    oggi = datetime.date.today().isoformat()
    toccate = 0
    for f in pagine:
        d = json.loads(f.read_text(encoding="utf-8"))
        visti = {c for v in d.get("verdetti", []) for c in (v.get("criteri") or [v.get("criterio")])}
        mancanti = [c for c in attivi if c not in visti]
        if mancanti:
            d["verdetti"].append({"criteri": mancanti, "verdetto": "RINVIATO", "sezione": "tutte",
                                  "evidenza": f"criteri aggiunti a CRITERI.md dopo il giudizio di questa pagina (rinviati il {oggi}): li giudica il ripasso finale"})
            f.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            toccate += 1
    return toccate


def main():
    # Il valore di --base non è la cartella del collaudo, in qualunque posizione stia l'opzione.
    i_base = sys.argv.index("--base") if "--base" in sys.argv else None
    if i_base is not None and (i_base + 1 >= len(sys.argv) or sys.argv[i_base + 1].startswith("--")):
        print("ROSSO --base vuole la cartella del codice giudicato")
        return 2
    argomenti = [a for n, a in enumerate(sys.argv) if n > 0 and not a.startswith("--")
                 and (i_base is None or n != i_base + 1)]
    chiusura = "--chiusura" in sys.argv
    if not argomenti:
        print(__doc__)
        return 2
    cartella = Path(argomenti[0])
    codice = Codice(sys.argv[i_base + 1]) if i_base is not None else None
    attivi = criteri_attivi()
    noti = set(attivi)
    errori, righe = [], []
    pagine = sorted((cartella / "verdetti").rglob("*.json"))
    if not pagine:
        print(f"ROSSO nessun file di verdetti in {cartella / 'verdetti'}")
        return 1
    if "--rinvia-nuovi" in sys.argv:
        print(f"rinviati i criteri nuovi in {rinvia_nuovi(pagine, attivi)} pagine")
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
            if verdetto == "RINVIATO" and chiusura:
                errori.append(f"{dove}: RINVIATO ancora aperto alla chiusura (manca il ripasso finale)")
            if codice:
                for m in CITAZIONE_RE.finditer(str(v.get("evidenza") or "")):
                    motivo = codice.controlla(m.group(1), int(m.group(3) or m.group(2)), d.get("file"))
                    if motivo:
                        errori.append(f"{dove}: citazione che non regge: {motivo}")
            if verdetto == "DA-VERIFICARE":
                if not pulito(v.get("misura")):
                    errori.append(f"{dove}: DA-VERIFICARE senza la misura da fare")
                if chiusura:
                    errori.append(f"{dove}: DA-VERIFICARE ancora aperto alla chiusura")
            if verdetto == "NON-VERIFICATO" and not pulito(v.get("motivo")):
                errori.append(f"{dove}: NON-VERIFICATO senza il motivo")
            for c in ids:
                if c not in noti:
                    errori.append(f"{dove}: criterio {c} sconosciuto o ritirato")
                visti[c] += 1
                esiti[c].add(verdetto)
                evidenza = pulito(v.get("evidenza"))
                if verdetto == "DA-VERIFICARE":
                    evidenza = f"{evidenza} | misura: {pulito(v.get('misura'))}"
                elif verdetto == "NON-VERIFICATO":
                    if pulito(v.get("misura")):
                        via = f" ({pulito(v.get('via'))})" if pulito(v.get("via")) else ""
                        evidenza = f"{evidenza} | misura rimandata{via}: {pulito(v.get('misura'))}"
                    evidenza = f"{evidenza} | motivo: {pulito(v.get('motivo'))}"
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
        for v in ("DIFETTO", "DA-VERIFICARE", "NON-VERIFICATO", "RINVIATO", "OK", "NON-APPLICABILE"):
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
    macro_file = cartella / "MACROCLASSI.tsv"
    if macro_file.exists():
        with open(macro_file, encoding="utf-8") as fh:
            macro = {r["classe"]: r["macroclasse"] for r in csv.DictReader(fh, delimiter="\t")}
        difetti = [r for r in righe if r["verdetto"] == "DIFETTO"]
        senza = Counter(r["classe"] for r in difetti if r["classe"] not in macro)
        for g in sorted({r["gruppo"] for r in difetti}):
            pagine_m, righe_m, grav_m = defaultdict(set), Counter(), defaultdict(Counter)
            for r in difetti:
                if r["gruppo"] == g and r["classe"] in macro:
                    m = macro[r["classe"]]
                    pagine_m[m].add(r["rotta"])
                    righe_m[m] += 1
                    grav_m[m][r["gravità"]] += 1
            print(f"  macroclassi del gruppo {g}:")
            for m in sorted(righe_m, key=lambda k: (-len(pagine_m[k]), -righe_m[k])):
                print(f"    {len(pagine_m[m]):3d} pagine {righe_m[m]:4d} righe ({', '.join(f'{k} {v}' for k, v in grav_m[m].most_common())}) {m}")
        if senza:
            print("  classi senza macroclasse: " + ", ".join(f"{k} ({v})" for k, v in senza.most_common()))
    for e in errori:
        print(f"ROSSO {e}")
    if errori:
        print(f"{len(errori)} rilievi: registro non completo")
        return 1
    print(f"VERDE registro completo ({cartella / 'REGISTRO.tsv'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
