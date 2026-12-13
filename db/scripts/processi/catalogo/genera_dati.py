#!/usr/bin/env python3
"""Genera dati-catalogo-processi.sql dal catalogo dei processi di RTL Bank del datastore.

Uso (dalla radice del repo advanced):
    python3 db/scripts/processi/catalogo/genera_dati.py <cartella catalogo_processi del datastore> [commit del datastore]

La cartella e' heuresys-datastore/src/carico/catalogo_processi: processi/NN.json (la scheda di ogni
processo, piano 125 del datastore) ed en/NN.json (l'inglese di nomi, finalita' e attivita').
Il file prodotto riempie quattro tabelle temporanee (cat_proc, cat_att, cat_part, cat_info) lette da
carica-catalogo-processi.sql. Non tocca il database e non legge niente fuori dalla cartella data.
"""
import json
import pathlib
import sys

RUOLO_OUP = {"ESECUTORE": "CONTRIBUTOR", "CONSULTATA": "CONSULTED", "INFORMATA": "INFORMED"}
CHIAVI_SCHEDA = ["tipo", "area", "finalita", "beneficiari", "confini", "attivatori", "ingressi", "uscite",
                 "responsabile", "partecipanti", "decisioni", "rischi_e_controlli", "indicatori", "norme",
                 "relazioni", "eccezioni", "competenze", "fonti"]


def q(testo):
    """Letterale SQL: NULL o stringa con gli apici raddoppiati."""
    if testo is None:
        return "NULL"
    return "'" + str(testo).replace("'", "''") + "'"


def j(valore):
    return q(json.dumps(valore, ensure_ascii=False, separators=(",", ":"))) + "::jsonb"


def arr(valori):
    return "ARRAY[" + ",".join(q(v) for v in valori) + "]::text[]" if valori else "ARRAY[]::text[]"


def num(valore):
    return "NULL" if valore is None else repr(float(valore))


def elenco(valori):
    return "; ".join(valori) if valori else None


def main():
    if len(sys.argv) < 2:
        sys.exit("uso: genera_dati.py <cartella catalogo_processi> [commit]")
    base = pathlib.Path(sys.argv[1])
    commit = sys.argv[2] if len(sys.argv) > 2 else "non indicato"
    file_proc = sorted((base / "processi").glob("*.json"))
    if len(file_proc) != 21:
        sys.exit(f"attesi 21 processi, trovati {len(file_proc)}")

    proc, att, part = [], [], []
    for f in file_proc:
        p = json.loads(f.read_text(encoding="utf-8"))
        en = json.loads((base / "en" / f.name).read_text(encoding="utf-8"))
        c = p["codice"]
        if en["codice"] != c:
            sys.exit(f"{f.name}: codice inglese diverso")
        scheda = {k: p[k] for k in CHIAVI_SCHEDA if k in p}
        proc.append((c, 1, None, 0, p["nome"], p["finalita"], en["nome"], en["finalita"],
                     p["responsabile"]["unita"], p["responsabile"].get("posizione"),
                     {"scheda": scheda, "scheda_en": en.get("scheda", {})}))
        # Partecipazione delle unita': il responsabile e' OWNER; le altre col ruolo della scheda.
        ruoli = {p["responsabile"]["unita"]: "OWNER"}
        for x in p["partecipanti"]:
            ruoli.setdefault(x["unita"], RUOLO_OUP[x["ruolo"]])
        for u, r in ruoli.items():
            part.append((c, u, r))
        for i, s in enumerate(p["sottoprocessi"], 1):
            se = en["sottoprocessi"][s["codice"]]
            # ordine: la posizione del sottoprocesso nel processo, che l'API usa per il flusso (9/12).
            meta = {"ordine": i,
                    "scheda": {"finalita": s["finalita"], "in_rtl_oggi": s.get("in_rtl_oggi", False),
                               "responsabile": s["responsabile"]}}
            proc.append((s["codice"], 2, c, i, s["nome"], s["finalita"], se["nome"], se["finalita"],
                         s["responsabile"]["unita"], s["responsabile"].get("posizione"), meta))
            for k, a in enumerate(s["attivita"], 1):
                es = a["esegue"]
                meta_a = {
                    "descrizione": a.get("descrizione"),
                    "natura": a.get("natura"),
                    "esegue": es,
                    "consultate": a.get("consultate", []),
                    "informate": a.get("informate", []),
                    "ingressi": a.get("ingressi", []),
                    "uscite": a.get("uscite", []),
                    "sistemi": a.get("sistemi", []),
                    "apqc_tutti": a.get("apqc", []),
                }
                if a.get("decisione"):
                    meta_a["decisione"] = a["decisione"]
                if a.get("agente"):
                    meta_a["agente"] = a["agente"]
                # en: descrizione, ingressi, uscite, sistemi, decisione e agente in inglese (9/12).
                meta_a["en"] = en.get("attivita_dettagli", {}).get(a["codice"])
                meta_a = {kk: vv for kk, vv in meta_a.items() if vv not in (None, [], "", {})}
                att.append((s["codice"], c, a["codice"], k, a["nome"], en["attivita"][a["codice"]],
                            es["unita"], es.get("posizione"), a.get("ore_tipiche"), bool(a.get("agente")),
                            elenco(a.get("ingressi", [])), elenco(a.get("uscite", [])), a.get("apqc", []), meta_a))

    righe = [
        "-- GENERATO da db/scripts/processi/catalogo/genera_dati.py: non si modifica a mano.",
        f"-- Fonte: heuresys-datastore src/carico/catalogo_processi, commit {commit}.",
        f"-- {len([x for x in proc if x[1] == 1])} processi, {len([x for x in proc if x[1] == 2])} sottoprocessi, "
        f"{len(att)} attivita', {len(part)} partecipazioni di unita'.",
        "CREATE TEMP TABLE cat_info ON COMMIT DROP AS SELECT " + q(commit) + "::text AS commit_datastore;",
        "CREATE TEMP TABLE cat_proc (codice text PRIMARY KEY, livello int NOT NULL, padre text, ordine int NOT NULL,",
        "  nome text NOT NULL, descrizione text NOT NULL, nome_en text NOT NULL, descrizione_en text NOT NULL,",
        "  resp_unita text NOT NULL, resp_posizione text, metadata jsonb NOT NULL) ON COMMIT DROP;",
        "CREATE TEMP TABLE cat_att (sotto text NOT NULL, l1 text NOT NULL, codice text PRIMARY KEY, ordine int NOT NULL,",
        "  nome text NOT NULL, nome_en text NOT NULL, unita text NOT NULL, posizione text, ore numeric, agente boolean NOT NULL,",
        "  ingressi text, uscite text, apqc text[] NOT NULL, metadata jsonb NOT NULL) ON COMMIT DROP;",
        "CREATE TEMP TABLE cat_part (processo text NOT NULL, unita text NOT NULL, ruolo text NOT NULL,",
        "  PRIMARY KEY (processo, unita)) ON COMMIT DROP;",
        "",
        "INSERT INTO cat_proc VALUES",
    ]
    righe.append(",\n".join(
        f"  ({q(c)},{lv},{q(pa)},{o},{q(n)},{q(d)},{q(ne)},{q(de)},{q(ru)},{q(rp)},{j(m)})"
        for c, lv, pa, o, n, d, ne, de, ru, rp, m in proc) + ";")
    righe.append("")
    righe.append("INSERT INTO cat_att VALUES")
    righe.append(",\n".join(
        f"  ({q(s)},{q(l1)},{q(c)},{o},{q(n)},{q(ne)},{q(u)},{q(po)},{num(h)},{'true' if ag else 'false'},"
        f"{q(i)},{q(u2)},{arr(ap)},{j(m)})"
        for s, l1, c, o, n, ne, u, po, h, ag, i, u2, ap, m in att) + ";")
    righe.append("")
    righe.append("INSERT INTO cat_part VALUES")
    righe.append(",\n".join(f"  ({q(p)},{q(u)},{q(r)})" for p, u, r in part) + ";")
    righe.append("")
    out = pathlib.Path(__file__).with_name("dati-catalogo-processi.sql")
    out.write_text("\n".join(righe), encoding="utf-8", newline="\n")
    print(f"scritto {out}: {len(proc)} processi e sottoprocessi, {len(att)} attivita', {len(part)} partecipazioni")


if __name__ == "__main__":
    main()
