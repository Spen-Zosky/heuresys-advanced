---
dominio: qualita-verifica
natura: esito
stato: vivo
aggiornato_il: 2026-12-13
sintesi: Giro 2, voce G2-9 - fascicoli, qualità dei dati e schede del giro 0 rifatti sui dati di RTL dopo le onde 2a-2f in produzione, con il confronto prima e dopo; è la base del confronto cieco del giro 3.
---

# Giro 2: le schede del giro 0 sui dati nuovi

Il giro 2 è in produzione dal 13/12/2026 alle 22:11 UTC: main 38ef5bf3, onda 4 del governatore. Le onde 2a-2f sono state scritte con `db/scripts/rtl-giro2/prova-su-copia.sh --produzione`, dopo un backup verificato. Le guardie di merito sono passate da 769, 2.328, 3.859, 3.265, 1.258 e 3 a zero. Il giornale `staging.rtl_giro2_undo` ha 17.846 righe ed è il ritorno, se servisse. La custodia storia36 è verde e le sentinelle sono a zero. Il registro della scrittura è sulla VM, in `~/.local/state/heuresys-giro2/20261213_221141-produzione/`.

Subito dopo ho rilanciato in sola lettura gli strumenti del giro 0, copiati senza cambiamenti in `giro2/strumenti/`. Cambia solo la data di riferimento delle schede, che è il 14/12/2026. Il comando è `bash giro2/strumenti/rifai.sh`, lanciato da un worktree della VM. Ha prodotto:

- fatti/: 20 fascicoli;
- schede/: 60 schede, cioè persona, capo e HR per ciascuna delle 20 persone;
- sistema/: organico, posti, assenze e squadre;
- qualita_fatti.tsv: 44 regole sui fascicoli;
- qualita_tenant.tsv: le stesse classi contate su tutta RTL.

Le persone del campione sono le stesse del giro 0 (`piano_accessi.json`).

## Tutta RTL, prima e dopo

Fonte: `giro0/qualita_tenant.tsv` (8/12/2026) e `giro2/qualita_tenant.tsv` (13/12/2026), stessa query.

| Classe | Giro 0 | Dopo il giro 2 |
|---|---|---|
| RAL fuori dalla fascia della posizione | 56 su 158 | 6 |
| Posizioni senza fascia | 2 | 0 |
| Incarico iniziato prima dell'assunzione | 48 | 0 |
| Lordo di 12 mesi fuori da 0,85-1,30 volte la RAL | 42 | 21 |
| Valutazioni senza ciclo | 570 su 570 | 0 su 570 |
| Valutazioni con aspirazioni scritte | 0 su 570 | 569 su 570 |
| Obiettivi scaduti ancora aperti | 620 su 2.189 | 0 su 2.189 |
| Requisiti della posizione senza rilevazione sulla persona | 1.791 su 2.814 | 581 su 1.863 |
| Mansione del contratto diversa dal titolo della posizione | 108 | 108 |
| Misure KPI senza unità; ultima misura | 248 su 248; 31/12/2025 | 248 su 248; 31/12/2025 |
| Lacune registrate senza la competenza | 270 su 270 | 270 su 270 |
| Certificazioni scadute | 364 su 1.125 | 366 su 1.125 |
| Obiettivi di carriera duplicati (righe in più) | 12 | 12 |
| Posizioni senza peso economico | 161 su 167 | 161 su 167 |
| Straordinari senza importo (12 mesi) | 3.250 su 3.260 | 3.232 su 3.232 |

I requisiti scendono da 2.814 a 1.863 perché l'onda 2c porta ogni posizione ai suoi requisiti essenziali. Il modello della banca (`modello/banca_2a.json`) dichiara 13 eccezioni con il loro motivo. Quattro sono di retribuzione fuori fascia (tre sotto, una sopra), contro le 6 RAL fuori fascia misurate. Le altre due RAL fuori fascia e i 21 lordi di 12 mesi fuori rapporto non li ho spiegati riga per riga. Vanno nel registro fuori ciclo.

## Il campione, prima e dopo

Persone del campione con l'esito «difetto», «manca» o «povero» per regola. Fonte: `giro0/qualita_fatti.tsv` e `giro2/qualita_fatti.tsv`. Le regole sempre «ok» sono omesse.

| Regola | Giro 0 | Dopo |
|---|---|---|
| Q06 RAL dentro la fascia | 5 | 1 |
| Q07 lordo coerente con la RAL | 6 | 3 |
| Q09 nessun incarico prima dell'assunzione | 6 | 0 |
| Q16 valutazioni legate a un ciclo | 20 | 0 |
| Q17 aspirazioni dichiarate | 20 | 0 |
| Q18 piano di sviluppo nella valutazione | 20 | 0 |
| Q20 testi delle valutazioni non ripetuti | 9 | 0 |
| Q22 nessun obiettivo scaduto aperto | 20 | 0 |
| Q30 lacune coerenti con i requisiti sotto livello | 14 | 5 |
| Q33 nessuna formazione obbligatoria scaduta e aperta | 6 | 0 |
| Q23 obiettivi completati con avanzamento 100 e data | 0 | 20 |
| Q39 straordinari con importo | 10 | 13 |
| Q44 talento ricalcolato dopo l'ultima valutazione | 15 | 16 |
| Q08 mansione del contratto = titolo della posizione | 11 | 11 |
| Q11 storia degli incarichi profonda quanto l'anzianità | 11 | 11 |
| Q12 peso economico della posizione | 20 | 20 |
| Q13 la posizione di riporto ha un titolare | 1 | 1 |
| Q19 commento della persona in una valutazione | 20 | 20 |
| Q25 KPI misurati nell'ultimo anno | 11 | 11 |
| Q26 KPI con unità di misura | 18 | 18 |
| Q29 ogni requisito ha un livello rilevato | 20 | 20 |
| Q31 lacune registrate con la competenza | 18 | 18 |
| Q32 competenze con data di ultimo uso | 20 | 20 |
| Q35 nessuna certificazione scaduta | 16 | 16 |
| Q36 obiettivo di carriera senza duplicati | 2 | 2 |
| Q42 nessuna prontezza a breve verso la guida di una struttura | 3 | 3 |

Q23 sale per una scelta del giro 2, non per un difetto nuovo. L'onda 2b ha chiuso i 620 obiettivi scaduti come COMPLETED, con l'avanzamento davvero raggiunto. La custodia C2e è stata emendata di conseguenza: un obiettivo COMPLETED ha la data di chiusura e l'avanzamento dell'ultimo check-in. La regola del giro 0 vuole invece 100. Nel campione, dei 211 obiettivi COMPLETED, 27 sono a 100, 38 fra 80 e 99 e 146 sotto 80. Lo stato dice «chiuso», non «raggiunto»: lo schema non ha uno stato per «chiuso e non raggiunto». Q39 e Q44 cambiano di una o tre persone per la finestra mobile di dodici mesi e per la valutazione di giugno, non per le onde.

## Che cosa resta, e dove va

Restano fuori dal perimetro deciso del giro 2 queste classi, già nel registro `FUORI_CICLO_giro2_20261213.md` o da aggiungervi:

- la mansione del contratto, diversa dal titolo della posizione;
- i KPI senza unità e senza misure del 2026;
- le lacune registrate senza la competenza;
- le competenze senza data di ultimo uso;
- le certificazioni scadute;
- gli obiettivi di carriera duplicati;
- il peso economico delle posizioni;
- gli straordinari senza importo;
- il talento non ricalcolato;
- uno stato «chiuso e non raggiunto» per gli obiettivi.

Il consulente cieco del giro 3 le troverà come avvertenze nelle schede, come nel giro 0.

## Per il giro 3

Le schede in `giro2/schede/` sono la base del confronto cieco del giro 3: piattaforma contro consulente sugli stessi dati, con le stesse domande (`giro0/domande.md`) e la stessa griglia. Il modello della banca (`db/scripts/rtl-giro2/modello/`) è la risposta giusta contro cui giudicare.
