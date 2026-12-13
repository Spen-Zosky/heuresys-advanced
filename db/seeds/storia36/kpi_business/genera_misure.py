#!/usr/bin/env python3
"""genera_misure.py — la storia mensile dei KPI di business di RTL Bank (scelta C di Enzo, 2026-12-08).

Scrive su stdout i lotti mensili per l'import (`pnpm --filter @heuresys/api kpi:importa`): la storia
entra in RTL ATTRAVERSO l'import, con le sue regole, e non con un seed che scrive in tabella.

Deterministico: stesso parametro, stessi numeri (il rumore viene da un generatore seminato con il
codice dell'indicatore). Ripetere il caricamento non duplica: l'import dà a ogni misura un id che
dipende da tenant, indicatore, posizione e mese.

Ogni indicatore ha un profilo scritto qui sotto, con il valore di partenza (dicembre 2023) e quello
d'arrivo (novembre 2026): sono numeri di una banca retail regionale italiana di circa 160 persone e
dieci filiali, scelti perché la storia sia credibile e perché il cockpit mostri un quadro misto (la
maggior parte vicino all'obiettivo, alcuni lontani), non per avvicinarsi a obiettivi che non sono
plausibili: quelli si segnalano (colonna `nota`) e si correggono a parte.

Esclusi di proposito: gli indicatori che si RICAVANO da dati che il tenant ha già o avrà (successione,
progetti, buste paga, formazione antirapina). Inventarli contraddirebbe quei dati: diventano calcolatori.

Uso:
  python3 db/seeds/storia36/kpi_business/genera_misure.py [--da 2023-12] [--a 2026-11] > lotti.json
  python3 db/seeds/storia36/kpi_business/genera_misure.py --elenco      # i profili, uno per riga
"""
import hashlib
import json
import random
import sys
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

# v2 dal 2026-12-11: traiettoria ancorata al calendario (revisione di #785, N5); i valori cambiano
# rispetto a v1, quindi una storia caricata con v1 si distingue dall'origine delle misure.
VERSIONE = "v2"
ORIGINE = f"storia RTL 36 mesi, misure di business ({VERSIONE})"

# codice: (posizioni, cadenza, partenza, arrivo, stagionalità, rumore, decimali, minimo, massimo, nota)
#   cadenza M mensile · S indagine a maggio e novembre (vale fino alla successiva) · Q conteggio nel
#   trimestre · Z nessun evento nel periodo · serie condivisa con «=CODICE»: stesso numero (un solo
#   indicatore di banca misurato da più posizioni).
#   stagionalità: ampiezza relativa del picco di agosto e dicembre (tempi più lunghi, ferie e chiusure).
P = {
  # Internal Audit
  "TJB-M073": (["POS-AUDIT-HEAD"], "M", 86.0, 91.0, 0.0, 1.5, 1, 0, 100, None),
  "TJB-M076": (["POS-DIR-AUDIT-AUDI-3"], "M", 82.0, 88.0, -0.02, 2.0, 1, 0, 100, None),
  # Back Office
  "TJB-M131": (["POS-CMD-DIR-BACKOFF"], "M", 61.0, 72.0, 0.0, 0.8, 1, 0, 100, None),
  "TJB-M134": (["POS-DIR-BACKOFF-BKOF-2"], "M", 1.6, 1.1, 0.10, 0.08, 2, 0, 100, None),
  "TJB-M145": (["POS-00000288"], "M", 26.0, 21.0, 0.12, 1.2, 1, 1, 90, None),
  # Bilancio e Segnalazioni
  "TJB-M283": (["POS-CMD-DIR-BILAN"], "M", 8.0, 6.0, 0.10, 0.4, 0, 3, 15, None),
  # Coordinamento commerciale
  "TJB-M094": (["POS-DIR-COORD-SPCO-2"], "M", 3.05, 3.35, 0.0, 0.02, 2, 1, 8, "obiettivo 4,0 alto per una banca retail italiana"),
  "TJB-M095": (["POS-DIR-COORD-SPCO-2"], "Q", 1, 2, 0.0, 0.0, 0, 0, 6, None),
  # Istruttoria ed Erogazione
  "TJB-M214": (["POS-CMD-DIR-CREDITI"], "M", 7.2, 6.1, 0.08, 0.3, 1, 1, 30, None),
  # Sviluppo software
  "TJB-M265": (["POS-00000324"], "M", 3.1, 2.2, 0.0, 0.25, 1, 0, 20, None),
  "TJB-M271": (["POS-00000299"], "M", 3.4, 2.4, 0.0, 0.3, 1, 0, 100, None),
  # Infrastrutture
  "TJB-M273": (["POS-DIR-INFRA-SIST-1"], "M", 89.0, 94.0, 0.0, 1.2, 1, 0, 100, None),
  "TJB-M274": (["POS-DIR-INFRA-SIST-1"], "M", 70.0, 46.0, 0.06, 5.0, 0, 4, 400, None),
  # Monitoraggio e Recupero
  "TJB-M221": (["POS-DIR-MONIT-RECU-91"], "M", -8.0, -14.0, 0.0, 0.6, 1, -60, 60,
               "variazione annua dello stock: obiettivo +2,3% con polarità «più basso è meglio» da rivedere"),
  # Pagamenti
  "TJB-M185": (["POS-CMD-DIR-PAY"], "M", 99.6, 99.9, 0.0, 0.05, 2, 90, 100, None),
  "TJB-M187": (["POS-DIR-PAY-PAGA-2"], "M", 98.8, 99.7, 0.0, 0.12, 2, 90, 100, None),
  "TJB-M188": (["POS-DIR-PAY-PAGA-2"], "M", 96.0, 99.0, 0.0, 0.8, 1, 0, 100, None),
  # Rete
  "TJB-M195": (["POS-FIL-MI-CEN-VICE-1"], "M", 6.8, 5.6, 0.0, 0.2, 1, 0, 100, None),
  # Gestione dei Rischi
  "TJB-M058": (["POS-DIR-RISKM-ANRI-2"], "M", 3, 1, 0.0, 0.6, 0, 0, 12, None),
  # Tesoreria e Finanza: un solo LCR della banca, misurato da due posizioni
  "LCR": (["POS-TREAS-HEAD", "POS-00000384"], "M", 178.0, 205.0, 0.0, 6.0, 0, 100, 400,
          "un solo LCR di banca; due obiettivi diversi (195% e 240%) per lo stesso numero da riallineare"),
  "TJB-M226": "=LCR", "TJB-M222": "=LCR",
  # Crediti
  "TJB-M212": (["POS-CMD-DIV-COMM"], "M", 3.6, 3.1, 0.0, 0.05, 2, 0, 30, None),
  "TJB-M213": (["POS-CMD-DIV-COMM"], "M", 4.6, 3.8, 0.08, 0.2, 1, 1, 30, None),
  # IT & Digital: M262 escluso (si ricava dai progetti quando avranno avanzamento e scadenza, D5)
  # Marketing
  "TJB-M079": (["POS-MKT-HEAD"], "M", 10.5, 8.6, 0.0, 0.25, 1, 0, 100, None),
  "TJB-M081": (["POS-MKT-HEAD"], "M", 140.0, 175.0, 0.0, 15.0, 0, -100, 1000, "obiettivo 500% non plausibile"),
  "TJB-M082": (["POS-MKT-HEAD"], "M", 110.0, 150.0, 0.0, 18.0, 0, -100, 1000, "obiettivo 600% non plausibile"),
  "TJB-M088": (["POS-DIV-MKT-SPMK-2"], "M", 92.0, 97.0, -0.02, 1.5, 1, 0, 100, None),
  # Filiali
  "TJB-M110": (["POS-FIL-BG-CEN-GEST-1"], "M", 64.0, 71.0, 0.0, 2.0, 1, 0, 100, None),
  "TJB-M111": (["POS-FIL-BG-CEN-GEST-1"], "M", 55.0, 66.0, 0.0, 1.0, 1, 0, 100, None),
  "TJB-M197": (["POS-FIL-BG-CEN-VICE-1"], "M", 68.0, 73.0, 0.0, 1.2, 1, 0, 100, None),
  "TJB-M209": (["POS-FIL-BG-CEN-GEST-1"], "S", 14, 18, 0.0, 1.5, 0, -100, 100, None),
  "TJB-M314": (["POS-CMD-FIL-BG-CEN"], "Z", 0, 0, 0.0, 0.0, 1, 0, 100, "nessuna rapina registrata in RTL nel periodo"),
  "TJB-M115": (["POS-FIL-BG-DAL-CASS-2"], "M", 2.2, 1.6, 0.10, 0.1, 1, 0.5, 15, None),
  "TJB-M114": (["POS-FIL-BS-CEN-CONS-2"], "S", 15, 20, 0.0, 1.5, 0, -100, 100, None),
  "TJB-M318": (["POS-CMD-FIL-BS-CEN"], "Z", 0, 0, 0.0, 0.0, 1, 0, 100, "nessuna rapina registrata in RTL nel periodo"),
  "TJB-M206": (["POS-FIL-MI-CEN-CONS-1"], "S", 66.0, 71.0, 0.0, 1.0, 1, 0, 100, None),
  "TJB-M207": (["POS-FIL-MI-CEN-CONS-1"], "M", 95.0, 99.0, 0.0, 1.0, 1, 0, 100, None),
  "TJB-M310": (["POS-CMD-FIL-MI-SEM"], "Z", 0, 0, 0.0, 0.0, 1, 0, 100, "nessuna rapina registrata in RTL nel periodo"),
  # M311 e M315 esclusi (si ricavano dalla formazione antirapina delle persone di filiale)
  # Vertice
  "TJB-M002": (["POS-00000321"], "M", 96.0, 101.0, 0.0, 1.2, 1, 0, 200,
               "risultato rispetto al piano, attorno a 100: l'obiettivo 13,55% è quello del ROE copiato qui"),
  "TJB-M003": (["POS-00000321"], "M", 9.8, 12.6, 0.0, 0.3, 2, -50, 50, None),
  "TJB-M004": (["POS-00000321"], "M", 1.2, 2.4, 0.0, 0.15, 1, -50, 50, None),
  "TJB-M013": (["POS-00000321"], "S", 48.0, 63.0, 0.0, 2.0, 0, 0, 100, "obiettivo 19% troppo basso per un'indagine interna"),
  # Uffici crediti
  "TJB-M216": (["POS-UFF-CRED-PMI-ANCR-1"], "M", 14.0, 11.0, 0.0, 0.6, 1, 0, 100,
               "obiettivo 75% con «più basso è meglio» non plausibile: i rating riclassificati entro un anno sono una minoranza"),
  "TJB-M106": (["POS-CMD-UFF-CRED-RETAIL"], "M", 9.1, 7.4, 0.08, 0.3, 1, 1, 60, None),
  "TJB-M107": (["POS-CMD-UFF-CRED-RETAIL"], "M", 0.7, 0.9, 0.0, 0.04, 2, 0, 100, None),
  "TJB-M171": (["POS-CMD-UFF-CRED-RETAIL"], "M", 3.9, 3.3, 0.0, 0.05, 2, 0, 100, None),
  "TJB-M172": (["POS-CMD-UFF-CRED-RETAIL"], "M", 420.0, 395.0, 0.0, 4.0, 0, 0, 5000,
               "obiettivo 1.467 non plausibile per una banca di 160 persone"),
  # Organizzazione e Persone: M239 e M291 esclusi (si ricavano da successione e buste paga)
  "TJB-M246": (["POS-UFF-ORG-SPFO-1"], "S", 78.0, 82.0, 0.0, 2.0, 0, 0, 100, "obiettivo 30% troppo basso"),
  "TJB-M241": (["POS-UFF-PERS-ADPE-1"], "S", 28, 36, 0.0, 3.0, 0, -100, 100, None),
  "TJB-M292": (["POS-CMD-UFF-PERS"], "M", 74.0, 79.0, 0.0, 1.5, 1, 0, 100, None),
}
ESCLUSI = {
  "TJB-M239": "copertura della successione: si calcola dai candidati delle posizioni critiche",
  "TJB-M262": "progetti IT in tempo: si calcola dai progetti quando avranno avanzamento e scadenza (D5)",
  "TJB-M291": "ciclo delle buste paga: si calcola dai passaggi al payroll",
  "TJB-M311": "formazione antirapina: si calcola dalla formazione delle persone di filiale",
  "TJB-M315": "formazione antirapina: si calcola dalla formazione delle persone di filiale",
}


FESTE_FISSE = {(1, 1), (1, 6), (4, 25), (5, 1), (6, 2), (8, 15), (11, 1), (12, 8), (12, 25), (12, 26)}


def registrata(mese, adesso=None):
    """Quando il consuntivo del mese si registra: pochi giorni lavorativi dopo la fine del mese,
    in ora d'ufficio, deterministico (come la regola C12 della storia). None se cadrebbe nel
    futuro: allora vale l'istante dell'import."""
    y, m = map(int, mese.split("-"))
    fine = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1))
    h = int(hashlib.md5(f"KPIREG::{mese}".encode()).hexdigest()[:8], 16)
    giorno = fine + timedelta(days=3 + h % 10)
    while giorno.isoweekday() > 5 or (giorno.month, giorno.day) in FESTE_FISSE:
        giorno += timedelta(days=1)
    quando = datetime(giorno.year, giorno.month, giorno.day, 9 + (h // 7) % 9, (h // 13) % 60,
                      tzinfo=ZoneInfo("Europe/Rome"))
    if quando > (adesso or datetime.now(timezone.utc)):
        return None
    return quando.isoformat()


def mesi(da, a):
    y, m = map(int, da.split("-"))
    ya, ma = map(int, a.split("-"))
    out = []
    while (y, m) <= (ya, ma):
        out.append(f"{y:04d}-{m:02d}")
        m += 1
        if m == 13:
            y, m = y + 1, 1
    return out


def seme(codice):
    return int(hashlib.sha256(f"STORIA36::KPIM::{codice}".encode()).hexdigest()[:16], 16)


# La traiettoria sta sul calendario, non sulla finestra chiesta: allungare la storia o
# chiederne un pezzo non cambia nessun valore già generato (revisione #785, nota N5).
TRAIETTORIA_DA, TRAIETTORIA_MESI = "2023-12", 35


def _indice(mese):
    y, m = map(int, mese.split("-"))
    y0, m0 = map(int, TRAIETTORIA_DA.split("-"))
    return (y - y0) * 12 + (m - m0)


def _base(p0, p1, mese):
    t = min(1.0, max(0.0, _indice(mese) / TRAIETTORIA_MESI))
    return p0 + (p1 - p0) * (1 - (1 - t) ** 1.6)  # si muove di più all'inizio, poi si assesta


def _rnd(codice, mese):
    """Il rumore di un mese dipende solo da indicatore e mese."""
    return random.Random(seme(f"{codice}::{mese}"))


def _ancora_semestrale(mese):
    """L'ultimo maggio o novembre fino al mese: lì una misura semestrale si rinnova."""
    y, m = map(int, mese.split("-"))
    if m >= 11:
        return f"{y:04d}-11"
    if m >= 5:
        return f"{y:04d}-05"
    return f"{y - 1:04d}-11"


def valore(codice, prof, mese):
    _pos, cad, p0, p1, stag, rum, dec, lo, hi, _nota = prof
    base = _base(p0, p1, mese)
    mm = int(mese[5:])
    if cad == "Z":
        v = 0.0
    elif cad == "Q":
        v = float(round(base + _rnd(codice, mese).uniform(-0.6, 0.6))) if mm in (3, 6, 9, 12) else float(min(1, round(base)) if mm in (2, 5, 8, 11) else 0)
    elif cad == "S":
        a = _ancora_semestrale(mese)
        v = _base(p0, p1, a) + _rnd(codice, a).gauss(0, rum)
    else:
        picco = stag if mm in (8, 12) else (stag / 2 if mm in (7, 1) else 0.0)
        v = base * (1 + picco) + _rnd(codice, mese).gauss(0, rum)
    v = max(lo, min(hi, v))
    return round(v, dec) if dec else float(round(v))


def serie(codice, prof, elenco):
    return {mese: valore(codice, prof, mese) for mese in elenco}


def main(argv):
    da = argv[argv.index("--da") + 1] if "--da" in argv else "2023-12"
    a = argv[argv.index("--a") + 1] if "--a" in argv else "2026-11"
    elenco = mesi(da, a)
    if "--elenco" in argv:
        for c, p in P.items():
            if isinstance(p, str):
                print(f"{c}\tstessa serie di {p[1:]}")
            else:
                print(f"{c}\t{p[1]}\t{p[2]} -> {p[3]}\t{', '.join(p[0])}\t{p[9] or ''}")
        for c, r in ESCLUSI.items():
            print(f"{c}\tescluso\t{r}")
        return 0
    righe = {m: [] for m in elenco}
    for codice, prof in P.items():
        if isinstance(prof, str):
            continue
        valori = serie(codice, prof, elenco)
        destinatari = [k for k, v in P.items() if v == f"={codice}"] or [codice]
        for kpi in destinatari:
            for pos in prof[0]:
                # una serie condivisa va a ogni indicatore che la misura, ciascuno sulla sua posizione
                if len(destinatari) > 1 and prof[0].index(pos) != destinatari.index(kpi):
                    continue
                for m in elenco:
                    righe[m].append({"kpiCode": kpi, "positionCode": pos, "value": valori[m]})
    lotti = []
    for m, r in righe.items():
        lotto = {"period": m, "origin": ORIGINE}
        quando = registrata(m)
        if quando:
            lotto["recordedAt"] = quando
        lotti.append({**lotto, "rows": r})
    json.dump({"versione": VERSIONE, "lotti": lotti}, sys.stdout, ensure_ascii=False, indent=1)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
