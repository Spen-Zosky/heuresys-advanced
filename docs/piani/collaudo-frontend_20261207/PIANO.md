---
dominio: qualita-verifica
natura: piano
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Piano di correzione del frontend advanced dopo il collaudo B del 2026-12-07 - sei onde ordinate per causa comune (riservatezza, dati falsi, perimetro, doppioni, risposta in testa con gli agenti, componenti comuni) più il collaudo finale con il browser; proposta da approvare.
---

# Piano di correzione del frontend, per cause comuni

Che cos'è: la proposta di correzione dei 5.924 difetti del collaudo B (`RAPPORTO.md`), ordinata per causa comune e non per pagina. Nessuna correzione è stata fatta: il piano parte con il sì di Enzo.

Che cosa non si chiude in questa sessione: tutto il piano. Questa sessione ha chiuso il collaudo dal codice. Servono Enzo: il sì al piano; le scelte della voce P4b (quali pagine sorelle fondere, perché cambia la sidebar v7 che ha approvato); nel collaudo finale (P7), il giro con il login di persone di RTL, perché la password comune non è disponibile ai thread.

Come si prova ogni voce, sempre allo stesso modo: una prova nuova vista rossa prima e verde dopo; l'anteprima dal vivo (ADR-0068) con il login di una persona di RTL che ha il ruolo toccato; il collaudo B rifatto sulle pagine toccate, con lo strumento del registro, in cui le classi corrette passano da DIFETTO a OK; per i numeri, la lettura in sola lettura dei dati di RTL che dà lo stesso valore della pagina.

Come si rilascia, dalle regole del repo: una voce con migrazioni va da sola, con la prova della catena intera su una copia della produzione (`bash db/scripts/ci-rehearsal.sh --from-prod`); le modifiche piccole senza migrazioni pronte insieme passano la CI insieme (onda unica); il rilascio è `bash scripts/rilascia.sh <sha>` con CI verde e backup verificato.

## Le voci

| id | causa | che cosa | chi | fatta quando | stato |
|---|---|---|---|---|---|
| P1.1 | M10 | Le segnalazioni di illeciti hanno l'azienda: il canale pubblico la riceve dall'indirizzo, ogni lettura filtra, le righe con il tenant vuoto si attribuiscono | thread | il custode di un tenant non legge le segnalazioni dell'altro; quadro ed elenco contano lo stesso numero | proposta |
| P1.2 | M10 | «Le mie analisi» legge solo le valutazioni comunicate | thread | una persona con valutazione non comunicata non la vede in nessuna pagina personale | proposta |
| P1.3 | M10 | TENANT_ADMIN perde i permessi sui contenuti HR (dati personali, offerte, retribuzioni, scenari, valutazioni, successione, salute organizzativa) | thread | con il login dell'amministratore tecnico di RTL quelle rotte rispondono 403 e le pagine non compaiono | proposta |
| P1.4 | M10 | La matrice dei ruoli mostra solo i permessi in vigore | thread | la matrice coincide con la cache dei permessi per ogni ruolo | proposta |
| P1.5 | M10 | Retribuzioni, straordinari e presenze: solo i mandati che le possono vedere; perimetro vuoto vuol dire niente, non tutto | thread | un PROCESS_OWNER non legge compensi; un capo senza unità vede solo la sua squadra | proposta |
| P1.6 | M10 | Prestazioni: il responsabile non vede la propria valutazione da capo; il mandato HR non vede le non comunicate | thread | stesso esito della pagina personale per ogni ruolo | proposta |
| P1.7 | M10 | Livelli contrattuali: conteggi per livello, nomi solo nella propria catena | thread | chi ha solo `organization_unit:read` non legge nomi con il livello | proposta |
| P2.1 | M2 | Una verifica che non gira per il perimetro di chi guarda dice «non verificato», non verde | thread | un capo non vede più «Ogni utenza attiva ha un ruolo» se la verifica non è girata | proposta |
| P2.2 | M6 | La decisione sulla spesa degli agenti vale: il gateway legge richiesta e tetto | thread | una spesa rifiutata non parte | proposta |
| P2.3 | M6 | Chi crea un progetto ne diventa membro | thread | il progetto appena creato si apre | proposta |
| P2.4 | M6 | La matrice RACI si scrive e si legge sulla stessa colonna | thread | ciò che si assegna nel responsabile di processo si rivede nei processi del tenant | proposta |
| P2.5 | M6 | Si approva vedendo la risorsa che cambia | thread | il dettaglio dell'approvazione mostra prima e dopo | proposta |
| P2.6 | M6 | Numeri falsati: indicatori dalle misure con il verso e il perimetro, «Persone» senza ex dipendenti, confronti con il calendario, tabelle paginate dal server | thread | ogni numero corretto coincide con la lettura dei dati di RTL | proposta |
| P3.1 | M3 | Ogni pagina con dati dice che cosa si sta guardando (perimetro, quante persone, classe di dato) e lo applica | thread | la stessa pagina con tre ruoli di RTL dichiara tre perimetri e numeri coerenti | proposta |
| P3.2 | M3 | Le pagine del mandato di piattaforma chiedono il tenant; i cataloghi del modello escono dalle pagine operative | thread | nessuna pagina operativa mostra righe di un altro tenant o di tutte le industrie | proposta |
| P4a | M4 | Titoli uguali alla voce del menu, schede e larghezze armonizzate fra sorelle | thread | nessuna riga delle classi titolo-diverso-dalla-voce e rami-sorelli-disarmonici | proposta |
| P4b | M4 | Fondere i doppioni e riprogettare il ramo dei progetti (13 scelte, sotto) | Enzo sceglie, thread esegue | ogni scelta fatta e applicata | serve Enzo |
| P5.1 | M1 | Un componente comune di sintesi in testa: la domanda della pagina, tre-cinque numeri con confronto, periodo e soglia, chi deve decidere, il rimando all'elenco già filtrato | thread | il componente esiste ed è provato su una pagina pilota | proposta |
| P5.2 | M1, M6 | La sintesi pagina per pagina, sottogruppo per sottogruppo, con i dati che l'API già calcola e la pagina scarta | thread, anteprima a Enzo per sottogruppo | ogni sottogruppo approvato in anteprima | proposta |
| P5.3 | M2 | Gli agenti nelle pagine: segnali per pagina, «regola» dove non ragiona un modello, giudizio utile o inutile salvato, scheda di ogni agente, registro delle modifiche | thread | sulle pagine pilota ogni segnale è pertinente e il giudizio si salva | proposta |
| P6 | M5, M7, M8, M9 | Componenti comuni in onde uniche: maiuscole delle voci, glossario, tabella, scheda di riga, conferme, stato della pagina, grafici | thread | le classi della causa a zero nel collaudo B rifatto | proposta |
| P7 | tutte | Collaudo finale: B sulle pagine toccate, poi A con il browser sulle 2.254 misure rimandate | thread ed Enzo (login di RTL) | registro di chiusura verde con zero NON-VERIFICATO | proposta |

L'ordine è quello delle onde: prima ciò che espone o dice il falso (P1, P2), poi il perimetro su cui poggiano i numeri (P3), poi le scelte su quali pagine restano (P4), solo dopo la risposta in testa e gli agenti (P5), che si costruiscono sulle pagine che sopravvivono e sui numeri giusti. P6 corre in parallelo da P3 in poi, perché tocca componenti comuni senza migrazioni. P7 chiude.

## Onda 1 — Riservatezza (M10)

**Causa nel codice.** Tre radici. L'elenco dei permessi di TENANT_ADMIN nasce prima di ADR-0067 (migrazioni 000186, 000210, 000427, 000524) e nessuno l'ha rivisto. Le regole di lettura sono scritte pagina per pagina e non sempre uguali (la pagina personale filtra le valutazioni comunicate, le analisi no; la cache esclude i permessi ritirati, la matrice no). Il canale pubblico delle segnalazioni non conosce l'azienda.

**Correzione.** P1.1: il canale pubblico riceve l'azienda dall'indirizzo (`whistleblowing/service.ts:49`); l'elenco e il conteggio filtrano per tenant (`whistleblowing/repository.ts:85-88`, `:131-144`); le righe con il tenant vuoto si contano prima, e si attribuiscono con elenco esplicito e giornale di ritorno. P1.2: in `me/repository.ts:675-677` lo stesso filtro di `:466-471`. P1.3: una migrazione nuova ritira (data di ritiro, non cancellazione, ADR-0035) i legami di TENANT_ADMIN sui contenuti HR, sull'elenco delle 34 righe della classe `mandato-tecnico-vede-contenuti-hr`; le pagine degli agenti chiedono un permesso che TENANT_ADMIN non ha. P1.4: in `auth/repository.ts:726-733` il filtro di `auth/cache-loader.ts:69-70`. P1.5: le tre analisi chiedono un permesso proprio o mascherano la classe COMPENSATION ai mandati non HR; in `analytics/repository.ts:370` e `:1014` la lista vuota restituisce niente. P1.6: in `performance-reviews/service.ts:32-44` il responsabile esce dal proprio perimetro per le proprie valutazioni, e il filtro di ADR-0036 §5 si applica ai mandati. P1.7: `hierarchy-levels` restituisce conteggi, e nomi solo nella catena di chi legge.

**Rischio.** Il ritiro dei permessi può togliere a TENANT_ADMIN qualcosa che gli serve davvero per il lavoro tecnico: prima si legge chi usa ogni permesso (`python docs/kb/tools/chi_sorveglia.py <permesso>`) e l'elenco dei permessi senza rotta. La catena delle migrazioni si riapplica a ogni deploy: il ritiro deve reggere alla riapplicazione di 000210 (prova G5). L'attribuzione delle segnalazioni è una scrittura sulla produzione: backup verificato prima, misura, guardia, post-condizione e giornale di ritorno.

**Prova.** Login con l'unico TENANT_ADMIN di RTL e con una persona che ha una valutazione non comunicata; due segnalazioni di prova su due tenant in una copia usa-e-getta; la matrice dei ruoli confrontata con la cache per ogni ruolo.

**Simulazione.** Deve essere vero: il rilascio di advanced riaperto da Enzo. Strumenti: migrazione con il numero dal governatore, `ci-rehearsal.sh --from-prod` sulla VM, `rilascia.sh`. Porta il risultato: il rilascio dalla VM. Va da sola perché ha migrazioni. Serve Enzo solo se l'elenco dei permessi da ritirare contiene un permesso tecnico che lui vuole lasciare.

## Onda 2 — Ciò che dice il falso (M2 e M6)

**Causa nel codice.** Verifiche escluse per il perimetro contate come fatte (`quadro/lenti.ts:449`, `:467`, `:183-186`); decisioni registrate che il server non applica (`admin/agent-requests/page.tsx:58`); scritture che non si rileggono (`projects/service.ts:106-116`; `processes/repository.ts:270-279` contro `organization-unit-processes/repository.ts:103-109`); comandi che agiscono senza mostrare l'oggetto (`approvals/[id]/page.tsx:114-124`); calcoli che ignorano verso, perimetro, stato dell'utenza e calendario.

**Correzione.** Le voci P2.1-P2.6 della tabella. Per P2.6 le tabelle costruite a mano passano alla paginazione del server (111 righe della classe `tabella-a-mano-senza-paginazione`) e un elenco troncato lo dice.

**Rischio.** I numeri cambiano su pagine che Enzo ha già visto: ogni cambio va detto nella nota di rilascio con il valore prima e dopo. P2.2 tocca il gateway degli agenti: va provato con una spesa rifiutata su una copia.

**Prova.** Per ogni numero corretto, la lettura dei dati di RTL in sola lettura che dà lo stesso valore della pagina: sono le misure sul dato già scritte nei verdetti NON-VERIFICATO delle stesse pagine.

**Simulazione.** Senza migrazioni salvo P2.4, se la colonna giusta va riempita: in quel caso P2.4 va da sola. Il resto passa in onda unica.

## Onda 3 — Perimetro dichiarato e applicato (M3)

**Causa nel codice.** Nessuna pagina ha un posto dove dire che cosa si guarda; il perimetro del sottogruppo del menu non arriva alla query in alcune pagine; il mandato di piattaforma vede tutti i tenant insieme; i cataloghi del modello stanno fra le pagine operative (I21).

**Correzione.** P3.1: una riga del perimetro nell'intestazione comune (`intestazione-pagina.tsx`) alimentata dal servizio di risoluzione del perimetro già esistente, con la classe di dato e, nei moduli personali, chi leggerà ciò che si scrive (le 30 righe lievi di M10). P3.2: il selettore del tenant per il mandato di piattaforma; i cataloghi del modello in Configurazione, con la sola vista del perimetro del tenant nelle pagine operative.

**Rischio.** L'intestazione è comune a tutte le pagine: un errore si vede ovunque. Si prova prima su tre pagine e si estende.

**Prova.** La stessa pagina con HRMS_MANAGER, un capo di catena e una persona di RTL: tre perimetri dichiarati, tre numeri coerenti con la lettura dei dati.

## Onda 4 — Sorelle e doppioni (M4)

**P4a, senza scelte.** Titolo della pagina uguale alla voce del menu, schede nell'indirizzo, stesse larghezze fra sorelle.

**P4b, le scelte di Enzo.** Ognuna cambia la sidebar v7 approvata. La proposta del collaudo è a destra.

1. Cockpit e Backstage: una sola casa del cockpit (la voce Cockpit), nel Backstage un rimando.
2. Panoramica azienda e Panoramica: da decidere con il lavoro sulla Panoramica, perché oggi si ripetono.
3. Stato della piattaforma e Salute del sistema: una pagina sola.
4. Cambi e Mobilità interna: una pagina dei cambi con il tipo nell'indirizzo.
5. Competenze per unità e per categoria: una pagina con il selettore.
6. Percorsi formativi: una voce, senza la scheda doppia nella Panoramica della formazione.
7. Valutazioni: cicli, valutazioni, calibrazione e valutazioni a più voci in una pagina con schede, oppure pagine senza sovrapposizioni.
8. Carriera, successione e tavole di rimpiazzo: lo stesso.
9. Proposte retributive: una sola casa, i cicli di merito con le loro proposte.
10. Il mio spazio: una pagina delle mie richieste (con chi decide) e una coda delle decisioni che la persona deve dare; preferenze di notifica in un posto solo; documenti in una pagina sola.
11. Dati di riferimento e Tassonomie: una pagina per catalogo con contenuto e aggiornamento dalla fonte.
12. Processi: il modello in una pagina sola; la panoramica mostra l'esecuzione (casi in corso, tempi, attese) e non rielenca.
13. Progetti: il ramo si riprogetta sul proprio oggetto (portafoglio con stato, salute, ritardi e carico delle persone, Gantt di portafoglio), invece di copiare i processi.

**Rischio.** Fondere pagine rompe indirizzi salvati e test E2E: ogni pagina che se ne va lascia un rinvio alla nuova. Le voci del menu stanno nel registro delle voci (migrazioni): ogni fusione è una migrazione.

**Prova.** Il menu con i ruoli di RTL non porta a 403 né a pagine vuote; il collaudo B delle pagine fuse non ha più righe della classe `pagina-doppione`.

## Onda 5 — La risposta in testa e gli agenti nelle pagine (M1 e M2)

**Causa nel codice.** Le pagine nascono dalla tabella del dominio, non dalla domanda di chi le apre. Il «Quadro degli agenti» è un solo componente (`quadro-insight.tsx`, `quadro/lenti.ts`, `lib/quadro-aree.ts`, `quadro/risoluzione.ts`, citato da 667 righe su 117 pagine) che sceglie i segnali per prefisso dell'indirizzo, li presenta come agenti anche quando sono query con soglie fisse (`quadro/risoluzione.ts:111`, contro ADR-0063 D9) e non raccoglie il giudizio della persona.

**Correzione.** P5.1: il componente di sintesi, provato su una pagina pilota. P5.2: la sintesi pagina per pagina, con la domanda già scritta nelle schede del collaudo («Che cosa ci decide») e i calcolatori che esistono già (quelli del cockpit, `cockpit/repository.ts`, e il modulo dei contesti che il lavoro sulle Risorse umane sta costruendo per perimetro), nell'ordine delle righe gravi: Prestazioni e talento, Competenze, Retribuzioni, Formazione, Selezione; poi Organizzazione (Diagnosi, Workflows, Configurazione come controllo di salute con gravità e correzione); poi Il mio spazio, con le quattro risposte della persona in un posto (ferie che restano, che cosa ho chiesto e a chi, che cosa devo decidere io, che cosa scade). P5.3: il quadro sceglie i segnali per pagina, chiama «regola» ciò che è una regola, salva il giudizio utile o inutile (AG-15), apre la scheda di ogni agente con versione, istruzioni, strumenti e prove (ADR-0063 D2), e ogni pagina che si modifica mostra chi ha cambiato che cosa.

**Rischio.** È l'onda più grande e cambia l'aspetto di tutte le pagine. Si fa un sottogruppo alla volta, ognuno in anteprima a Enzo prima della PR (ADR-0068), così una scelta sbagliata si corregge su un sottogruppo e non su tutti. Il componente del quadro è comune: un cambio vale per 117 pagine insieme e si prova con la suite E2E intera.

**Prova.** La prova del valutatore (MK-02): in dieci secondi la pagina dice a che cosa serve e mostra un giudizio; il collaudo B rifatto sul sottogruppo; l'anteprima approvata.

## Onda trasversale — Componenti comuni (M5, M7, M8, M9)

Senza migrazioni, in onde uniche, in parallelo dalle onde 3 in poi. 1.184 righe su 131 pagine puntano a pochi componenti comuni: correggerli corregge un quinto dei difetti.

- **Maiuscole delle voci (NV-02, 111 righe).** `inizialeMaiuscola` in `(authenticated)/layout.tsx:546` alza solo la prima lettera: va resa conforme alla regola di Enzo del 7/12 (iniziale maiuscola su ogni parola piena, articoli e preposizioni minuscoli).
- **Etichette (M5).** Un glossario con un nome per concetto; le etichette che dicono altro da ciò che la pagina calcola si correggono nei file di lingua, pagina per pagina.
- **Tabella (M7).** Ricerca e ordinamento di serie nel componente comune `data-table-panel.tsx` (330 righe su 69 pagine), stato nell'indirizzo, intestazioni leggibili.
- **Scheda di riga, conferme (M7).** La scheda aggiunge ciò che la riga non ha; ogni scrittura chiede conferma.
- **Stato della pagina (M8).** Scheletro, vuoto con il motivo, errore in parole, in `stato-pagina.tsx` (96 righe su 89 pagine).
- **Grafici (M9).** Un clic porta all'elenco, colori con significato, testo di almeno 12 px.

**Rischio.** Alcuni stili (intestazioni delle tabelle, carte dei numeri) vivono nel pacchetto `@heuresys/ui` del repo `ux-design-shared`: lì la correzione passa da una pubblicazione del pacchetto.

## Onda finale — Collaudo con il browser (P7)

Il collaudo B si rifà sulle pagine toccate con lo strumento del registro. Poi il collaudo A con il browser sulle 2.254 misure rimandate, già scritte nei verdetti con la loro via: 1.417 a pagina aperta (schermate a tre larghezze, axe-core, console, tempi, domande all'assistente con persone di RTL) e 767 sui dati di RTL in sola lettura. Le letture dei dati le fa il thread dalla VM; il giro con il login lo fa Enzo, o lo fa il thread se Enzo gli passa la password comune in quel momento. Il collaudo è chiuso quando il registro di chiusura è verde con zero NON-VERIFICATO.

## Fuori da questo ciclo

Panoramica e Contesti non sono in questo collaudo: si giudicano con la stessa lista quando il loro lavoro è finito. Lo vuoi nel prossimo ciclo?
