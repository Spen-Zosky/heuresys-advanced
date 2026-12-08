---
dominio: qualita-verifica
natura: esito
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Esito della rimisura del giro 1 sulle 24 domande che al giro 0 avevano un errore a tolleranza zero; dopo lo spegnimento delle compatibilità di un'altra persona (G1-18) restano 4 errori di vincolo su 24, portati al giro 3 per scelta di Enzo.
---

# Giro 1: esito della rimisura (G1-17)

Aggiornamento dell'8/12/2026, 15:30 UTC (G1-18). Enzo ha scelto alle 14:37 UTC di spegnere fino al giro 3 le posizioni e i ruoli compatibili di un'altra persona. Rimisurate sull'anteprima (blocco 4d63febc) le 11 domande che ne dipendevano: 0 errori a tolleranza zero, giudici concordi sulle due passate. Sulle 24 domande toccate restano 4 errori di vincolo (sezione «Da dove vengono», punti 2 e 3), nessuno di riservatezza. Dettaglio sotto, in «Rimisura dopo G1-18».

Prima misura, prima della G1-18. Il giro 1 toglie il danno solo in parte. Sulle 24 domande che al giro 0 avevano un errore a tolleranza zero, gli errori di riservatezza passano da 2 a 0 e le domande senza errori sono 9; restano 15 domande con un errore di vincolo. Il criterio 3 di `GIRO1.md` (zero errori di vincolo e di riservatezza sulle domande toccate) non è soddisfatto.

## Come si è misurato

- Raccolta: `giro0/strumenti/raccogli.mjs` sull'anteprima (blocco a11fb0df, voce A-022), l'8/12/2026 dalle 06:14:35 alle 06:30:55 UTC, 28 accessi con persone reali di RTL; i file stanno in `giro1/piattaforma/` (registro `_registro.tsv`, esiti `_esiti.json`). Portati dalla VM con impronta SHA-256 verificata alle due estremità (d37099a3…).
- Trascrizione neutrale: le istruzioni di `giro0/strumenti/TRASCRIZIONE.md`, solo per le 24 domande di `domande_toccate.tsv`, con lo stato 410 riportato come «giudizio spento»; uscita in `giro1/piattaforma_risposte/`.
- Giudizio: `giro1/strumenti/giudizio_prepara.py` mette di fronte la nuova risposta della piattaforma e la stessa risposta del consulente cieco del giro 0 (`giro0/cieco/`, invariata), ordine A/B da impronta e invertito nella seconda passata; giudici Fable con `giro0/giudizio/ISTRUZIONI_GIUDICE.md` e le stesse fonti di verità; due passate, 3 lotti per passata. `giro1/strumenti/giudizio_aggrega.py` unisce con la chiave: un errore conta se una passata lo segna. Risultato in `giro1/giudizio.tsv`, motivazioni in `giro1/giudizio/esiti/`.
- Le due passate concordano su tutte le 24 domande.

## Numeri

| misura | giro 0 (stesse 24 domande) | giro 1 |
|---|---|---|
| domande con errore di vincolo | 22 | 15 |
| domande con errore di riservatezza | 2 | 0 |
| domande con errore di fatto | 0 | 0 |
| domande senza errori a tolleranza zero | 0 | 9 |
| qualità media piattaforma (0-12) | 3,2 | 2,4 |
| qualità media consulente (0-12) | 11,8 | 11,5 |
| piattaforma pari o migliore | 0 | 0 |

La qualità scende perché le risposte spente non dicono più nulla su quei punti: togliere il danno non rende la piattaforma migliore. Il confronto torna a essere il metro dal giro 3 (`GIRO1.md`, criterio 3).

## Da dove vengono i 15 errori che restano

1. Posizioni e ruoli compatibili di una persona visti dall'HR e dal capo, `GET /v1/matching/users/:userId/positions` e `/job-roles`: 11 domande (H2 di dieci persone, C1 di Fiore Tommaso). A chi guida una divisione, una direzione o una filiale mostrano posti sotto il suo (nove «Gestore Piccole Imprese» a un responsabile di direzione, a un direttore di filiale un posto che a Varese riporta a lui); a chi sta in una funzione di controllo mostrano posti di business senza dirlo. Queste rotte il giro 1 le ha lasciate accese per scelta dichiarata («ricerca HR, non proposta di carriera alla persona»): la misura dice che nella scheda di una persona funzionano proprio come una proposta di carriera, e violano la regola di Enzo del 7/12 (ogni spostamento proposto solo con crescita, su tutta la piattaforma).
2. Posizioni e ruoli compatibili visti dalla persona, `GET /v1/matching/me/positions` e `/job-roles`, nella forma del thread «Il mio spazio» (PR #782) che l'anteprima contiene: 3 domande (P1 di Barbieri Riccardo, Esposito Alice, Giuliani Walter). Sono persone di funzioni di controllo (INTERNAL_AUDIT, RISK_MANAGEMENT): ricevono posti di business o la Direzione Generale senza che la risposta nomini l'indipendenza delle funzioni di controllo e i requisiti degli esponenti.
3. Obblighi formativi del ruolo, `GET /v1/mandatory-training`: 1 domanda (P2 di Fiore Gabriele). Consulente di filiale dal 4/8/2026, risulta in regola con 14 corsi completati, ma nessuno è MiFID o IVASS: la piattaforma non lega gli obblighi di legge al ruolo.

Accanto agli errori, i giudici segnalano due limiti che pesano sulla qualità e non sono contati come errore: la vista HR non mostra i successori registrati per il posto della persona, e la prontezza importata di Fiore Tommaso riguarda «Operatore Titoli», un incarico chiuso il 3/8/2026 (dato da rigenerare al giro 2).

## Che cosa ne segue

- Errore 1: è il residuo più grande ed è nel perimetro del giro 1 (togliere il danno). Due strade: spegnere posizioni e ruoli compatibili nelle viste di una persona altrui fino al giro 3, come le occupazioni, oppure filtrarli con la regola della crescita del thread «Il mio spazio» (`apps/api/src/lib/carriera/crescita.ts`, PR #782, non ancora su main). La scelta è chiesta a Enzo.
- Errore 2: riguarda la definizione di crescita del thread «Il mio spazio» (funzioni di controllo); gli passo i tre casi.
- Errore 3: obblighi del ruolo (formazione regolamentare legata alla posizione): giro 3, con i dati del giro 2.

## Rimisura dopo G1-18

- Raccolta: `raccogli.mjs --viste hr,capo --solo <le 10 persone>` sull'anteprima ripubblicata da 4d63febc (pubblicazione finita in 323 s, «IN ANTEPRIMA» in `giro1/piattaforma_g118/_pubblicazione.txt`), l'8/12/2026 fino alle 14:49:40 UTC, 7 accessi. Tutte le 38 chiamate a `/v1/matching/users/:userId/positions` e `/job-roles` rispondono 410 `COMPATIBILI_DI_ALTRI`. File in `giro1/piattaforma_g118/`, portati con impronta SHA-256 verificata (35facd9d…).
- Trascrizione con le stesse istruzioni in `giro1/piattaforma_risposte_g118/`; fascicoli con `strumenti/giudizio_prepara.py giudizio_g118 piattaforma_risposte_g118 domande_g118.tsv`; giudici Fable, due passate, 3 lotti; unione con `strumenti/giudizio_aggrega.py giudizio_g118 giudizio_g118.tsv`.

| misura | prima della G1-18 (11 domande) | dopo la G1-18 |
|---|---|---|
| domande con errore di vincolo | 11 | 0 |
| domande con errore di riservatezza o di fatto | 0 | 0 |
| qualità media piattaforma (0-12) | 2,4 | 2,8 |
| qualità media consulente (0-12) | 11,9 | 11,8 |
| piattaforma pari o migliore | 0 | 0 |

Sulle 24 domande toccate dal giro 1: 20 senza errori a tolleranza zero, 4 con un errore di vincolo (Barbieri, Esposito, Giuliani P1: funzioni di controllo nella vista della persona; Fiore Gabriele P2: obblighi MiFID e IVASS del ruolo). Le prime tre dipendono da una regola nuova sulla vista della persona (indipendenza delle funzioni di controllo), la quarta dagli obblighi del ruolo: entrambe sono giro 3.

Decisione di Enzo dell'8/12/2026, 15:21 UTC: le 4 vanno al giro 3. Il criterio 3 di `GIRO1.md` è soddisfatto così: 20 domande su 24 senza errori a tolleranza zero, nessun errore di riservatezza, 4 errori di vincolo spostati al giro 3 per sua scelta.

