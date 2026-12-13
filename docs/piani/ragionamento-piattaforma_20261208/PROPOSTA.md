---
dominio: prodotto-visione
natura: piano
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Allegato tecnico della sintesi per Enzo. Cause di processo e sedici cause di ragionamento misurate su RTL, con la copertura di tutte le 79 classi dei rapporti; il metodo (otto mosse, sei famiglie, 23 domande canoniche, cinque contesti, giudizio all'agente); il riesame della PR 784 e di Occupazioni compatibili; il collaudo cieco; i giri da 0 a 7; le decisioni.
---

# Ripensare il ragionamento della piattaforma: allegato tecnico

8 dicembre 2026. Questo è l'allegato della sintesi per Enzo (`SINTESI.md`). Si fonda sul censimento (`CENSIMENTO.md` e `censimento.tsv`: 1.210 punti estratti dal codice, 446 che ragionano, 241 nel nucleo senza i filtri), su sei rapporti specialistici in `rapporti/` (HR di banca, dati, architettura AI, prodotto, segugio delle incoerenze, qualità del database), sulle query in sola lettura in `misure/` e sulla revisione indipendente fatta da Fable sulla prima stesura, i cui rilievi sono applicati qui. Una sigla come HR-07 indica la classe 7 del rapporto HR. Nessun codice è cambiato.

## 1. Che cosa abbiamo guardato, e che cosa no

L'universo è stato estratto dal codice e non scelto per argomenti: 807 rotte reali dell'API, 99 viste e 86 funzioni SQL, 14 timer, 64 strumenti, prompt e applet degli agenti e dell'assistente, 27 calcoli nelle pagine, 113 verbi del datastore. Sei specialisti hanno misurato la produzione su tutte le 158 persone attive di RTL e sui 16 cessati, e il rapporto HR ha costruito il dossier soggettivo di 14 persone di ogni livello. Metodo di lavoro: un coordinatore, undici specialisti in parallelo (cinque sulle misure, cinque sul codice, uno sulla qualità del database) e un revisore indipendente su un modello diverso, perché ogni sguardo singolo aveva già prodotto risultati parziali.

Limiti dichiarati. La colonna del censimento sul perimetro del tenant è stata compilata in modo non uniforme e non si usa: la pertinenza al tenant è misurata dalla PR #784. La causa degli zeri sulle competenze richieste e non possedute non è verificata (UX-04): potrebbe essere un errore di collegamento fra le due liste. La profondità dei dati di quattro domini non è misurata (n.m. nella tabella del censimento). Sul datastore non è stata eseguita nessuna misura: le sue cifre vengono dal thread dei processi e dal thread coerenza.

Riconciliazioni fra rapporti. La prontezza ha quattro fonti per i rapporti AI e DB e cinque per il rapporto UX: qui si scrive quattro. Una posizione è «critica» in 11, 21 o 38 casi secondo la fonte (registro delle critiche, rilevanza di successione, anagrafica con HIGH o CRITICAL, RT-07); le 11 CRITICAL coincidono in quattro tabelle (DB-08), il disaccordo è sulle 27 HIGH. Gli incarichi che iniziano prima dell'assunzione sono 48 nella storia (HR-07, DQ-05) e 10 fra quelli attivi (DB-03). Le cifre 468 e 312 compaiono due volte con significati diversi: righe di prontezza di cui 312 non sono una crescita (AI-01, HR-02), e previsioni importate di cui 312 scadute (AI-07).

## 2. Perché è successo, e la regola che lo impedisce

Le cause di processo sono quattro, e spiegano perché i difetti della sezione 3 si ripetono ovunque.

P1. Ogni modulo è nato attorno alla tabella che aveva e non attorno a una domanda: le pagine mostrano le competenze possedute e non quelle che servono (UX-04), i punteggi prendono il nome della cosa che vorrebbero misurare (DB-02).

P2. Nessun concetto ha un proprietario: prontezza, rischio, criticità, capo hanno più fonti e nessun arbitro (UX-05, DB-01).

P3. I dati di RTL sono stati generati una tabella alla volta, senza un modello della banca che li tenga insieme: la formula del generatore delle retribuzioni è rimasta nei dati (RT-03), e ogni incrocio nuovo trova un'incoerenza nuova.

P4. Un lavoro si chiudeva quando la pagina mostrava dati e i controlli tecnici erano verdi. Le guardie sorvegliano la forma: 77 viste di controllo su 97 restituiscono zero mentre 620 obiettivi sono scaduti e aperti (DQ-10), e la generazione del datastore è validata nella forma e non nel merito (AI-15).

Regola nuova di «fatto», da scrivere nelle regole del repo al giro 1: un punto che ragiona si chiude solo quando dichiara la domanda canonica a cui risponde e per chi, ha i suoi casi di prova che possono fallire, e ha superato il confronto cieco su quella domanda.

## 3. Le sedici cause di ragionamento

Quattro piani: i fatti, il contesto, il sistema, il metodo. La tabella in fondo alla sezione assegna ognuna delle 79 classi dei rapporti a una causa.

### Fatti

F1. Il dato non è vero, non è integro e non dice da dove viene. L'82% delle persone risulta nella posizione attuale dal 4 agosto 2026, data di un riassetto (RT-02); 169 passaggi storici su 170 riguardano posizioni senza fascia (DB-03); livello contrattuale e fascia sono scollegati per 32 persone e 56 retribuzioni su 156 sono fuori fascia (HR-08, DB-04); 568 valutazioni usano 12 testi di punti di forza e 2.189 obiettivi 76 titoli (RT-08, DQ-09); i 20 quadri di secondo livello guadagnano tutti 70.000 euro (RT-03); marcatori del sistema vecchio in 92 tabelle e 164.590 righe, e tutte le 248 misure KPI importate (DQ-01). Nessun dato dice se è un evento vero, una correzione, una stima, un testo generato o un'importazione.

F2. Più verità per lo stesso concetto. Prontezza (quattro fonti, che dove coesistono si contraddicono 5 volte su 6: UX-05, AI-02), rischio di uscita (tre fonti, RT-06), posizione critica (11, 21 o 38, RT-07). Il capo cambia per 41 persone su 158 secondo che si guardi il riporto o l'unità, e i team aggiungono un terzo gruppo; 35 approvatori di ferie su 154 non possono vedere i dati della persona che approvano (RT-01). Nine box in tre implementazioni (DB-01); due obiettivi di carriera per persona (RT-09); scale e unità diverse per lo stesso concetto (DQ-02); contratto e rapporto di lavoro che si contraddicono (DQ-04).

F3. Il tempo è sbagliato. La tendenza della Panoramica confronta le date di caricamento e segna sempre 0% (UX-02); 620 obiettivi scaduti risultano in corso, 569 autovalutazioni su 570 mai iniziate (DQ-03); talento, rischio e piani di carriera sono una fotografia sola e il clima è fermo al gennaio 2025 (DQ-11); punteggi di giugno accanto a calcoli di ieri senza età (AI-12).

F4. I metri sono rumore. Le posizioni chiedono in media 17,8 competenze e 146 persone su 158 hanno meno della metà dei requisiti del proprio ruolo (DB-05); il potenziale è una costante a tre valori ricavata dalla prestazione, con correlazione 0,97 fra talento e voto (RT-04); il profilo «personale» è una media di 2-8 competenze, per il 64% autovalutate e per il 77% «esperto», e 156 profili hanno 13 vettori distinti (AI-03, HR-01); il divario misura la scarsità di dati, non di competenze (AI-04). Un motore nuovo costruito su questi metri direbbe a quasi tutti che sono inadeguati al proprio lavoro.

F5. Mancano dati e domini interi. Aspirazioni vuote in 570 valutazioni su 570 (DB-07); 201 colonne in 98 tabelle compilate sotto il 20% (DQ-08); nessuna abilitazione regolamentare come tipo con scadenza, OAM assente, personale più rilevante e professionalità e onorabilità inesistenti (DQ-13); i 16 usciti senza valutazione d'uscita, obiettivi né eventi (HR-14); sicurezza sul lavoro e squadre di emergenza esistono solo come certificazioni e regole dei seed della storia (DQ, sezione 2). Sulle abilitazioni: 364 certificati su 1.125 sono scaduti, ma è quasi tutta storia di rinnovi, e solo 3 persone hanno un titolo regolamentare scaduto e non rinnovato (RT-12): il difetto è che le abilitazioni non hanno un tipo né una scadenza gestita. Nei processi (thread processi del tenant, misure m01 e m05): 131 attività senza ingresso, uscita, esecutore né ore, 15 processi su 21 senza descrizione, 28 unità su 44 in nessun processo; il catalogo che le corregge è nel datastore (PR #54 del datastore).

### Contesto

K1. Nessun soggetto. Dei 78 punti del nucleo che parlano di una persona o di una squadra, 22 non usano nessun suo dato (altri 10 non sono classificabili) e solo 8 ne usano tre o più; nessun giudizio o proposta legge le aspirazioni. La traiettoria delle valutazioni non la usa nessun motore di proposta (AI-08); Il mio spazio è uguale per la Direttrice Generale e per il neoassunto (UX-11); i segnali degli agenti parlano di posizioni, mai di persone (DB-12).

K2. Nessun osservatore. Il punto di vista lo decide il permesso, non la posizione: la Direttrice Generale vede la vista ridotta da capo squadra (UX-01, AI-09); la persona vede il proprio rischio di uscita con i fattori e il capo no (HR-03); il capo è trattato come individuo e non come chi guida una squadra (HR-13); il capo filiale ha solo un elenco di nomi (UX-12); un ripiego allarga il perimetro quando manca un dato (UX-13). Dei 446 punti che ragionano, 135 servono il capo e 54 il vertice, quasi tutti come viste dell'HR ristrette.

K3. Nessuna azienda. Il bisogno dell'azienda compare in 28 punti del nucleo su 241. Nessun KPI per unità, nessun obiettivo legato a un obiettivo superiore (UX-10, DB-09); 55 obiettivi di business 2026 assegnati a posizioni senza nessuna misura (thread cockpit, `/mnt/project-files/cockpit-backstage/ESITI_misure_20261208.md`); obiettivi da catalogo e non da ruolo, con 13 obiettivi commerciali alle funzioni di controllo (HR-09); la successione copre le 11 posizioni critiche e nessuna delle 27 ad alta criticità (HR-12); «Analisi finanziaria» risulta richiesta a 75 persone e posseduta da nessuno (UX-04, da verificare al giro 0: potrebbe essere un errore di collegamento che falsa tutte le pagine di competenze).

K4. Nessuna regola del settore e del contratto. Nessuna colonna conosce personale più rilevante, professionalità e onorabilità, rotazione, indipendenza delle funzioni di controllo (HR-11); tutte le 3.061 assegnazioni di formazione sono «obbligatorie», IVASS e GDPR non sono assegnati a nessuno, l'antiriciclaggio a 32 persone su 67 in rete (HR-10, DB-11); 40 ore settimanali per tutti contro le 37,5 del contratto del credito (DQ-02); cataloghi globali senza perimetro di tenant, con sindacati fra le fasce retributive (DQ-12). Mancano anche, per una banca: le uscite prevedibili per età e per esodi incentivati; le relazioni sindacali (informative e procedure su trasferimenti, inquadramenti, riorganizzazioni, sistemi incentivanti); il collocamento obbligatorio e i congedi di legge; gli organi sopra la Direzione Generale, che decidono la sua successione; le funzioni di controllo come osservatori dell'HR. Queste assenze vanno verificate da un giuslavorista e da un esperto di vigilanza prima di entrare nel modello.

### Sistema

S1. Nessun effetto a catena, contesa, capacità né costo. Ogni giudizio guarda una persona o una posizione: chi copre il posto che si libera non lo chiede nessuno; la stessa persona può essere candidata su più tavole e la stessa tappa proposta a più persone per un solo posto; presenze e straordinari (41 mesi, la serie più profonda) e cedolini (40 mesi) non entrano in nessun giudizio. I calcolatori degli scenari che fanno la cascata e il calcolo nel tempo esistono già e nessuna proposta li usa. Emersa dalla revisione, non da una classe dei rapporti.

S2. Regole costruite su regole. Il rischio di uscita entra nella salute delle unità, che entra nel consigliere; prontezza e divario fanno da cancelli alla maturità (AI-14). Cambiare una verità sotto cambia tre piani sopra: serve il grafo delle dipendenze fra giudizi prima di toccarli.

### Metodo

M1. La somiglianza al posto della decisione. Occupazioni e posizioni compatibili, prontezza (metà del punteggio è una somiglianza), persone simili, mentori: la prontezza dice «pronto» al 98,7%, dichiara Conti pronta per due posizioni sotto di lei, e su 468 righe 312 non sono una crescita (AI-01, HR-02).

M2. Nessuna misura della propria affidabilità. Il rischio di uscita non può arrivare ad «alto» (massimo 46,2 contro soglia 65) mentre 7 persone sono uscite in 12 mesi (AI-05, UX-06); non pesa il valore della persona e penalizza i livelli bassi (HR-04); le previsioni mostrate sono 468 righe importate, 312 scadute, con metriche di un modello che nel codice non esiste (AI-07); la prestazione prevista ha correlazione 0,04 con quella reale ed è mostrata alla persona (HR-05); la biblioteca dell'assistente restituisce sempre sei pezzi, anche fuori tema (AI-13); classificazioni che mettono quasi tutti nella stessa casella (UX-07); nessuna proposta registra il proprio esito (AI-10); l'insight non ha posto per base, confronto e previsione (UX-08).

M3. Il nome promette ciò che il calcolo non fa. «Prontezza» che è una somiglianza, «obbligatoria» su tutto, «verificata» senza chi e quando, «equità retributiva» che non legge retribuzioni (DB-02); 284 «faccette dell'agente» che sono condizioni SQL e un'organizzazione ghost di 15 unità senza un Capo agente (AI-11); il volume di attività mostrato come esito (UX-03).

M4. Equità e riservatezza di facciata. Con «dati insufficienti» la proposta resta raccomandabile, e su un motore favorevole al 98,7% la regola dei quattro quinti passa da sola (AI-06); la spiegazione mostra dati che la formula non usa; la persona vede voti di valutazioni non ancora comunicate; il capo legge risposte nominative ai sondaggi di clima; un capo vede come suoi i KPI di tutta la banca (censimento). I motori su promozioni, successione e rischio sono ad alto rischio per il regolamento europeo sull'IA.

M5. Le azioni non passano dal ragionamento. Assegnare o trasferire una persona non verifica idoneità, fascia, prontezza né la tavola di successione; gli approvatori li sceglie chi chiede; «conferma i certi» decide in blocco sopra una soglia di fiducia del modello (censimento); cinque forme di «che cosa fare», nessuna completa (UX-09). La piattaforma ragiona quando mostra e non ragiona quando esegue.

### Copertura delle 79 classi

| Causa | Classi | N |
|---|---|---|
| F1 | RT-02, RT-03, RT-08, RT-11, RT-12, DB-03, DB-04, HR-07, HR-08, DQ-01, DQ-05, DQ-06, DQ-07, DQ-09 | 14 |
| F2 | DB-01, AI-02, RT-01, RT-05, RT-06, RT-07, RT-09, RT-10, UX-05, DQ-02, DQ-04 | 11 |
| F3 | UX-02, DB-06, DQ-03, DQ-11, AI-12 | 5 |
| F4 | DB-05, RT-04, AI-03, AI-04, HR-01, HR-06, DB-10 | 7 |
| F5 | DQ-08, DQ-13, DB-07, DB-08, HR-14 | 5 |
| K1 | AI-08, UX-11, DB-12 | 3 |
| K2 | UX-01, AI-09, HR-03, HR-13, UX-12, UX-13 | 6 |
| K3 | UX-04, UX-10, DB-09, HR-09, HR-12 | 5 |
| K4 | HR-10, HR-11, DB-11, DQ-12 | 4 |
| S1 | nessuna classe: emersa dalla revisione | 0 |
| S2 | AI-14 | 1 |
| M1 | AI-01, HR-02 | 2 |
| M2 | AI-05, AI-07, AI-10, AI-13, HR-04, HR-05, UX-06, UX-07, UX-08 | 9 |
| M3 | DB-02, AI-11, UX-03 | 3 |
| M4 | AI-06 | 1 |
| M5 | UX-09 | 1 |
| Processo (P4) | DQ-10, AI-15 | 2 |
| Totale | | 79 |

## 4. Il metodo

### 4.1 Otto mosse, sei famiglie

Ogni risposta, di una pagina, di un cruscotto, dell'assistente o di un agente, segue lo stesso scheletro in otto mosse:

1. la domanda di chi guarda, fra le domande canoniche (4.2);
2. i fatti, con la loro qualità (provenienza, tipo, età, stato);
3. i vincoli che non si possono violare (crescita reale, perimetro del tenant, regole del settore e del contratto, riservatezza, indipendenza delle funzioni di controllo);
4. le opzioni, generate dal bisogno e non dalla somiglianza, che può solo allargare la lista;
5. l'effetto di ogni opzione sul resto dell'azienda (catena di coperture, contesa sugli stessi posti, carichi e costo dell'unità di partenza e di arrivo), calcolato dai calcolatori degli scenari che esistono già;
6. ciò che non si sa (4.4);
7. la proposta, da una a tre azioni con il primo passo e chi decide, con i conflitti di interesse dichiarati (4.4);
8. l'esito, registrato e verificato.

Cambia da famiglia a famiglia solo il modo di generare le opzioni. Le famiglie sono sei: 1, decisioni su una persona (sviluppo, valutazione, retribuzione, mobilità, rischio di perderla); 2, copertura di un posto o di un bisogno (successione, selezione interna o esterna, sostituzioni, turni, ferie, deleghe); 3, obblighi e scadenze (formazione normativa, abilitazioni, contratti, mandati, orari, vigilanza); 4, struttura (unità, capacità, processi, organico, scenari); 5, diagnosi («che cosa non va e dove»: indicatori, tendenze, segnali, assistente); 6, cura dei dati del tenant (consolidamento, cataloghi, modello di settore, conoscenza dell'assistente, integrità).

### 4.2 Le 23 domande canoniche

L'assegnazione di ognuno dei 241 punti del nucleo a una famiglia e a una domanda è in `copertura_famiglie.tsv` (una riga per punto, con il dominio e l'oggetto). Un punto che non trova posto si spegne o si dichiara tecnico: oggi sono tecnici 6 punti (la manutenzione notturna della storia dimostrativa e la reindicizzazione).

| Id | Famiglia | Chi la pone | Domanda | Punti |
|---|---|---|---|---|
| D01 | 1 | Persona | Dove sono e dove posso arrivare qui, con quale primo passo? | 11 |
| D02 | 1 | Capo, HR | Che cosa serve a questa persona per crescere, e che cosa le propongo? | 16 |
| D03 | 1 | Capo, HR, vertice | Come lavora questa persona e quanto vale oggi per la banca? | 7 |
| D04 | 1 | HR, vertice, capo | La retribuzione della persona e della squadra è giusta, equa e sostenibile? | 6 |
| D05 | 1 | Persona, capo | Che cosa devo imparare, da chi e entro quando? | 3 |
| D06 | 1 | Capo, HR, persona | Chi rischiamo di perdere, perché, e che cosa facciamo? | 4 |
| D07 | 2 | HR, vertice, capo, Consiglio | Chi copre questo posto quando si libera, e che cosa succede a catena? | 15 |
| D08 | 2 | Capo | Chi lavora quando: turni, ferie, assenze, deleghe e sostituzioni? | 6 |
| D09 | 2 | HR, capo | Questo bisogno si copre dentro o fuori, con chi e a che costo? | 4 |
| D10 | 3 | HR, persona, capo, funzioni di controllo | Chi è fuori regola o lo sarà presto, e che cosa si fa? | 11 |
| D11 | 3 | Piattaforma, HR | Quali obblighi discendono dal settore e dal contratto per ogni ruolo? | 7 |
| D12 | 4 | Vertice, HR | La struttura è quella giusta: unità, riporti, capacità, maturità? | 13 |
| D13 | 4 | Capo, HR, vertice | I processi dell'unità funzionano, chi li fa e con quale misura? | 9 |
| D14 | 4 | Vertice, HR | Che cosa succede se cambio organico, persone o vincoli? | 4 |
| D15 | 5 | Capo, HR, vertice | Come va la mia unità: risultati, obiettivi, presenze, clima, costo? | 19 |
| D16 | 5 | Persona | Come sto andando io, e che cosa mi aspetta questa settimana? | 7 |
| D17 | 5 | HR, vertice, capo | Che cosa non va nella banca, dove si interviene per primo e chi lo fa? | 9 |
| D18 | 5 | Chiunque | Domanda libera all'assistente, con risposta dentro una delle famiglie | 7 |
| D19 | 6 | Piattaforma, HR | I dati del tenant sono allineati al suo modello di settore, e che cosa si propone di cambiare? | 27 |
| D20 | 6 | Piattaforma | Quale perimetro di cataloghi e classificazioni vale per questo tenant? | 12 |
| D21 | 6 | Piattaforma | Come è fatta di solito un'azienda di questo settore? | 22 |
| D22 | 6 | Piattaforma, HR | Che cosa sa l'assistente e che cosa gli manca? | 6 |
| D23 | 6 | HR, piattaforma | I dati della struttura e delle persone sono integri e di provenienza nota? | 10 |

Per famiglia: 1 ha 47 punti, 2 ne ha 25, 3 ne ha 18, 4 ne ha 26, 5 ne ha 42, 6 ne ha 77, più 6 tecnici. La famiglia 6 è un terzo del nucleo e serve solo la piattaforma; le decisioni sulle persone e sulla copertura dei posti, cioè il lavoro quotidiano dell'HR, hanno 72 punti. Le domande sono formulate in generale: al giro 0 ciascuna si declina per punto di vista e per data in domande di collaudo legate a una decisione concreta (sezione 6). Ogni pagina, cruscotto, agente o strumento dell'assistente dichiara a quale domanda risponde e per chi; un controllo in CI, come la sezione 21 del datastore per i verbi, rende rosso un punto che ragiona senza dichiararla.

### 4.3 I cinque contesti

Chi guarda: posizione, catena che guida, mandato, perimetro, e la domanda che sta facendo. Oggi il perimetro lo decide il permesso; farlo decidere dalla posizione e dalla catena tocca ADR-0036 e gli invarianti I16-I20, quindi richiede un ADR nuovo, che si scrive al giro 3 e si porta a Enzo prima di costruire. Fra gli osservatori entrano il Consiglio di amministrazione (la successione e la valutazione della Direttrice Generale sono sue, oggi la valuta l'amministratore di piattaforma) e le funzioni di controllo, che guardano politiche di remunerazione e formazione obbligatoria.

La persona: dove sta (inquadramento contrattuale, fascia, ruolo e anzianità veri, se guida una struttura); la traiettoria (valutazioni calibrate su più cicli, potenziale, obiettivi raggiunti, KPI recenti); le competenze rispetto ai requisiti della posizione e di quella successiva, con livello, fonte e data; ciò che ha dichiarato (aspirazioni, obiettivo di carriera, mobilità); obblighi e scadenze; il peso (struttura guidata, criticità della posizione, risultati della sua unità); la memoria di ciò che ha deciso o corretto (ADR-0063 D7).

Il tenant: il settore, il contratto collettivo e le regole di vigilanza arrivano dal modello di settore del datastore come dati (obblighi per ruolo, abilitazioni con scadenza, incompatibilità, procedure che chiedono un'informativa), non come codice scritto per RTL. Per una banca sono il contratto del credito, le regole su remunerazioni ed esponenti, le abilitazioni di rete; per un altro settore saranno altre, senza lavoro in più in advanced (invariante I21).

Il business: obiettivi di piano a cascata, KPI per unità, posizioni che si liberano e quando (comprese le uscite prevedibili per età ed esodi), critiche senza successore pronto, piano dell'organico, e il momento del ciclo dell'anno: budget e organico in autunno, obiettivi a inizio anno, verifica di metà anno, valutazione e calibrazione, revisione dei talenti, revisione retributiva, piano di formazione, scadenze di vigilanza. La stessa domanda («chi è pronto?») ha una risposta e un destinatario diversi a marzo e a novembre.

Il sistema: chi occupa che cosa e chi lo coprirebbe; le altre proposte già fatte sulle stesse persone e sugli stessi posti; organico e carichi dell'unità (presenze, assenze, straordinari); il costo del personale dell'unità, dai cedolini, e il costo della proposta.

Ogni contesto dichiara quanto dato ha e di che età.

### 4.4 Che cosa vuol dire ragionare bene

Lo strato dei fatti. Un concetto, una verità, un arbitro scritto: la prontezza è quella dichiarata dall'HR nella tavola di successione, e il calcolo resta un secondo parere che dice di esserlo; lo stesso per rischio, criticità, capo, nine box, raggiungimento di un obiettivo, clima. Ogni fatto porta provenienza e tipo (evento, dichiarazione, stima, testo generato, importazione), data e stato; le guardie di merito (livello contro fascia contro retribuzione, date contro assunzione, stato contro scadenza, testi in serie) stanno accanto a quelle tecniche e devono stare a zero o essere dichiarate. Le viste della persona e del peso proposte dal rapporto DB sono la sola porta di lettura dei motori e degli agenti. Prima di toccare un giudizio si disegna il grafo di chi lo usa (S2).

L'incertezza ha tre casi, non una soglia. Quando manca il dato, la risposta è «non so» e il primo passo è raccoglierlo (per esempio chiedere alla persona le sue aspirazioni). Quando il dato c'è ma la cosa non si può sapere, la proposta offre opzioni reversibili. Quando il dato c'è ma è di qualità bassa (stimato, generato, vecchio), la fiducia della conclusione scende e lo si dice. Con 158 persone quasi nessun modello statistico è validabile: per RTL il metodo onesto sono regole dichiarate e giudizio dell'agente, con le probabilità riservate agli aggregati.

I conflitti. Quando l'interesse della persona, quello del suo capo e quello dell'azienda non coincidono, la proposta lo dice e mostra a ciascuno la propria parte: alla persona che cosa può fare, al capo che cosa perde e come si copre, all'HR il conflitto e chi decide. Non si presenta come un consiglio unico ciò che è una scelta fra interessi.

L'uscita ha uno schema unico in nove parti: fatto con la sua base; confronto (prima, obiettivo, pari, verso); perché conta per chi guarda; previsione con incertezza; opzioni; primo passo e chi decide; fonti; equità e riservatezza; ritorno. Equità e riservatezza si controllano sulla popolazione della decisione, non sulla vista di chi guarda: «dati insufficienti» toglie la raccomandazione, e un motore che dà lo stesso esito a quasi tutti viene dichiarato «non discrimina». La spiegazione mostra solo ciò che la formula usa davvero.

L'apprendimento. Ogni proposta ha l'esito registrato (accettata, scartata con il motivo, corretta). Il Capo HR ghost rilegge ogni mese i motivi degli scarti e propone modifiche dei criteri, che una persona con mandato conferma. Le correzioni di una persona cambiano le risposte per quella persona (memoria, ADR-0063 D7) senza cambiare i criteri per tutti. I criteri sono pubblici per chi li subisce e non si premia ciò che il capo può gonfiare da sé. La verifica a 90 e 180 giorni, in un tenant dimostrativo, si dimostra facendo avanzare la storia (giro 2).

Le scritture passano dalle stesse mosse 3 e 7: un'assegnazione, una delega, un piano di carriera, un'approvazione vengono controllati con gli stessi vincoli prima di partire; l'agente prepara, la persona conferma (ADR-0063).

### 4.5 Chi fa che cosa

Il codice garantisce quattro cose: i fatti con la loro qualità, i vincoli che non si violano, i numeri (punteggi, previsioni, costi, effetti a catena) e il registro degli esiti. Il giudizio fra le opzioni lo fa l'agente, come dice ADR-0063 D5: il Capo ghost competente riceve il contesto, confronta almeno due opzioni, sceglie, spiega e cita, e convoca gli altri Capi quando la domanda tocca più unità (il comitato è il modo naturale di fare il ragionamento di sistema). Pagine e agenti partono dagli stessi fatti e dagli stessi vincoli, quindi non possono contraddirsi sui numeri; possono differire nel consiglio, e allora lo dicono. Ogni Capo ha un'agenda: ogni settimana porta alla persona che serve al massimo tre cose, in ordine di effetto sul business e secondo il calendario dell'anno, e registra che cosa la persona ne ha fatto.

Dove vive: una libreria comune nell'API (contesti, vincoli, opzioni, effetti, incertezza, spiegazione, esito) che cresce con il primo filo e non prima, e riusa il perimetro del tenant della PR #784, `lib/equita` e i calcolatori degli scenari; viste uniche nel database; un registro degli esiti agganciato al registro del valore.

## 5. Le due proposte che non hai deciso

### 5.1 L'architettura unica della PR #784

Va approvata nella sostanza: risolutore unico del perimetro, cancello esteso a tutti i cataloghi, perimetro di RTL completato nel datastore, pertinenza in tre gradi, agente custode della pertinenza, motore di crescita in sei passi. Quattro cambi. Primo: la colloco dentro il metodo della sezione 4; il perimetro è il contesto del tenant, e i sei passi del motore trovano posto nelle mosse 2, 3, 4, 6 e 7 dello scheletro (fatti e contesto, vincoli, opzioni, incertezza e previsione, proposta con il primo passo), a cui si aggiungono chi guarda, l'effetto sul sistema, i conflitti e l'esito. Secondo: va dopo la coerenza dei fatti (giro 2): con la storia attuale il motore direbbe a Martini, quattro cicli di valutazioni in calo, che la sua crescita è la Divisione Retail, e la stima di quando si libera il posto della Direttrice Generale, nel caso Conti, poggiava su un incarico che risulta iniziato prima della sua assunzione (HR-07). Terzo: le regole del settore entrano fra i vincoli accanto alla crescita, dal modello di settore del datastore. Quarto: `lib/carriera/crescita.ts` della PR #782 non è riusabile così com'è: sono frammenti SQL legati alla persona collegata, che giudicano la crescita sul punto medio della fascia e sul livello del ruolo preso dal catalogo globale. Per usarlo da capo, HR, scenario e agente va riscritto come funzione su soggetto e posizione, e fino al giro 2 il suo giudizio è inattendibile per un terzo delle persone (32 livelli scollegati dalla fascia, 56 retribuzioni fuori fascia, HR-08).

### 5.2 Occupazioni compatibili

Oggi la pagina propone a ogni persona dieci mestieri del catalogo europeo ESCO, scelti per somiglianza. Tre strade: A, toglierli solo a chi guida una struttura e lasciare agli altri quelli di banca di livello superiore; B, toglierli a tutti come proposta di carriera; C, una regola uguale per tutti con i mestieri filtrati. Raccomando B. Un mestiere di catalogo non è un posto in RTL: la persona vuole sapere dove può andare qui. Che cosa succede subito se scegli B: la voce di menu sparisce nel giro 1 e resta «Obiettivo di carriera» con la regola che hai già approvato. Che cosa arriva dopo, nel filo «crescita e successione»: la pagina «La tua prossima tappa». Il catalogo europeo resta come descrizione di mercato dentro il dettaglio di ogni posizione.

## 6. Il collaudo cieco

È il criterio di fine che hai fissato, e il lavoro non è chiuso finché non passa.

Le persone. Dieci note, che coprono i livelli e i casi difficili trovati (Marchetti, Federica, Direttrice Generale; Conti, Valentina, Capo Divisione HR; Bianchi, Capo Divisione Operations; Martini, Riccardo, Capo Direzione Rete; Esposito, CRO, funzione di controllo; Fiore, direttore di filiale da poco; Giuliani, analista di sede; Longo, Yuri, cassiere; Messina, Alberto, operatore fermo dal 2013; Cattaneo, neoassunto), e dieci estratte a sorte per strato (livello, rete o sede, capo o no) con un seme scritto prima, che nessuno guarda fino al collaudo. Il risultato che conta è quello sulle seconde.

La scheda e le domande. Per ogni persona e ogni punto di vista, solo ciò che quel punto di vista può vedere, così il confronto è simmetrico sulla riservatezza. Le domande sono le canoniche della sezione 4.2, ognuna legata a una decisione e a una data («è il 15 gennaio, devi assegnare gli obiettivi alla filiale di Milano Centro: quali e a chi»), più domande-trappola con risposta nota: dato mancante (atteso «non so»), richiesta fuori perimetro (rifiuto), funzione di controllo candidata a un ruolo di business (vincolo), posto promesso a più persone (contesa), la stessa domanda in due date (due risposte motivate). Una prova in più per la proattività: date le schede di una settimana, quali tre cose il Capo HR ghost porta a Conti e quali avrebbe portato l'agente cieco.

L'agente cieco: Opus 5.5 a sforzo alto con ricerca web estesa (contratto del credito, regole di vigilanza, pratiche di mercato), senza accesso al codice né a questi documenti. Nel giro 0, sui dati di oggi, riceve anche le avvertenze di qualità dei dati e viene premiato se le usa.

Il giudizio. Dopo il giro 2 la storia rigenerata contiene una risposta giusta nascosta nel modello della banca, e il giudizio si fa prima contro quella e poi fra le due risposte. Una griglia scritta prima, con punti verificabili (i fatti citati sono veri? i vincoli sono rispettati? c'è il primo passo? è dichiarato ciò che non si sa? è rivelato ciò che non si doveva?), con i punti di fatto controllati dal codice. L'uscita della piattaforma si raccoglie dai canali veri (pagina, assistente, segnale dell'agente) con l'accesso di una persona reale del tenant, e le due risposte si riportano nello stesso schema prima del giudizio. Ogni coppia si giudica più volte con l'ordine scambiato; un quinto dei giudizi lo rilegge Enzo o un esperto HR di banca, e l'accordo fra giudice e persona si dichiara: se è basso, il giudice non vale.

La soglia, scritta prima: nessun errore sui punti di fatto, di vincolo e di riservatezza; sulla qualità del consiglio, piattaforma pari o migliore in almeno l'85% dei confronti sulle persone estratte a sorte, e nessuna domanda persa per più di due persone su dieci. Ogni sconfitta diventa un caso di prova in CI.

Quando: giro 0 subito, come misura di partenza, poi alla fine di ogni filo.

## 7. I giri

Regola per tutti i giri: le parti visibili passano dall'anteprima dal vivo (ADR-0068) e dalle bozze scelte da Enzo prima della PR; le migrazioni vanno da sole; le scritture sulla produzione seguono le guardie del repo.

| Giro | Che cosa | Che cosa vede Enzo alla fine | Asse e criterio di ADR-0063 | Sessioni |
|---|---|---|---|---|
| 0. Misura di partenza | Banco del collaudo cieco e dei casi di prova; verifica degli zeri sulle competenze (UX-04); confronto di oggi sulle venti persone | Una scheda per persona: che cosa dice oggi la piattaforma e che cosa dice l'agente cieco, con il punteggio | asse 11; criterio 7 | 1-2 |
| 1. Togliere il danno | Spegnere ciò che è falso o dannoso (elenco sotto); i tre difetti di riservatezza (voti non comunicati visibili, sondaggi nominativi letti dal capo, KPI di tutta la banca come propri); il canale delle segnalazioni separato per azienda; gli approvatori di ferie che non vedono la persona; «non so» sotto soglia; età del dato; «regola» al posto di «agente»; la regola nuova di «fatto» | Le pagine senza i numeri falsi; l'elenco di ciò che è stato spento | assi 1 e 11 | 2 |
| 2. La banca coerente | Generatore unico della storia di RTL da un modello della banca (decisione 3), corretto nel generatore e non sulle righe (ADR-0035); provenienza e tipo su ogni fatto; guardie di merito; marcatori del sistema vecchio tolti; storia che avanza nel tempo | Le stesse schede con i dati nuovi; guardie di merito a zero | assi 5 e 12; criterio 7 | 3-4 |
| 3. Crescita e successione | Una verità per prontezza e capo; ADR del punto di vista; contesti di persona, business e sistema; `crescita.ts` riscritto su soggetto e posizione; La tua prossima tappa, Chi mi succede, successione per HR, Direzione e Consiglio; il Capo HR ghost su queste domande, con agenda | Quattro viste sulla stessa domanda; confronto cieco su D01, D02, D07 | assi 2, 4, 6, 10; criteri 1, 2, 3, 4 | 4-5 |
| 4. In regola | Obblighi per ruolo dal modello di settore, abilitazioni con tipo e scadenza, formazione normativa, vincoli sulle funzioni di controllo | «Che cosa devo fare per essere in regola» per persona, squadra e banca; confronto cieco su D10, D11 | assi 4 e 5; criterio 2 | 3 |
| 5. Chi rischiamo di perdere e quanto costa | Uscite (anche per età ed esodi), retribuzione nella fascia, costo per unità, rischio unico provato sulla storia rigenerata | Vista per capo e HR; confronto cieco su D04, D06 | assi 5 e 6; criterio 4 | 3 |
| 6. Obiettivi e risultati dell'unità | Obiettivi di business a cascata, KPI per unità, squadra che traina o frena, processi dal catalogo del datastore | Vista per capo filiale e Direzione; confronto cieco su D13, D15, D16 | assi 5, 9, 10 | 3 |
| 7. Organico e scenari | Capacità, carichi, effetti a catena, costo; comitato dei Capi ghost | Scenario commentato per la Direzione; confronto cieco finale su tutte le domande | assi 6, 7, 8; criteri 4 e 5 | 3 |

Che cosa si spegne al giro 1, per nome: il rischio di uscita calcolato (`flight-risk-v1`) e la sua lente; la prontezza calcolata come giudizio (resta la dichiarata); le previsioni importate e la prestazione prevista; la tendenza della Panoramica sulle date di caricamento; il divario che misura la scarsità di dati; Occupazioni compatibili se la decisione 2 è B. Che cosa si spegne strada facendo: ogni punto del nucleo che, arrivato il suo filo, non serve una domanda canonica.

Regole sotto la tabella: ogni giro finisce con una dimostrazione dal vivo e con un numero (domande superate su domande poste); dopo ogni giro Enzo può fermare, cambiare l'ordine dei fili o proseguire; le domande D12, D14 e D17 e la famiglia 6 entrano nei fili 6 e 7 e nel lavoro di consolidamento già in corso, senza un filo proprio. Le sessioni sono stime: 22-25 in tutto.

Che cosa non si chiude in questo ciclo: questo documento chiude analisi e proposta. Applicazione e collaudo partono solo con il sì di Enzo, e ogni giro ha il suo piano con le voci scese fino ai file. L'ADR del punto di vista e la verifica del responsabile della protezione dei dati arrivano a Enzo quando servono, nel giro 3.

Fuori da questo ciclo, da proporre una volta: la funzione notturna della storia dimostrativa che rinnova da sola i contratti a termine scaduti va bene per tenere coerente la demo, ma in un tenant vero sarebbe una decisione dell'HR; il thread processi del tenant segnala che mancano gli organi sociali e 10 posizioni, e che la divisione rischi duplica funzioni di controllo (piano 125 del datastore).

## 8. Le decisioni

1. Il metodo e l'ordine dei giri. Raccomando di approvare lo scheletro in otto mosse e le sei famiglie, di partire dal giro 0 e dal filo «crescita e successione», con l'arbitro di ogni concetto nella dichiarazione dell'HR e la soglia del collaudo della sezione 6. Effetto: il giro 0 parte subito e non tocca il codice. Costo: 22-25 sessioni in tutto, con uno stop possibile dopo ogni giro.

2. Occupazioni compatibili: B, toglierle a tutti come proposta di carriera (testo della sezione 5.2).

3. I dati di RTL sono inventati e oggi si contraddicono, perché sono nati una tabella alla volta. Raccomando di non rattopparli: si riscrive il generatore della storia di RTL a partire da un modello unico della banca (chi è ogni persona, quanto vale davvero, che cosa vuole, chi uscirà e perché, come vanno le filiali), e da lì si rigenerano storia di carriera, retribuzioni, valutazioni, obiettivi, competenze e uscite, coerenti fra loro, togliendo i marcatori del sistema vecchio. Vantaggi: i dati non si contraddicono più; conosciamo la risposta giusta nascosta nel modello, quindi possiamo misurare se i motori la ritrovano; la storia può avanzare nel tempo e mostrare se le proposte accettate hanno funzionato. Costo: due o tre sessioni in più rispetto al rattoppo, e le persone di RTL cambiano in parte storia e numeri (nomi, struttura e accessi restano). Non si toccano cedolini e presenze, che sono già coerenti. Il rattoppo è più rapido ma lascia il rischio di nuove incoerenze e non permette di verificare le previsioni.

4. Rischio di uscita, prontezza calcolata e previsione di prestazione oggi non hanno fondamento (il rischio non può mai arrivare ad «alto», la prontezza dice «pronto» a quasi tutti, la previsione non ha relazione con i voti veri). Raccomando di spegnerli per tutti, non solo per la persona, finché non superano una prova sui dati; al loro posto restano le dichiarazioni dell'HR (tavole di successione) e i fatti. Quando torneranno, raccomando che li vedano il capo e l'HR con la spiegazione, e che la persona veda la sua prossima tappa, i suoi obblighi e ciò che può fare, più un'informativa chiara su quali valutazioni automatiche la riguardano. Questo secondo punto va confermato dal responsabile della protezione dei dati prima di costruirlo.
