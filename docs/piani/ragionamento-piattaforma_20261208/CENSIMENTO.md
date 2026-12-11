---
dominio: prodotto-visione
natura: esito
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Censimento completo, dal codice e dal modello dei dati, di ogni punto in cui advanced e il datastore giudicano, propongono, contano, filtrano o rispondono, con la copertura del contesto della persona e la qualità dei dati per dominio.
---

# Censimento dei punti di ragionamento e qualità dei dati

Primo esito del lavoro «Ripensare il ragionamento della piattaforma», chiesto da Enzo l'8 dicembre 2026. Fotografia del codice di heuresys-advanced al commit 23d6863 (main dell'8/12) e di heuresys-datastore al commit 6383c4c; dati misurati in sola lettura sulla produzione (database `heuresys_advanced`, tenant RTL Bank) fra le 02:00 e le 03:20 UTC. Nessun codice cambiato.

## In breve

La piattaforma ha 1.210 punti fra rotte, viste, funzioni, timer, strumenti degli agenti, calcoli nelle pagine e verbi del datastore; 446 di questi producono un giudizio, una proposta, un aggregato, un filtro o una risposta. Il difetto di fondo è uno solo e si ripete ovunque: i giudizi non partono da chi è la persona né da che cosa serve all'azienda. Dei 78 giudizi e proposte che riguardano una persona o una squadra, 32 non usano nessun dato della persona e solo 8 ne usano tre o più; nessuno mette insieme storia, livello, valutazioni, obiettivi, competenze e peso nell'azienda, e nessuno legge le aspirazioni. Il bisogno dell'azienda (posizioni che si liberano, criticità, risultati di business) entra in 28 punti su 241, la base dei dati o l'incertezza è dichiarata in 47. In 229 punti su 241 la squadra ha trovato almeno un difetto concettuale. I dati sotto hanno una profondità media di 1,9 su 5 e una completezza di 1,9 su 5: molte serie sono una sola fotografia, e mancano interi domini che una banca retail ha per obbligo.

## Come è stato fatto

Metodo scelto: un coordinatore e undici specialisti in parallelo (Opus 5.5, sforzo alto), perché il lavoro chiede competenze diverse e una copertura completa che una sessione sola non regge. Cinque specialisti hanno misurato la produzione (esperto HR di banca, analista dati, architetto AI, prodotto, segugio delle incoerenze); cinque analisti hanno letto il codice di ogni punto, con una riga per punto e nessuna esclusione; uno ha valutato la qualità del database tabella per tabella. I rapporti sono in `rapporti/`, le query in `misure/`, il censimento in `censimento.tsv`, la qualità per tabella in `qualita_dati_tabelle.tsv`.

L'universo non è stato scelto per argomenti ma estratto dal codice: tutte le rotte registrate in `apps/api/src/app.ts` (871 estratte, 64 doppioni dell'estrazione tolti perché due file registrano più gruppi di rotte: 807 reali), tutte le viste e funzioni SQL definite nelle migrazioni (99 viste e 86 funzioni, tolte 7 voci che l'estrazione aveva preso per oggetti), i 14 timer che producono contenuti, i 64 strumenti, prompt e applet degli agenti e dell'assistente, 27 calcoli fatti nelle pagine web, i 113 verbi del datastore.

Ogni punto ha: natura, dominio, chi lo guarda, di chi parla, quali dati della persona usa davvero (storia, livello, valutazioni, obiettivi, competenze, peso, aspirazioni), se considera il bisogno dell'azienda, se dichiara base e incertezza, i difetti trovati, e la domanda per il collaudo cieco. La colonna sul perimetro del tenant è stata compilata in modo non uniforme dagli analisti (alcuni hanno letto «separa i dati dei tenant», altri «usa il profilo di settore») e qui non si usa; la pertinenza al tenant è misurata nella proposta del thread coerenza (PR #784).

## I numeri

| Natura | Punti |
|---|---|
| Scrittura semplice | 332 |
| Tecnico (accessi, salute, esportazioni) | 233 |
| Dettaglio (legge un record così com'è) | 199 |
| Filtro o ricerca (sceglie che cosa mostrare e a chi) | 205 |
| Aggregato (conteggio, indicatore, tendenza) | 72 |
| Proposta (raccomandazione, candidati, scenario) | 61 |
| Giudizio (punteggio, classe, prontezza, rischio, previsione) | 58 |
| Scrittura derivata (salva un valore che altri leggono come giudizio) | 41 |
| Risposta (testo dell'assistente o di un agente) | 9 |
| Totale | 1.210 |

Punti che ragionano: 446 (filtri, aggregati, proposte, giudizi, scritture derivate, risposte); senza i filtri, il nucleo è di 241.

| Origine | Punti | di cui ragionano |
|---|---|---|
| Rotte API di advanced | 807 | 281 |
| Verbi del datastore | 113 | 51 |
| Viste SQL | 99 | 21 |
| Funzioni SQL | 86 | 16 |
| Strumenti, prompt e applet degli agenti | 64 | 39 |
| Calcoli nelle pagine web | 27 | 27 |
| Timer notturni | 14 | 11 |

Chi guarda i 446 punti che ragionano (un punto può servire più figure): HR 281, piattaforma 160, capo 135, persona 76, vertice 54, agente 15. Il capo e il vertice hanno pochi punti pensati per loro: la maggior parte delle viste del capo sono le stesse dell'HR ristrette al perimetro, senza una domanda propria.

Quali dati della persona usano i 241 punti del nucleo: competenze 31, storia 18, valutazioni e potenziale 17, obiettivi raggiunti 16, livello CCNL o fascia 14, peso nell'azienda 8, aspirazioni 0; nessuno in 122 punti.

## Per dominio

Colonne: punti in tutto; punti che ragionano; nucleo (senza i filtri); fra i punti del nucleo che parlano di una persona o di una squadra, quanti usano almeno un dato della persona; quanti considerano il bisogno dell'azienda; quanti dichiarano base o incertezza; qualità dei dati del dominio da 0 a 5 per coerenza, integrità, profondità e completezza (n.m. non misurato, n.a. non applicabile, trattino se il dominio non ha tabelle proprie).

| Dominio | Punti | Ragionano | Nucleo | Con dati della persona | Con bisogno dell'azienda | Con base o incertezza | Qualità C/I/P/K |
|---|---|---|---|---|---|---|---|
| Consolidamento del tenant | 140 | 50 | 31 | - | 3 | 9 | - |
| Organizzazione | 66 | 33 | 19 | - | 3 | 2 | 2/3/1/2 |
| Assistente e agenti | 69 | 32 | 19 | 0 su 3 | 2 | 4 | - |
| Cataloghi e tassonomie | 116 | 31 | 11 | - | 0 | 0 | 2/3/n.a./3 |
| Processi | 74 | 29 | 13 | 0 su 1 | 2 | 2 | 3/3/1/2 |
| Competenze | 45 | 28 | 18 | 6 su 8 | 6 | 6 | 2/3/3/2 |
| Successione | 34 | 24 | 21 | 4 su 11 | 3 | 4 | 2/3/1/2 |
| Obiettivi e KPI | 54 | 23 | 9 | 2 su 2 | 1 | 0 | 1/2/2/1 |
| Carriera e mobilità | 48 | 23 | 14 | 11 su 13 | 0 | 0 | 2/2/1/1 |
| Formazione | 57 | 21 | 8 | 3 su 6 | 0 | 0 | 2/3/4/3 |
| Rischio di uscita e clima | 40 | 17 | 9 | 4 su 4 | 0 | 5 | 1/3/2/1 |
| Posizione e ruolo | 39 | 14 | 6 | - | 0 | 0 | 2/3/2/2 |
| Tempo e presenze | 18 | 13 | 10 | 2 su 6 | 0 | 1 | 3/3/5/3 |
| Retribuzione e fasce | 20 | 13 | 6 | 2 su 2 | 1 | 1 | 2/3/4/2 |
| Prestazione e valutazioni | 28 | 13 | 5 | 5 su 5 | 0 | 1 | 2/3/2/1 |
| Contratto e CCNL | 16 | 12 | 12 | 3 su 4 | 0 | 2 | 1/3/1/2 |
| Scenari e previsioni | 20 | 12 | 9 | 0 su 4 | 4 | 4 | - |
| Cruscotti e insight | 22 | 10 | 8 | 2 su 3 | 2 | 4 | - |
| Selezione | 32 | 10 | 2 | 1 su 1 | 0 | 1 | 2/3/n.m./2 |
| Carico e attività | 25 | 8 | 2 | 0 su 2 | 1 | 0 | 3/4/n.m./2 |
| Piattaforma | 85 | 8 | 0 | - | 0 | 0 | - |
| Riservatezza e GDPR | 33 | 7 | 1 | - | 0 | 1 | 4/4/n.m./3 |
| Accessi e permessi | 90 | 5 | 3 | 1 su 3 | 0 | 0 | 4/4/n.m./4 |
| Conformità e vigilanza | 8 | 4 | 2 | - | 0 | 0 | 2/3/1/1 |
| Welfare e benefit | 2 | 2 | 2 | - | 0 | 0 | 4/4/2/2 |
| Anagrafica della persona | 15 | 2 | 0 | - | 0 | 0 | 3/4/2/2 |
| Progetti | 14 | 2 | 1 | - | 0 | 0 | 3/3/1/1 |
| Sicurezza ed emergenze | 0 | 0 | 0 | - | - | - | nessuna tabella |

Lettura: i domini con più ragionamento (consolidamento, organizzazione, cataloghi, processi) sono quelli più lontani dalla persona; quelli dove la persona conta di più (carriera, prestazione, rischio di uscita, retribuzione, contratto) hanno pochi punti, quasi mai con il bisogno dell'azienda o con l'incertezza dichiarata, e poggiano sui dati più deboli. Conformità e vigilanza, sicurezza ed emergenze, welfare e progetti per una banca sono domini obbligatori e qui quasi non ragionano.

## Qualità del database

358 tabelle e 100 viste nello schema `sys`, 637.948 righe, 358.683 di RTL; 38 tabelle vuote (fra cui valutazioni d'uscita, previsioni di attrition, piani dell'organico). Medie sui domini: coerenza 2,4, integrità 3,1, profondità 1,9, completezza 1,9. L'integrità referenziale regge (nessun ciclo nella catena, nessun doppio titolare, nessun titolare cessato); la debolezza vera è la profondità e la completezza regolamentare.

- Profondità: solo cedolini (40 mesi), presenze (41 mesi) e straordinari sono serie mensili per persona. Talento, rischio di uscita e piani di carriera sono una fotografia sola; i KPI coprono 2 periodi; il clima è fermo al 24 gennaio 2025; la cronologia della persona non può più crescere, perché la scrive solo l'import chiuso da ADR-0038 (nessun trasferimento o promozione approvata genera un evento).
- Storia falsa: l'82% delle persone risulta nella posizione attuale dal 4 agosto 2026, una data di riassetto; 48 incarichi iniziano prima dell'assunzione (la Direttrice Generale risulta in carica dal 2006 ed è assunta nel 2014); 169 passaggi su 170 riguardano posizioni senza fascia; i 156 «cambi di livello» del 15 aprile 2026 sono una correzione dei dati.
- Una verità per concetto manca: la prontezza alla successione sta in cinque fonti e dove due coesistono si contraddicono 5 volte su 6; il rischio di uscita in tre (una non ha nessun «alto», un'altra ne ha 13); la posizione critica ha quattro definizioni (38, 11, 21 posizioni e quella del datastore); i capi hanno tre alberi diversi per 41 persone su 158.
- Valori sintetici trattati come veri: 156 profili «personali» si riducono a 13 vettori distinti; 568 valutazioni usano 12 testi di punti di forza; 2.189 obiettivi hanno 76 titoli e nessuno è legato a un obiettivo superiore; i 20 quadri QD2 guadagnano tutti 70.000 euro; 56 retribuzioni su 156 sono fuori dalla fascia della posizione; tutte le 3.061 assegnazioni di formazione sono «obbligatorie»; 40 ore settimanali per tutti contro le 37,5 del CCNL del credito; tutti i 176 contratti sono a tempo indeterminato mentre 16 persone sono part-time nel rapporto.
- Residui del sistema vecchio: marcatori legacy in 92 tabelle per 164.590 righe; tutte le 248 misure KPI vengono dall'import.
- Stati mai chiusi: 620 obiettivi scaduti ancora in corso, 782 tappe su 1.000, 569 autovalutazioni su 570 mai iniziate, 60 rapporti attivi con fine contratto passata.
- Dati scritti nel codice: l'identificativo di RTL e l'organico atteso (158) dentro alcune viste, due utenze di piattaforma dentro una vista di controllo, i giorni di ferie e permessi fissi per tutti i tenant in una funzione.

Carenze che limitano il ragionamento, per priorità (dettaglio e ondate di arricchimento nel rapporto DQ):

1. Vigilanza bancaria: personale più rilevante e remunerazione variabile secondo le regole europee, requisiti di professionalità e onorabilità, rotazione nelle aree a rischio, funzioni di controllo (indicate in 4 unità su 40), reclami, rilievi di audit, conflitti d'interesse.
2. Abilitazioni regolamentari come tipo con scadenza (IVASS assegnato a nessuno, OAM assente, 364 certificazioni scadute su 1.125) e obblighi formativi ricavati dal ruolo.
3. Peso nel business: nessun KPI per unità (0 su 40), nessun risultato commerciale per filiale o direzione, peso economico su 0-6 posizioni su 167, budget e costo del personale per unità non esposti (ricavabili dai cedolini).
4. La voce della persona: aspirazioni e piano di sviluppo vuoti in 570 valutazioni su 570, mobilità geografica e lingue assenti, esperienze precedenti all'assunzione non usate.
5. Le uscite: 16 cessati senza valutazione d'uscita né motivo, quindi nessun modello di rischio è verificabile.
6. Sicurezza sul lavoro e squadre di emergenza: nessuna tabella (si intravedono solo nelle certificazioni).

## Il collaudo cieco

Delle 446 voci che ragionano, 271 hanno già la domanda (263 distinte) da porre a un agente che non conosce il codice; le altre sono filtri tecnici o cataloghi di piattaforma. Chi le pone: HR 162, capo 108, piattaforma 73, persona 58, vertice 41, agente 11. Per la decina di persone RTL scelte (vertici, quadri, aree professionali, filiale e sede) le domande si raggruppano per punto di vista e per dominio, così che l'agente cieco risponda all'intera gestione della persona e non a quattro argomenti; le domande si riconducono alle 23 domande canoniche dell'allegato tecnico (`PROPOSTA.md`, sezione 4.2, con l'assegnazione di ogni punto in `copertura_famiglie.tsv`), e la soglia per superare il collaudo è scritta nella sezione 6 dello stesso allegato.

## Che cosa viene dopo

Il documento di sintesi (`PROPOSTA.md` in questa cartella) mette insieme il catalogo degli errori concettuali con le loro cause, il modello di ragionamento di arrivo (contesto della persona, di chi guarda, del tenant e del business; previsione; proposte motivate; equità e riservatezza), il riesame delle due proposte rimaste senza decisione (architettura unica della PR #784 e Occupazioni compatibili) e le ondate. Nessun codice prima del sì di Enzo.
