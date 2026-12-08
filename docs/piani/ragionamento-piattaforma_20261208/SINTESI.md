---
dominio: prodotto-visione
natura: piano
stato: vivo
aggiornato_il: 2026-12-08
sintesi: In due pagine per Enzo, perché Heuresys oggi ragiona male in tutta la piattaforma, che cosa cambiamo (otto mosse, sei famiglie di decisione, 23 domande canoniche), in quale ordine di giri e che cosa serve decidere.
---

# Ripensare il ragionamento della piattaforma: sintesi per Enzo

8 dicembre 2026. Il dettaglio, le cifre con la loro fonte e le query sono nell'allegato tecnico (`PROPOSTA.md`), nel censimento (`CENSIMENTO.md`) e nei sei rapporti in `rapporti/`. La proposta è stata riletta da un revisore indipendente (Fable) prima di arrivarti, e corretta sui suoi rilievi. Nessun codice è cambiato.

## La tesi

Oggi Heuresys risponde alla domanda sbagliata. Cerca ciò che somiglia o ciò che c'è in catalogo, e non ciò che una persona, il suo capo o la banca devono decidere. Succede in tutta la piattaforma, non in alcune pagine: lo abbiamo misurato su 1.210 punti del codice e su tutte le 158 persone di RTL. Le ragioni sono quattro: i dati di RTL si contraddicono; i giudizi non sanno chi è la persona, chi sta guardando e che cosa serve alla banca; nessun giudizio guarda l'effetto sul resto dell'azienda; nessun giudizio sa dire «non so» né controlla se aveva ragione. Proponiamo di rifare il ragionamento una domanda alla volta, e di misurare ogni passo contro un consulente esterno che non conosce la piattaforma. Il primo confronto te lo portiamo prima di toccare il codice.

## Un esempio: Longo, Yuri, cassiere di filiale

Prima, cioè oggi. La pagina gli propone tre volte «Gestore Piccole Imprese» come occupazione compatibile, perché il suo profilo somiglia a quello di altri. Gli assegna gli obiettivi «Contenimento cost/income di area» e «Crescita raccolta gestita», che non dipendono da un cassiere. Gli mostra il suo rischio di uscita, 41,7, con i fattori. Non dice a nessuno che il corso antiriciclaggio, obbligatorio per il suo ruolo, non risulta fatto.

Dopo, cioè come dovrebbe rispondere. A lui: «Sei cassiere a Milano Porta Roma, con valutazioni stabili attorno a 3,9 in quattro cicli e un potenziale che la revisione dei talenti giudica alto. Prima cosa: il corso antiriciclaggio, obbligatorio per il tuo ruolo, non risulta fatto. La crescita naturale è Consulente Clientela: ti servono l'abilitazione IVASS e l'aggiornamento MiFID, e il tuo direttore può proporti l'affiancamento in consulenza. Orizzonte realistico 12-18 mesi.» Al suo direttore di filiale: chi della squadra è pronto per la consulenza, quanti posti si liberano e chi copre la cassa se Longo cresce. All'HR: che 35 persone di rete su 67 non hanno l'antiriciclaggio assegnato.

## Che cosa non va, su quattro piani

I fatti. L'82% delle persone risulta nella posizione attuale dal 4 agosto 2026, che è la data di un riassetto e non quella vera: la piattaforma usa quella data come storia della persona.

Il contesto. Dei 78 punti del codice che parlano di una persona o di una squadra, 22 non usano nessun suo dato (altri 10 non sono classificabili) e solo 8 ne usano tre o più; nessun giudizio legge le aspirazioni.

Il sistema. Nessun giudizio guarda l'effetto sul resto dell'azienda: lo scenario di successione porterebbe il capo dell'Antiriciclaggio alla Direzione Generale senza chiedersi chi copre l'Antiriciclaggio, né se una funzione di controllo possa andarci.

Il metodo. Il rischio di uscita non può mai arrivare ad «alto» (il massimo calcolato è 46,2 contro una soglia di 65), mentre 7 persone sono uscite in 12 mesi: un numero che non può dire niente viene mostrato come se dicesse qualcosa.

Perché è successo: ogni modulo è nato attorno alla tabella che aveva e non attorno a una domanda; nessun concetto ha un proprietario; i dati di RTL sono stati generati una tabella alla volta, senza un modello della banca; un lavoro si chiudeva quando la pagina mostrava dati, mai quando un esperto diceva che la risposta era giusta. Da qui una regola nuova: un punto che ragiona è finito solo quando ha la sua domanda dichiarata, i suoi casi di prova e il confronto cieco superato.

## Che cosa cambiamo

Ogni risposta, in una pagina, in un cruscotto o da un agente, segue lo stesso scheletro in otto mosse: la domanda di chi guarda; i fatti con la loro qualità; i vincoli che non si possono violare; le opzioni; l'effetto di ogni opzione sul resto dell'azienda; ciò che non si sa; la proposta con il primo passo; l'esito, registrato e verificato. Le decisioni sono di sei famiglie: su una persona; sulla copertura di un posto o di un bisogno; su obblighi e scadenze; sulla struttura; sulla diagnosi di che cosa non va; sulla cura dei dati del tenant. Le 23 domande canoniche di queste famiglie coprono 235 dei 241 punti del codice che ragionano; i 6 rimasti sono manutenzione tecnica.

I numeri li calcola il codice; il giudizio fra le opzioni lo fa l'agente. Il Capo ghost competente confronta almeno due strade, sceglie, spiega e cita, convoca gli altri Capi quando la domanda tocca più unità, e ogni settimana porta alla persona che serve al massimo tre cose, in ordine di effetto sulla banca. Le regole di settore (per RTL il contratto del credito e la vigilanza) arrivano dal modello di settore del datastore come dati, così un tenant di un altro settore non costa lavoro nuovo.

## In che ordine: giri che consegnano qualcosa ogni volta

| Giro | Che cosa | Che cosa vedi alla fine | Sessioni |
|---|---|---|---|
| 0 | Misura di partenza: il consulente cieco e la piattaforma sulle stesse persone | Una scheda per persona con le due risposte e il punteggio | 1-2 |
| 1 | Togliere il danno: spegnere i numeri falsi, correggere tre difetti di riservatezza e il canale delle segnalazioni | Le pagine senza i numeri falsi, con l'elenco di ciò che è stato spento | 2 |
| 2 | La banca coerente: storia di RTL rigenerata da un modello unico della banca | Le stesse schede con dati che non si contraddicono | 3-4 |
| 3 | Crescita e successione | La stessa domanda vista da persona, capo, HR e Direzione; confronto cieco | 4-5 |
| 4 | In regola: obblighi, abilitazioni, formazione normativa | «Che cosa devo fare per essere in regola», per persona, squadra e banca | 3 |
| 5 | Chi rischiamo di perdere e quanto costa | Vista per capo e HR | 3 |
| 6 | Obiettivi e risultati dell'unità | Vista per capo filiale e Direzione | 3 |
| 7 | Organico e scenari | Uno scenario commentato per la Direzione; confronto cieco finale | 3 |

In tutto 22-25 sessioni, più delle 17-19 stimate nella prima stesura, ma ogni giro si chiude con una dimostrazione dal vivo e un numero (domande superate su domande poste), e dopo ogni giro puoi fermare, cambiare l'ordine o proseguire. Ciò che non serve a nessuna domanda canonica si spegne invece di essere rifatto.

Il collaudo cieco segue la tua regola, con cinque protezioni: dieci persone note e dieci estratte a sorte, con il risultato che conta sulle seconde; la risposta giusta nascosta nel modello della banca; una griglia scritta prima e una persona che rilegge un quinto dei giudizi; la stessa riservatezza per il consulente cieco; domande legate a una decisione e a una data, con trappole. Si passa con zero errori su fatti, vincoli e riservatezza, e con la piattaforma pari o migliore in almeno l'85% dei confronti sulle persone estratte a sorte.

## Che cosa serve da te

Quattro scelte, ognuna con la mia raccomandazione, nelle schede del thread: il metodo e l'ordine dei giri; Occupazioni compatibili (raccomando di toglierle a tutti come proposta di carriera, perché un mestiere di catalogo non è un posto in RTL); i dati di RTL (raccomando di rigenerarli da un modello unico della banca invece di rattopparli); le valutazioni automatiche su rischio, prontezza e previsione (raccomando di spegnerle per tutti finché non superano una prova). Due cose arriveranno dopo, quando servono: l'ADR che fa decidere il punto di vista dalla posizione invece che dal permesso, e la verifica del responsabile della protezione dei dati su ciò che la persona vede delle valutazioni automatiche che la riguardano.
