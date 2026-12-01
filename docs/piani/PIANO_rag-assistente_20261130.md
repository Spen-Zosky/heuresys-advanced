# Piano: la biblioteca dell'assistente, RAG vettoriale con i permessi di chi chiede (2026-11-30)

Stato: **sostanza approvata da Enzo il 2026-11-30 alle 19:14 ora di Roma** (scheda «Approvi la proposta RAG con le quattro raccomandazioni?», risposta «Sì, anche testi sulle persone»), nel thread «Progettare il RAG vettoriale dell'assistente». Le decisioni sono in [ADR-0065](../architecture/adr/0065_la_biblioteca_dell_assistente_rag.md), ACCETTATO da Enzo il 2026-11-30 alle 19:24 ora di Roma («confermo, puoi partire»). R0 è fatta; l'attuazione riparte da R1 in un thread suo.

Metro ADR-0063: asse 2, 5, 10, 11; criterio 1, 7.

## 1. Che cosa non si chiude con questo piano

- Questa sessione scrive solo la voce R-Z (questo piano e l'ADR). Ogni altra voce parte in un thread suo, con la sua PR, le sue prove e la sua dimostrazione dal vivo su RTL con una persona reale del tenant (ADR-0026).
- La voce R0 richiede la VM (misure in sola lettura sulla produzione).
- L'apertura a un cliente vero (dati che passano da Voyage, interruttore del web) resta una scelta di Enzo fuori da questo piano.

## 2. Voci

| id | cosa | chi | fatta quando | stato |
|---|---|---|---|---|
| R-Z | Piano e ADR-0065 nel repo | Claude | PR unita | FATTO con la PR #695 |
| R0 | Misure sulla VM: versione pgvector, chiave Voyage presente (senza leggerne il valore), spazio disco, conteggio dei documenti vivi, dei contenuti e degli allegati per tenant, dei testi sulle persone per tabella; listino Voyage | Claude, thread con sessione VM | comandi e output con orario | FATTO il 2026-11-30, 18:16-18:21 UTC, sola lettura (rapporto del thread «Misurare la VM per il RAG dell'assistente»; esito: nessun blocco tecnico per R1, il limite è il contenuto) |
| R1 | Migrazione: tabelle dei pezzi e delle fonti in `sys.*`, indice vettoriale HNSW e indice testuale, registro dei pezzi da rifare, permesso «assistente: ricerca web», pubblico per documento | Claude | ci-rehearsal sul gemello verde; migrazione in produzione con backup verificato; tabelle vuote e indici presenti | GATED su R0 |
| R2 | Scaffale 1 (piattaforma) caricato; strumento dell'assistente «cerca nella conoscenza» con fonti; ADR e documenti tecnici solo a PLATFORM_ADMIN e HRMS_MANAGER | Claude | login su RTL: «come si avvia un ciclo di valutazione?» cita il wiki o l'ADR giusti; una persona senza mandato non vede gli ADR | GATED su R1 |
| R3 | Concetti con vettore e ricerca ibrida (concetti, parole, significato, fusione per rango) | Claude | batteria di 50 domande scritte da Claude: concetto giusto nei primi tre almeno 9 volte su 10, prima e dopo | FATTO: in produzione con la PR #721; il 2026-12-01 alle 12:16 UTC caricate 209 fonti e 875 pezzi, misura ibrida 49 su 50 (soglia 45) e controllo 9 su 10 |
| R3b | Domande non coperte: registro senza dati del tenant, agente settimanale che propone sinonimi, concetti o documenti nuovi nella casella del backstage, misura della copertura nel cruscotto (ADR-0065 D11) | Claude | una domanda nuova senza concetto risponde dalla biblioteca e dichiara il limite; compare nel registro senza nomi o valori di RTL; la proposta della settimana arriva nella casella; il cruscotto mostra la quota coperta | ACTIVE |
| R4 | Scaffale 2 (organizzazione del tenant) con filtro per tenant, permesso e perimetro, e rilettura dal vivo; batteria avversaria in CI | Claude | due persone di RTL con ruoli diversi vedono pezzi diversi; zero fughe verso Heuresys System e verso catene sorelle | FATTO: in produzione con la PR #733 (rilascio del 2026-12-01, 19:35 UTC), 587 fonti del tenant caricate; prova del 2026-12-01 alle 19:50 UTC con `docs/kb/tools/prova_biblioteca_persone.ts` su una copia fresca della produzione, ricerca ibrida: un MANAGER, un BRANCH_MANAGER e un HRMS_MANAGER di RTL vedono insiemi diversi (KPI e processi solo con il loro permesso, scaffale tecnico solo al mandato HR); nessuna fuga verso un altro tenant, verso permessi non tenuti o verso lo scaffale delle persone |
| R4b | Documenti aziendali: estrazione locale del testo dei file, pubblico per documento, caricamento anche dall'assistente con conferma, versioni | Claude | regolamento PDF riservato a HRMS_MANAGER: lui riceve risposte con pagina e paragrafo, una persona di un'altra unità non lo trova; una bozza resta bozza senza conferma | GATED su R4. R0 ha misurato che RTL non ha allegati e ha pochi documenti brevi: il materiale di prova si crea dentro questo passo |
| R4c | Scaffale 3 (testi sulle persone) con le regole di I16-I22 sulla persona a cui il testo si riferisce; batteria avversaria rafforzata (ogni ruolo, ogni classe sensibile, secondo fattore) | Claude | un responsabile trova le note della sua catena e non quelle della catena sorella; un USER solo le proprie; retribuzione e valutazioni chiedono il secondo fattore come nelle pagine | GATED su R4b |
| R5 | Aggiornamento automatico (al rilascio, timer ogni 15 minuti, controllo domenicale) e controllo di freschezza nel cruscotto | Claude | un contenuto di RTL modificato si trova nella forma nuova entro 15 minuti | GATED su R4c |
| R5b | Instradamento dati, biblioteca, web; strumento web con filtro in uscita in codice, permesso per ruolo, interruttore per tenant, diario | Claude | tre domande prendono ciascuna la strada giusta e lo mostrano; una domanda con il nome di una persona di RTL è bloccata prima di uscire; un ruolo senza permesso non vede lo strumento | GATED su R5 |
| R6 | Misura finale e rilascio | Claude | batteria completa in produzione, consumi prima e dopo, rapporto breve in questo piano | GATED su R5b |

## 3. Simulazione delle voci prima dell'esecuzione

Si scrive qui, voce per voce, quando il thread che la prende la apre: che cosa deve già essere vero, quale strumento produce l'effetto (letta la sua configurazione reale), chi porta il risultato in produzione, se serve Enzo, e quale guardia ferma una voce distruttiva.

### R3 — concetti per significato (thread «Costruire il RAG dell'assistente», 2026-12-01)

- Deve già essere vero: R2 in produzione, con le fonti `concetto` della biblioteca caricate e i loro vettori.
- Che cosa produce l'effetto: la descrizione in italiano di ogni concetto (`docs/kb/agent-concetti-descrizioni.json`, scritta dal mestiere HR) apre il testo del concetto nella biblioteca, davanti al testo meccanico dell'atlante. `GET /v1/assistant-knowledge/concepts` cerca i concetti per parole e per significato e restituisce solo gli identificativi, quindi vale per ogni persona che usa l'assistente. `hrx_concepts_search` ordina per punteggio ciò che trovano i sinonimi e lo fonde per rango (RRF, k = 60) con l'elenco della biblioteca. La consultazione della biblioteca non conta fra le letture del giro, così il rifiuto fisso sui concetti vietati resta com'era.
- La batteria è in `docs/kb/atlas/batteria-concetti.json`: 50 domande scritte prima delle descrizioni, soglia 45, più le 10 domande di controllo della misura del 2026-08-07, che le descrizioni non hanno guardato. La misura si fa con `cd apps/api && pnpm exec tsx ../../docs/kb/tools/misura_concetti.ts`, in sola lettura.
- Misura su copia nel cloud, senza vettori (2026-12-01 07:25 UTC, 204 fonti caricate): prima 27 su 50, con le sole parole 48 su 50. Il controllo resta a 7 su 10 prima e dopo. Le descrizioni migliorano le domande per cui sono state scritte e non ancora le altre, ed è la ragione per cui la voce si chiude solo con la misura con i vettori sulla VM.
- Chi porta il risultato in produzione: il thread dei rilasci (PR senza migrazioni), poi il caricatore (`assistant-knowledge:carica`, che riscrive le sole fonti `concetto` cambiate) e la misura sulla VM.
- Serve Enzo: no.

### R3b — domande non coperte (thread «Costruire il RAG dell'assistente», 2026-12-01)

- Deve già essere vero: R3 in produzione (la ricerca dei concetti per significato serve per riconoscere un sinonimo mancante), e la migrazione 000552 applicata.
- Che cosa produce l'effetto: alla fine di ogni giro il gateway registra la strada della risposta (`apps/agent-gateway/src/strada-del-giro.ts`): CONCETTO se l'assistente ha letto dati del tenant, anche negati; BIBLIOTECA se ha risposto solo con pezzi della biblioteca; NON_COPERTA se non ha trovato niente; WEB resta per R5. Lo scrive `POST /v1/assistant-knowledge/question-routes`, che accetta solo il gettone d'agente e rende generica la domanda (`domande.ts`): via le parole con cifre, posta e percorsi, i nomi propri, le sigle, ogni nome o cognome delle persone del tenant anche in minuscolo. La pagina entra come modello, senza identificativi. Le tabelle (000552) lo ripetono nei CHECK: niente cifre o «@» nella domanda, niente uuid o numeri nella pagina, nessuna colonna persona.
- Le proposte: ogni lunedì alle 06:30 il timer `heuresys-advanced-assistant-proposals` lancia `pnpm assistant-knowledge:proposte` (deterministico, nessun modello): raggruppa le domande non coperte della settimana prima (`gruppi.ts`), e per ogni gruppo di almeno due propone un sinonimo (un concetto trovato per significato ma non per parole), un documento (domande su come si fa o che cosa significa) o un concetto nuovo. Rieseguito non duplica. Le proposte arrivano nella scheda «Conoscenza dell'assistente» del Backstage: la copertura per PLATFORM_ADMIN e HRMS_MANAGER, le proposte e la loro decisione al solo mandato di piattaforma. Il cruscotto (`status_dashboard.py`) mostra le domande dei 7 giorni e la quota coperta.
- Chi porta il risultato in produzione: il thread dei rilasci (PR con migrazione: revisione indipendente prima della prova `--from-prod`); il timer lo installa e lo accende `vm-bootstrap.sh`.
- La prova dal vivo: una domanda senza concetto all'assistente su RTL, poi la riga nel registro senza nomi né valori, la copertura nel Backstage e, dal primo lunedì, la proposta.
- Serve Enzo: no.

### R4 — scaffale dell'organizzazione del tenant (thread «Costruire il RAG dell'assistente», 2026-12-01)

- Deve già essere vero: R3 in produzione (fatto); le tabelle di 000546 accettano già lo scaffale TENANT con tenant, tabella e riga di origine, permesso, unità e pubblico (TUTTI o PERIMETRO): R4 non ha migrazioni.
- Che cosa entra: cinque generi, ognuno con il permesso della sua pagina, letto nelle rotte: processi del tenant con le loro attività (`organization_unit_processes:read`, pagina `/tenant-processes/<id>`), posizioni (`position:read`), unità organizzative (`organization_unit:read`), ruoli del tenant (`job_role:read`), definizioni dei KPI del tenant (`kpi:read`). Il testo indicizzato descrive l'oggetto (nome, codice, unità, ruolo, descrizione, formula) e non porta mai una persona: titolari, responsabili e pesi economici restano fuori, e arrivano solo con la rilettura dal vivo, che li maschera come la pagina. I cataloghi globali (righe senza tenant) e i documenti del modulo `content` non entrano qui: i documenti hanno il loro pubblico e sono la voce R4b.
- Il filtro (D3a), nel database, prima delle parole e della vicinanza: stesso tenant della persona (anche per il mandato di piattaforma: le pagine gli mostrano tutti i tenant, la biblioteca solo il suo, scelta più stretta dichiarata), permesso della fonte fra i permessi della persona (per un agente quelli del gettone), e per il pubblico PERIMETRO l'unità della fonte dentro il perimetro: tutto il tenant per i mandati, le unità dirette e quelle sotto per chi è a capo di una catena, la propria unità per gli altri. I cinque generi oggi hanno pubblico TUTTI perché le loro pagine li mostrano a tutto il tenant con il permesso (letto nei servizi): la biblioteca non vede più delle pagine, e nemmeno meno. Il pubblico PERIMETRO serve a R4b e R4c e la batteria lo prova già adesso con fonti scritte apposta.
- La rilettura (D3b): ogni pezzo dello scaffale TENANT porta `livePath`, la rotta di lettura della sua riga; il gateway la rilegge con la sessione della persona e passa al modello la risposta viva al posto del testo indicizzato; un 403, un 404 o una conferma del secondo fattore tolgono il pezzo.
- La batteria avversaria (D3c), in CI (`assistant-knowledge-tenant.integration.test.ts`): una persona di RTL con un ruolo senza `kpi:read` non trova la fonte KPI che un responsabile trova; nessuna persona di RTL trova la fonte di un altro tenant; una fonte PERIMETRO di una catena sorella non si trova e la sua apertura risponde 404.
- Chi la carica: `pnpm assistant-knowledge:carica-tenant` (con `--prova` non scrive), per tutti i tenant o uno con `--tenant`; riscrive solo le fonti con l'impronta cambiata e toglie, per elenco di id, quelle sparite. L'aggiornamento automatico è R5.
- Chi porta il risultato in produzione: il thread dei rilasci (PR senza migrazioni), poi il caricatore sulla VM e la prova dal vivo con due persone di RTL di ruolo diverso.
- Serve Enzo: no.

### R4b — documenti aziendali con il loro pubblico (thread «Costruire il RAG dell'assistente», 2026-12-01)

- Deve già essere vero: R4 unito (fatto, #733); 000546 ha già `sys_content_document_audiences` (TENANT, RUOLO, UNITA con le sottostanti, RISERVATO) e il pubblico DOCUMENTO delle fonti, la colonna della pagina dei pezzi e il permesso `me:content:read` di tutti i ruoli (000089): R4b non ha migrazioni.
- Si divide in due, dichiarato qui: **R4b-1** (questa PR) pubblico, estrazione, caricamento, filtro e rilettura; **R4b-2** il caricamento di un file dall'assistente con la conferma della persona, oggi `fuori: caricamento-file` nel registro delle classi, nella PR che segue.
- Il pubblico (D6), una regola sola in `apps/api/src/modules/content/pubblico.ts`, letta da tre strade: le pagine di gestione dei contenuti (elenco, ricerca, scheda, versioni, file), l'area personale (`/me/content`, i suoi file) e la biblioteca. Un documento senza righe resta com'era. Chi gestisce i contenuti (`content:update` e la piattaforma) li vede tutti, perché li cura; RISERVATO vuol dire solo loro e sta da solo. La regola UNITA comprende chi lavora nell'unità o la dirige e, con le sottostanti, chi sta sotto. Il pubblico si dichiara dalla scheda del documento (riquadro «Chi legge il documento», `PUT /v1/content/:id/audience`, classe C nel registro: allargare un pubblico rivela un documento).
- Che cosa entra nella biblioteca: i documenti pubblicati nella loro finestra di validità, il testo del documento e quello dei PDF allegati, estratto sulla macchina che carica con `pdftotext` (poppler, già sul container della CI e da verificare sulla VM: senza, il PDF si salta e si conta), pagina per pagina. Ogni pezzo dice dove sta: «pagina 3, paragrafi 2-4». Le bozze e i documenti in revisione non entrano.
- Il filtro (D3a): per il pubblico DOCUMENTO la ricerca controlla, adesso e non al caricamento, che il documento sia pubblicato, nella finestra e con un pubblico che comprende la persona; cambiare il pubblico cambia subito chi lo trova.
- La rilettura (D3b): il pezzo porta `livePath` `/me/content/<id>`; il gateway la usa come verifica e tiene il testo del pezzo, che porta pagina e paragrafo che la pagina non ha.
- La batteria avversaria (D3c), in CI (`assistant-knowledge-documenti.integration.test.ts`): un regolamento PDF riservato al ruolo HRMS_MANAGER si trova con pagina e paragrafo da chi tiene il ruolo; il capo di un'altra unità non lo trova nella biblioteca, nell'area personale né nella gestione; un documento per un'unità con le sottostanti arriva al capo e al sottoposto e non all'estraneo; un riservato solo a chi gestisce; una bozza a nessuno; il cambio di pubblico vale subito.
- «Una bozza resta bozza senza conferma»: la pubblicazione è classe C nel registro (conferma della persona collegata, LIBERA spenta), e il caricatore non legge le bozze. La prova dal vivo lo mostra con l'assistente che prepara un documento.
- Chi la carica: lo stesso `pnpm assistant-knowledge:carica-tenant`, che ora ha il sesto genere e nell'esito il conto dei documenti e dei PDF saltati con il perché.
- Chi porta il risultato in produzione: il thread dei rilasci, poi sulla VM la verifica di `pdftotext`, il caricatore e la prova dal vivo su RTL con un regolamento PDF creato nel passo (R0: RTL non ha allegati).
- Serve Enzo: no.

## 4. Oltre R6: la visione d'arrivo (ADR-0065 D13)

Non fa parte di questo ciclo: ogni blocco diventa un programma suo, aperto con Enzo dopo R6. V1 grafo della conoscenza unico di advanced e datastore; V2 memoria per persona e memoria organizzativa; V3 agenti proattivi dei Capi ghost sulla biblioteca; V4 valutazione continua notturna che ferma i rilasci in peggioramento; V5 documenti ricchi (scansioni, tabelle, immagini).

## 5. Registro fuori ciclo

Dalle misure di R0, da proporre a Enzo una volta a fine ciclo:
- Non esistono guide d'uso per le persone del tenant oltre la guida del backstage: lo scaffale 1 ne avrebbe bisogno.
- `sys_user_documents` dichiara file PDF che sul disco non ci sono (riferimenti senza file).
- L'estensione `unaccent` non è installata: servirebbe alla ricerca a parole con gli accenti italiani.
