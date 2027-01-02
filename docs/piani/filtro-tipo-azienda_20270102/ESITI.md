---
dominio: tassonomie-conoscenza
natura: esito
stato: vivo
aggiornato_il: 2027-01-02
sintesi: Che cosa ha mostrato la prova del filtro per tipo di azienda sulla copia della produzione e sul banco isolato, e che cosa resta.
---

# Esiti: il filtro dei dati per tipo di azienda (2027-01-02)

Ramo `claude/project-thread-7k9uv9`, piano in `PIANO.md`. Produzione non toccata. Orari in UTC.

## 1. La catena delle migrazioni

`bash db/scripts/ci-rehearsal.sh --from-prod --keep --migrations-from claude/project-thread-7k9uv9` (17:10-17:16): verde, due passate su una copia fatta al momento, 76 sentinelle su 76 a zero. Dopo quella corsa la `000568` è cambiata due volte (famiglie di competenze; competenze della piattaforma senza codice ESCO); la catena intera rifatta sulla versione finale, su una copia nuova, è di nuovo verde con 76 sentinelle su 76.

## 2. Che cosa vede RTL (`docs/kb/tools/check_perimetro_tenant.py`, copia della produzione)

| catalogo | prima | dopo |
|---|---|---|
| competenze comuni | 14.003 | 2.374 |
| professioni ESCO | 3.045 | 319 |
| professioni ISCO e CP | 2.121 | 342 |
| attività economiche | 4.304 | 55 |
| indicatori comuni | 233 | 230 |
| corsi comuni | 77 | 74 |
| famiglie di competenze | 77 | 74 |

Competenze in uso rimaste fuori: **0**. Con parole di altri settori (edilizia, agricoltura, cucina, macchine, veicoli…) ne restano tre: «regolamentazione della sosta», perché una persona la possiede, e due sull'edilizia sostenibile, che servono a chi valuta mutui e finanziamenti verdi.

## 3. Le pagine, come responsabile HR di RTL

Banco isolato `scripts/banco-verifica.sh` con la copia notturna della produzione, schermo largo e telefono, nessun errore in console.

- Competenze: 2.403 voci invece di 14.032; «pasticceria» non trova niente, «rischio» e «vendit» trovano voci da banca; la piattaforma continua a vedere tutto.
- Navigatore dei cataloghi: fra i settori resta solo «Attività finanziarie e assicurative».
- Tassonomia: mostrava «Costruzione», «Lavorare con macchinari e attrezzature specializzate» e «Movimentazione e spostamento». Il piano diceva che nessuna pagina mostra le famiglie: era sbagliato, ora sono filtrate.
- Ricerca senza risultati: «Fra le competenze del tuo tipo di azienda nessuna corrisponde a «pasticceria»». Pagine controllate anche in inglese.

## 4. Le prove automatiche

- `apps/api/test/perimetro-tipo-azienda.integration.test.ts`: verde con la regola, rossa in sette punti con la regola spenta.
- La suite intera ha trovato due cose da sistemare, sistemate: la prova delle professioni si aspettava la classificazione intera anche per un'azienda; una competenza comune nuova, scritta dalla piattaforma senza codice ESCO, non la vedeva nessuna azienda.
- Suite intera dell'API (397 file, due metà sul banco): oltre ai casi qui sopra, rilanciati verdi, restano rossi sette file che dipendono dal banco e non dal filtro. Il banco porta i dati di produzione di oggi, mentre quelle prove contano i dati del modello della CI (`goals-okrs-mask`, `reconciliation-registry`, `reconciliation-f3-imports`, `sdbi-perf-feedback`, `user-timeline`, `scenari-sotto-vincoli`), e al suo cluster manca un'estensione di misura (`observability`). La CI sulla PR lo conferma o lo smentisce.
- Prove unitarie dell'API 524 su 524, del frontend 560 su 560.
- Tempi a caldo sul banco: elenco competenze 35 ms (erano 8), ricerca per vicinanza 76 ms con scansione esatta (erano 6).

## 5. Che cosa resta

- Anteprima, sì di Enzo, PR, CI, revisione indipendente, rilascio (voce F10).
- Alla PR: conteggio delle migrazioni in `docs/kb/SOT_STATE.md` e atlante.
- Fuori da questo ciclo: il perimetro che il datastore prepara per RTL contiene professioni di altri settori e va corretto là; «regolamentazione della sosta» è una correzione di dati su una persona; indicatori comuni con doppioni numerati e due serie di corsi uguali.
