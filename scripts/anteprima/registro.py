#!/usr/bin/env python3
"""scripts/anteprima/registro.py — il registro delle modifiche messe in anteprima (ADR-0068 D6).

Una riga per ogni modifica che si mette in anteprima per «vederla». Stati (insieme chiuso):

  in-test     pubblicata in anteprima, Enzo la prova
  approvato   Enzo l'ha approvata: comincia la formalizzazione (PR, CI, unione, rilascio)
  applicato   e' in produzione: il commit unito e' antenato di quello in servizio
  scartato    Enzo non la vuole: il ramo non si unisce
  sospeso     ferma, per una ragione scritta nella nota

La catena di formalizzazione di una voce approvata ha cinque passi: pr, ci, unione, armato,
applicato. L'ultimo non si scrive a mano: lo mette `verifica-applicati`, che guarda la produzione.

La fonte e' un giornale a sola aggiunta (eventi.ndjson): ogni scrittura e' un evento con ora e
autore, e lo stato di una voce si ricava rileggendo i suoi eventi. Da li' si rigenerano, a ogni
scrittura, la tabella (registro.tsv) e la pagina che Enzo apre (pubblico/index.html). Le scritture
passano sotto un blocco di file, cosi' due thread non si sovrascrivono.

Uso:  registro.py --base <cartella> <comando> [argomenti]   (vedi --help di ogni comando)
"""
from __future__ import annotations

import argparse
import datetime as dt
import fcntl
import html
import json
import os
import subprocess
import sys
from pathlib import Path

STATI = ("in-test", "approvato", "applicato", "scartato", "sospeso")
PASSI = ("pr", "ci", "unione", "armato", "applicato")
try:
    from zoneinfo import ZoneInfo
    ROMA = ZoneInfo("Europe/Rome")
except Exception:  # pragma: no cover - python senza tzdata
    ROMA = dt.timezone(dt.timedelta(hours=1))


def adesso() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ora_roma(iso: str) -> str:
    try:
        t = dt.datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return iso
    return t.astimezone(ROMA).strftime("%d/%m %H:%M")


class Registro:
    def __init__(self, base: Path):
        self.dir = base / "registro"
        self.pub = base / "pubblico"
        self.giornale = self.dir / "eventi.ndjson"
        self.dir.mkdir(parents=True, exist_ok=True)
        self.pub.mkdir(parents=True, exist_ok=True)

    # -- giornale -------------------------------------------------------------------------
    def eventi(self) -> list[dict]:
        if not self.giornale.exists():
            return []
        out = []
        for n, riga in enumerate(self.giornale.read_text(encoding="utf-8").splitlines(), 1):
            if riga.strip():
                try:
                    out.append(json.loads(riga))
                except json.JSONDecodeError:
                    sys.exit(f"[registro] FERMO: riga {n} del giornale illeggibile")
        return out

    def scrivi(self, evento: dict) -> None:
        evento = {"ora": adesso(), **evento}
        with open(self.dir / ".blocco", "w") as blocco:
            fcntl.flock(blocco, fcntl.LOCK_EX)
            with open(self.giornale, "a", encoding="utf-8") as f:
                f.write(json.dumps(evento, ensure_ascii=False) + "\n")
                f.flush()
                os.fsync(f.fileno())
            self.rigenera()

    # -- stato derivato ---------------------------------------------------------------------
    def stato(self) -> tuple[dict, dict]:
        voci: dict[str, dict] = {}
        anteprima: dict = {}
        for e in self.eventi():
            t = e.get("tipo")
            if t == "anteprima":
                anteprima = e
                continue
            vid = e.get("voce")
            if t == "nuova":
                voci[vid] = {
                    "id": vid, "titolo": e["titolo"], "thread": e.get("thread", ""),
                    "ramo": e.get("ramo", ""), "stato": "in-test", "sha": "", "creata": e["ora"],
                    "aggiornata": e["ora"], "passi": {}, "note": [],
                }
            v = voci.get(vid)
            if v is None:
                continue
            v["aggiornata"] = e["ora"]
            if t == "in-test":
                v["sha"], v["stato"] = e.get("sha", v["sha"]), "in-test"
                if e.get("rif"):
                    v["ramo"] = e["rif"]
            elif t == "stato":
                v["stato"] = e["stato"]
            elif t == "passo":
                v["passi"][e["passo"]] = {"valore": e.get("valore", ""), "ora": e["ora"]}
                if e["passo"] == "applicato":
                    v["stato"] = "applicato"
            if e.get("nota"):
                autore = f" ({e['da']})" if e.get("da") else ""
                v["note"].append(f"{ora_roma(e['ora'])} {e['nota']}{autore}")
        return voci, anteprima

    def prossimo_id(self) -> str:
        voci, _ = self.stato()
        n = max((int(k.split("-")[1]) for k in voci if k.startswith("A-")), default=0)
        return f"A-{n + 1:03d}"

    # -- viste ------------------------------------------------------------------------------
    def rigenera(self) -> None:
        voci, ant = self.stato()
        righe = ["id\tstato\ttitolo\tthread\tramo\tsha\t" + "\t".join(PASSI) + "\taggiornata"]
        for v in voci.values():
            righe.append("\t".join([
                v["id"], v["stato"], v["titolo"], v["thread"], v["ramo"], v["sha"][:8],
                *[v["passi"].get(p, {}).get("valore", "") for p in PASSI], v["aggiornata"],
            ]))
        tmp = self.dir / "registro.tsv.nuovo"
        tmp.write_text("\n".join(righe) + "\n", encoding="utf-8")
        tmp.replace(self.dir / "registro.tsv")
        pagina = self.pub / "index.html.nuovo"
        pagina.write_text(pagina_html(voci, ant), encoding="utf-8")
        pagina.replace(self.pub / "index.html")


def pagina_html(voci: dict, ant: dict) -> str:
    e = html.escape
    ordine = {s: i for i, s in enumerate(("in-test", "approvato", "sospeso", "applicato", "scartato"))}
    elenco = sorted(voci.values(), key=lambda v: (ordine.get(v["stato"], 9), v["id"]))
    conta = {s: sum(1 for v in voci.values() if v["stato"] == s) for s in STATI}
    if ant:
        testa = (f"In anteprima ora: <b>{e(ant.get('rif', ''))}</b> ({e(ant.get('sha', '')[:8])}), "
                 f"pubblicata da {e(ant.get('chi', ''))} il {e(ora_roma(ant['ora']))}"
                 f" &middot; esito: {e(ant.get('esito', ''))}")
        if ant.get("indirizzo"):
            testa += f' &middot; <a href="{e(ant["indirizzo"])}">apri l\'anteprima</a>'
    else:
        testa = "Nessuna pubblicazione in anteprima finora."
    righe = []
    for v in elenco:
        passi = " &rarr; ".join(
            f'<span class="{"fatto" if p in v["passi"] else "manca"}">{p}'
            f'{(" " + e(v["passi"][p]["valore"])) if v["passi"].get(p, {}).get("valore") else ""}</span>'
            for p in PASSI)
        note = "<br>".join(e(n) for n in v["note"][-3:])
        righe.append(
            f'<tr class="s-{e(v["stato"])}"><td>{e(v["id"])}</td><td class="stato">{e(v["stato"])}</td>'
            f'<td>{e(v["titolo"])}<div class="nota">{note}</div></td><td>{e(v["thread"])}</td>'
            f'<td><code>{e(v["ramo"])}</code><br><code>{e(v["sha"][:8])}</code></td>'
            f'<td class="passi">{passi if v["stato"] in ("approvato", "applicato") else "&mdash;"}</td>'
            f'<td>{e(ora_roma(v["aggiornata"]))}</td></tr>')
    return f"""<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="60"><title>Registro anteprima</title>
<style>
body{{font:14px/1.4 system-ui,sans-serif;margin:16px;color:#111;background:#fff}}
h1{{font-size:18px;margin:0 0 4px}} .testa{{margin:0 0 12px;color:#333}}
table{{border-collapse:collapse;width:100%}} th,td{{border-bottom:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}}
th{{background:#eee}} .nota{{color:#555;font-size:12px}} .passi{{font-size:12px}}
.fatto{{font-weight:600}} .manca{{color:#999}} .stato{{font-weight:600;white-space:nowrap}}
.s-applicato,.s-scartato{{color:#777}} .conta{{color:#333;margin-bottom:8px}}
</style></head><body>
<h1>Registro dell'anteprima di Heuresys</h1>
<p class="testa">{testa}</p>
<p class="conta">In test {conta['in-test']} &middot; Approvate {conta['approvato']} &middot; Applicate {conta['applicato']} &middot; Sospese {conta['sospeso']} &middot; Scartate {conta['scartato']}</p>
<table><thead><tr><th>Voce</th><th>Titolo e note</th><th>Thread</th><th>Ramo e commit</th><th>Formalizzazione</th><th>Aggiornata</th><th>Stato</th></tr></thead>
<tbody>{''.join(_stato_in_fondo(r) for r in righe) or '<tr><td colspan="7">Nessuna voce.</td></tr>'}</tbody></table>
<p class="nota">Ore in ora di Roma. Pagina rigenerata a ogni scrittura del registro (scripts/anteprima/registro.py, ADR-0068); si ricarica ogni minuto.</p>
</body></html>
"""


def _stato_in_fondo(riga: str) -> str:
    """Lo stato va nell'ultima colonna (regola delle interfacce di Enzo)."""
    inizio = riga.index('<td class="stato">')
    fine = riga.index("</td>", inizio) + len("</td>")
    cella = riga[inizio:fine]
    senza = riga[:inizio] + riga[fine:]
    return senza.replace("</tr>", cella + "</tr>")


def antenato(repo: str, a: str, b: str) -> bool:
    return subprocess.run(["git", "-C", repo, "merge-base", "--is-ancestor", a, b],
                          capture_output=True).returncode == 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", required=True, type=Path)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("nuova", help="apre una voce e ne stampa l'id")
    p.add_argument("--titolo", required=True); p.add_argument("--thread", required=True)
    p.add_argument("--ramo", default=""); p.add_argument("--nota", default="")
    p = sub.add_parser("in-test", help="la voce e' in anteprima su questo commit")
    p.add_argument("voci", nargs="+"); p.add_argument("--sha", required=True); p.add_argument("--rif", default="")
    p = sub.add_parser("stato", help="cambia lo stato (approvato, scartato, sospeso, in-test)")
    p.add_argument("voce"); p.add_argument("stato", choices=[s for s in STATI if s != "applicato"])
    p.add_argument("--da", required=True, help="chi decide: per approvato e scartato e' Enzo")
    p.add_argument("--nota", required=True, help="per approvato: dove e quando Enzo l'ha detto")
    p = sub.add_parser("passo", help="segna un passo della formalizzazione")
    p.add_argument("voce"); p.add_argument("passo", choices=[x for x in PASSI if x != "applicato"])
    p.add_argument("valore", help="pr: numero; ci: verde e numero della corsa; unione e armato: sha")
    p.add_argument("--nota", default="")
    p = sub.add_parser("anteprima", help="registra che cosa e' in anteprima ora")
    for k in ("rif", "sha", "chi", "esito"):
        p.add_argument(f"--{k}", required=True)
    p.add_argument("--indirizzo", default="")
    p = sub.add_parser("verifica-applicati", help="segna applicate le voci il cui commit unito e' in produzione")
    p.add_argument("--repo", required=True); p.add_argument("--deployato", required=True)
    p = sub.add_parser("mostra"); p.add_argument("--tutte", action="store_true")
    sub.add_parser("rigenera")
    a = ap.parse_args()
    r = Registro(a.base)
    voci, ant = r.stato()

    def esiste(vid: str) -> dict:
        if vid not in voci:
            sys.exit(f"[registro] FERMO: la voce {vid} non esiste")
        return voci[vid]

    if a.cmd == "nuova":
        vid = r.prossimo_id()
        r.scrivi({"tipo": "nuova", "voce": vid, "titolo": a.titolo, "thread": a.thread, "ramo": a.ramo, "nota": a.nota})
        print(vid)
    elif a.cmd == "in-test":
        for vid in a.voci:
            v = esiste(vid)
            if v["stato"] in ("applicato", "scartato"):
                sys.exit(f"[registro] FERMO: {vid} e' {v['stato']}, non torna in test")
        for vid in a.voci:
            r.scrivi({"tipo": "in-test", "voce": vid, "sha": a.sha, "rif": a.rif})
    elif a.cmd == "stato":
        v = esiste(a.voce)
        if v["stato"] == "applicato":
            sys.exit(f"[registro] FERMO: {a.voce} e' gia' applicata")
        r.scrivi({"tipo": "stato", "voce": a.voce, "stato": a.stato, "da": a.da, "nota": a.nota})
    elif a.cmd == "passo":
        v = esiste(a.voce)
        if v["stato"] != "approvato":
            sys.exit(f"[registro] FERMO: {a.voce} e' {v['stato']}: la formalizzazione parte solo da approvato")
        r.scrivi({"tipo": "passo", "voce": a.voce, "passo": a.passo, "valore": a.valore, "nota": a.nota})
    elif a.cmd == "anteprima":
        r.scrivi({"tipo": "anteprima", "rif": a.rif, "sha": a.sha, "chi": a.chi, "esito": a.esito, "indirizzo": a.indirizzo})
    elif a.cmd == "verifica-applicati":
        n = 0
        for v in voci.values():
            unione = v["passi"].get("unione", {}).get("valore", "")
            if v["stato"] == "approvato" and unione and antenato(a.repo, unione, a.deployato):
                r.scrivi({"tipo": "passo", "voce": v["id"], "passo": "applicato", "valore": a.deployato[:8],
                          "nota": f"in produzione con {a.deployato[:8]}"})
                n += 1
        print(f"[registro] voci segnate applicate: {n}")
    elif a.cmd == "mostra":
        if ant:
            print(f"in anteprima: {ant.get('rif')} {ant.get('sha', '')[:8]} da {ant.get('chi')} il {ora_roma(ant['ora'])} ({ant.get('esito')})")
        for v in voci.values():
            if a.tutte or v["stato"] not in ("applicato", "scartato"):
                fatti = ",".join(p for p in PASSI if p in v["passi"]) or "-"
                print(f"{v['id']}  {v['stato']:<10} {v['titolo']}  [{v['ramo']} {v['sha'][:8]}]  passi: {fatti}")
    elif a.cmd == "rigenera":
        r.rigenera()
    return 0


if __name__ == "__main__":
    sys.exit(main())
