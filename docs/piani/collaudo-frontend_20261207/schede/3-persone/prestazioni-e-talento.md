---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per GESTIONE DELLE PERSONE › Prestazioni e talento (Risultati: Obiettivi, Obiettivi e risultati chiave, Catalogo degli indicatori, Indicatori di prestazione, Valutazioni delle persone, Valutazioni, Cicli di valutazione, Calibrazione; Sviluppo: Carriera e successione, Percorsi di carriera, Tavole di rimpiazzo, Prontezza alla successione, Revisione dei talenti, Mentoring), con le sovrapposizioni, le tavole delle pagine sorelle e il confronto con il mercato.
---

# GESTIONE DELLE PERSONE › Prestazioni e talento: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue. `data-table-panel.tsx`, `stato-pagina.tsx`, `section-tabs.tsx`, `indicatori-leggibili.tsx`, `goal-timeline-dialog.tsx` e `okr-checkins-dialog.tsx` stanno in `apps/web/src/components/`. `lib/glossario.ts`, `lib/format.ts`, `lib/enum-labels.ts` e `lib/menu-albero.ts` stanno in `apps/web/src/`. `lib/scope/*.ts` sta in `apps/api/src/`. I testi stanno in `apps/web/src/locales/<lingua>/`.

**Il metro del lotto.** Valutazioni e successioni sono dati sensibili: si vedono per catena organizzativa, si mascherano sotto il mandato di piattaforma (`lib/scope/mask.ts:82-91`) e, per le valutazioni, valgono le eccezioni del mandato HR (ADR-0036 §5). Per chi le apre, il valore sta in quattro risposte:
- che cosa è in ritardo o a rischio;
- dove i giudizi non tornano;
- quale posizione critica non ha un successore pronto;
- che cosa propone di fare l'organizzazione ghost.

Il mercato legge obiettivi, calibrazione e successione come strumenti di lavoro, non come elenchi.

## Le sovrapposizioni chieste

| coppia | doppione o compito distinto | giudizio |
|---|---|---|
| Valutazioni delle persone contro Valutazioni | **compito distinto** | Sono due modelli: le valutazioni a più voci (responsabile, 360°, pari, sé, esterne, in `sys_assessments`) e la valutazione di periodo con giudizio e calibrazione (`sys_performance_reviews`). Stanno però in due voci quasi omonime e non si parlano. La carta di /assessments si intitola «Valutazioni (N di M)», cioè il nome dell'altra voce, e la scheda «Cicli e valutazioni» porta a /performance. Si scrive ET-05 e ET-12 (`stesso-nome-per-concetti-diversi`). Proposta: nomi distinti e il legame fra le due, perché le voci a più livelli alimentano il giudizio di periodo. |
| Valutazioni contro Cicli di valutazione e Calibrazione | **doppione** | Sono tre voci sulla stessa vista, `performance/_vista.tsx`. /performance mostra tutte le sezioni, le altre due ne mostrano una (PC-08 `pagina-doppione`). |
| Carriera e successione contro Percorsi di carriera e Tavole di rimpiazzo | **doppione** | Sono tre voci sulla stessa vista, `career-succession/_vista.tsx`. /career-succession ha tre schede interne sotto la barra di sezione, cioè due barre di schede. |
| Carriera e successione contro Prontezza alla successione | **compito distinto, stesso nome** | I candidati dei bacini hanno un livello indicato a mano. /insights calcola un punteggio da 0 a 100 con una regola trasparente. /talent-review mostra valori importati. Tre misure portano il nome «prontezza», con tre insiemi di etichette per le fasce (ET-12, VD-01 grave). Non si confrontano da nessuna parte. |
| Obiettivi contro Obiettivi e risultati chiave | **compito distinto, che a video non si vede** | Gli obiettivi sono individuali, gli OKR sono d'impresa e di squadra con risultati chiave. La pagina OKR però non mostra né i risultati chiave (l'API li dà, `modules/okrs/routes.ts:35-39`, e nessuna pagina li chiama) né il proprietario. Così si legge come un secondo elenco di obiettivi. Per un capo, inoltre, gli OKR aziendali senza proprietario escono dal perimetro, mentre gli obiettivi aziendali restano (`modules/okrs/repository.ts:48-51` contro `modules/goals/repository.ts:58`). |
| Catalogo degli indicatori contro Indicatori di prestazione | **compito distinto, voce sbagliata** | Il primo configura gli abbinamenti fra KPI e processo o unità, cioè il modello. Il secondo misura il raggiungimento. Ma la voce «Catalogo degli indicatori» apre i «Modelli dei KPI», mentre il catalogo vero (/kpis) si raggiunge solo dalla scheda «Catalogo KPI» (`section-tabs.tsx:58-62`). La pagina dei modelli è configurazione di piattaforma dentro un gruppo di pagine operative (PC-01, NV-08). |

## Obiettivi (/goals)

**Chi la usa:** capi, mandato HR, CEO e responsabili di processo (`goal:read`, `000142_goals_okrs_permission_seed.sql:20-26`); vale la catena (`modules/goals/service.ts:121-138`).

**Che cosa ci decide:** quali obiettivi della squadra sono in ritardo e con chi parlarne.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | obiettivo, persona, tipo, priorità, avanzamento, scadenza, stato, Cronologia | `goals/page.tsx:24-43`, GET /v1/goals | catena; per la piattaforma tutti i tenant | DataTablePanel paginato dal server |
| Cronologia | attività e commenti dell'obiettivo | `goal-timeline-dialog.tsx:144-205` | l'obiettivo | finestra media, commenti senza autore |

**Giudizio in breve:**
- **È un tabulato.** Non c'è sintesi, né eccezioni, né confronto con l'avanzamento atteso alla data. Nessun filtro è esposto, anche se l'API ne offre sei (`modules/goals/repository.ts:50-73`), e l'ordine è per data di creazione.
- **Mascheratura e perimetro.** L'avanzamento mascherato appare «—». Per il mandato di piattaforma le righe di tutti i tenant si mescolano senza la colonna Tenant. La descrizione dice «Obiettivi e goal sull'intero tenant», che per un capo è falso e ha un termine inglese.
- **Aiuto sbagliato.** L'aiuto di «Scadenza» spiega la scadenza di una voce da rinnovare, non la data entro cui raggiungere l'obiettivo.

## Obiettivi e risultati chiave (/okrs)

**Chi la usa:** come Obiettivi (`okr:read`).

**Che cosa ci decide:** quali obiettivi d'impresa sono fuori strada e perché.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | obiettivo, tipo, periodo (con «periodo concluso»), avanzamento, stato, Aggiornamenti | `okrs/page.tsx:20-45`, GET /v1/okrs | catena per proprietario | DataTablePanel paginato |
| Aggiornamenti | check-in dell'OKR | `okr-checkins-dialog.tsx:30-61` | l'OKR | finestra media, fino a 200 voci |

**Giudizio in breve:**
- **Manca il cuore dell'OKR.** I risultati chiave non si vedono (grave) e manca il proprietario.
- **Perimetro sbagliato per i capi.** Gli OKR aziendali escono dal loro perimetro (nuova classe `obiettivi-aziendali-esclusi-dal-perimetro`).
- **Titolo.** Il titolo è la sigla «OKR», non la voce.
- **Buono.** «Periodo concluso» detto in cella è un buon dettaglio, ma resta senza perché né proposta.

## Catalogo degli indicatori (/admin/catalogo-kpi)

**Chi la usa:** chi governa processi e modelli operativi, e la direzione HR (`catalogoKpi.negato`); il permesso deriva da `bpm_process:read` (`000199_rbac_g2_residual_permissions.sql:75`).

**Che cosa ci decide:** quali KPI misurano un processo o un'unità, e con quale peso.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| KPI dei processi | processo, KPI, peso, Togli; modulo d'aggiunta | `admin/catalogo-kpi/page.tsx:53-131` | catalogo di piattaforma, senza tenant | tabella a mano, tutte le righe |
| KPI delle unità | unità, KPI, peso; modulo | `page.tsx:133-210` | tenant, il modello escluso | tabella a mano |

**Giudizio in breve:**
- **Il nome non torna.** La pagina ha quattro nomi: «Catalogo degli indicatori», «Modelli dei KPI», «Catalogo dei KPI» e «KPI».
- **Configurazione fuori posto.** È una configurazione di piattaforma fra le pagine operative, e il tenant non sceglie quali abbinamenti adotta (PC-09).
- **Tabelle e scritture.** Le tabelle sono a mano, senza pagine né ricerca, e la registrazione non chiede conferma.
- **Scala e larghezza.** «Peso» non dice la scala. La larghezza è `max-w-6xl` contro il `max-w-7xl` delle sorelle.

## Indicatori di prestazione (/analytics/kpi)

**Chi la usa:** chi ha `analytics:view`, nel perimetro PLATFORM, TENANT o TEAM.

**Che cosa ci decide:** se gli indicatori raggiungono i traguardi, dove no e perché.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | «Obiettivi fissati», «Indicatori diversi», raggiungimento medio | `analytics/kpi/page.tsx:70-97`, `modules/analytics/repository.ts:140-170` | **tenant anche per TEAM** | due numeri e un cerchio |
| Grafico | raggiungimento medio per indicatore | `page.tsx:51-54, 113-115` | come sopra | barre orizzontali statiche |
| Note | indicatori senza misura | `page.tsx:117-124` | | testo |

**Giudizio in breve.** È la pagina con i difetti più gravi del lotto:
- **Perimetro non applicato.** Il perimetro TEAM viene calcolato e poi non applicato, sotto il distintivo «Ambito TEAM» (nuova classe `perimetro-calcolato-e-non-applicato`).
- **Fonte sbagliata.** Il valore viene dai metadati importati (`kpi_target_metadata #>> '{legacy,actual_value}'`) e non dalle misure (nuova classe `fonte-importata-al-posto-delle-misure`).
- **Polarità ignorata.** Un costo al 120 % del traguardo risulta «superato» (nuova classe `raggiungimento-senza-polarita`).
- **Nessun periodo.** La media mescola i 36 mesi.
- **Calcolo nel browser.** La media generale è una media non pesata delle medie.
- **Zero al posto del mancante.** Il cerchio mostra 0 % quando il dato manca.
- **Mancano tendenza, scomposizione ed eccezioni.**
- **Omonimie.** «Obiettivi fissati» sono traguardi di KPI, e il glossario li spiega come obiettivi delle persone.

## Valutazioni delle persone (/assessments)

**Chi la usa:** chi ha `assessment:read` (`000557_le_voci_della_sidebar_v7_che_mancavano.sql:13-14`), per catena.

**Che cosa ci decide:** quali valutazioni a più voci chiudere e con che esito.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | persona, periodo, tipo, stato (tendina), punteggio /100 | `assessments/page.tsx:100-152` | catena | `<ul>` a mano, 50 righe, «N di M» |
| Risultati | risultati per dimensione, modulo «Registra il risultato» | `page.tsx:44-84` | la valutazione | in linea sotto l'elenco |
| Apri una valutazione | persona, tipo, periodo | `page.tsx:155-176` | | modulo in fondo |

**Giudizio in breve:**
- **Richieste.** Fa una richiesta per riga per il nome della persona (N+1).
- **Scritture.** Il cambio di stato è una tendina che scrive senza conferma.
- **Mascheratura.** Il punteggio mascherato diventa « · /100».
- **Pagine.** Oltre la cinquantesima riga non ci sono pagine.
- **Rapporto con l'altra voce.** Il compito è distinto da Valutazioni (vedi sopra), ma la pagina non lo collega.

## Valutazioni (/performance), Cicli di valutazione (/performance/cycles), Calibrazione (/performance/calibration)

**Chi le usa:** chi ha `performance-review:read` (`000558_le_voci_da_creare_della_sidebar_v7.sql:13-16, 47-50`); le valutazioni si vedono per catena (`modules/performance-reviews/service.ts:32-46`).

**Che cosa ci decide:**
- Valutazioni: a che punto è il ciclo e dove i giudizi non tornano.
- Cicli di valutazione: quando aprire e chiudere i cicli.
- Calibrazione: come i giudizi si spostano in calibrazione.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Striscia | cicli, valutazioni, calibrazioni (conteggi) | `performance/_vista.tsx:99-119, 212` | come le tabelle | KPIStrip, anche sulle due pagine con una sola sezione |
| Cicli | codice, nome, tipo, periodo, Avanza, stato | `_vista.tsx:122-135`, `avanza-ciclo.tsx` | catalogo del tenant | EntityTable, `limit=50` poi pagine nel browser |
| Valutazioni (solo /performance) | persona, periodo, tipo, stato, giudizio (MaskedCell), comunicata il | `_vista.tsx:137-186` | catena | EntityTable paginata dal server |
| Calibrazioni | sessione, area (testo libero), data, stato | `_vista.tsx:188-206` | tenant | EntityTable, `limit=100` |

**Giudizio in breve:**
- **Tre voci, una pagina.** Le tre voci sono tre tagli della stessa vista (doppione).
- **Valutazioni non comunicate visibili.** La valutazione «Non comunicata» resta visibile al mandato HR. ADR-0036 §5 la vuole invisibile finché non è comunicata, e il servizio dichiara che il filtro non c'è ancora (nuova classe `valutazione-non-comunicata-visibile`, M10).
- **Dati scartati.** Il giudizio calibrato, il potenziale e la casella della griglia arrivano e si scartano.
- **La calibrazione non si vede.** È un elenco di riunioni: le discussioni con il giudizio prima e dopo (`modules/calibration-sessions/routes.ts:37-44`) non sono usate. È il punto più lontano dal mercato.
- **Elenchi troncati.** Cicli e calibrazioni si troncano in silenzio al limite.
- **Testo sbagliato.** Sulla pagina dei soli cicli il vuoto dice «Le valutazioni qui sotto sono quelle già concluse», ma sotto non c'è niente.
- **Buono.** L'eccezione «Non comunicata» è detta in parole, e il passaggio di stato del ciclo chiede conferma ed è legato al permesso.

## Carriera e successione (/career-succession), Percorsi di carriera (/career-paths), Tavole di rimpiazzo (/succession/pools)

**Chi le usa:** chi ha i permessi delle successioni (`000005_auth_foundation.sql:348, 476, 521`); i candidati si vedono per catena e i bacini per titolare.

**Che cosa ci decide:** se le posizioni critiche hanno successori pronti, e quali percorsi offrire.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Percorsi | nome, tipo | `career-succession/_vista.tsx:46-51`, `modules/career-paths/service.ts:20-29` | globali e del tenant, senza distinguerli | EntityTable |
| Bacini | nome, stato (la posizione arriva e si scarta) | `_vista.tsx:52-57` | per titolare | EntityTable |
| Candidati | persona, bacino, prontezza, stato | `_vista.tsx:58-65` | catena | EntityTable |
| Prontezza dei candidati | conteggio per livello | `_vista.tsx:103-137, 195-210` | **tenant**, per scelta dichiarata | barre a 11 px; «UNASSESSED» grezzo; l'errore si mostra come vuoto |
| Gestione | moduli per percorsi, bacini, candidati | `career-succession/gestione.tsx` | | sotto le tabelle; tendine sulla sola pagina corrente; scritture senza conferma |

**Giudizio in breve:**
- **Manca la vista per posizione.** Non c'è la vista che il mercato mette al centro (posizione critica, titolare, successori, prontezza): i bacini non mostrano la posizione, anche se la descrizione promette «per posizione».
- **Due perimetri senza dirlo.** Il grafico è del tenant e la tabella è della catena, affiancati senza dichiararlo.
- **Errori e mascheratura.** Con la mascheratura il grafico è vuoto senza avviso; un errore appare come «Nessun candidato da rappresentare».
- **Navigazione.** Ci sono due barre di schede, la scheda interna non è nell'indirizzo e c'è un rimando ad «Approfondimenti», che non esiste.
- **Percorsi.** È un catalogo di soli nomi: niente tappe, niente persone in cammino, niente distinzione fra globale e tenant.

## Prontezza alla successione (/insights/succession-readiness)

**Chi la usa:** chi ha `insights:view`; il ricalcolo richiede `insights:admin`.

**Che cosa ci decide:** chi è pronto per quale posizione, secondo una regola trasparente.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | persona, posizione-obiettivo «n. X di Y», unità, prontezza 0-100, orizzonte | `insights/succession-readiness/page.tsx:79-109` | catena (`modules/insights/service.ts:520-532`) | DataTablePanel, pagine nel browser |
| Equità e ricalcolo | dichiarazione d'equità, Ricalcola | `page.tsx:120-148` | perimetro intero | pulsante senza conferma |
| Scomposizione | voci, pesi, contributi | `page.tsx:160-192` | la riga | carta in fondo alla pagina |

**Giudizio in breve:**
- **Buono.** È la pagina più vicina all'idea AI-driven del lotto: la regola è trasparente, c'è la scomposizione voce per voce, c'è la dichiarazione d'equità e la maschera si dichiara.
- **Il passo dopo manca.** Non c'è la proposta «aggiungi al bacino», né il confronto con i candidati indicati a mano.
- **Data, ricalcolo ed errori.** La data del calcolo non si vede. Il ricalcolo riscrive il perimetro senza conferma. L'errore è grezzo.
- **Etichette.** «Ambito TEAM» e «modello succession-readiness-v1» compaiono come codici. Il titolo porta una parentesi tecnica.
- **Aiuto sbagliato.** L'aiuto di «Prontezza» parla di fasce di tempo (e sbagliate) per un punteggio.

## Revisione dei talenti (/talent-review)

**Chi la usa:** chi ha `talent:read`, compreso il CEO (migrazione 000494).

**Che cosa ci decide:** chi sviluppare, trattenere o preparare alla successione.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Striscia | valutati, adeguatezza, prontezza, successione, posizioni critiche | `talent-review/page.tsx:152-159` | misto | cinque conteggi |
| Griglia | nove caselle prestazione per potenziale, nomi | `page.tsx:171-242` | catena, al più 200 righe | griglia statica, testo a 11 px |
| Schede | adeguatezza, prontezza, successione, posizioni critiche, copertura | `page.tsx:247-337` | persone per catena, posizioni per tenant | cinque EntityTable |

**Giudizio in breve:**
- **Griglia senza azione.** La griglia c'è ed è la forma del mercato, ma è statica: le persone non si cliccano e non c'è nessuna proposta per casella.
- **Conteggi incerti.** Le caselle si contano nel browser sulle prime 200 righe, e la stessa persona può comparire due volte (da verificare sui dati).
- **Aiuti sbagliati.** Quattro aiuti spiegano un'altra cosa: «Dimensione» diventa «la fascia di grandezza dell'azienda cliente».
- **Copertura.** «Copertura» è un punteggio, non una quota.
- **Rimandi e mascheratura.** La «prontezza importata» rimanda ad «Approfondimenti», e i campi mascherati appaiono «—».

## Mentoring (/mentorship)

**Chi la usa:** chi ha `mentorship:read` (`000073_mentorship_permission_seed.sql:12, 23`), per catena.

**Che cosa ci decide:** quali coppie funzionano e chi abbinare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Programmi | nome, stato; modulo | `mentorship/page.tsx:119, 166-204` | catena | carta con elenco, 100 righe |
| Coppie | mentore, allievo, stato e frequenza in tendina | `page.tsx:120-124, 217-240` | catena | elenco, 100 righe |
| Incontri | data, voto, stato in tendina; {omissis} dichiarato | `page.tsx:45-106, 244` | la coppia | elenco in linea |

**Giudizio in breve:**
- **La proposta c'è nell'API e non a video.** L'API calcola i punteggi di abbinamento mentore-allievo (`modules/mentorship/routes.ts:108-118`) e sa creare le coppie (`:65`); la pagina non usa nessuno dei due. È la proposta d'agente più pronta del lotto, e non si vede.
- **Tendine che scrivono.** Le tendine scrivono al cambio, senza conferma.
- **Elenchi troncati.** Gli elenchi si fermano a 100 righe in silenzio.
- **Buono.** Il dato nascosto si dichiara («Incontri non visibili»).

## Le pagine sorelle insieme (B5): Risultati

| | Obiettivi | OKR | Catalogo indicatori | Indicatori | Valutazioni delle persone | Valutazioni | Cicli | Calibrazione |
|---|---|---|---|---|---|---|---|---|
| natura | elenco | elenco | configurazione di piattaforma | analisi | elenco con lavoro | elenco di sezioni | taglio di /performance | taglio di /performance |
| ossatura | DataTablePanel | DataTablePanel | due tabelle a mano con moduli | riquadri e barre | `<ul>` a mano, risultati in linea | striscia e tre EntityTable | striscia e una tabella | striscia e una tabella |
| sintesi con eccezioni | no | no | no | no (conteggi) | no | no (conteggi) | no | no |
| periodo | scadenza | periodo per riga | — | **nessuno** | periodo per riga | periodo per riga | periodo | data |
| perimetro dichiarato | no («intero tenant», falso) | no («intera azienda») | no | «Ambito TEAM» (codice, falso) | no | no | no | no |
| mascherato a video | «—» | vuoto | — | — | « · /100» | MaskedCell | — | — |
| pagine | server | server | nessuna | — | 50 righe | server / limite 50-100 | limite 50 | limite 100 |
| larghezza | 7xl | 7xl | **6xl** | 7xl | 7xl | 7xl | 7xl | 7xl |
| titolo contro voce | uguale | «OKR» | «Modelli dei KPI» | «KPI» | uguale | uguale | uguale | uguale |
| schede di sezione | no | no | sì (kpi) | sì (kpi) | sì (performance) | sì | sì, accende «Cicli e valutazioni» | sì, come sopra |

**PC-03:** Risultati non è armonico. Tre ossature (pannello, tabelle a mano, riquadri), tre comportamenti della mascheratura, due voci duplicate per taglio e una pagina di configurazione in mezzo alle misure.

**ET-05 ed ET-12:** «Obiettivi» vuol dire sia gli obiettivi delle persone sia i traguardi dei KPI, e «Valutazioni» copre due modelli.

## Le pagine sorelle insieme (B5): Sviluppo

| | Carriera e successione | Percorsi di carriera | Tavole di rimpiazzo | Prontezza | Revisione dei talenti | Mentoring |
|---|---|---|---|---|---|---|
| natura | tre schede | taglio | taglio (due schede) | calcolo spiegato | griglia e cinque tabelle | elenchi con lavoro |
| ossatura | schede interne, EntityTable, grafico, moduli | EntityTable | come sopra | DataTablePanel e carta di scomposizione | KPIStrip, griglia, SchedePagina | carte con elenchi a mano |
| «prontezza» vuol dire | livello indicato a mano | — | livello indicato a mano | punteggio 0-100 del modello | valori importati | — |
| etichette delle fasce | `enums.readinessLevel` («entro 6 mesi») | — | come sopra | `insightsReadiness.horizon` | `enums.horizon` («in 6 mesi») | — |
| persona si chiama | Persona | — | Persona | Persona | **Dipendente** | Mentore, allievo |
| perimetro | catena e grafico del tenant, non detto | globali e tenant, non detto | come Carriera | catena, «Ambito TEAM» | catena e tenant, non detto | catena |
| proposta d'agente | no | no | no | no (la regola spiega) | no | no (i punteggi ci sono nell'API) |
| rimandi rotti | «Approfondimenti» | «Approfondimenti» | «Approfondimenti» | «Carriere e successione» | «Approfondimenti» | — |
| schede di sezione | sì (career) più schede interne | no | no | sì (career) | no | sì (career) |

**PC-03:** Sviluppo non è armonico. La stessa misura ha tre nomi e tre insiemi di etichette; tre voci tagliano la stessa vista; il calcolo della prontezza, cioè la parte migliore, non si collega ai bacini che dovrebbe alimentare. La barra di schede «career» mette insieme Carriera, Prontezza e Mentoring e lascia fuori Revisione dei talenti.

## Confronto con il mercato (B6)

Ricerche del 2026-12-07: due per Risultati e due per Sviluppo. Cito solo ciò che ho letto negli estratti.

**Calibrazione.** SAP SuccessFactors Calibration ha quattro viste:
- Dashboard, con la distribuzione reale contro la linea guida e la barra arancione quando non torna;
- List, dove si segna «discusso» e si cambia il giudizio;
- Bin, dove si trascinano le persone fra i livelli;
- Matrix Grid a nove caselle.

Fonte: https://help.sap.com/docs/successfactors-performance-and-goals/implementing-and-managing-calibration/calibration-views. Si può inoltre imporre un commento a ogni spostamento di giudizio («Enforce comments on rating change»): https://learning.sap.com/courses/sap-successfactors-performance-and-goals-academy/configuring-the-calibration-template_c6c0c457-fa6a-4c22-af16-2ea28c7cbb75.

Noi abbiamo le discussioni con il giudizio prima e dopo nell'API, e la pagina mostra solo l'elenco delle riunioni.

**Obiettivi e OKR.** Workday allinea gli obiettivi d'organizzazione in gerarchia e calcola in automatico la percentuale di completamento dagli obiettivi individuali allineati (https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/goals/qoe1589316026333.html). Ogni obiettivo ha:
- target, actual, minimo e massimo;
- peso;
- tappe;
- allineamento.

Fonte: https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/goals/dan1370796589483.html.

Noi non mostriamo né allineamento né peso, e l'OKR è senza risultati chiave.

**Stato delle valutazioni.** Workday dà ai capi il «Performance Review Status report», con discesa sul singolo: https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/employee-reviews/performance-reviews/ham1552329509919.html. Noi diamo tre elenchi senza lo stato del ciclo.

**Successione.** Workday ha questi rapporti:
- «Find Positions Without Succession Plan»;
- «Succession Plans for Critical Positions»;
- «View Succession Plan for Position», con i candidati e la prontezza;
- «Succession Pool Membership Tracking», che dice chi ha aggiunto o tolto un candidato e quando.

Fonte: https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/succession/tre1456350736583.html. L'HR Partner Hub mette in testa le posizioni senza piano, prima le critiche, e calcola il tasso di copertura dei piani: https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/succession/steps--set-up-succession-planning-in-hr-partner-hu.html.

SAP SuccessFactors ha la Succession Org Chart e il confronto dei successori affiancati: https://help.sap.com/docs/successfactors-succession-and-development/implementing-and-managing-succession/succession-planning-with-sap-successfactors-succession-planning.

Noi non abbiamo la vista per posizione, né l'elenco delle posizioni senza piano, né il registro delle modifiche dei bacini.

**Griglia dei talenti.** SAP usa la Matrix Grid «9-box» per confrontare i candidati di una popolazione: https://learning.sap.com/courses/sap-successfactors-succession-management-administration/discovering-succession-management-tools. Noi la mostriamo, ma statica e senza azione.

**Mentoring.** SAP SuccessFactors abbina in automatico mentori e allievi con livelli di corrispondenza: stelle per percentile del punteggio, che l'amministratore rivede e corregge nella scheda Matches (https://help.sap.com/docs/successfactors-succession-and-development/using-mentoring/matching-mentees-with-mentors-in-supervised-programs). Noi i punteggi li calcoliamo e non li mostriamo.

**Prontezza calcolata.** Nei testi letti non ho trovato un equivalente con la regola spiegata voce per voce e la dichiarazione d'equità. È il punto originale di Heuresys: da collegare ai piani per posizione e da trasformare in proposta.
