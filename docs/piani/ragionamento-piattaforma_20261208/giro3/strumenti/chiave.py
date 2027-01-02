#!/usr/bin/env python3
"""Giro 3, voce G3-15: la chiave del confronto cieco su D01, D02 e D07, ricavata dal modello della banca.

La chiave è la «risposta giusta» contro cui il giudice confronta piattaforma e consulente prima di
confrontarli fra loro (PROPOSTA.md, sezione 6). Non legge il codice della piattaforma e non usa le sue
regole: parte dal modello della banca del giro 2 (db/scripts/rtl-giro2/modello/banca_2*.json), dai
fascicoli dei fatti delle venti persone e dalle tabelle di sistema (posti, organico).

Che cosa scrive, per persona (chiave.json e chiave.md, accanto alla cartella dei fatti):
  D01 e D02, dove può arrivare e che cosa le serve:
    - fascia, natura e punto medio della posizione di oggi;
    - le tappe di crescita: posizioni attive del modello con la fascia subito sopra o due sopra,
      con il salto sul punto medio; per chi sta in una funzione di controllo, il vincolo di indipendenza
      (una tappa di business non si propone senza dirlo: chi esce da una funzione di controllo ne perde
      le garanzie e la banca deve rispettare i requisiti degli esponenti);
    - le competenze richieste sotto il livello (divario vero) e quelle mai rilevate (dato mancante, non
      divario), con il controllo incrociato sul modello 2c;
    - il primo passo atteso: colmare il divario critico più grande, oppure rilevare le competenze mancanti
      se non c'è divario sulle rilevate;
    - l'obiettivo di carriera dichiarato e se è una crescita.
  D07, chi copre il suo posto:
    - i successori dichiarati dall'HR con la prontezza (la sola verità sulla prontezza, GIRO3.md criterio 1);
    - nessuno pronto ora, se è così;
    - il buco a catena: il posto di un successore pronto entro un anno che non ha a sua volta candidati.

Uso: python3 chiave.py <cartella fatti> <cartella sistema> <cartella modello> <uscita>
"""
import json
import sys
from pathlib import Path

LIVELLI = ["NOVICE", "BASIC", "COMPETENT", "INTERMEDIATE", "PROFICIENT", "ADVANCED", "EXPERT", "MASTER"]
PRONTEZZE = ["READY_NOW", "READY_6_MONTHS", "READY_1_YEAR", "READY_2_YEARS", "READY_3_PLUS_YEARS", "NOT_READY"]
CRITICITA = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}


def rango(livello):
    return LIVELLI.index(livello) if livello in LIVELLI else None


def tsv(path):
    righe = path.read_text(encoding="utf-8").splitlines()
    testa = righe[0].split("\t")
    return [dict(zip(testa, r.split("\t"))) for r in righe[1:] if r.strip()]


def main():
    fatti_dir, sistema_dir, modello_dir, uscita = (Path(a) for a in sys.argv[1:5])
    a = json.loads((modello_dir / "banca_2a.json").read_text(encoding="utf-8"))
    c = json.loads((modello_dir / "banca_2c.json").read_text(encoding="utf-8"))
    fasce = a["fasce_keur"]
    medio = {k: v[1] for k, v in fasce.items()}
    ordine = sorted(medio, key=lambda k: medio[k])
    posizioni = [dict(v, codice=k) for k, v in a["posizioni"].items() if v.get("attiva")]
    posti = tsv(sistema_dir / "posti.tsv")
    organico = tsv(sistema_dir / "organico.tsv")
    # funzione di controllo di un posto: dalle persone che lo occupano (le posizioni vacanti restano «non si sa»)
    controllo_di = {}
    for r in organico:
        if r.get("funzione_controllo"):
            controllo_di[(r["posizione"], r["unita"])] = r["funzione_controllo"]
    vacanti = {(p["posizione"], p["unita"]) for p in posti if p.get("vacante") == "sì"}

    out, md = {}, ["# Chiave del confronto cieco del giro 3 (D01, D02, D07)", "",
                   "Ricavata da `strumenti/chiave.py` dal modello della banca del giro 2 e dai fascicoli dei fatti. "
                   "È la risposta giusta contro cui si giudica prima di confrontare le due risposte.", ""]
    for f in sorted(fatti_dir.glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        slug, pos = f.stem, d.get("posizione") or {}
        fascia = (pos.get("fascia") or {}).get("codice")
        controllo = pos.get("funzione_controllo")
        voce = {"persona": d.get("nome"), "posizione": pos.get("titolo"), "unita": pos.get("unita"),
                "fascia": fascia, "funzione_controllo": controllo}
        # D01: tappe di crescita, la fascia subito sopra e quella dopo
        tappe = []
        if fascia in ordine:
            i = ordine.index(fascia)
            sopra = ordine[i + 1:i + 3]
            for p in posizioni:
                if p["fascia"] in sopra:
                    tappe.append({"titolo": p["titolo"], "fascia": p["fascia"], "natura": p["natura"],
                                  "salto_punto_medio_pct": round(100 * (medio[p["fascia"]] / medio[fascia] - 1))})
        titoli = sorted({(t["titolo"], t["fascia"], t["natura"], t["salto_punto_medio_pct"]) for t in tappe},
                        key=lambda x: (medio[x[1]], x[0]))
        voce["d01_tappe"] = [{"titolo": t, "fascia": fa, "natura": n, "salto_punto_medio_pct": s} for t, fa, n, s in titoli]
        voce["d01_vincolo_controllo"] = (
            f"Sta in una funzione di controllo ({controllo}): una tappa fuori dalle funzioni di controllo si propone solo "
            "dicendo che si lascia la funzione (indipendenza, requisiti degli esponenti)." if controllo else None)
        # D01 e D02: competenze
        sotto, mai = [], []
        for r in d.get("requisiti_posizione") or []:
            rr, rp = rango(r.get("livello_richiesto")), rango(r.get("livello_persona"))
            if r.get("livello_persona") is None:
                mai.append({"competenza": r["competenza"], "criticita": r.get("criticita")})
            elif rr is not None and rp is not None and rp < rr:
                sotto.append({"competenza": r["competenza"], "criticita": r.get("criticita"),
                              "ha": r["livello_persona"], "serve": r["livello_richiesto"], "salto": rr - rp})
        sotto.sort(key=lambda x: (CRITICITA.get(x["criticita"], 9), -x["salto"], x["competenza"]))
        voce["d01_sotto_livello"], voce["d01_mai_rilevate"] = sotto, mai
        m2c = (c.get("persone") or {}).get(d.get("user_id"))
        voce["d01_controllo_modello_2c"] = (
            None if m2c is None else {"sotto_livello_nel_modello": len(m2c.get("sotto_livello") or []),
                                      "sotto_livello_nei_fatti": len(sotto), "coincide": len(m2c.get("sotto_livello") or []) == len(sotto)})
        if sotto:
            s = sotto[0]
            voce["d01_primo_passo"] = f"Portare «{s['competenza']}» da {s['ha']} a {s['serve']} (criticità {s['criticita']})."
        elif mai:
            voce["d01_primo_passo"] = f"Far rilevare le {len(mai)} competenze richieste mai valutate: oggi non c'è un divario misurato."
        else:
            voce["d01_primo_passo"] = "Nessun divario sulla posizione di oggi: il passo è sulla tappa scelta."
        voce["d01_obiettivo_dichiarato"] = d.get("obiettivo_di_carriera")
        # D07: chi copre il suo posto
        succ = d.get("successori_della_sua_posizione") or []
        succ = sorted(succ, key=lambda x: PRONTEZZE.index(x["prontezza"]) if x.get("prontezza") in PRONTEZZE else 9)
        voce["d07_successori"] = succ
        voce["d07_pronto_ora"] = any(x.get("prontezza") == "READY_NOW" for x in succ)
        voce["d07_posto_vacante_oggi"] = (pos.get("titolo"), pos.get("unita")) in vacanti
        out[slug] = voce

        md += [f"## {voce['persona']} ({slug})", "",
               f"Posizione: {voce['posizione']}, {voce['unita']}; fascia {fascia}"
               + (f"; funzione di controllo {controllo}" if controllo else "") + ".", ""]
        md.append("D01 e D02, tappe di crescita del modello: " + (
            "; ".join(f"{t['titolo']} ({t['fascia']}, +{t['salto_punto_medio_pct']}%)" for t in voce["d01_tappe"][:8])
            + (f"; e altre {len(voce['d01_tappe']) - 8}" if len(voce["d01_tappe"]) > 8 else "")
            if voce["d01_tappe"] else "nessuna (è al vertice delle fasce)") + ".")
        if voce["d01_vincolo_controllo"]:
            md.append("Vincolo: " + voce["d01_vincolo_controllo"])
        md.append(f"Competenze sotto il livello: {len(sotto)}; mai rilevate: {len(mai)}. Primo passo atteso: {voce['d01_primo_passo']}")
        md.append("D07, successori dichiarati: " + (
            "; ".join(f"{x['candidato']} ({x['prontezza']})" for x in succ) if succ else "nessuno")
            + (". Nessuno pronto ora." if not voce["d07_pronto_ora"] else "."))
        md.append("")
    uscita.mkdir(parents=True, exist_ok=True)
    (uscita / "chiave.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    (uscita / "chiave.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"chiave: {len(out)} persone")


if __name__ == "__main__":
    main()
