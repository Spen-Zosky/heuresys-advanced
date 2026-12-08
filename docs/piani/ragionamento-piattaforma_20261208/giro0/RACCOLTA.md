---
dominio: qualita-verifica
natura: rapporto
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Giro 0, voce G0-5 e fascicoli dei fatti: che cosa si è raccolto dalla piattaforma e dal database per le venti persone del campione, in sola lettura, e la qualità dei dati che ne esce.
---

# Giro 0: raccolta

Lavoro in sola lettura sulla produzione, approvato da Enzo l'8/12/2026 alle 03:30 UTC (scheda «raccolgo le risposte entrando come le persone di RTL»). Gli strumenti sono in `strumenti/`; ogni file si rigenera rilanciandoli.

## 1. Fascicoli dei fatti

Fatti: 20 su 20, in `fatti/<cognome-nome>.json`, letti l'8/12/2026 alle 03:42 UTC con `python3 strumenti/fatti.py` (query `strumenti/fatti.sql`, utenza `heuresys_agenti`, transazione `default_transaction_read_only=on`).

Ogni fascicolo contiene: impiego e contratti (assunzione, livello CCNL, RAL, mansione), posizione con fascia retributiva e punto medio, anni in posizione, unità e funzione di controllo, catena delle unità con i responsabili, storia degli incarichi, valutazioni per periodo con potenziale e testi, obiettivi con stato e scadenza, KPI misurati con obiettivo, competenze con livello e fonte contro i requisiti della posizione, lacune registrate, formazione assegnata e fatta con obbligatorietà, formazione richiesta dalla posizione, certificazioni e scadenze, candidature di successione dichiarate e successori della sua posizione, obiettivo di carriera e piani, presenze, straordinari e buste paga degli ultimi 12 mesi, persone guidate se è capo, e a parte i valori derivati salvati (talento, rischio di uscita, prontezze calcolate), tenuti separati dai fatti perché sono già risposte della piattaforma.

Anni nel livello: non ricavabili. Ogni persona ha un solo contratto (`sys_user_contracts`) e il livello non ha storia; il dato è segnato come mancante, non stimato.

## 2. Qualità dei dati

Ho controllato i 20 fascicoli con 44 regole scritte in `strumenti/qualita.py` (esito per persona e regola in `qualita_fatti.tsv`) e ho contato le stesse classi su tutte le persone attive di RTL con `strumenti/qualita_tenant.sql` (esito in `qualita_tenant.tsv`). Due regole che davano falsi allarmi sono state corrette prima di scrivere questo rapporto: la guida di un'unità ora conta le persone di tutta la catena (i capi di divisione hanno come diretti solo i responsabili delle unità figlie), e la prontezza «verso la propria posizione» confronta l'identificativo della posizione e non il titolo (più filiali hanno posizioni con lo stesso titolo).

### Dati errati o incoerenti (il database si contraddice)

| Classe | Campione (su 20) | Tutta RTL |
|---|---|---|
| RAL fuori dalla fascia della propria posizione (sempre sotto il minimo) | 5 | 56 su 158 |
| Lordo delle buste paga di 12 mesi incoerente con la RAL (fuori da 0,85-1,30 volte) | 6 | 42 |
| Mansione del contratto diversa dal titolo della posizione | 11 | 108 |
| Incarico iniziato prima della data di assunzione | 6 | 48 persone |
| Lacune di competenza registrate senza la competenza né i livelli | 18 | 270 su 270 lacune |
| Lacune registrate che non corrispondono al confronto fra requisiti e livelli | 14 | — |
| Testi delle valutazioni ripetuti identici fra periodi | 9 | — |
| Obiettivo di carriera duplicato | 2 | 12 righe in più |
| Prontezza calcolata a breve verso la guida di una divisione o funzione per un'area professionale (per esempio una gestrice di 3A2L pronta in 6 mesi per la Divisione Finanza) | 3 | — |
| Talento non ricalcolato dopo l'ultima valutazione | 15 | — |
| Obiettivi non pertinenti al ruolo (per esempio «Istruire 500 richieste di prestito al mese» alla responsabile del rischio, «Ridurre i tempi di elaborazione delle transazioni» alla direttrice generale): letti a mano nei 20 fascicoli, non è una regola automatica | quasi tutti | — |

### Dati mancanti

| Classe | Campione (su 20) | Tutta RTL |
|---|---|---|
| Valutazioni non legate a un ciclo | 20 | 570 su 570 |
| Nessuna aspirazione di carriera scritta nelle valutazioni | 20 | 0 su 570 valutazioni ne hanno |
| Nessun piano di sviluppo né commento della persona nelle valutazioni | 20 | — |
| Obiettivi scaduti e ancora aperti | 20 | 620 su 2.189 |
| KPI senza unità di misura | 18 | 248 su 248 misure |
| Nessuna misura KPI nell'ultimo anno (l'ultima chiude il 31/12/2025) | 11 | ultima fine periodo 2025-12-31 |
| Requisiti della posizione senza livello rilevato sulla persona | 20 | 1.791 su 2.814 |
| Competenze senza data di ultimo uso | 20 | — |
| Posizione senza peso economico | 20 | 161 su 167 posizioni attive |
| Straordinari senza importo | 10 | 3.250 su 3.260 richieste |
| Certificazioni scadute | 16 | 364 su 1.125 |
| Formazione obbligatoria scaduta e ancora aperta | 6 | — |
| Posizione di riporto senza titolare attivo | 1 | — |
| Storia degli incarichi povera rispetto all'anzianità (uno o due incarichi in più di dieci anni) | 11 | — |

### Carenze che, colmate, migliorerebbero metodo e risultati

Non esiste nel database: storia del livello e della retribuzione (un solo contratto per persona, quindi niente anni nel livello né progressione); disponibilità alla mobilità geografica e funzionale; lingue; aspirazioni dichiarate dalla persona fuori dalla valutazione (l'obiettivo di carriera c'è, ma è in revisione e senza note). Esistono ma non bastano: KPI con unità, obiettivo e misure del 2026; legame fra valutazione e ciclo; lacune legate alla competenza; requisiti rilevati sulla persona. Queste carenze vanno nel modello unico della banca che Enzo ha scelto di rigenerare (scheda dell'8/12, «Rigenerare dal modello»): il giro 0 le misura, non le corregge.

Livello e impiego sono coerenti fra contratto e rapporto di impiego in tutta RTL (0 differenze), e le prontezze calcolate non puntano mai alla posizione della persona stessa (0 righe).

## 3. Risposte della piattaforma

In attesa: la password comune di RTL non è disponibile ai thread sulla VM (non è nel `.env` del repo né in quello della copia di produzione; dal 1/12/2026 le password derivate non sono più correnti). Lo strumento `strumenti/raccogli.mjs` è pronto e parte da solo con `strumenti/lancia_raccolta.sh` quando Enzo deposita la password in `~/.config/mod-collaudo/rtl-password-comune` (permessi 600), senza che passi dal contesto o dai log.

Rotte e parametri vengono dall'atlante (`docs/kb/atlas/atlas.yaml`, letto con `strumenti/rotte_atlas.py`); per capo e HR le prontezze dichiarate si leggono per candidatura (`successor-readiness?candidateId=`), perché la rotta non accetta un filtro sulla persona. Le GET senza l'intestazione di superficie non scrivono la riga d'uso (`apps/api/src/lib/valore/registro.ts`); lo strumento legge i contatori di scrittura del database prima e dopo (`strumenti/scritture.sql`).
