#!/usr/bin/env python3
"""Giro 1, voce G1-17: prepara i fascicoli di giudizio sulle sole domande toccate (giro1/domande_toccate.tsv).
Stesso metodo di giro0/strumenti/giudizio_prepara.py: risposta della piattaforma (giro1/piattaforma_risposte)
e del consulente cieco (giro0/cieco, invariato) come A e B, ordine deciso dall'impronta md5 di seme||persona||domanda
(passata 1) e invertito (passata 2). Scrive <uscita>/p1/<lotto>/<persona>.md, <uscita>/p2/... e <uscita>/chiave.tsv."""
import csv, hashlib, re, sys
from pathlib import Path
G1 = Path(__file__).resolve().parent.parent
G0 = G1.parent / "giro0"
USCITA = Path(sys.argv[1])
# Facoltativi (voce G1-18): cartella delle risposte della piattaforma e elenco delle domande da giudicare.
PIAT_DIR = sys.argv[2] if len(sys.argv) > 2 else "piattaforma_risposte"
DOMANDE = sys.argv[3] if len(sys.argv) > 3 else "domande_toccate.tsv"
SEME = "giro1-ragionamento-20261208-rtl-c41e"
PIAT, CIECO = G1 / PIAT_DIR, G0 / "cieco"
LOTTI = {
 "l1": ["barbieri-riccardo", "bianchi-luca", "conti-valentina", "esposito-alice", "fiore-gabriele"],
 "l2": ["fiore-tommaso", "gatti-alessandro", "giuliani-walter", "marchetti-federica"],
 "l3": ["mariani-elisa", "martini-riccardo", "rossi-roberta", "serra-claudia"],
}
FILE = {"P1": ("persona.md", "persona.md", "persona"), "P2": ("persona.md", "persona.md", "persona"),
        "C1": ("capo.md", "capo.md", "capo"), "H2": ("hr.md", "hr_h2.md", "hr")}
NONDA = "La piattaforma non dà risposta a questa domanda da questo punto di vista."
def sezioni(f):
    out, cur = {}, None
    if not f.exists(): return out
    for riga in f.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^##\s+([A-Z]{1,2}\d)\b", riga)
        if m: cur = m.group(1); out[cur] = []; continue
        if cur: out[cur].append(riga)
    return {k: "\n".join(v).strip() for k, v in out.items()}
toccate = {}
with open(G1 / DOMANDE, encoding="utf-8") as f:
    for r in csv.DictReader(f, delimiter="\t"):
        toccate.setdefault(r["persona"], []).append(r["domanda"])
if DOMANDE == "domande_toccate.tsv":
    assert sum(len(v) for v in toccate.values()) == 24, "le domande toccate devono essere 24"
    assert sorted(toccate) == sorted(s for l in LOTTI.values() for s in l), "persone dei lotti diverse da quelle toccate"
LOTTI = {k: [s for s in v if s in toccate] for k, v in LOTTI.items()}
LOTTI = {k: v for k, v in LOTTI.items() if v}
chiave = ["passata\tlotto\tpersona\tdomanda\tA\tB"]
for lotto, persone in LOTTI.items():
    for slug in persone:
        blocchi = {1: [], 2: []}
        for k in sorted(toccate[slug]):
            fp, fc, vista = FILE[k]
            sp = sezioni(PIAT / slug / fp).get(k) or NONDA
            sc = sezioni(CIECO / slug / fc).get(k)
            assert sc, f"manca la risposta cieca {slug} {k}"
            h = int(hashlib.md5(f"{SEME}|{slug}|{k}".encode()).hexdigest(), 16) % 2
            for passata in (1, 2):
                piat_e_A = (h == 0) == (passata == 1)
                A, B = (sp, sc) if piat_e_A else (sc, sp)
                chiave.append(f"{passata}\t{lotto}\t{slug}\t{k}\t{'piattaforma' if piat_e_A else 'cieco'}\t{'cieco' if piat_e_A else 'piattaforma'}")
                blocchi[passata].append(f"## {k} (vista: {vista})\n\n### Risposta A\n\n{A}\n\n### Risposta B\n\n{B}\n")
        for passata in (1, 2):
            d = USCITA / f"p{passata}" / lotto; d.mkdir(parents=True, exist_ok=True)
            (d / f"{slug}.md").write_text(f"# {slug}: risposte da giudicare\n\n" + "\n".join(blocchi[passata]), encoding="utf-8")
(USCITA / "chiave.tsv").write_text("\n".join(chiave) + "\n", encoding="utf-8")
print(len(chiave) - 1, "giudizi da dare")
