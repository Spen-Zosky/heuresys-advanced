---
dominio: qualita-verifica
natura: piano
stato: vivo
aggiornato_il: 2026-12-13
sintesi: Piano del giro 2 del ripensamento del ragionamento, la banca coerente: un modello unico di RTL Bank da cui i seed storia36 portano carriera, livelli, fasce, valutazioni, obiettivi, competenze, aspirazioni, successione e uscite a uno stato coerente, provato su copia fresca e poi scritto in produzione.
---

# Giro 2: la banca coerente

Via di Enzo il 13/12/2026 alle 15:35 UTC: completare tutti i lavori e portarli in produzione, con tutte le eccezioni utili ad abbattere i tempi. La decisione 3 dell'8/12 (`PROPOSTA.md`, sezione 8) fissa il perimetro: i dati di RTL si rigenerano da un modello unico della banca, nel generatore e non riga per riga (ADR-0035). Restano nomi, struttura, accessi, cedolini e presenze.

## Che cosa vuol dire finito

1. Esiste un modello unico della banca, versionato nel repo, che dice per ogni persona chi è, quanto vale davvero, che cosa vuole, chi uscirà e perché; per ogni posizione la fascia, il livello atteso, i requisiti essenziali e se è un ruolo regolamentato.
2. I seed storia36 nuovi portano i domini rigenerati allo stato che il modello dichiara: una seconda corsa scrive zero righe, e la custodia storia36 resta verde.
3. Le incoerenze misurate nei rapporti DB, DQ e HR dell'8/12 hanno una guardia di merito, e ogni guardia conta zero o dichiara l'eccezione con il motivo.
4. Ogni onda è provata su una copia fresca della produzione prima di essere scritta in produzione, con backup verificato da meno di 24 ore; unione e rilascio passano dal governatore.
5. Le schede del giro 0 si rifanno sui dati nuovi: è la base del confronto del giro 3.

## Il metodo

- Il modello è un file JSON generato da `db/scripts/rtl-giro2/genera_2a.py` (e dai generatori delle onde successive), che legge lo scheletro fisso della produzione in sola lettura (persone, posizioni, unità, assegnazioni, cedolini) e aggiunge la verità nascosta con un generatore deterministico (seme fisso). Il file si committa: è la «risposta giusta» contro cui il giro 3 giudica i motori.
- Gli script stanno in `db/scripts/rtl-giro2/`, sul modello di `db/scripts/rtl-allinea/`: idempotenti, con giornale `staging.rtl_giro2_undo` scritto prima di ogni cambio, guardie prima e dopo e un ritorno dal giornale. Portano le righe allo stato dichiarato dal modello; non cancellano righe del cliente.
- I cedolini sono la verità della retribuzione: il modello adatta le fasce delle posizioni alla retribuzione vera e dichiara l'eccezione quando livello o retribuzione non stanno in ciò che la posizione attende. Unica eccezione, decisa da Enzo il 13/12/2026 alle 15:57 UTC: chi l'allineamento A1 dell'11/11 ha fatto scendere di livello torna a livello e paga di prima, e la sua busta di novembre 2026 si rifà.
- Nessuna migrazione di schema è prevista. Se una sentinella esistente va cambiata per accogliere i dati nuovi, va in una PR a sé, come chiede la regola delle onde.

## Le onde

| Onda | Domini | Incoerenze che chiude (rapporti dell'8/12) |
|---|---|---|
| 2a | Carriera, livelli CCNL, fasce delle posizioni attive e storiche, eventi di carriera | DB-03, DB-04, HR-07, HR-08 |
| 2b | Cicli di valutazione, voto calibrato, nine box con una regola, obiettivi a cascata con pesi a 100, obiettivi scaduti chiusi | DB-06, DB-09, DB-10, DB-01 (nine box) |
| 2c | Requisiti essenziali delle posizioni (5-8), competenze possedute coerenti con il valore vero, verifiche con chi e quando | DB-05 |
| 2d | Vigilanza nel dato (funzioni di controllo, personale più rilevante, idoneità) e formazione obbligatoria per ruolo separata da quella di sviluppo | DB-08 (in parte), fuori ciclo 6 del giro 1 |
| 2e | Aspirazioni e piano di sviluppo, commenti in italiano, successione dichiarata coerente, obiettivi di carriera solo di crescita, motivi delle uscite | DB-07, DB-09 (successione) |
| 2f | Selezione degli assunti che l'onda 2a rende coerenti (seed della storia, custodia C13a) | custodia storia36 C13a |

## Voci

| Id | Cosa | Chi | Fatta quando | Stato |
|---|---|---|---|---|
| G2-0 | Difetti fuori perimetro del giro 1 che entrano subito: demo, DPO sui sondaggi, squadra vuota, persone simili | Claude | PR #820 unita e rilasciata | fatta: #820 unita (fc5befb6) e rilasciata nell'onda 4 (main 38ef5bf3) |
| G2-1 | Indagine dell'onda 2a: carriera, livelli, fasce, cedolini | Claude | sezione «Indagine 2a» compilata qui | fatta |
| G2-2 | Modello della banca, prima parte (posizioni, fasce, eccezioni, movimenti) | Claude | `db/scripts/rtl-giro2/genera_2a.py`, `modello/banca_2a.json` | fatta |
| G2-3 | Script dell'onda 2a e guardie di merito | Claude | `2a0_nessuno_scende.sql`, `2a_carriera_fasce.sql`, `verifica_2a.sql`, `2a_ritorno.sql` | fatta |
| G2-4 | Prova dell'onda 2a su copia fresca: due corse (la seconda a zero), custodia verde | Claude, governatore | esito in `giro2/` | fatta: #820 unita (fc5befb6) e in produzione dal 13/12 22:11 UTC (main 38ef5bf3), guardie a zero |
| G2-5 | PR, CI, unione e rilascio dell'onda 2a; seed in produzione dopo backup verificato | governatore | passi nel registro | fatta: #820 unita (fc5befb6) e in produzione dal 13/12 22:11 UTC (main 38ef5bf3), guardie a zero |
| G2-6 | Onda 2b (come G2-2..G2-5) | Claude, governatore | idem | fatta: #820 unita (fc5befb6) e in produzione dal 13/12 22:11 UTC (main 38ef5bf3), guardie a zero |
| G2-7 | Onda 2c | Claude, governatore | idem | fatta: #820 unita (fc5befb6) e in produzione dal 13/12 22:11 UTC (main 38ef5bf3), guardie a zero |
| G2-8 | Onda 2d | Claude, governatore | idem | fatta: #820 unita (fc5befb6) e in produzione dal 13/12 22:11 UTC (main 38ef5bf3), guardie a zero |
| G2-8b | Onda 2e | Claude, governatore | idem | fatta: #820 unita (fc5befb6) e in produzione dal 13/12 22:11 UTC (main 38ef5bf3), guardie a zero |
| G2-8c | Prima prova su copia sulla VM (13/12 18:35 UTC): tre rossi corretti. Ritorno verificato onda per onda (X1 di 2e leggeva lo stato senza 2b); obiettivi chiusi col raggiungimento anche nell'ultimo check-in (custodia C2e emendata); onda 2f per C13a; rapporto della custodia della copia fuori da quelli della produzione | Claude, governatore | seconda prova su copia verde | fatta: quarta prova su copia verde su c43d179 (13/12 20:21 UTC) |
| G2-9 | Rifare le schede del giro 0 sui dati nuovi | Claude | `giro2/ESITO.md` | fatta il 13/12: `giro2/ESITO.md`, schede in `giro2/schede/` |

## Indagine 2a (13/12/2026, sola lettura sulla produzione)

- Cedolini: 6.270 righe RTL dal 2023 al 2026. I salti del lordo mensile cadono a dicembre (tredicesima), giugno (premio), settembre 2024 e marzo 2026 (tranche del contratto nazionale): sono di tutti, non promozioni. Solo 10 salti (agosto 2026) coincidono con un cambio di posto.
- Assegnazioni: 158 attive, 186 chiuse. 133 si chiudono il 3/8/2026 e riaprono il 4/8 con il riordino dell'organigramma (migrazioni 000244-000246, riorganizzazione vera per decisione di Enzo del 7/8): la piattaforma lo leggeva come carriera. 48 incarichi cominciano prima dell'assunzione; 80 eventi HIRE hanno una data diversa dall'assunzione.
- Posizioni: 167 attive e 154 storiche; le storiche non hanno fascia. Molte posizioni sono legate a una mansione che non è la loro (i Responsabili Ufficio Sportello e Cassa alla mansione Cassiere, il Responsabile della Direzione Infrastrutture a Sistemista): è un difetto dell'onda 2c, perché i requisiti vengono dalla mansione.
- Allineamento A1 dell'11/11/2026 (`db/scripts/rtl-allinea/A1_livelli.sql`): 48 persone scese di livello, 46 anche di paga, fino al 48%, con il taglio nella busta di novembre emessa il 1/12. Da qui i responsabili d'ufficio al 3A1L.
- Contratti: uno per persona; livelli 3A1L-3A4L, QD1-QD4, Dirigente. La sentinella `sys.v_payslip_contract_mismatch` confronta l'ultima busta con ogni contratto della persona: un contratto storico la renderebbe rossa, quindi la storia dei livelli si scrive negli eventi di carriera e non in contratti nuovi.
- Fasce di RTL: SP-2..SP-1, PR-3..PR-1, IT-3..IT-1, MG-2..MG-1, EX-2..EX-1, con minimi e massimi in euro.

## Che cosa non si chiude in questa sessione

Le quattro onde richiedono circa quattro giorni con la coda attuale della CI; il confronto cieco sui dati nuovi è del giro 3. Le scoperte fuori perimetro vanno in coda a questo file e si propongono a Enzo una volta sola.
