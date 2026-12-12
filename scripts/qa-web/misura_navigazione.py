"""scripts/qa-web/misura_navigazione.py — misura dal codice dei collegamenti fra pagine rispetto alla barra laterale.

Per ogni pagina autenticata di apps/web legge i collegamenti statici (href, router.push) e le schede di sezione
(components/section-tabs.tsx) e dice se il clic sposta la voce accesa della barra: nella stessa voce, fra sorelle dello
stesso sottogruppo, in un altro sottogruppo, in un altro gruppo. La voce accesa si calcola come in
app/(authenticated)/layout.tsx (prefisso più lungo, poi la regola delle schede). La struttura della barra è quella
approvata (docs/piani/navigazione_20261207/struttura_v7.json, esportazione di Enzo del 2026-12-02).
Serve ai criteri NV-09 e NV-10 del collaudo (.claude/skills/collaudo-frontend/CRITERI.md).

Uso: python3 scripts/qa-web/misura_navigazione.py [radice-repo] [struttura.json] [cartella-uscita]
Non misura i collegamenti costruiti a runtime (avvisi del quadro, scheda rapida, assistente): si contano a parte.
"""
import json, os, re, sys, collections, csv
args = sys.argv[1:] + [None] * 3
REPO = args[0] or os.getcwd()
V7 = args[1] or os.path.join(REPO, "docs/piani/navigazione_20261207/struttura_v7.json")
OUT = args[2] or os.path.join(REPO, "docs/piani/navigazione_20261207")
WEB = os.path.join(REPO, "apps/web/src")
APP = os.path.join(WEB, "app/(authenticated)")
# 1. sidebar v7: rotta -> percorso [gruppo, rami...]
v7 = json.load(open(V7))
side = {}
def walk(n, path):
    i = n["id"]
    if i.startswith("l:"):
        side[i[2:]] = path
    for k in n.get("kids", []):
        walk(k, path + ([i.split(":",1)[1]] if not i.startswith("l:") else []))
for g in v7["tree"]: walk(g, [])
# 2. schede di sezione del layout
st = open(os.path.join(WEB, "components/section-tabs.tsx")).read()
groups = re.findall(r'\{ id: "(\w+)", tabs: \[(.*?)\] \}', st, re.S)
tabgroups = {gid: re.findall(r'href: "([^"]+)"', body) for gid, body in groups}
# 3. pagine
def route_of(d):
    rel = os.path.relpath(d, APP)
    if rel == ".": return "/"
    parts = [p for p in rel.split(os.sep) if not (p.startswith("(") and p.endswith(")"))]
    return "/" + "/".join(parts)
pages = {}
for root, dirs, files in os.walk(APP):
    if "page.tsx" in files: pages[route_of(root)] = root
def own_files(d):
    out = []
    for root, dirs, files in os.walk(d):
        if root != d and "page.tsx" in files:
            dirs[:] = []; continue
        out += [os.path.join(root, f) for f in files if f.endswith((".tsx", ".ts")) and ".test." not in f]
    return out
LINK = re.compile(r'''(?:href\s*[:=]\s*\{?\s*|router\.(?:push|replace)\(\s*|<Link[^>]*?href=\{?\s*|\bto:\s*)["'`](/[^"'`$?#\s]*)''')
def entry(path):
    """voce di sidebar accesa per un indirizzo, come in layout.tsx (prefisso più lungo, poi schede)."""
    clean = re.sub(r"\[[^\]]+\]", "x", path).rstrip("/") or "/"
    best = None
    for r in side:
        if clean == r or clean.startswith(r + "/"):
            if best is None or len(r) > len(best): best = r
    for g in tabgroups.values():
        if clean in g and clean not in side and g[0] in side: return g[0]
    return best
def rel(a, b):
    if a is None or b is None: return "fuori-sidebar"
    if a == b: return "stessa-voce"
    pa, pb = side[a], side[b]
    if pa[0] != pb[0]: return "altro-gruppo"
    if pa == pb: return "stesso-sottogruppo"
    return "altro-sottogruppo"
rows = []
for r, d in sorted(pages.items()):
    src = entry(r)
    for f in own_files(d):
        txt = open(f, encoding="utf-8").read()
        for m in LINK.finditer(txt):
            tgt = m.group(1).rstrip("/") or "/"
            if tgt.startswith(("/v1", "/api", "/_next")) or "." in tgt.split("/")[-1]: continue
            line = txt.count("\n", 0, m.start()) + 1
            te = entry(tgt)
            rows.append((r, src or "", os.path.relpath(f, REPO), line, tgt, te or "", rel(src, te)))
with open(os.path.join(OUT, "collegamenti.tsv"), "w", newline="") as fh:
    w = csv.writer(fh, delimiter="\t", lineterminator="\n"); w.writerow(["pagina","voce_accesa_pagina","file","riga","destinazione","voce_accesa_destinazione","relazione"]); w.writerows(rows)
# riepiloghi
byrel = collections.Counter(x[6] for x in rows)
pages_by_rel = collections.defaultdict(set)
for x in rows: pages_by_rel[x[6]].add(x[0])
print("pagine autenticate:", len(pages), " voci sidebar v7:", len(side), " collegamenti statici:", len(rows))
for k, v in byrel.most_common(): print(f"  {k}: {v} collegamenti da {len(pages_by_rel[k])} pagine")
moving = {x[0] for x in rows if x[6] in ("altro-gruppo","altro-sottogruppo","stesso-sottogruppo")}
print("pagine con almeno un collegamento che sposta la voce accesa:", len(moving))
cross = {x[0] for x in rows if x[6] in ("altro-gruppo","altro-sottogruppo")}
print("  di cui verso altro sottogruppo o gruppo:", len(cross))
# schede di sezione
print("\nschede di sezione (layout):")
dup = 0; crossg = 0
for gid, tabs in tabgroups.items():
    det = []
    for t in tabs:
        p = side.get(t); det.append(f"{t}[{'/'.join(p) if p else 'senza voce'}]")
        if p and t != tabs[0]: dup += 1
    g0 = side.get(tabs[0], ["?"])
    grs = {tuple(side[t][:1]) for t in tabs if t in side}
    if len(grs) > 1: crossg += 1
    print(f"  {gid}: " + "; ".join(det))
print("schede che hanno anche una voce propria di sidebar (doppio binario):", dup)
print("gruppi di schede che attraversano gruppi della sidebar:", crossg)
crosss = sum(1 for tabs in tabgroups.values() if len({tuple(side[t]) for t in tabs if t in side}) > 1)
print("gruppi di schede che attraversano sottogruppi (o gruppi):", crosss)
senza = [t for tabs in tabgroups.values() for t in tabs if t not in side]
print("schede senza voce propria:", len(senza), senza)
br = collections.defaultdict(list)
for r, p in side.items(): br["/".join(p)].append(r)
tabof = {t: g for g, ts in tabgroups.items() for t in ts}
tutte = parte = nessuna = 0
for b, rs in br.items():
    gs = {tabof.get(r) for r in rs}
    n = sum(1 for r in rs if r in tabof)
    if n == len(rs) and len(gs) == 1: tutte += 1
    elif n: parte += 1
    else: nessuna += 1
print(f"sottogruppi della barra: {len(br)}; con tutte le voci in una barra di schede: {tutte}; in parte: {parte}; nessuna: {nessuna}")
