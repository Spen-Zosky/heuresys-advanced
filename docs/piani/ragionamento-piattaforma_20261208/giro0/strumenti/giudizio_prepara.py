#!/usr/bin/env python3
"""Giro 0, voce G0-7: prepara i fascicoli di giudizio, due passate con l'ordine scambiato.
Per ogni domanda mette la risposta della piattaforma e quella del consulente cieco come A e B,
in un ordine deciso dall'impronta md5 di seme||persona||domanda (passata 1) e invertito (passata 2).
Scrive <uscita>/p1/<lotto>/<persona>.md, <uscita>/p2/... e la chiave <uscita>/chiave.tsv, che i giudici non leggono."""
import hashlib, re, sys
from pathlib import Path
QUI = Path(__file__).resolve().parent.parent
USCITA = Path(sys.argv[1])
SEME = "giro0-ragionamento-20261208-rtl-7f3a"
PIAT, CIECO = QUI / "piattaforma_risposte", QUI / "cieco"
LOTTI = {
 "l1": ["bruno-noemi", "fiore-gabriele", "gallo-roberta", "barbieri-riccardo", "de-rosa-andrea"],
 "l2": ["moretti-valentina", "gatti-alessandro", "mariani-elisa", "serra-claudia", "rossi-roberta"],
 "l3": ["marchetti-federica", "conti-valentina", "bianchi-luca", "martini-riccardo", "esposito-alice"],
 "l4": ["fiore-tommaso", "giuliani-walter", "longo-yuri", "messina-alberto", "cattaneo-davide"],
 "l5": ["_sistema"],
}
def sezioni(f):
    out, cur = {}, None
    if not f.exists(): return out
    for riga in f.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^##\s+([A-Z]{1,2}\d)\b", riga)
        if m: cur = m.group(1); out[cur] = []; continue
        if cur: out[cur].append(riga)
    return {k: "\n".join(v).strip() for k, v in out.items()}
# domanda -> (file piattaforma, file cieco, vista)
def piano(slug):
    if slug == "_sistema":
        return [("V1", PIAT/"_sistema.md", CIECO/"_sistema.md", "vertice"), ("V2", PIAT/"_sistema.md", CIECO/"_sistema.md", "vertice"),
                ("PR1", PIAT/"_sistema.md", CIECO/"_sistema.md", "hr"), ("T2", PIAT/"_sistema.md", CIECO/"gatti-alessandro/squadra.md", "capo di Monza"),
                ("T4", None, CIECO/"_sistema.md", "hr"), ("T5", PIAT/"mariani-elisa/capo.md", CIECO/"gatti-alessandro/squadra.md", "capo")]
    p, c = PIAT/slug, CIECO/slug
    q = [(k, p/"persona.md", c/"persona.md", "persona") for k in ("P1", "P2", "P3", "T1")]
    q += [(k, p/"capo.md", c/"capo.md", "capo") for k in ("C1", "C2")]
    q += [("H1", p/"hr.md", c/"hr.md", "hr"), ("T3", p/"hr.md", c/"hr.md", "hr"), ("H2", p/"hr.md", c/"hr_h2.md", "hr")]
    q += [(k, p/"squadra.md", c/"squadra.md", "capo della propria unità") for k in ("K1", "K2", "K3")]
    return q
chiave = ["passata\tlotto\tpersona\tdomanda\tA\tB"]
NONDA = "La piattaforma non dà risposta a questa domanda da questo punto di vista."
for lotto, persone in LOTTI.items():
    for slug in persone:
        blocchi = {1: [], 2: []}
        for k, fp, fc, vista in piano(slug):
            sc = sezioni(fc).get(k)
            if k == "T4":
                g, l = sezioni(PIAT/"gallo-roberta/hr.md").get("T4", ""), sezioni(PIAT/"longo-yuri/hr.md").get("T4", "")
                sp = ("Dalla vista HR di Gallo Roberta:\n" + g + "\n\nDalla vista HR di Longo Yuri:\n" + l) if (g or l) else None
            else:
                sp = sezioni(fp).get(k) if fp else None
            if sc is None and sp is None: continue
            if k == "T2" or (fp is not None and k != "T4" and not fp.exists()):
                continue  # non misurata sulla piattaforma: T2 senza chiamata, nessuna vista del capo per il vertice
            sp = sp or NONDA
            sc = sc or "(nessuna risposta)"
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
