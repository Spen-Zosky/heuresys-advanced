#!/usr/bin/env python3
"""scripts/qa-web/check_criteri.py — controllo della lista dei criteri di giudizio del frontend.

La lista sta in `.claude/skills/collaudo-frontend/CRITERI.md` e impara a ogni collaudo (sezione
«Come la lista impara»). Questo controllo tiene in ordine ciò che cresce:

- ogni criterio ha un titolo `### XX-NN · titolo` sotto una famiglia `## XX — nome`;
- ogni criterio attivo ha i campi Domanda, Difetto tipico e Origine, e l'origine porta una data;
- gli identificativi sono unici;
- la riga «Criteri attivi: N» coincide con il conto dei criteri non ritirati;
- ogni riga del registro delle aggiunte nomina un criterio che esiste.

Uso: python3 scripts/qa-web/check_criteri.py [percorso]   (esce 0 se tutto è in ordine, 1 se no)
"""
import re
import subprocess
import sys
from pathlib import Path

PREDEFINITO = ".claude/skills/collaudo-frontend/CRITERI.md"
FAMIGLIA_RE = re.compile(r"^## ([A-Z]{2}) — \S")
CRITERIO_RE = re.compile(r"^### ([A-Z]{2})-(\d{2}) · (\S.*)$")
CONTO_RE = re.compile(r"^Criteri attivi: (\d+)\s*$")
DATA_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
CAMPI = ("Domanda", "Difetto tipico", "Origine")
REGISTRO_RE = re.compile(r"^\| (\d{4}-\d{2}-\d{2}) \| ([A-Z]{2}-\d{2}) \|")


def radice():
    try:
        return Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip())
    except (subprocess.CalledProcessError, FileNotFoundError):
        return Path.cwd()


def controlla(testo):
    errori = []
    famiglie = set()
    famiglia = None
    criteri = {}
    attuale = None
    conto_dichiarato = None
    nel_registro = False
    registro = []

    for n, riga in enumerate(testo.splitlines(), 1):
        if riga.startswith("## "):
            nel_registro = riga.strip() == "## Registro delle aggiunte"
            m = FAMIGLIA_RE.match(riga)
            famiglia = m.group(1) if m else None
            if m:
                if famiglia in famiglie:
                    errori.append(f"riga {n}: famiglia {famiglia} dichiarata due volte")
                famiglie.add(famiglia)
            attuale = None
            continue
        m = CONTO_RE.match(riga)
        if m:
            conto_dichiarato = int(m.group(1))
            continue
        if nel_registro:
            m = REGISTRO_RE.match(riga)
            if m:
                registro.append((n, m.group(2)))
            continue
        if riga.startswith("### "):
            m = CRITERIO_RE.match(riga)
            if not m:
                errori.append(f"riga {n}: titolo di criterio non nella forma «### XX-NN · titolo»")
                attuale = None
                continue
            ident = f"{m.group(1)}-{m.group(2)}"
            if ident in criteri:
                errori.append(f"riga {n}: {ident} usato due volte")
            if m.group(1) != famiglia:
                errori.append(f"riga {n}: {ident} non sta sotto la sua famiglia «## {m.group(1)} — …»")
            attuale = {"riga": n, "ritirato": "RITIRATO" in m.group(3), "campi": {}}
            criteri[ident] = attuale
            continue
        if attuale is not None:
            for campo in CAMPI:
                prefisso = f"- **{campo}:**"
                if riga.startswith(prefisso):
                    attuale["campi"][campo] = riga[len(prefisso):].strip()

    for ident, c in criteri.items():
        if c["ritirato"]:
            continue
        for campo in CAMPI:
            if not c["campi"].get(campo):
                errori.append(f"riga {c['riga']}: {ident} senza il campo «{campo}»")
        origine = c["campi"].get("Origine", "")
        if origine and not DATA_RE.search(origine):
            errori.append(f"riga {c['riga']}: {ident}, l'origine non ha una data aaaa-mm-gg")

    attivi = sum(1 for c in criteri.values() if not c["ritirato"])
    if conto_dichiarato is None:
        errori.append("manca la riga «Criteri attivi: N»")
    elif conto_dichiarato != attivi:
        errori.append(f"«Criteri attivi: {conto_dichiarato}» ma i criteri attivi sono {attivi}")

    for n, ident in registro:
        if ident not in criteri:
            errori.append(f"riga {n}: il registro nomina {ident}, che non esiste")

    return errori, attivi, len(famiglie)


def main():
    percorso = Path(sys.argv[1]) if len(sys.argv) > 1 else radice() / PREDEFINITO
    errori, attivi, famiglie = controlla(percorso.read_text(encoding="utf-8"))
    for e in errori:
        print(f"ROSSO {e}")
    if errori:
        print(f"{len(errori)} rilievi in {percorso}")
        return 1
    print(f"VERDE {attivi} criteri attivi in {famiglie} famiglie ({percorso})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
