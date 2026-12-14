"""Scrive <giro>/fatti/<cognome-nome>.json (la cartella che contiene strumenti/) dal risultato di fatti.sql (sola lettura del database tramite sql.sh)."""
import json, re, subprocess, sys, unicodedata
from pathlib import Path
D = Path(__file__).resolve().parents[1]
piano = json.loads((D / "strumenti/piano_accessi.json").read_text())
uids = json.dumps([{"uid": p["uid"]} for p in piano])
out = subprocess.run(["bash", str(D / "strumenti/sql.sh"), str(D / "strumenti/fatti.sql"), "-F", "\t", "-v", f"piano={uids}"], capture_output=True, text=True)
if out.returncode:
    sys.exit(out.stderr)
def cartella(n):
    n = unicodedata.normalize("NFD", n.lower()); n = "".join(ch for ch in n if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", n).strip("-")
(D / "fatti").mkdir(exist_ok=True)
for riga in out.stdout.splitlines():
    uid, js = riga.split("\t", 1)
    f = json.loads(js)
    (D / "fatti" / f"{cartella(f['nome'])}.json").write_text(json.dumps(f, ensure_ascii=False, indent=1) + "\n")
    print(f["nome"])
