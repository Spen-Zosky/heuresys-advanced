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

Fatte: corsa principale dalle 03:56:15 alle 04:12:33 UTC dell'8/12/2026, più una ripresa dalle 04:13:17 alle 04:13:56 per due persone. Accessi: 30 (28 nella corsa, 2 nella ripresa), tutti accettati al primo passo e senza secondo fattore, distanziati di 35 secondi per il limite di 10 ogni 5 minuti. Chiamate GET registrate: 1.335, di cui 1.105 con 200 e 230 con 403; nessun 404, nessun 5xx. Ogni chiamata è un file in `piattaforma/<cognome-nome>/<vista>__<rotta>.json` (stato, tempo, corpo), e il registro riga per riga è `piattaforma/_registro.tsv`. La password comune è stata letta dal file depositato da Enzo e non compare in nessun file né log.

Il profilo. USER non è un profilo che si sceglie: ogni sessione lavora con un profilo più USER (ADR-0066 D1, `apps/api/src/modules/auth/profili.ts`). Per chi ha solo USER la vista «persona» è quella di base; per chi ha anche un ruolo di capo la piattaforma non offre una sessione senza quel ruolo, quindi la vista «persona» è stata raccolta con il profilo meno ampio che la persona ha: il ruolo di capo per chi ne ha uno solo, PROCESS_OWNER per Bianchi Luca, MANAGER per Conti Valentina (non HRMS_MANAGER). Nella corsa principale lo strumento etichettava come USER le viste «persona» dei sei capi con un solo profilo: dopo la corsa ho corretto l'etichetta in quei 156 file e nel registro (campo `nota_profilo`). Per Bianchi e Conti, che devono scegliere fra due profili, la richiesta di USER è stata rifiutata (403) e la vista «persona» è stata rifatta nella ripresa. L'elenco degli esiti della corsa principale è in `piattaforma/_esiti.json`, ricostruito dalla console (`piattaforma/_console_corsa1.txt`) perché la ripresa l'aveva sovrascritto; quello della ripresa è `piattaforma/_esiti_ripresa.json`.

Chiamate per persona e punto di vista (profilo: totale, per stato):

| Persona | Persona stessa | Persona come capo | Il suo capo | HR |
|---|---|---|---|---|
| barbieri-riccardo | USER: 26 (24×200, 2×403) | — | TEAM_LEADER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| bianchi-luca | PROCESS_OWNER: 26 (24×200, 2×403) | MANAGER: 12 (12×200) | CEO: 18 (14×200, 4×403) | HRMS_MANAGER: 18 (18×200) |
| bruno-noemi | USER: 26 (24×200, 2×403) | — | BRANCH_MANAGER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| cattaneo-davide | USER: 26 (24×200, 2×403) | — | BRANCH_MANAGER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| conti-valentina | MANAGER: 26 (26×200) | MANAGER: 12 (12×200) | CEO: 19 (15×200, 4×403) | HRMS_MANAGER: 19 (19×200) |
| de-rosa-andrea | USER: 26 (24×200, 2×403) | — | TEAM_LEADER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| esposito-alice | TEAM_LEADER: 26 (24×200, 2×403) | TEAM_LEADER: 12 (3×200, 9×403) | CEO: 18 (14×200, 4×403) | HRMS_MANAGER: 18 (18×200) |
| fiore-gabriele | USER: 26 (24×200, 2×403) | — | BRANCH_MANAGER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| fiore-tommaso | BRANCH_MANAGER: 26 (24×200, 2×403) | BRANCH_MANAGER: 12 (3×200, 9×403) | MANAGER: 18 (18×200) | HRMS_MANAGER: 18 (18×200) |
| gallo-roberta | USER: 26 (24×200, 2×403) | — | BRANCH_MANAGER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| gatti-alessandro | BRANCH_MANAGER: 26 (24×200, 2×403) | BRANCH_MANAGER: 12 (3×200, 9×403) | MANAGER: 18 (18×200) | HRMS_MANAGER: 18 (18×200) |
| giuliani-walter | USER: 26 (24×200, 2×403) | — | TEAM_LEADER: 18 (4×200, 14×403) | HRMS_MANAGER: 19 (19×200) |
| longo-yuri | USER: 26 (24×200, 2×403) | — | BRANCH_MANAGER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| marchetti-federica | CEO: 26 (26×200) | CEO: 12 (9×200, 3×403) | — | HRMS_MANAGER: 18 (18×200) |
| mariani-elisa | USER: 26 (24×200, 2×403) | — | BRANCH_MANAGER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| martini-riccardo | MANAGER: 26 (26×200) | MANAGER: 12 (12×200) | MANAGER: 19 (19×200) | HRMS_MANAGER: 19 (19×200) |
| messina-alberto | USER: 26 (24×200, 2×403) | — | TEAM_LEADER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| moretti-valentina | USER: 26 (24×200, 2×403) | — | MANAGER: 18 (18×200) | HRMS_MANAGER: 18 (18×200) |
| rossi-roberta | USER: 26 (24×200, 2×403) | — | TEAM_LEADER: 18 (4×200, 14×403) | HRMS_MANAGER: 18 (18×200) |
| serra-claudia | MANAGER: 26 (26×200) | MANAGER: 12 (12×200) | MANAGER: 18 (18×200) | HRMS_MANAGER: 18 (18×200) |
| _hr (una volta) | | | | HRMS_MANAGER: 7 (7×200) |
| _vertice (una volta) | | | | CEO: 5 (3×200, 2×403) |

Che cosa dicono i 403, già come risultato del giro:

- Il capo diretto con profilo BRANCH_MANAGER o TEAM_LEADER (11 persone su 20) non legge niente della persona oltre ai quattro confronti di matching: 14 rotte su 18 rifiutate, comprese valutazioni, obiettivi, candidature di successione e piani di carriera.
- La direttrice generale (CEO) come capo non legge rischio di uscita, previsioni, evidenze e sintesi della storia delle persone; nella vista una volta sola non legge lo stato di salute dell'organizzazione né i suggerimenti del consigliere (`/v1/org-health` e `/v1/advisor/suggestions` rispondono 403).
- Da capo, BRANCH_MANAGER e TEAM_LEADER non leggono le analisi della propria struttura (presenze, straordinari, KPI, forza lavoro, rischio, lacune, nine-box); il CEO non legge i tre insights.
- `/v1/user-career-plans` e `/v1/user-target-positions` senza filtro rispondono 403 a ogni persona: non sono rotte personali, e la persona vede il proprio obiettivo di carriera solo da `/v1/me/career`.

Non raccolto: niente. Il capo di Marchetti Federica non esiste (vertice), quindi per lei non c'è la vista del capo. `/v1/successor-readiness` si è chiamata per ogni candidatura restituita a quel punto di vista; dove la candidatura è rifiutata (403) la prontezza non si è potuta chiedere.

### Scritture causate dalla raccolta

Contatori di scrittura del database letti prima e dopo la corsa principale (`piattaforma/_scritture_prima.txt`, `_scritture_dopo.txt`); la ripresa non è coperta dai contatori. Cambiano solo quattro tabelle:

- `sys.sys_auth_login_events` +45 e `sys.sys_auth_refresh_tokens` +43 inserite e +15 aggiornate: gli accessi e le sessioni (la tabella conta anche gli accessi di altri nello stesso intervallo).
- `audit.registro_scritture` +37 nell'intervallo dei contatori, 39 in tutto il giro: le richieste di scelta del profilo (`POST /v1/auth/active-role`, 19 accettate e 20 rifiutate), registrate come ogni scrittura.
- `sys.sys_advisor_suggestions` 91 righe inserite e 90 cancellate alle 04:01 UTC: le ha scritte la GET `/v1/advisor/suggestions` della vista HR, perché il servizio rigenera e registra i suggerimenti del tenant a ogni lettura (`apps/api/src/modules/advisor/service.ts`, `replaceSuggestions`). Non è una scrittura oltre l'accesso voluta dal giro, ma una GET che scrive per costruzione; il risultato è funzione delle scorecard, quindi la stessa chiamata di un utente HR avrebbe dato lo stesso stato. La segnalo come difetto di classe (una lettura che scrive) per il giro 1.

Le GET senza l'intestazione di superficie non hanno scritto righe d'uso in `audit.valore_eventi` (contatore invariato).
