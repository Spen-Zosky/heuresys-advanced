---
dominio: qualita-verifica
natura: esito
stato: chiuso
aggiornato_il: 2026-12-07
sintesi: Rapporto finale del collaudo B del frontend advanced - 132 pagine della sidebar v7 giudicate dal codice con 152 criteri, 5.924 righe di difetto (574 gravi), riservatezza in testa, dieci cause comuni; il piano di correzione è in PIANO.md.
---

# Collaudo B del frontend — rapporto finale

Esito: COLLAUDO CHIUSO dal codice. Ho giudicato tutte le 132 pagine della sidebar v7 (tranne Panoramica e Contesti, che sono di un altro lavoro) con ognuno dei 152 criteri della lista: 20.064 verdetti pagina×criterio, di cui 6.119 rispettati, 5.895 difetti, 5.796 non applicabili e 2.254 non verificati. I non verificati chiedono la pagina aperta o una lettura dei dati di RTL; per la scelta del 7/12 si fanno dopo le correzioni, nel collaudo con il browser, e ognuno conserva la sua misura. Le righe di difetto sono 5.924: 574 gravi, 2.539 medie, 2.811 lievi, nessuna bloccante. 106 pagine su 132 hanno almeno una riga grave. Il controllo di chiusura del registro è verde.

Il giudizio in una frase: il frontend è costruito, ma le pagine elencano invece di rispondere; dove rispondono, i numeri sono spesso persi, falsati o di un perimetro che non dichiarano; e gli agenti, che dovrebbero essere il segno di Heuresys secondo ADR-0063, nelle pagine sono regole SQL fisse chiamate agenti.

Base giudicata: anteprima A-017 (ramo `claude/project-thread-1qxxzy`, commit `6a65465`). Metodo in `METODO.md`, verdetti in `verdetti/`, schede di giudizio in `schede/`, registro in `REGISTRO.tsv`, cause comuni in `MACROCLASSI.tsv`, rapporti dei gruppi in `RAPPORTO_1-dashboard.md`, `RAPPORTO_2-organizzazione.md`, `RAPPORTO_3-persone.md`, `RAPPORTO_4-6-agenti-sicurezza-mio-spazio.md`, piano di correzione in `PIANO.md`.

## Riservatezza: i quattro rilievi da correggere per primi

Li ho riletti io nel codice. Sono i quattro in cui una persona legge, o una pagina dichiara, ciò che le regole di Heuresys escludono.

1. **Le segnalazioni di illeciti non hanno l'azienda.** Una segnalazione dal canale pubblico nasce con il tenant vuoto (`whistleblowing/service.ts:49`), e l'elenco del custode legge tutta la tabella senza filtro (`whistleblowing/repository.ts:85-88`): con due tenant, il custode di uno legge anche le segnalazioni dell'altro. Il conteggio che il quadro degli agenti mostra filtra invece per tenant (`whistleblowing/repository.ts:131-144`), quindi non le trova mai e può dire «nessuna segnalazione aperta» mentre l'elenco ne ha. Il D.Lgs. 24/2023 chiede la riservatezza dell'identità del segnalante e dei fatti.
2. **«Le mie analisi» mostra alla persona la valutazione non ancora comunicata.** «Le mie valutazioni» legge solo le valutazioni comunicate (`me/repository.ts:466-471`), «Le mie analisi» legge l'ultima senza quel filtro (`me/repository.ts:675-677`): la persona può vedere un giudizio che il responsabile non le ha ancora consegnato, contro l'eccezione di ADR-0036 §5.
3. **L'amministratore tecnico esporta e cancella i dati personali di chiunque.** TENANT_ADMIN ha `gdpr:export` e `gdpr:erase` (migrazioni 000186 e 000210), mentre a HRMS_MANAGER la cancellazione è stata tolta e data al DPO (000423). ADR-0067 dice che TENANT_ADMIN è un mandato tecnico, senza ruolo sui contenuti HR.
4. **La matrice dei ruoli mostra come concessi i permessi ritirati.** La pagina legge i legami fra ruoli e permessi senza il filtro dei ritiri (`auth/repository.ts:726-733`), che la cache dei permessi invece applica (`auth/cache-loader.ts:69-70`): per esempio mostra HRMS_MANAGER con la cancellazione dei dati personali, che gli è stata ritirata. Chi governa gli accessi decide su un quadro falso.

## Gli altri rilievi di riservatezza

La riservatezza conta 101 righe su 51 pagine, 28 gravi. Oltre ai quattro qui sopra:

- **Il mandato tecnico sui contenuti HR** (34 righe, 14 gravi, 25 pagine). La causa è una sola: l'elenco dei permessi di TENANT_ADMIN (migrazione 000210, poi 000427 e 000524) è nato prima di ADR-0067 e non è stato rivisto. TENANT_ADMIN legge l'importo lordo delle offerte ai candidati, perché la maschera vale solo per il mandato di piattaforma (`job-offers/service.ts:76-79`); scrive raccomandazioni retributive (000210, righe 88-90); legge e crea scenari di uscita e successione (000524, righe 44-45); crea e modifica valutazioni (000210, righe 58-61) e candidati alla successione (000210, righe 81-85); legge salute organizzativa e rischio d'uscita per unità (000210, riga 172). Le pagine degli agenti sono chiuse a TENANT_ADMIN nel menu ma aperte per indirizzo.
- **Mandati non HR sulle retribuzioni** (6 righe, 5 gravi). Analisi retributiva, Straordinari e Presenze chiedono solo `analytics:view`, che hanno anche BLUEPRINT_MANAGER e PROCESS_OWNER con il livello tenant (000057, righe 22-29; `scope/domains.ts:267-271`); il compenso degli straordinari esce senza maschera. In più, se la lista delle posizioni della catena è vuota il filtro non si applica (`analytics/repository.ts:370`, `:1014`): chi ha una squadra ma non dirige unità vede il compenso di tutto il tenant.
- **Valutazioni non comunicate nella pagina Prestazioni** (grave). Il perimetro organizzativo comprende il responsabile stesso (`performance-reviews/service.ts:32-44`), e il mandato HR le vede tutte; il servizio dichiara il filtro di ADR-0036 §5 come lavoro rimandato.
- **Il livello contrattuale con il nome, a tutti** (grave). Chiunque abbia `organization_unit:read` legge il livello del contratto di ogni persona del tenant, con il nome e senza catena (`hierarchy-levels/routes.ts:12-15`); altrove lo stesso dato si legge solo per sé o come conteggio.
- **Ciò che le pagine non dichiarano** (30 righe lievi e medie). Le pagine con dati personali non dicono di quale classe di dato si tratta, e i moduli dell'area personale non dicono chi leggerà ciò che la persona scrive e per quanto si conserva.

## Gli altri rilievi gravi da sapere

Non sono di riservatezza, ma dicono il falso o perdono il lavoro di chi scrive.

- **Il verde che non ha guardato.** Per un capo, due verifiche del quadro degli agenti non girano (`quadro/lenti.ts:449`, `:467`) e la pagina scrive in verde «Ogni utenza attiva ha un ruolo»; lo stesso fanno le unità senza responsabile (`quadro/lenti.ts:183-186`). Una verifica esclusa è contata come fatta.
- **La spesa degli agenti approvata non cambia la spesa.** Accettare o rifiutare una richiesta di spesa non tocca ciò che l'agente spende: il gateway non legge la richiesta né il tetto (`admin/agent-requests/page.tsx:58`).
- **Il progetto creato sparisce.** Chi crea un progetto non ne diventa membro (`projects/service.ts:106-116`), e la rilettura, che a chi non ha un mandato HR mostra solo i progetti di cui è membro, risponde «non trovato».
- **La matrice RACI scritta su una colonna e letta su un'altra.** La pagina dei processi del tenant conta le unità su `org_unit_process_tenant_process_id` (`processes/repository.ts:270-279`), mentre la pagina del responsabile di processo scrive su `org_unit_process_blueprint_process_id` (`organization-unit-processes/repository.ts:103-109`): ciò che si assegna non si rivede.
- **Si approva senza vedere che cosa.** Il dettaglio di un'approvazione mostra titolo, testo, stato e regola, e i comandi Approva, Rifiuta e Applica agiscono senza mostrare la risorsa che cambia (`approvals/[id]/page.tsx:114-124`).
- **Indicatori calcolati male.** Il raggiungimento degli obiettivi usa il valore importato e non le misure, ignora il verso (dove meno è meglio) e ignora il perimetro della squadra che pure calcola: un capo vede le medie di tutta la banca.

## I gruppi

I conti qui sono quelli finali, con il ripasso dei criteri nati durante il collaudo; per questo sono più alti di quelli dei rapporti di gruppo, che sono la fotografia del momento.

| gruppo | pagine | righe di difetto | gravi | medie | lievi |
|---|---|---|---|---|---|
| DASHBOARD › Azienda | 3 | 168 | 12 | 86 | 70 |
| ORGANIZZAZIONE | 33 | 1.455 | 152 | 590 | 713 |
| GESTIONE DELLE PERSONE | 53 | 2.564 | 309 | 1.193 | 1.062 |
| AGENTI E ASSISTENTI | 9 | 303 | 29 | 142 | 132 |
| SICUREZZA E CONFORMITÀ | 6 | 254 | 33 | 96 | 125 |
| IL MIO SPAZIO | 28 | 1.180 | 39 | 432 | 709 |
| **Totale** | **132** | **5.924** | **574** | **2.539** | **2.811** |

Le pagine con più righe gravi: Analisi organizzativa (16), Panoramica della formazione (14), Grafo delle competenze (13), Indicatori di prestazione (13), Analisi retributiva (13), Approvazioni dei progetti (12), Panoramica azienda (11), Previsioni (11), Carriera e successione (11), Tavole di rimpiazzo (11), Retribuzioni e premi (11). Le più solide, per quota di criteri rispettati su quelli applicabili: Backstage, Cockpit, Le mie richieste, Accessi degli agenti, Le mie notifiche, Riepilogo settimanale, I miei sondaggi, Dati di riferimento. Le più deboli: Grafo delle competenze, Mappa delle competenze, Retribuzioni e premi, Tassonomia delle competenze, Panoramica della formazione, Annunci, Occupazioni compatibili, Quote delle competenze per gruppo.

## Le cause comuni

Le 186 classi di difetto si raccolgono in dieci cause comuni. Il piano di correzione è ordinato su queste, non pagina per pagina, perché ognuna si corregge in pochi punti del codice.

| causa | pagine | righe | gravi | medie | lievi | classi principali |
|---|---|---|---|---|---|---|
| M1 Pagine-inventario | 130 | 1.354 | 218 | 673 | 463 | elenco senza sintesi (456), misura senza valore per decidere (343), configurazione come elenco (142), fotografia senza andamento (85) |
| M2 Agenti assenti | 130 | 769 | 91 | 391 | 287 | nessun segnale degli agenti (270), segnale senza giudizio di utilità (117), segnali non pertinenti (72), nessun registro delle modifiche (63) |
| M3 Perimetro non dichiarato | 107 | 364 | 25 | 131 | 208 | perimetro non dichiarato (180), mandato di piattaforma senza tenant (42), catalogo senza scelta del tenant (39), catalogo del modello fra le pagine operative (30) |
| M4 Sorelle disarmoniche e doppioni | 130 | 438 | 22 | 225 | 191 | rami sorelli disarmonici (59), pagina doppione (54), titolo diverso dalla voce (50), ramo dei progetti clonato dai processi (41) |
| M5 Etichette e lingua | 132 | 1.042 | 59 | 328 | 655 | etichetta che inganna (174), regola chiamata agente (147), voci senza iniziali maiuscole (111), intestazioni di tabella maiuscole a 11 px (86) |
| M6 Dati persi o falsati | 131 | 708 | 94 | 363 | 251 | dato disponibile non usato (149), dato calcolato e scartato (121), tabella senza paginazione (111), filtri dell'API non esposti (52) |
| M7 Interazioni | 129 | 695 | 20 | 313 | 362 | scheda che ripete la riga (180), tabella senza ricerca né ordinamento (98), rimando a una pagina senza il dato (82), scrittura senza conferma (71) |
| M8 Attese, vuoti ed errori | 130 | 319 | 3 | 32 | 284 | caricamento senza scheletro (130), vuoto senza motivo (97), errore grezzo dell'API (24), errore mostrato come vuoto (20) |
| M9 Grafici | 59 | 134 | 14 | 39 | 81 | grafico statico (38), stato senza colore di significato (28), tassonomia mostrata piatta (14), testo sotto soglia (12) |
| M10 Riservatezza | 51 | 101 | 28 | 44 | 29 | mandato tecnico sui contenuti HR (34), classe di dato non dichiarata (22), regola di riservatezza contraddittoria (20), destinatari non dichiarati (8) |

**M1, le pagine-inventario.** Quasi ogni pagina apre con una tabella o con contatori senza confronto, periodo né soglia, e non dice chi deve decidere che cosa. La Selezione è fatta di registri e non di code; la Calibrazione è un elenco di riunioni mentre l'API ha le discussioni con il giudizio prima e dopo; la Pianificazione dell'organico non contiene un piano; la Formazione obbligatoria di una banca non dice la norma. Il caso peggiore è quando il dato per rispondere esiste già, nel cockpit o nell'API, e la pagina non lo usa.

**M2, gli agenti assenti.** Il «Quadro degli agenti» è un solo componente (`quadro-insight.tsx`, `quadro/lenti.ts`, `lib/quadro-aree.ts`, `quadro/risoluzione.ts`) citato da 667 righe su 117 pagine. Sceglie i segnali per prefisso dell'indirizzo e non per pagina (tutte le pagine personali ricevono gli stessi segnali di `/me`); i segnali sono query SQL con la soglia scritta nel codice, ma il percorso «Risolvi» li presenta come «l'agente di area» (`quadro/risoluzione.ts:111`), contro la regola D9 di ADR-0063; nessun segnale si può giudicare utile o inutile; una verifica non eseguita conta come fatta. Mancano anche la scheda di ogni agente (ADR-0063 D2) e il registro di chi ha cambiato che cosa.

**M3, il perimetro.** Le pagine non dicono che cosa si sta guardando (la mia catena, tutta la banca, i soli miei dati), e in alcuni sottogruppi il perimetro dichiarato dal menu non si applica. Le pagine del mandato di piattaforma non chiedono il tenant; i cataloghi del modello (ESCO, ISCO, ATECO) stanno fra le pagine operative senza la scelta del tenant (I21).

**M4, le sorelle.** Pagine che fanno la stessa cosa in due modi, titoli diversi dalla voce del menu, il ramo dei progetti costruito copiando quello dei processi, comandi doppi per la stessa azione.

**M5, le etichette.** Etichette che dicono altro da ciò che la pagina calcola, lo stesso nome per concetti diversi e molti nomi per lo stesso concetto, testi tecnici e inglesi a video. Le 111 righe sulle iniziali maiuscole delle voci (NV-02) nascono quasi tutte da una funzione sola, `inizialeMaiuscola` in `(authenticated)/layout.tsx:546`, che alza solo la prima lettera.

**M6, i dati persi o falsati.** L'API calcola o restituisce un dato e la pagina lo scarta; tabelle costruite a mano senza paginazione che troncano in silenzio; filtri dell'API che la pagina non offre; confronti che ignorano il calendario (mesi diversi, ferie, festivi).

**M7, le interazioni.** La scheda che si apre su una riga ripete la riga invece di aggiungere; le tabelle non si cercano né si ordinano (il componente comune `data-table-panel.tsx` è citato da 330 righe su 69 pagine); scritture al clic senza conferma; lo stato della pagina (filtri, scheda aperta) non sta nell'indirizzo.

**M8, le attese.** Caricamenti senza scheletro, vuoti che non dicono perché, errori dell'API mostrati grezzi o come vuoto. Il componente comune è `stato-pagina.tsx` (96 righe su 89 pagine).

**M9, i grafici.** Grafici statici che non portano all'elenco, stati senza colore di significato, tassonomie gerarchiche disegnate piatte, testo sotto i 12 px.

**M10, la riservatezza.** Vedi in testa.

Un dato che pesa sul piano: 1.184 righe (su 131 pagine, 40 gravi) puntano a una manciata di componenti comuni (il quadro degli agenti, la tabella, lo stato della pagina, il guscio, l'intestazione, le schede, la modale, i grafici). Correggere quei componenti corregge un quinto dei difetti in tutte le pagine insieme.

## Confronto con il mercato

Messo accanto a Workday, SAP SuccessFactors e Visier, il frontend mostra meno di loro nello stesso spazio. Loro aprono la pagina con la risposta (che cosa è a rischio, chi deve decidere, da quanto è fermo), noi con il registro: Workday People Analytics mette in evidenza fattori principali, rischi e opportunità; nella selezione Workday e SAP mostrano i giorni di apertura e il tempo per stadio; SAP calibra con distribuzione contro linea guida e commento obbligatorio; Visier dichiara metodo e base storica delle previsioni di dimissione; SAP dà all'amministratore il controllo di salute della configurazione con gravità e correzione, e la traccia dei cambi; Workday tiene un registro degli agenti con stato, ciclo di vita, consumo e identità di ciascuno; Workday Help dà a ogni articolo del manuale categoria, pubblico, correlati e la domanda «ti è stato utile?». Le fonti, con la data di lettura, sono nelle schede.

Il punto originale di Heuresys è uno: mostrare alla persona i propri punteggi calcolati, con i fattori, in forma di allenatore (ADR-0031). Nessuno dei testi letti lo fa. È un vantaggio solo se si sistemano forma, verso e riservatezza, che oggi non reggono (VA-18, e il rilievo 2 in testa).

## Che cosa non è verificato, e quando si verifica

2.254 verdetti pagina×criterio (2.184 voci nei file dei verdetti) chiedono una misura che dal codice non si fa: 1.417 voci chiedono la pagina aperta (schermate a 1440, 1280 e 390 px, axe-core, console, tempi, domande all'assistente, login con persone di RTL), 767 una lettura in sola lettura dei dati di RTL (per esempio quante segnalazioni hanno il tenant vuoto, se i totali coincidono con le righe, se i livelli di prontezza sono credibili). La divisione è fatta sul testo della misura.

Per la scelta del 7/12 si fanno dopo le correzioni, nel collaudo con il browser sulle pagine corrette, perché le pagine cambieranno e misurarle ora vorrebbe dire misurarle due volte. Ogni voce è segnata NON-VERIFICATO, con la misura, la via (pagina aperta o dato) e il motivo; il registro le riporta nella colonna dell'evidenza. È l'ultima voce del piano.

## La lista dei criteri

Il collaudo ha fatto crescere la lista da 117 a 152 criteri: ogni classe di difetto nuova è diventata un criterio, con la sua origine. Il ripasso finale ha giudicato su tutte le pagine i 2.795 criteri nati dopo il giudizio della pagina, e non ne resta nessuno rinviato. Due confronti di mercato rimasti aperti (Manuale del dipendente, Sicurezza dell'account) li ho fatti alla chiusura.

## Controllo delle evidenze

Ogni citazione file:riga dei verdetti punta a un file del codice giudicato e a una riga che esiste: lo controlla lo strumento del registro, che alla chiusura è verde (`python3 scripts/qa-web/registro_collaudo.py docs/piani/collaudo-frontend_20261207 --base ../anteprima-a017 --chiusura`). Ho riletto io nel codice i rilievi gravi a campione in ogni gruppo e tutti quelli nuovi del ripasso: uno solo non reggeva ed è stato corretto (l'obiettivo di carriera è letto dal fascicolo aperto da chi gestisce, non dalla persona). Gli agenti che leggevano più file insieme hanno citato righe spostate nel gruppo ORGANIZZAZIONE: da allora il metodo lo vieta e lo strumento le rifiuta.

COLLAUDO CHIUSO — 132/132 pagine giudicate con 152/152 criteri, nessun criterio rinviato né da verificare; le misure a pagina aperta e sul dato sono la voce finale del piano.
