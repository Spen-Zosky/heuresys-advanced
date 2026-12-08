# RT — Rapporto del segugio (red team) sul tenant RTL Bank

8 dicembre 2026. Misure in sola lettura sulla produzione di advanced (database `heuresys_advanced`, sessione `default_transaction_read_only=on`), su tutto il tenant RTL (158 dipendenti attivi, 16 cessati, 9 utenti di servizio), non su campioni. Query in `misure/RT_*.sql`. Il comando è quello di `q.sh`, con la query compressa (`misure/qz.sh`, stessa sessione in sola lettura, comando 3-4 volte più corto). Codice letto su `origin/main` 23d6863. Ogni numero viene da una query eseguita; dove manca, c'è scritto «non misurato».

Punto di partenza: la PROPOSTA del thread coerenza (cataloghi fuori settore, occupazioni ESCO, fascia delle posizioni compatibili, caso Conti). Qui non la ripeto. Il mio terreno è ciò che sta sotto: la catena di comando, la storia, la retribuzione, il talento, la successione, il rischio di uscita e i testi. Sono i dati che quel motore in sei passi dovrebbe usare come «chi sei e dove puoi andare». Oggi molti di questi dati sono contraddittori o generati, e un motore che ragiona bene su dati falsi dà consigli falsi con più autorevolezza.

## 1. Classi di errore concettuale, in ordine di gravità

### RT-01 — Tre alberi di comando che non coincidono, e ogni motore ne usa uno diverso (ALTA)
- **Enunciato.** Chi è il capo di una persona dipende dalla pagina che lo chiede.
  - Il perimetro dei dati sensibili segue l'albero delle unità (`lib/scope/org.ts`, ADR-0036).
  - L'approvatore delle ferie e il «Responsabile» di /me seguono il riporto fra posizioni (`modules/time-off/repository.ts:346` `findDirectManagerUserId`, `modules/me/repository.ts:285`).
  - Il perimetro delle attività segue i team (`lib/scope/functional.ts`).
- **Evidenza** (RT_11, RT_12, RT_30).
  - Il capo diretto calcolato con il riporto è diverso da quello calcolato con l'unità per **41 persone su 158** (26%).
  - Coppie capo-persona transitive: **487** con le unità contro **519** con i riporti. **35** coppie esistono solo nei riporti, **3** solo nelle unità, e riguardano **19 capi**.
  - **35 approvatori di ferie su 154** non hanno la persona nel proprio perimetro dati. Esempi: Pellegrini Alessandro e Rinaldi Davide (Filiale Milano Centro) passano da Moretti Alice; Testa Nicola, Martini Silvia e Martelli Silvia da Deluca Umberto (Filiale Milano Sempione).
  - Nei team, 141 membri su 172 stanno fuori dall'unità del loro team, e in 13 team su 25 il capo team non è il capo dell'unità. Questo è voluto (il team è un asse funzionale), ma si aggiunge come terza versione di «il mio gruppo».
- **Traccia nascosta.** Il commento di `org.ts` (righe 15-18) afferma che i due alberi danno «lo stesso identico perimetro, 649 = 649». Era vero il 14/08/2026, oggi è falso, e nessun controllo se n'è accorto.
- **Consiglio sbagliato.** L'agente del Capo HR, o il flusso di approvazione, manda a Moretti Alice una richiesta da approvare per una persona di cui lei non può vedere la storia. Intanto un segnale sullo stesso Pellegrini va al capo della filiale. Due capi ricevono consigli opposti sulla stessa persona, e /me mostra a Pellegrini un responsabile che i cruscotti del talento non conoscono.
- **Causa radice.** Non esiste una funzione unica «capo di X» che dichiari quale albero usa e perché. Ogni modulo ha scritto la propria.

### RT-02 — La storia di carriera è illeggibile e in parte falsa, mentre la piattaforma la tratta come evidenza (ALTA)
- **Evidenza** (RT_13, RT_24, RT_25).
  - **129 persone su 158 (82%)** occupano la posizione attuale dal **2026-08-04**, lo stesso giorno. 136 su 158 l'hanno da meno di 6 mesi.
  - Dei **170 passaggi storici** di posizione, **169** partono da posizioni o arrivano a posizioni **senza fascia**: le 154 posizioni inattive non hanno né fascia né requisiti. Della carriera passata si può dire se è salita solo in **1 caso**.
  - La data dell'evento HIRE della cronologia è diversa dalla data di assunzione per **80 persone su 158**, con uno scarto medio di **1.247 giorni** e massimo di **6.762** (18 anni).
  - 48 persone hanno una prima assegnazione precedente all'assunzione. 13 persone con più di 10 anni di servizio hanno una sola assegnazione.
  - **156 eventi LEVEL_CHANGE** cadono tutti il **2026-04-15**, con il testo «Riallineamento di livello: assegnazione ai livelli tabellari del CCNL Credito 2024». È una bonifica dei dati, presentata nella cronologia come evento di carriera.
  - La cronologia si ferma al 2026-04-15, otto mesi fa. Non ha eventi di cambio posizione, benché ci siano 186 assegnazioni chiuse.
- **Consumatori.**
  - Il modello del rischio di uscita (`modules/insights/service.ts:256`, caratteristica `promotion` = giorni dall'ultimo spostamento, rischio zero sotto i 180 giorni) dà rischio zero su questa voce all'82% della banca.
  - La pagina della cronologia (`modules/user-timeline`) e i blocchi del cruscotto (`modules/dashboard/blocchi.ts`).
  - Il passo 1 («dove sei: anzianità del ruolo») del motore proposto dal thread coerenza.
- **Consiglio sbagliato.**
  - «Nessuno è fermo da anni»: falso, è la data di una migrazione.
  - «Sei nel ruolo da 4 mesi, è presto per crescere», detto a chi è in banca da 18 anni.
  - «Hai avuto un cambio di livello ad aprile», che è una correzione del dato.
- **Causa radice.** La storia non è un registro di eventi veri. È il residuo di generazioni e bonifiche successive, senza un marcatore che distingua un fatto da una correzione.

### RT-03 — La retribuzione è sintetica e scollegata dalle fasce, ed è su questa che si calcolano equità e raccomandazioni (ALTA)
- **Evidenza** (RT_20, RT_21, RT_24, RT_25).
  - Il payload degli eventi SALARY_CHANGE contiene la formula del generatore: `monthly*n_mens*(1+min(years/2,8)*0.02)*(1+rand*0.10)`. L'ho scoperto perché quel campo ha fatto fallire una conversione numerica in RT_25.
  - I **20 QD2** guadagnano tutti esattamente **70.000 €**.
  - **43 persone** hanno lo stipendio sotto il minimo della fascia della posizione e **13** sopra il massimo.
  - 5 QD2 occupano posizioni SP-1 di livello ENTRY (fascia 28-42k) e guadagnano 70k. Un 3A1L (il livello più basso) sta in posizioni PR-1 e IT-2.
  - Inversioni fra livelli: Gentile Martina (QD3, 58.500 €) guadagna meno della mediana dei QD2; Martino Andrea (Dirigente, 88.000 €) meno della mediana dei QD4.
  - Le **116 raccomandazioni retributive** sono tutte **senza motivazione** (narrativa vuota). **9 aumenti APPROVATI** vanno a persone già sopra il massimo, e **26 persone sotto il minimo** non hanno nessuna raccomandazione.
  - La caratteristica `comp` del rischio di uscita (`modules/insights/repository.ts`, `percent_rank` sul punto medio della fascia della posizione) misura il rango della posizione, non quanto la persona è pagata rispetto alla fascia: chi è sotto il minimo non viene segnalato.
  - La tabella delle fasce contiene anche **29 righe che non sono fasce**: sindacati (FABI, FISAC_CGIL…) e CCNL di altri settori (alimentare, metalmeccanico), con `kind` UNION/CCNL.
- **Consiglio sbagliato.** L'analisi di equità e il compa-ratio leggono rumore casuale come disparità. L'agente approva aumenti a chi è fuori fascia verso l'alto e tace su chi è sotto. Gli scenari what-if costano il personale su numeri inventati.
- **Causa radice.** Lo stipendio, il livello CCNL e la fascia della posizione sono tre attributi indipendenti, senza un vincolo che li tenga coerenti.

### RT-04 — Il «talento» è la prestazione con un altro nome, e il potenziale è una costante (ALTA)
- **Evidenza** (RT_21, RT_22).
  - La prestazione del punteggio di talento e il voto dell'ultima valutazione annuale hanno correlazione **0,97**.
  - Il potenziale vale di fatto tre valori, legati alla banda: medie 55 (CORE), 60 (HIGH_PERFORMER), 90 (STAR). La sua correlazione con il potenziale scritto nelle valutazioni è **0,15**.
  - **6 STAR hanno potenziale LOW** nella valutazione: Gatti Cristina, Caputo Roberta, Ricci Giorgio, Gallo Pietro, Palmieri Cristina, Rinaldi Davide.
  - Le STAR sono 40 su 153 (26%). 5 dipendenti attivi non hanno un punteggio di talento.
- **Consumatori.** Talent review e nove riquadri (`modules/talent-review/repository.ts`), successione, agenti.
- **Consiglio sbagliato.** «Gatti Cristina è una STAR, mettila in successione», quando il suo responsabile ha scritto potenziale basso. A un direttore HR un quarto della banca risulta «stella».
- **Causa radice.** Il potenziale non ha una fonte propria: lo si ricava dalla prestazione.

### RT-05 — Prontezza alla successione in due universi: dichiarata in un posto, calcolata per vettori in un altro (ALTA)
- **Evidenza** (RT_22, RT_24).
  - La prontezza dichiarata nei piani e quella calcolata per la stessa posizione sono invertite: i READY_2_YEARS hanno un punteggio medio di **78,8**, i READY_NOW **75,9**. L'orizzonte calcolato è READY_6_MONTHS per tutti i 22 candidati.
  - I 468 punteggi calcolati cadono su 29 posizioni. Solo **6 su 468** corrispondono a candidature reali.
  - Il calcolo (`modules/insights/repository.ts`, intorno alla riga 540) sceglie le posizioni «più vicine» per somiglianza fra vettori, ignorando i piani di successione.
  - 10 candidati su 22 sono CORE. In 7 piani su 11 il miglior candidato ha potenziale 60.
- **Consumatori.** /me mostra la prontezza calcolata (`modules/me/repository.ts:563`). La talent review conta quella dichiarata (`modules/talent-review/repository.ts:515`). Il segnalatore dell'agente usa i livelli dichiarati.
- **Consiglio sbagliato.** A una persona si dice «sei pronta al 76% entro 6 mesi» per posizioni in cui nessuno l'ha candidata. L'HR vede altri nomi e altri tempi per le stesse posizioni. È lo stesso difetto del caso Conti (la somiglianza che sceglie), ma sulla successione, che il thread coerenza ha giudicato «a posto».

### RT-06 — Il rischio di uscita ha tre fonti che non si parlano (MEDIA)
- **Evidenza** (RT_22, RT_23).
  - `sys_flight_risk_scores`: 0 ALTO, 15 MEDIO, 143 BASSO.
  - `sys_model_predictions` TURNOVER: **13 alto**, di cui **12 BASSO** per la prima fonte.
  - GENERIC: 4 high_risk, tutti BASSO e low nelle altre due.
  - Nel modello lineare, `promotion` è morta (RT-02), `comp` misura la cosa sbagliata (RT-03) e `attendance` ha un massimo grezzo di 0,025.
- **Consumatori.** Salute organizzativa, cockpit e /me leggono la prima fonte; `modules/predictions` legge la seconda.
- **Consiglio sbagliato.** Il cruscotto di salute dice «nessun rischio alto», la pagina previsioni ne mostra 13, e l'agente non sa quale delle due credere.

### RT-07 — «Posizione critica» ha tre definizioni (MEDIA)
- **Evidenza** (RT_30).
  - **38** posizioni attive HIGH/CRITICAL sull'anagrafica.
  - **11** nel registro delle critiche.
  - **21** con rilevanza di successione.
  - **11** piani di successione.
- **Consumatori.** Il segnalatore dell'agente «critica senza successore» (`agent-signals`, `nelRegistroCritiche`) vede solo le 11 del registro. La lente del quadro (`modules/quadro/lenti.ts:110`) vede le HIGH fuori registro.
- **Consiglio sbagliato.** L'agente tace su 27 posizioni che la pagina mostra come scoperte.

### RT-08 — Testi generati in serie, letti come evidenza sulla persona (MEDIA)
- **Evidenza** (RT_23, RT_25).
  - Nelle 568 valutazioni ci sono **12** testi distinti di punti di forza, **11** di commenti del responsabile e **11** di aree di miglioramento. «Rigore normativo e attenzione al dettaglio» compare in 83 valutazioni.
  - **2.189 obiettivi** hanno **76 titoli** distinti: lo stesso obiettivo è assegnato fino a 72 persone di ruoli diversi.
  - Fra la quota di obiettivi 2025 completati e il voto sugli obiettivi della valutazione 2025 la correlazione è **-0,09**. Solo 2 persone su 158 hanno completato tutti gli obiettivi 2025.
  - L'indice dell'assistente (`modules/assistant-knowledge/persone.ts`) carica proprio questi testi. Il commento D12 riconosce che sono ripetuti, ma li indicizza comunque come voce della persona.
- **Consiglio sbagliato.** L'assistente presenta come tratto distintivo di una persona una frase identica per 83 persone. Il motore di carriera premia obiettivi «raggiunti» che non spiegano il voto.

### RT-09 — Due obiettivi di carriera per persona (MEDIA)
- **Evidenza** (RT_24, RT_30).
  - 57 persone hanno un piano di carriera, e **55** di loro hanno anche posizioni obiettivo, **tutte diverse** dal bersaglio del piano.
  - Le posizioni obiettivo coprono 152 persone (255 righe), i piani 57.
- **Consiglio sbagliato.** «Obiettivo di carriera» e «Piano di carriera» propongono alla stessa persona due mete diverse, senza dire quale vale.

### RT-10 — Lo stesso nome conta universi diversi (MEDIA)
- **Evidenza** (RT_30). Sui 158 dipendenti attivi:
  - punteggi di talento: 153;
  - adattamento alla posizione: 146;
  - prontezza della talent review: 88;
  - piani di carriera: 57;
  - raccomandazioni retributive: 67;
  - profili vettoriali: 156;
  - previsioni: 156;
  - profili utente: 157, di cui 1 non attivo.
- **Consiglio sbagliato.** Ogni cruscotto calcola percentuali su un denominatore diverso senza dirlo. Un agente che incrocia due fonti perde persone in silenzio (per esempio le 5 senza talento escono dai nove riquadri).

### RT-11 — Struttura: organico, filiali, titoli (MEDIA-BASSA)
- **Evidenza** (RT_10, RT_11, RT_13).
  - L'organico pianificato è diverso dal reale in **16 unità su 23** (151 contro 158).
  - Fra le 12 filiali della tabella, 2 non sono filiali: MI-OPS punta alla Divisione Operations, MI-HQ alla capogruppo. Le unità BRANCH sono 10.
  - Il titolo del contratto è diverso da quello della posizione in **108 casi su 158**.
  - 9 posizioni attive sono vacanti e 3 riportano a una posizione vacante.
  - Nessun ciclo, nessun doppio titolare, nessun titolare cessato: la struttura formale è pulita. Le incoerenze stanno tutte negli attributi.

### RT-12 — Certificazioni e formazione implausibili (BASSA, ma la piattaforma le usa come evidenza)
- **Evidenza** (RT_21, RT_23).
  - In una banca regionale di 158 persone ci sono 56 CFA, 80 CAMS, 40 FRM e 22 «ABA Bank Teller Certificate», un titolo statunitense.
  - 364 certificati su 1.125 sono scaduti, ma solo 3 persone hanno soltanto la versione scaduta di un titolo regolamentare: il resto è storia di rinnovi. Se un cruscotto le conta tutte come scadute (non misurato nel codice), esagera di due ordini di grandezza.
  - Tutte le 3.061 assegnazioni formative sono obbligatorie, e 25 sono in ritardo.
  - 85 definizioni di indicatori su 560 hanno un numero finale («Costo per acquisizione 1…4»), molte più dei soli «5» e «6» già noti.

## 2. Le tracce nascoste (non richieste)
1. **La formula del generatore sta nei dati di produzione** (payload SALARY_CHANGE), con un termine casuale. Ogni analisi retributiva misura quel caso.
2. **Il 2026-08-04 è il giorno in cui l'82% della banca «ha cambiato posizione»**: un artefatto che azzera la caratteristica di mobilità del rischio di uscita e ogni misura di anzianità nel ruolo.
3. **Il commento di `org.ts` che garantisce l'equivalenza dei due alberi è scaduto.** È documentazione nel codice che afferma un fatto non più vero (35 coppie di differenza).
4. **Tutti i payload della cronologia portano `legacy_event_type`**, e il punteggio di talento porta `legacy`: va verificato rispetto ad ADR-0038 (niente righe dal legacy). Non misurato da dove vengano.
5. **La tabella delle fasce contiene sindacati e CCNL di altri settori**: chi la legge senza filtrare `kind = 'BAND'` mette la FABI fra le fasce retributive.
6. **La prontezza «calcolata» è una seconda copia del difetto Conti**, applicata alla successione che si credeva sana.

## 3. Il modello di arrivo (punto di vista del segugio)
Una piattaforma «outstanding» non ragiona sui dati, ma sulla **qualità dichiarata** dei dati.
- **Un fatto ha una provenienza e un tipo.** Per esempio evento vero, correzione, stima, testo generato. Il motore di crescita e gli agenti usano come evidenza solo i fatti veri. Una correzione si mostra come tale («riallineamento d'ufficio»), mai come tappa di carriera.
- **Una sola risposta per ogni domanda canonica, con il suo albero dichiarato:** «chi è il tuo capo», «quanto sei pronto», «quanto rischi di uscire», «quali posizioni sono critiche». Pagina, assistente e agente chiamano la stessa funzione, e una divergenza fra fonti è a sua volta un segnale per l'agente custode.
- **Invarianti semantici controllati come quelli strutturali:**
  - livello CCNL ↔ fascia ↔ anzianità del ruolo;
  - stipendio dentro la fascia, o eccezione motivata;
  - talento ≠ prestazione: il potenziale ha una fonte propria;
  - prontezza dichiarata ≈ prontezza calcolata, oppure lo scarto viene mostrato;
  - una raccomandazione senza motivo non esiste.
- **Ogni consiglio porta il proprio denominatore e la propria confidenza.** «Su 153 persone con punteggio», «basato su 8 evidenze, 3 delle quali testi ripetuti su più di 50 persone»: in quel caso la confidenza scende e viene dichiarata.

## 4. Che cosa serve, in ondate
1. **Ondata 0 — sentinelle, senza cambiare niente di visibile.** Una vista di controllo per ogni classe RT-01…RT-12, con le query di questo rapporto. In particolare:
   - capo-da-riporto ≠ capo-da-unità;
   - stipendio fuori fascia;
   - correlazione talento-prestazione;
   - prontezza dichiarata contro calcolata;
   - testi ripetuti oltre una soglia;
   - date di massa.

   Le sentinelle vanno nel lint del lunedì, e il commento di `org.ts` va sostituito da un test che fallisce quando i perimetri divergono.
2. **Ondata 1 — una funzione per domanda (codice).**
   - `capoDi(persona, scopo)`, con lo scopo che dichiara l'albero: approvazione, dati sensibili, attività.
   - `prontezza(persona, posizione)`: prima i piani di successione, la somiglianza fra vettori solo come segnale secondario.
   - `rischioUscita`: un'unica fonte; `comp` diventa la posizione della persona nella fascia; `promotion` legge il cambio vero.
   - `critica(posizione)`: il registro come fonte, l'anagrafica derivata.
3. **Ondata 2 — bonifica dei dati, da sola, con backup e prova sulla copia.**
   - Ricostruire la storia delle assegnazioni: date vere al posto del 2026-08-04, fascia sulle posizioni storiche.
   - Allineare l'evento HIRE con la data di assunzione.
   - Marcare LEVEL_CHANGE del 2026-04-15 come correzione.
   - Rigenerare gli stipendi dentro la fascia del livello, senza il termine casuale e senza la formula nel payload.
   - Separare sindacati e CCNL dalla tabella delle fasce.
   - Unificare piano di carriera e posizioni obiettivo.
4. **Ondata 3 — evidenza con confidenza.**
   - I testi ripetuti oltre una soglia escono dall'indice dell'assistente come evidenza personale.
   - Il potenziale riceve una fonte propria (calibrazione).
   - Le certificazioni vengono ricondotte alla densità plausibile di una banca retail regionale.

   Solo dopo, il motore in sei passi del thread coerenza ha un «dove sei» di cui ci si può fidare.

Query eseguite: `RT_00_schema`, `RT_01_colonne`, `RT_10_struttura_org`, `RT_11_posizioni_assegnazioni`, `RT_12_due_alberi`, `RT_13_date_storia`, `RT_20_livello_fascia_ruolo`, `RT_21_domini`, `RT_22_talento_successione`, `RT_23_testi_etichette`, `RT_24_segnali_derivati`, `RT_25_storia_obiettivi` (un'istruzione fallita, quella che ha rivelato la formula), `RT_30_censimenti`.
