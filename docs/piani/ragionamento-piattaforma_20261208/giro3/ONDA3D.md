---
dominio: qualita-verifica
natura: piano
stato: vivo
aggiornato_il: 2026-12-14
sintesi: Onda dati 3d del giro 3 (voce G3-8) - una regola per ogni classe di dato incoerente di RTL Bank, con la misura della produzione e l'esito.
---

# Onda 3d del giro 3: i dati che il giro 2 aveva lasciato fuori

Voce G3-8 di `GIRO3.md` (il piano del giro 3). Le misure sono letture della produzione in sola lettura del 14/12/2026 (ruolo di sola lettura, dal PC). Ogni classe ha una di tre uscite: **dato** (la scrive `db/scripts/rtl-giro2/3d_dati_giro3.sql`, con giornale, guardie e ritorno), **chiusa dalla misura** (il dato è coerente, cambia solo come lo si legge o lo si conta), **regola di lettura** (il dato non si sa e non si inventa: lo deve dire la vista).

Lo script sta in `db/scripts/rtl-giro2/` e non in una cartella nuova: usa il giornale `staging.rtl_giro2_undo`, le guardie generate da `guardie_ritorno.py` e `prova-su-copia.sh`, che ora conosce l'onda `3d` (dopo 2f, e il suo ritorno prima di tutti quelli del giro 2).

## Classi che cambiano il dato

| Classe | Misura prima | Regola | Guardia |
|---|---|---|---|
| D1 check-in dopo la chiusura | 378 obiettivi chiusi, 1.151 check-in, di cui 987 cambiano data | Il seed `02_performance` datava l'ultimo check-in sulla scadenza e non sulla chiusura. Si corregge il seed (il limite è anche la chiusura) e si ridatano i check-in del seed con la regola corretta; l'unico check-in che non viene dal seed va all'ultimo giorno lavorativo prima della chiusura. Nuovo ramo di custodia C2e(v) con il suo selftest | K1 a 0, K2 resta 0 (simulato a vuoto: 0 e 0) |
| D2 obiettivi di carriera doppi | 11 coppie persona-posto, 12 righe in più, tutte del seed C5 (create il 28/7, il 7/8 e il 15/8) | Resta il più vecchio, gli altri WITHDRAWN | K3 a 0 |
| D3 titolo del contratto | 108 contratti in vigore su 158 con un titolo diverso dal posto | Il titolo è quello del posto occupato, come già voleva `seed_user_role_coherence.sql`; la differenza è nata quando l'onda 2a ha spostato le persone | K4 a 0 |
| D4 ciclo annuale 2026 | DRAFT, scadenze 30/9 e 31/10 già passate, una sola valutazione (creata l'11/4, voto 4,00) | Si apre come gli anni prima (16/11) ed è nell'autovalutazione, scadenze 31/12/2026 e 22/1/2027; ogni persona in organico assunta entro il 1/10 ha la sua valutazione (157 in più), senza voti né testi; il voto scritto ad aprile si toglie | K5, K6, K7 a 0 |
| D5 unità dei KPI | 248 misure senza unità, tutte su 9 definizioni globali senza unità, valori fra 5,79 e 99,49 | Unità «%» alle 9 definizioni e alle loro misure; la guardia si ferma se un valore esce da 0-100 | K8 a 0 |

## Classi chiuse dalla misura

- **6 RAL fuori fascia**: tutte e sei sono eccezioni dichiarate nel modello della banca (`modello/banca_2a.json`, RETRIBUZIONE_SOPRA/SOTTO_FASCIA) e nei metadati del contratto. L'esito del giro 2 ne contava 4 per errore. La misura di qualità deve togliere le eccezioni dichiarate.
- **21 lordi annui fuori da 0,85-1,30 della RAL**: la carriera ha un aumento con effetto 15/4/2026 (o una promozione del 4/8) e le buste restano alla paga vecchia fino a ottobre; la busta di novembre ha la paga nuova (onda A1 dell'11/11). Con la decisione 3 «le buste restano», il dato è coerente se lo si legge così: aumento con decorrenza 15/4, pagato da novembre, arretrati non pagati. Lo spiega [SPIEGAZIONE_LORDI_21.md](SPIEGAZIONE_LORDI_21.md), con le 21 persone.
- **Certificazioni scadute**: 368, di cui solo 17 senza un rinnovo più recente, tutte non rinnovabili per natura (DPO, AML, CFA…). Le altre sono storia. Nessun cambio.
- **Talento**: i 158 punteggi sono del 31/1/2026 e vengono dall'annuale 2025 calibrata, per la regola B4 del giro 2. La semestrale 2026 non li ricalcola per scelta. La vista deve dire la data del dato (regola già scritta nel giro 1).

## Regole di lettura (il dato non si sa)

- **Requisiti del posto senza la rilevazione sulla persona**: 581 su 1.863, tutti di criticità MEDIUM, su 154 persone; i requisiti CRITICAL e HIGH sono tutti rilevati. Non si inventa una rilevazione: la vista dice «non rilevata» e non la conta come divario.
- **Lacune importate**: 270 righe senza competenza, su 146 persone, con il nome della competenza solo nei metadati del sistema vecchio. Il divario si ricava dai requisiti contro le competenze (giudizio DIVARIO_COMPETENZE, spento fino al confronto cieco), non da queste righe.
- **Peso economico delle posizioni**: vuoto su 167 posizioni attive, 6 valori nei profili. Non si inventa. Rilievo per dopo: `tenant-materialization/blueprint-build-source.ts` trasforma il vuoto in 0.
- **Importi degli straordinari**: 12.820 righe, importo su 178. Gli importi dipendono dalle maggiorazioni del CCNL del credito, che non sono nel catalogo. La somma degli importi su righe in gran parte vuote si presentava come un totale: la lettura corretta è «non si sa» finché anche una sola riga che conta non ha l'importo (correzione nel codice delle analisi, onda 3a).
- **Obiettivo «chiuso e non raggiunto» (Q23)**: si emenda la regola invece dello schema: un obiettivo COMPLETED ha il raggiungimento nel suo avanzamento (custodia C2e(ii)), e la vista dice «chiuso al N%» invece di «completato». Va nelle viste della voce G3-13.

## Prove

- Misura a vuoto sulla produzione (14/12/2026, sola lettura, le stesse espressioni dello script): D1 1.151 check-in, nessuno senza un giorno possibile, 987 cambiano, K1 e K2 dopo a 0; D2 12; D3 108 contratti, uno per persona; D4 157 valutazioni, 153 con il valutatore; D5 9 definizioni, 248 misure, nessuna fuori da 0-100.
- Prova su copia con `prova-su-copia.sh` (onde 2a0-2f e 3d): la fa il governatore. In produzione l'onda si scrive solo insieme al rilascio del ramo, perché la custodia C2e(v) è rossa finché i check-in non sono ridatati.
