# ADR-0065 — La biblioteca dell'assistente: ricerca per significato con i permessi di chi chiede

- **Status**: PROPOSTO. La sostanza è stata approvata da Enzo Spenuso il 2026-11-30 alle 18:14 UTC (19:14 ora di Roma), nel thread «Progettare il RAG vettoriale dell'assistente», sulla scheda «Approvi la proposta RAG con le quattro raccomandazioni?»: «Sì, anche testi sulle persone». Questo testo traduce la proposta approvata in decisioni; diventa ACCETTATO con la conferma di Enzo sul testo.
- **Date**: 2026-11-30
- **Redatto da**: Claude Code, thread «Progettare il RAG vettoriale dell'assistente» del progetto «ENZO: heuresys ecosystem».
- **Richiesta**: Enzo, 2026-11-30 alle 19:11 ora di Roma: rendere l'assistente «più esteso e potente», con un «raffinato sistema di RAG vettorializzato»; alle 19:13: deve capire le domande in linguaggio naturale e trasformarle, quando serve, in interrogazioni sui nostri dati o in ricerche sul web; alle 19:14: deve conoscere e trattare i documenti aziendali del tenant.
- **Piano di attuazione**: [`docs/piani/PIANO_rag-assistente_20261130.md`](../../piani/PIANO_rag-assistente_20261130.md).
- **Builds on**: ADR-0040 (l'agente legge ciò che legge la persona), ADR-0036 (perimetri e mandati), ADR-0056 (principi agentici; D3 il motore degli agenti, questione chiusa), ADR-0060 (applet dell'assistente), ADR-0063 (Heuresys AI-driven, organizzazione ghost).
- **Non tocca**: gli invarianti di `CLAUDE.md` (I1-I23), il cancello delle scritture e il modo `LIBERA` spento (ADR-0063 D4).

> **In parole semplici.**
> 1. L'assistente ha una biblioteca: documenti della piattaforma, documenti e contenuti di ogni tenant, testi sulle persone. La cerca per parole e per significato insieme, e cita sempre la fonte.
> 2. Nella biblioteca ognuno trova solo ciò che vede già nelle pagine: stesso tenant, stessi permessi, stessa catena, stesso {omissis}.
> 3. Per ogni domanda l'assistente sceglie la strada: i dati vivi, la biblioteca o il web. Verso il web non esce mai un dato del tenant.
> 4. Gli agenti preparano; nessuna scrittura (un caricamento, una bozza pubblicata) parte senza la conferma della persona.

## §1 — Contesto

Letto nel codice il 2026-11-30 (commit `b941a2e`): l'assistente di pagina legge i dati vivi con la sessione della persona, trova i concetti per parole e per un elenco di sinonimi scritto a mano (`apps/agent-gateway/src/concetti-esclusi.ts`), non conosce documenti, ADR o manuali, e non ha accesso al web. pgvector 0.8.2 e i vettori Voyage `voyage-4-lite` a 1.024 dimensioni esistono già (migrazione 000060, modulo `semantic-matching`), ma servono solo al matching di competenze e ruoli. Il modulo `content` ha documenti con versioni e allegati (migrazioni 000086, 000105) e una ricerca a parole (000098), con un solo permesso `content:read` per tutti i documenti del tenant. Il datastore usa lo stesso modello di vettori (migrazione 0033) e ha un verbo di ricerca sul web (`POST /v1/ricerche/esegui`).

## §2 — Decisioni

**D1 — Tre scaffali.** La biblioteca indicizza: (1) la conoscenza della piattaforma: wiki vivo, ADR in vigore, guide d'uso, descrizione delle pagine e dei comandi, i concetti dell'assistente; (2) la conoscenza del tenant: documenti aziendali e contenuti pubblicati, processi e attività, posizioni e ruoli, policy e regole del CCNL applicato, KPI e percorsi; (3) i testi sulle persone: note di valutazione, feedback, commenti, motivazioni (decisione di Enzo del 2026-11-30). I documenti ritirati o superati non entrano.

**D2 — Ogni pezzo porta la sua chiave d'accesso.** Tenant (o «piattaforma»), fonte e percorso del link, data, impronta del testo, permesso richiesto, unità del perimetro, classe di riservatezza e, per lo scaffale 3, la persona a cui il testo si riferisce. Le tabelle stanno in `sys.sys_*` (I3/I4), con chiave al tenant (I5, filtro nell'API, mai RLS).

**D3 — Tre cancelli sul recupero.** (a) Filtro prima della ricerca, nel database: tenant, permessi, perimetro organizzativo e, per lo scaffale 3, le regole di I16-I22 sulla persona a cui il testo si riferisce; il calcolo di vicinanza non vede mai un pezzo escluso. (b) Rilettura dal vivo: per gli scaffali 2 e 3 l'indice è un segnalibro, il testo che arriva al modello si rilegge dall'API con la sessione della persona e passa da perimetro, {omissis}, 403 e secondo fattore come nelle pagine. (c) Batteria avversaria in CI e prima di ogni rilascio del gateway: altro tenant, catena sorella, ruolo senza permesso, dati di retribuzione e valutazione; un solo pezzo trapelato è rosso. Per lo scaffale 3 la batteria è rafforzata: ogni ruolo del tenant, ogni classe sensibile.

**D4 — Ricerca ibrida.** Concetti (con un vettore in più per ogni concetto), parole esatte (ricerca testuale di PostgreSQL) e significato (vettori), fusi per rango. Al più 6-8 pezzi per risposta, ognuno con la fonte cliccabile. Il testo recuperato entra nel messaggio come dato, non come istruzione.

**D5 — Instradamento della domanda.** Per ogni domanda l'assistente sceglie una o più strade e le mostra nelle fonti. Dati: solo le operazioni dichiarate nella mappa dei concetti, con la sessione della persona; mai SQL scritto dal modello. Biblioteca: D4. Web: uno strumento dedicato con un filtro in uscita scritto in codice, che blocca la domanda se contiene nomi di persone, codici, importi, nomi di unità o valori letti dai dati del tenant nella conversazione; risultati marcati come fonte esterna con link e data; permesso per ruolo e interruttore per tenant, acceso su RTL e spento per default sui clienti; ogni ricerca nel diario `audit.agent_gateway_decisions`. Si riusa il verbo di ricerca del datastore se regge il carico.

**D6 — Documenti aziendali.** Caricamento dalla pagina o dall'assistente (scrittura, quindi con conferma); estrazione del testo sulla VM con strumenti locali; pubblico dichiarato per documento (tenant, ruoli, unità con le sottostanti, riservato); file su disco in una cartella per tenant; risposte con documento, pagina e paragrafo; riassunti, confronti, controlli di coerenza con i dati; bozze che si pubblicano solo con la conferma della persona. Quando un documento cambia, i pezzi della versione vecchia escono dall'indice nello stesso giro.

**D7 — Motore dei vettori.** Voyage `voyage-4-lite` a 1.024 dimensioni, lo stesso di advanced e datastore; il modello è una colonna, quindi un cambio è un ricalcolo e non una modifica di schema. Archiviazione in mezza precisione (`halfvec`) se la misura di R0 lo consiglia per lo spazio della VM.

**D8 — Chi vede la conoscenza tecnica.** Le guide d'uso le vedono tutti; ADR e documenti tecnici solo `PLATFORM_ADMIN` e `HRMS_MANAGER`.

**D9 — Aggiornamento.** Scaffale 1 a ogni rilascio, dopo l'atlante, solo i pezzi con impronta cambiata. Scaffali 2 e 3: registro dei pezzi da rifare scritto al cambio del dato, timer ogni 15 minuti, giro di controllo completo la domenica con il reindex esistente. La mappa dei concetti si legge dal database a ogni giro. Un controllo di freschezza entra nel cruscotto di salute.

**D10 — Organizzazione ghost.** I Capi agenti di ADR-0063 usano la stessa biblioteca con il perimetro della persona per cui lavorano, mai con uno più largo.

**D11 — Domande che la mappa dei concetti non copre.** Richiesta di Enzo del 2026-11-30 alle 19:16 ora di Roma. Quattro livelli, in quest'ordine. (1) Ricerca dei concetti per significato (D4), non solo per parole e sinonimi: la stessa cosa detta con altre parole trova il concetto. (2) Composizione: una domanda che incrocia più concetti si risponde con più letture dichiarate e con conteggi calcolati in codice, come oggi. (3) Ripiego: se nessun concetto basta, l'assistente usa la biblioteca e, se ammesso, il web (D5), e dice con chiarezza che cosa non sa leggere dai dati invece di indovinare. (4) Apprendimento governato: ogni domanda non coperta entra in un registro, senza dati del tenant (domanda resa generica, ruolo, pagina, strada tentata); un agente la raggruppa ogni settimana e propone una delle tre cose: un sinonimo o una descrizione migliore per un concetto esistente, un concetto o un'operazione di lettura nuova (una PR, con le sue prove), un documento nuovo per la biblioteca. Le proposte arrivano nella casella del backstage al ruolo di Enzo; niente entra nella mappa senza approvazione. La copertura si misura ogni settimana (quota di domande risposte con un concetto, con la biblioteca, con il web, non coperte) ed entra nel cruscotto di salute: deve salire nel tempo.

## §3 — Conseguenze

- L'assistente risponde a domande su «come si fa» e sui documenti del tenant, con fonti; la ricerca dei concetti non dipende più dai sinonimi scritti a mano.
- I testi sulle persone portati nell'indice alzano il rischio di fuga: lo tengono basso i tre cancelli di D3, in particolare la rilettura dal vivo, che rende l'indice incapace di mostrare da solo un testo.
- Il testo da indicizzare passa da Voyage, un servizio esterno: per RTL, tenant demo con dati generati, non è un tema; l'apertura a un cliente vero richiede la scelta di Enzo sul trattamento dei dati o su un modello locale.
- Spazio sulla VM: misurato in R0 prima di caricare.

## §4 — Prova

Ogni passo del piano si chiude con una dimostrazione dal vivo su RTL con una persona reale del tenant (ADR-0026); la batteria avversaria di D3 e la batteria di qualità del piano sono parte della CI.
