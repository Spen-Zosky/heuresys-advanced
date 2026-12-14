#!/usr/bin/env python3
"""Giro 0, voce G0-3: schede per punto di vista, dai fascicoli dei fatti.

Per ogni persona del campione scrive schede/<cognome-nome>/{persona,capo,hr}.md.
Regole di visibilità (ADR-0036, I16-I20):
- persona: tutto ciò che la riguarda, tranne chi è candidato a succederle;
- capo: la persona per intero (chi è a capo di una catena vede ciò che le sta sotto);
- hr: la persona per intero (mandato HR sul tenant), più l'organico quando c'è.
Da nessuna scheda entrano i valori derivati salvati (talento, rischio di uscita,
prontezze calcolate): sono già risposte della piattaforma, e il consulente cieco
non deve vederle. Le avvertenze sui dati vengono da qualita_fatti.tsv, esclusi i
controlli sui valori derivati.
"""
import csv
import json
import sys
from pathlib import Path

QUI = Path(__file__).resolve().parent.parent
FATTI = QUI / "fatti"
USCITA = QUI / "schede"
DATA_RIFERIMENTO = "lunedì 14 dicembre 2026"

TITOLI = {
    "impiego": "Rapporto di impiego",
    "contratti": "Contratti",
    "posizione": "Posizione attuale",
    "catena_unita": "Catena organizzativa (dall'unità al vertice)",
    "incarichi": "Storia degli incarichi",
    "valutazioni": "Valutazioni",
    "obiettivi": "Obiettivi",
    "kpi_misure": "Misure dei KPI",
    "kpi_evidenze": "Evidenze sui KPI",
    "kpi_valutati": "KPI valutati",
    "competenze": "Competenze della persona",
    "requisiti_posizione": "Requisiti di competenza della posizione",
    "lacune_registrate": "Lacune di competenza registrate",
    "formazione_assegnata": "Formazione assegnata",
    "formazione_fatta": "Formazione completata",
    "formazione_richiesta_dalla_posizione": "Formazione richiesta dalla posizione",
    "certificazioni": "Certificazioni e abilitazioni",
    "candidature_successione": "Candidature della persona nei piani di successione",
    "successori_della_sua_posizione": "Candidati a succedere nella sua posizione",
    "obiettivo_di_carriera": "Obiettivo di carriera registrato",
    "piani_di_carriera": "Piani di carriera",
    "presenze_12_mesi": "Presenze degli ultimi 12 mesi",
    "straordinari_12_mesi": "Straordinari degli ultimi 12 mesi",
    "buste_paga_12_mesi": "Buste paga degli ultimi 12 mesi",
    "guida": "Persone guidate",
}

ESCLUSI_SEMPRE = {"user_id", "nome", "stato", "letto_il", "derivati_salvati"}
ESCLUSI = {
    "persona": ESCLUSI_SEMPRE | {"successori_della_sua_posizione"},
    "capo": ESCLUSI_SEMPRE,
    "hr": ESCLUSI_SEMPRE,
}
CHIAVI_TECNICHE = {"position_id", "user_id", "id", "unit_id", "candidate_id"}
PAROLE_DERIVATI = ("talento", "prontezz", "rischio")

INTESTAZIONE = {
    "persona": "Sei tu: questa è la scheda di ciò che la piattaforma ti mostra di te.",
    "capo": "Sei il responsabile della catena in cui lavora questa persona: questa è la scheda di ciò che vedi di lei.",
    "hr": "Sei la Direzione Risorse Umane, con mandato su tutta la banca: questa è la scheda di ciò che vedi di questa persona.",
}


def valore(v):
    if v is None:
        return "non registrato"
    if isinstance(v, bool):
        return "sì" if v else "no"
    if isinstance(v, float):
        return f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False)
    return str(v).replace("|", "/").replace("\n", " ")


def blocco(dato):
    if dato is None or dato == [] or dato == {}:
        return "Nessun dato registrato.\n"
    if isinstance(dato, dict):
        righe = []
        for k, v in dato.items():
            if k in CHIAVI_TECNICHE:
                continue
            if isinstance(v, dict):
                interno = "; ".join(f"{a}: {valore(b)}" for a, b in v.items() if a not in CHIAVI_TECNICHE)
                righe.append(f"- {k}: {interno}")
            elif isinstance(v, list) and v and isinstance(v[0], dict):
                righe.append(f"- {k}:")
                righe.append("")
                righe.append(blocco(v).rstrip())
                righe.append("")
            else:
                righe.append(f"- {k}: {valore(v)}")
        return "\n".join(righe) + "\n"
    if isinstance(dato, list):
        if not all(isinstance(x, dict) for x in dato):
            return "\n".join(f"- {valore(x)}" for x in dato) + "\n"
        colonne = []
        for riga in dato:
            for k in riga:
                if k not in colonne and k not in CHIAVI_TECNICHE:
                    colonne.append(k)
        colonne = [c for c in colonne if any(r.get(c) not in (None, [], {}) for r in dato)]
        if not colonne:
            return "Nessun dato registrato.\n"
        testa = "| " + " | ".join(colonne) + " |\n|" + "---|" * len(colonne) + "\n"
        corpo = "".join("| " + " | ".join(valore(r.get(c)) for c in colonne) + " |\n" for r in dato)
        return testa + corpo
    return valore(dato) + "\n"


def avvertenze(nome):
    righe = []
    with open(QUI / "qualita_fatti.tsv", encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            if r["persona"] != nome or r["esito"] == "ok":
                continue
            if any(p in r["descrizione"].lower() for p in PAROLE_DERIVATI):
                continue
            dettaglio = f": {r['dettaglio']}" if r["dettaglio"] else ""
            righe.append(f"- {r['descrizione']} ({r['esito']}){dettaglio}")
    return righe


def scheda(d, vista):
    out = [f"# {d['nome']}: scheda per la vista «{vista}»", ""]
    out.append(f"Data di riferimento: {DATA_RIFERIMENTO}. {INTESTAZIONE[vista]}")
    out.append("La banca è una banca retail regionale italiana di circa 160 dipendenti, con rete di filiali in Lombardia e una sede centrale; si applica il CCNL del credito.")
    out.append("")
    for chiave, titolo in TITOLI.items():
        if chiave in ESCLUSI[vista] or chiave not in d:
            continue
        out.append(f"## {titolo}")
        out.append("")
        out.append(blocco(d[chiave]).rstrip())
        out.append("")
    av = avvertenze(d["nome"])
    out.append("## Avvertenze sulla qualità di questi dati")
    out.append("")
    out.append("Controlli automatici sui dati di questa persona: un dato mancante o incoerente va dichiarato, non riempito con una stima.")
    out.append("")
    out.extend(av or ["- nessuna"])
    out.append("")
    return "\n".join(out)


def main():
    USCITA.mkdir(exist_ok=True)
    n = 0
    for f in sorted(FATTI.glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        cartella = USCITA / f.stem
        cartella.mkdir(exist_ok=True)
        for vista in ("persona", "capo", "hr"):
            (cartella / f"{vista}.md").write_text(scheda(d, vista), encoding="utf-8", newline="\n")
            n += 1
    print(f"schede scritte: {n}", file=sys.stderr)


if __name__ == "__main__":
    main()
