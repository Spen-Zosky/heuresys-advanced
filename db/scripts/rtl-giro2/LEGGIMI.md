# Giro 2 del ragionamento: la banca coerente

Piano: `docs/piani/ragionamento-piattaforma_20261208/GIRO2.md`. Decisione 3 di Enzo dell'8/12/2026: i dati di RTL Bank si rigenerano da un modello unico della banca, nel generatore e non riga per riga (ADR-0035). Restano nomi, struttura, accessi, cedolini e presenze, con un'eccezione decisa da Enzo il 13/12/2026: le buste di novembre 2026 di chi l'allineamento A1 aveva fatto scendere di paga.

Gli script seguono il modello di `db/scripts/rtl-allinea/`: ogni blocco è idempotente, scrive prima il giornale `staging.rtl_giro2_undo` (una riga per campo cambiato, con il valore di prima), ha guardie prima e dopo, e ha il suo ritorno.

## Onda 2a: carriera, fasce e livelli

Ordine:

1. `2a0_nessuno_scende.sql` - chi l'allineamento A1 dell'11/11 ha fatto scendere di livello torna a livello e retribuzione di prima (giornale di A1); la busta di novembre 2026 di chi cambia paga si rifà uguale a quella di ottobre.
2. `2a_carriera_fasce.sql` - generato da `genera_2a.py`: fascia e natura di ognuna delle 321 posizioni (anche le storiche), eccezioni dichiarate nel contratto di chi non sta in ciò che la posizione attende, movimento ed evento di carriera di ogni passaggio di incarico, incarichi riportati alla data di assunzione, evento HIRE alla data di assunzione.
3. `verifica_2a.sql` - guardie di merito in sola lettura: ogni riga deve contare 0 (la V10 non deve crescere rispetto a prima).

Ritorno: `2a_ritorno.sql`, dal giornale.

Le regole R1-R5 sono scritte in testa a `genera_2a.py`. Il modello che ne esce, `modello/banca_2a.json`, è la risposta giusta dell'onda: il giro 3 la usa per giudicare i motori di crescita e successione.

## Rifare la fotografia

`dati/*.psv` è la produzione letta in sola lettura il 13/12/2026 con le query di `fotografia/` (separatore `|`, senza intestazione). Se la produzione cambia (posizioni nuove, incarichi nuovi) lo script si ferma con il messaggio «rifare la fotografia»: si rilanciano le query, si sostituiscono i file e si rigenera con `python3 genera_2a.py`.

## Prova su copia

Su una copia fresca della produzione: 2a0, 2a, verifica; poi ancora 2a0 e 2a, che devono dire «persone riportate 0» e non aggiungere righe al giornale; poi la custodia storia36 (`bash db/scripts/storia36.sh custodia`) sulla copia. In produzione solo dopo un backup verificato da meno di 24 ore e al turno del governatore.
