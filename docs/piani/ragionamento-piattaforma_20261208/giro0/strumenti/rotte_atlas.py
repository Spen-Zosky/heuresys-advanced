"""Elenca dalle rotte GET dell'atlante quelle che servono al giro 0, con i parametri di query (sola lettura del file)."""
import re, sys, json, yaml
from pathlib import Path
root = Path(__file__).resolve().parents[5]
a = yaml.safe_load((root / "docs/kb/atlas/atlas.yaml").read_text())["api"]
pat = re.compile(sys.argv[1]) if len(sys.argv) > 1 else re.compile(".")
out = []
for mod, m in a.items():
    for pre in m.get("prefixes") or []:
        for r in m.get("routes") or []:
            if r.get("method") != "GET":
                continue
            full = (pre.rstrip("/") + ("" if r["path"] == "/" else r["path"]))
            if not pat.search(full):
                continue
            q = [f["name"] for f in ((r.get("params") or {}).get("querystring") or {}).get("fields") or []]
            out.append((full, r.get("permission"), q))
for full, perm, q in sorted(set((f, p, tuple(q)) for f, p, q in out)):
    print(f"{full}\t{perm}\t{','.join(q)}")
