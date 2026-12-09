---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per GESTIONE DELLE PERSONE › Ciclo di vita (Inserimento, Cambi di ruolo, Uscite), Tempo di lavoro (Presenze, Ferie e permessi, Richieste di straordinario, Turni e orari) e Retribuzioni (Cicli di revisione salariale, Retribuzioni e premi, Welfare e benefit, Analisi retributiva), con le sovrapposizioni trovate, le tavole delle pagine sorelle e il confronto con il mercato.
---

# GESTIONE DELLE PERSONE › Ciclo di vita, Tempo di lavoro, Retribuzioni: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`, le migrazioni in `db/migrations/`. Nei verdetti i file si citano con il percorso più corto che li distingue:
- `components/*.tsx` e `lib/quadro-aree.ts` stanno in `apps/web/src/`;
- `lib/scope/*.ts` sta in `apps/api/src/`;
- i testi stanno in `apps/web/src/locales/it/`;
- i contratti condivisi stanno in `packages/shared/src/schemas/`.

I verdetti sono in `verdetti/3-persone/`, un file per pagina.

**Il metro del lotto.** RTL è una banca e applica il CCNL del credito. Retribuzioni e premi sono dati sensibili: la matrice li maschera al mandato di piattaforma e al capo di catena, che vede la fascia e non l'importo esatto (`lib/scope/matrix.ts:68`, `:74-75`), e li nega ai domini funzionali `team_lead` e `process_owner` (`lib/scope/matrix.ts:79-86`). Presenze, ferie e straordinari sono dati d'attività, ma il compenso dello straordinario è retribuzione.

Per chi apre queste pagine, il valore sta in quattro risposte:
- chi entra, chi cambia e chi esce, e perché;
- dove il tempo di lavoro esce dalla regola: ferie che si accumulano, straordinari oltre il limite, turni scoperti;
- quanto costa la retribuzione e come si colloca ciascuno nella sua fascia;
- che cosa propone di fare l'organizzazione ghost.

Il mercato tratta queste funzioni come processi con stato e scadenze. Le nostre pagine, in gran parte, sono registri.

## Le sovrapposizioni trovate

| coppia | doppione o compito distinto | giudizio |
|---|---|---|
| Cambi di ruolo, filtro «Verso un'altra unità», contro Mobilità interna | **doppione parziale** | La Mobilità interna legge la stessa rotta e tiene i soli cambi d'unità (`recruiting/internal-mobility/page.tsx:26-27`). Il filtro di Cambi di ruolo (`lifecycle/changes/page.tsx:20-21`, `hr.json:2127`) mostra le stesse righe (PC-08). |
| Cicli di revisione salariale contro Retribuzioni e premi › Raccomandazioni retributive | **doppione** | Le proposte dei cicli sono le righe di `sys_compensation_recommendations` (`compensation/repository.ts:1198`), le stesse della scheda «Raccomandazioni retributive» (`compensation-intelligence/page.tsx:857-884`). Una pagina le raggruppa per ciclo, l'altra le elenca. Da nessuna delle due si decide (PC-08). |
| Presenze contro Richieste di straordinario | **compito distinto, nomi che si toccano** | La prima somma le ore registrate, ordinarie e straordinarie. La seconda segue le richieste. Il titolo della prima però è «Presenze e straordinari» (`analytics.json:40`), e le due pagine danno due numeri di ore di straordinario senza spiegare la differenza. |

## Inserimento (/lifecycle/onboarding)

**Chi la usa:** mandato HR e capi di catena (`user:list`, `lifecycle/routes.ts:21`), con le persone del perimetro del risolutore organizzativo (`lifecycle/service.ts:19-22`). Il permesso va anche a BLUEPRINT_MANAGER e PROCESS_OWNER (`000005_auth_foundation.sql:452`, `:500`), che senza unità dirette vedono al più sé stessi.

**Che cosa ci decide:** quali nuovi entrati seguire, e se l'inserimento arriva in fondo (prova, primi mesi).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | finestra di 3, 6, 12, 24 o 36 mesi (predefinita 12), conteggio | `lifecycle/_comune.tsx:36-50`, `lifecycle.ts:16`, `:22` | catena | selettore e numero |
| Elenco | persona, posizione, unità, ingresso, stato («In forza» o «Uscito») | `lifecycle/onboarding/page.tsx:54-80`, `lifecycle/repository.ts:31-38` | catena | tabella scritta a mano, ordinata per data |

**Giudizio in breve:**
- **È un elenco di nomi (grave).** Non c'è sintesi per mese o per unità, né avanzamento dell'inserimento, né eccezioni (`page.tsx:39-86`). Data d'assunzione e fine della prova esistono (`000164_user_anagraphic_satellites.sql:202-204`) e la pagina non le usa.
- **Il nome non porta da nessuna parte.** Posizione e unità aprono la loro scheda (`page.tsx:69-70`), la persona no (`page.tsx:68`, `components/nome-persona.tsx:16-19`).
- **Nessun segnale.** Il commento dice che è la lista del Capo della Direzione Risorse Umane ghost (`page.tsx:15-23`), ma la rotta non è nel quadro (`lib/quadro-aree.ts:21-40`).
- **Tabella fuori dottrina.** È scritta a mano, con `overflow-x-auto`, senza pagine né ricerca.
- **Mandato di piattaforma.** Senza tenant di riferimento riceve TENANT_ID_REQUIRED (`lifecycle/service.ts:20-21`), che `components/stato-pagina.tsx:130` mostra come accesso negato.

## Cambi di ruolo (/lifecycle/changes)

**Chi la usa:** come Inserimento.

**Che cosa ci decide:** dove si muovono le persone, e se le promozioni vanno dove servono.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | finestra, filtro «Tutti» o «Verso un'altra unità», conteggio filtrato e totale | `lifecycle/changes/page.tsx:44-54` | catena | selettori e numeri |
| Elenco | persona, posizione e unità di prima, posizione e unità nuove, decorrenza | `lifecycle/_comune.tsx:61-90`, `lifecycle/repository.ts:68-87` | catena | tabella scritta a mano |

**Giudizio in breve:**
- **Elenco senza sintesi (grave).** Non dice quanti cambi, quante promozioni, verso quali unità, e non mostra eccezioni (`page.tsx:42-66`).
- **Nessun tipo di cambio.** Promozione, spostamento laterale e cambio d'unità non si distinguono. «Stessa unità» (`_comune.tsx:81`) è l'unica qualificazione.
- **Doppione parziale con Mobilità interna** (vedi sopra).
- **Tabella e nome** come in Inserimento (`_comune.tsx:61`, `:77`).

## Uscite (/lifecycle/offboarding)

**Chi la usa:** come Inserimento.

**Che cosa ci decide:** perché perdiamo persone, e quali; quali utenze chiudere.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | finestra, conteggio | `lifecycle/offboarding/page.tsx:41-45` | catena | selettore e numero |
| Elenco | persona, ultima posizione, unità, ultimo giorno, anzianità, stato dell'utenza | `page.tsx:56-83`, `lifecycle/repository.ts:133-163` | catena | tabella scritta a mano, ordinata per ultimo giorno |

**Giudizio in breve:**
- **Manca il perché (grave).** Data e motivo della cessazione esistono (`000164_user_anagraphic_satellites.sql:206-207`) e la pagina non li usa: dimissioni, pensioni e licenziamenti restano mescolati. Non c'è tasso d'uscita né scomposizione per unità.
- **L'anomalia ha l'aspetto della normalità.** Un'utenza ancora attiva dopo l'ultimo giorno è un rischio d'accesso. Ha la stessa pastiglia piena che negli Inserimenti vuol dire «In forza» (`page.tsx:77`), e non genera segnali.
- **Nessun seguito della posizione.** Dalla posizione lasciata non si va a chi la ricopre, che è la domanda di un modello centrato sulla posizione (I1).

## Presenze (/analytics/attendance)

**Chi la usa:** chi ha `analytics:view` (`analytics/routes.ts:58`): mandato HR, capi, TENANT_ADMIN, BLUEPRINT_MANAGER e PROCESS_OWNER (`000057_analytics_permission_seed.sql:24-27`). La voce dichiara PERSONAL (`000315_classi_di_dato_delle_voci_di_menu.sql:105`).

**Che cosa ci decide:** dove si lavora troppo o troppo poco, e chi manca.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | ambito (`Ambito TEAM` e simili, in codice) | `analytics/attendance/page.tsx:124-125` | — | pastiglia |
| Riquadri | ore totali, straordinario, ordinarie | `page.tsx:130-158`, `analytics/repository.ts:293-300` | catena; per la piattaforma tutti i tenant | tre riquadri, **di tutta la storia** |
| Ore per mese | ordinarie e straordinarie | `page.tsx:163-180` | catena | grafico con tabella |
| Ore totali per unità | ore per unità di oggi | `page.tsx:190-210`, `analytics/repository.ts:276-287` | catena | grafico con tabella |

**Giudizio in breve:**
- **Ore e non presenze.** I riquadri sommano la storia intera senza dirlo. La data dei dati arriva (`analytics/service.ts:104`) e non si mostra. Non c'è confronto con l'orario contrattuale, e non ci sono assenze.
- **Il quadro manda qui per una cosa che qui non c'è.** Il segnale «giorni di assenza negli ultimi 30 giorni» ha l'azione «Presenze» (`quadro/lenti.ts:324-338`), ma la pagina non mostra assenze.
- **Unità di oggi.** Le ore di una persona finiscono sotto l'unità di oggi (`analytics/repository.ts:276-287`): chi ha cambiato unità porta con sé la sua storia.
- **Perimetro che si allarga se vuoto (media).** Il livello TEAM prende le posizioni del sottoalbero delle unità dirette (`dashboard/repository.ts:393-419`). Chi è TEAM per un dominio funzionale (`team_lead`, `process_owner`: `lib/scope/domains.ts:109-115`) e non dirige unità ha la lista vuota, e con la lista vuota il filtro non c'è (`analytics/repository.ts:227`): vede le ore di tutto il tenant.

## Ferie e permessi (/time-off)

**Chi la usa:** chi ha `leave:read`: mandato HR, capi, e anche BLUEPRINT_MANAGER e PROCESS_OWNER (`000173_time_off_leave_permission_seed_and_ui.sql:22`). Le persone vengono dal risolutore (`time-off/service.ts:44-57`).

**Che cosa ci decide:** chi ha troppe ferie da godere, quali richieste aspettano, chi manca la settimana prossima.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | richieste, regole di maturazione, movimenti (conteggi di righe) | `time-off/page.tsx:94-104` | catena; per la piattaforma tutti i tenant | KPIStrip |
| Richieste | persona, tipo, periodo, giorni, stato | `page.tsx:36-43`, `:109-137` | catena | EntityTable |
| Regole di maturazione | tipo, nome, metodo, quantità, CCNL (codice grezzo), attiva | `page.tsx:48-55`, `:138-154` | tenant | EntityTable |
| Movimenti | tipo, giorni, descrizione, riferimento, data (**senza la persona**) | `page.tsx:58-66`, `:155-172` | catena | EntityTable |

**Giudizio in breve:**
- **Mancano i saldi (grave).** Le API non hanno la rotta dei saldi (`time-off/routes.ts:18-38`), che pure esistono: il quadro li legge (`quadro/lenti.ts:305-322`). Il segnale «più di 20 giorni di ferie da godere» porta qui con «Vedi i saldi» (`quadro/lenti.ts:317-320`), su una pagina dove i saldi non ci sono.
- **Un movimento non dice di chi è (grave).** La persona del saldo arriva (`time-off/repository.ts:263-264`) e le colonne non la mostrano (`page.tsx:58-66`).
- **Le richieste non dicono chi deve decidere.** Approvatore e data d'approvazione arrivano (`time-off/repository.ts:55`) e non si vedono.
- **Etichetta che promette troppo.** «Ferie e permessi» fa pensare a saldi e calendario; la pagina è un registro di richieste, regole e movimenti (`admin.json:1992`).
- **Unica sorella con le tabelle della dottrina.** È l'ossatura da estendere alle altre.

## Richieste di straordinario (/analytics/overtime)

**Chi la usa:** chi ha `analytics:view` (`analytics/routes.ts:103`), come Presenze. La voce dichiara ACTIVITY (`000557_le_voci_della_sidebar_v7_che_mancavano.sql:126`).

**Che cosa ci decide:** dove lo straordinario è fuori regola o fuori budget, e quali richieste aspettano.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | richieste totali, ore richieste, compenso totale | `analytics/overtime/page.tsx:190-218`, `analytics/repository.ts:1032-1039` | catena | tre riquadri, di tutta la storia |
| Richieste per stato | conteggi per stato | `page.tsx:224-240` | catena | torta |
| Richieste per tipo | conteggi per tipo | `page.tsx:248-265` | catena | grafico |
| Ore richieste per mese | ore | `page.tsx:274-290` | catena | grafico |
| Ore richieste per unità | ore | `page.tsx:298-316` | catena | grafico |

**Giudizio in breve:**
- **Retribuzione senza maschera (media).** Il compenso in euro è retribuzione, ma la voce dichiara solo ACTIVITY e il servizio non maschera niente (`analytics/service.ts:237-269`).
- **Perimetro che si allarga se vuoto (grave).** Per `team_lead` e `process_owner` la COMPENSATION è `none` (`lib/scope/matrix.ts:79-86`). La lista TEAM vuota toglie il filtro (`analytics/repository.ts:1014`), e il compenso dell'intero tenant si somma.
- **Basi diverse affiancate.** Le ore contano anche le richieste respinte e annullate (`analytics/repository.ts:1034`), il compenso no (`:1035`).
- **Distribuzioni senza soglie.** Non ci sono eccezioni rispetto ai limiti del CCNL, alle richieste in attesa da giorni o alle unità fuori budget. Il quadro della pagina parla di assenze (`lib/quadro-aree.ts:30`).

## Turni e orari (/shifts)

**Chi la usa:** chi ha `leave:read` (`shifts/page.tsx:29`), come Ferie e permessi.

**Che cosa ci decide:** chi lavora fuori dall'orario normale (notti, festivi), e se i riposi tengono.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | finestra di 1, 3, 6 o 12 mesi (predefinita 3) | `shifts.ts:12`, `:17` | catena | selettore |
| Orari delle persone | persona, unità, turno abituale, giorni lavorati, ore medie, straordinario, notte, festivo, stato | `shifts/page.tsx:64-109`, `shifts/repository.ts:77` | catena | tabella scritta a mano, nove colonne |
| Turni ricorrenti | inizio, fine, persone, giorni, quota | `page.tsx:112-144` | catena | tabella scritta a mano |

**Giudizio in breve:**
- **Orari di fatto, senza pianificazione.** Lo dichiara la pagina stessa: «La pianificazione dei turni non c'è ancora» (`hr.json:2354`). È onesto, ma non c'è nessuna eccezione: riposi sotto il minimo, notti consecutive, ore festive per unità.
- **Tabella larga a mano.** Nove colonne, `overflow-x-auto`, senza pagine né ricerca (`page.tsx:71-109`), e il nome non apre la scheda (`page.tsx:89`).
- **Finestra diversa dalle sorelle.** Qui al più 12 mesi; il Ciclo di vita arriva a 36 (`lifecycle.ts:16`).

## Cicli di revisione salariale (/compensation/merit-cycles)

**Chi la usa:** chi ha `compensation_intelligence:read` (`compensation/merit-cycles/page.tsx:35`): HRMS_MANAGER, PEOPLE_MANAGER, CEO e TENANT_ADMIN (`000005_auth_foundation.sql:477`, `000432_r6_people_manager.sql:69`, `000045_rbac_role_category_and_ceo.sql:78`, `000210_tenant_admin_permission_allowlist.sql:88`).

**Che cosa ci decide:** se il ciclo sta nel budget, premia chi deve, e quali proposte aspettano una decisione.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Cicli | ciclo, periodo, persone, proposte, approvate, respinte, importo approvato, stato («N da decidere» o «Chiuso») | `page.tsx:71-108`, `compensation/service.ts:267-302` | catena; per la piattaforma tutti i tenant | tabella scritta a mano |
| Proposte del ciclo | persona, posizione, unità, importo proposto e approvato (o «Nascosto per il tuo profilo»), stato | `page.tsx:127-154` | catena | tabella scritta a mano |

**Giudizio in breve:**
- **Nessun budget (grave).** Mancano budget del ciclo, percentuale sulla retribuzione, posizione nella fascia e compa-ratio (`page.tsx:71-108`).
- **«Respinte» conta anche ciò che nessuno ha respinto.** Le proposte fermate da un cancello (`compensation/service.ts:290`) finiscono fra le respinte (`hr.json:2270`).
- **Da qui non si decide.** La descrizione rimanda alla pagina delle retribuzioni senza collegamento (`hr.json:2243`). Le proposte «da decidere» non dicono chi decide né da quando.
- **TENANT_ADMIN legge le proposte.** È un mandato tecnico senza ruolo sui contenuti HR (I22, ADR-0067), e `000210_tenant_admin_permission_allowlist.sql:88` gli lascia il permesso.

## Retribuzioni e premi (/compensation-intelligence)

**Chi la usa:** come i Cicli; il modulo di scrittura compare a chi ha `compensation_intelligence:update` (`nuova-raccomandazione.tsx:23`, `:39`).

**Che cosa ci decide:** quanto paghiamo, come si colloca ciascuno nella fascia, quali premi sono in pagamento o bloccati.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | pastiglia «N proposte registrate» (conta i cancelli) | `page.tsx:756-759` | tenant | pastiglia |
| Cancelli di premio | sei riquadri e torta degli stati, tabella dei cancelli | `page.tsx:765-816`, `compensation/service.ts:183-186` | riquadri sul tenant, tabella sulla catena | riquadri, torta a sei parti, EntityTable |
| Retribuzione variabile | calcoli della retribuzione variabile | `page.tsx:821-856`, `compensation/service.ts:236-238` | catena | EntityTable |
| Raccomandazioni retributive | persona, periodo, esito, importo, motivazione; modulo nuova raccomandazione | `page.tsx:857-884`, `nuova-raccomandazione.tsx:50` | catena | EntityTable e modulo chiuso |
| Pool bonus, Regole di premio su obiettivi | fondi e regole (codici in chiaro) | `page.tsx:890-951`, `:445-452` | tenant | EntityTable |
| Peso economico posizione | peso, che è un indicatore di retribuzione | `page.tsx:952-983`, `compensation/service.ts:451-458` | tenant; maschera solo per la piattaforma | EntityTable |
| Record di handoff payroll | consegne alle paghe, con i totali del cedolino | `page.tsx:984-1012`, `compensation/service.ts:463-468` | tenant; maschera solo per la piattaforma | EntityTable |
| Fasce retributive | fasce calcolate nel browser | `page.tsx:1013-1031` | tenant | EntityTable |

**Giudizio in breve:**
- **Il primo schermo non risponde alla domanda (grave).** Mostra stati dei cancelli, non massa salariale, fasce o premi in pagamento. Seguono otto schede tecniche, due con termini inglesi («Pool bonus», «Record di handoff payroll»).
- **Il mandato tecnico scrive raccomandazioni (grave).** TENANT_ADMIN ha `compensation_intelligence:update` (`000210_tenant_admin_permission_allowlist.sql:90`) e vede il modulo. `createRecommendation` controlla solo il tenant (`compensation/service.ts:188-212`). ADR-0067 lascia questi permessi come seguito; per I22 sono un difetto.
- **Il peso economico è un indicatore di retribuzione.** Il TENANT_ADMIN lo legge su tutto il tenant, con maschera solo per la piattaforma (`compensation/service.ts:96-98`, `:451-456`).
- **Due numeri affiancati su basi diverse.** I riquadri contano il tenant, la tabella la catena (`compensation/service.ts:153-156`).
- **Torta a sei parti senza etichette** (`page.tsx:610-634`, `:626`), che ripete i sei numeri dei riquadri accanto (`page.tsx:777-797`).
- **Schede forse vuote (da verificare).** Il commento del codice chiama «dormienti» le tabelle dei premi (`page.tsx:636`): resta da misurare su RTL quante righe hanno variabile, fondi, regole e consegne.

## Welfare e benefit (/compensation/benefits)

**Chi la usa:** chi ha `compensation_intelligence:read` (`compensation/benefits/page.tsx:29`), TENANT_ADMIN compreso (`000210_tenant_admin_permission_allowlist.sql:88`).

**Che cosa ci decide:** quali piani si usano, quanto costano per persona, dove le adesioni non tornano con i contratti.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Sintesi | piani, adesioni, costo per l'azienda (oggi) | `page.tsx:69-84`, `compensation/service.ts:507-517` | tenant e catena | riquadri |
| Piani | piano, categoria, fornitore, regola, quota azienda, quota persona, aderenti, costo, stato | `page.tsx:89-133` | tenant | tabella scritta a mano, nove colonne |
| Adesioni | persona, unità, piano, dal, al, costo (o «Riservato»), stato | `page.tsx:138-190`, `benefits/repository.ts:88-92` | catena | tabella scritta a mano |
| Segnalazioni | persona, unità, piano, segnalazione, da quando | `page.tsx:196-230`, `benefits/repository.ts:118-124` | catena | tabella scritta a mano |

**Giudizio in breve:**
- **Ci sono le segnalazioni dell'agente.** È l'unica pagina del lotto con un confronto fatto dall'agente. Le segnalazioni però non hanno azione per riga e rimandano all'amministrazione del personale senza collegamento (`hr.json:2296`).
- **Tutto è di oggi.** Non c'è andamento del costo e delle adesioni, né tasso d'adesione o costo per persona (`page.tsx:69-81`).
- **Il costo è calcolato su una retribuzione** (percentuale per stipendio, `benefits/repository.ts:90-92`). Le righe mascherate escono dalle somme e la pagina lo dice: è corretto.
- **Tre tabelle a mano**, senza pagine né ricerca per persona. Il nome non apre la scheda (`page.tsx:177`, `:218`).

## Analisi retributiva (/analytics/compensation)

**Chi la usa:** chi ha `analytics:view` (`analytics/routes.ts:67`). La voce dichiara COMPENSATION (`000315_classi_di_dato_delle_voci_di_menu.sql:107`), ma la rotta risponde a chiunque abbia il permesso.

**Che cosa ci decide:** dove le retribuzioni escono dalla fascia, dove c'è un divario, quanto costa.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | ambito in codice | `analytics/compensation/page.tsx:147-148` | — | pastiglia |
| Riquadri | profili retributivi, unità, punto medio mediano delle bande | `page.tsx:154-180`, `analytics/service.ts:129-132` | livello del risolutore | riquadri, «0 €» quando mascherato (`page.tsx:173`) |
| Distribuzione per unità | punto medio delle bande | `page.tsx:199-213` | idem | box plot |
| Posizionamento | punto medio e ampiezza di ogni banda | `page.tsx:215-232`, opzioni a `:58-93` | idem | dispersione, quattro colori a rotazione |

**Giudizio in breve:**
- **Analizza le fasce, non le retribuzioni (grave).** Mancano compa-ratio, posizione nella fascia, divario di genere e costo. Il nome «Analisi retributiva» inganna (`analytics.json:61-62`).
- **Chi non deve, vede (grave).** BLUEPRINT_MANAGER e PROCESS_OWNER hanno `analytics:view` (`000057_analytics_permission_seed.sql:25`, `:27`) e il livello TENANT per mandato (`lib/scope/domains.ts:267-271`). Ogni punto della dispersione è la fascia di una posizione, quindi di chi la occupa. Il servizio maschera solo la piattaforma (`analytics/service.ts:135-142`).
- **Perimetro che si allarga se vuoto (grave):** come negli straordinari (`analytics/repository.ts:370`).
- **Grafico non adatto.** Con molte unità i quattro colori si ripetono e la legenda è a 11 px (`_charts-client.tsx:126`).

## Le pagine sorelle insieme (B5): Ciclo di vita

| | Inserimento | Cambi di ruolo | Uscite |
|---|---|---|---|
| natura | elenco | elenco con filtro | elenco |
| ossatura | `_comune.tsx` (finestra, intestazione) e tabella a mano | `_comune.tsx` per intero | `_comune.tsx` e tabella a mano |
| finestra | 3-36 mesi, predefinita 12 | idem | idem |
| sintesi con eccezioni | no | no | no |
| dato presente e non usato | fine della prova | tipo del cambio | motivo e data della cessazione |
| nome della persona | testo | testo | testo |
| pastiglia piena vuol dire | «In forza» | incarico attuale | utenza attiva (anomalia) |
| quadro e segnali | no | no | no |
| pagine e ricerca | no | no | no |

**PC-03:** il Ciclo di vita è armonico nell'ossatura, perché condivide un componente (`lifecycle/_comune.tsx:25-50`), ed è uniforme anche nei limiti: tre registri senza misure, senza motivo e senza agente. La pastiglia piena ha tre significati, e nelle Uscite copre un'anomalia.

## Le pagine sorelle insieme (B5): Tempo di lavoro

| | Presenze | Ferie e permessi | Straordinari | Turni e orari |
|---|---|---|---|---|
| natura | analisi | registro | analisi | registro |
| ossatura | riquadri e grafici | KPIStrip e tre EntityTable | riquadri e quattro grafici | due tabelle a mano |
| finestra | **nessuna** (tutta la storia) | nessuna | **nessuna** | 1-12 mesi |
| ambito dichiarato | codice («Ambito TEAM») | no | codice | no |
| saldi | no | **no** | — | — |
| quadro | assenze, che qui non ci sono | segnale sui saldi, che qui non ci sono | quadro delle assenze | nessuno |
| dato sensibile | — | — | compenso in euro, senza maschera | — |
| tabelle della dottrina | sì, sotto i grafici | sì | sì, sotto i grafici | no |

**PC-03:** Tempo di lavoro non è armonico. Le quattro voci hanno tre ossature e tre modi di trattare il periodo. Due rimandi del quadro portano a pagine che non hanno il dato. Il saldo delle ferie, cioè il dato più atteso, non è in nessuna delle quattro.

## Le pagine sorelle insieme (B5): Retribuzioni

| | Cicli di revisione | Retribuzioni e premi | Welfare e benefit | Analisi retributiva |
|---|---|---|---|---|
| natura | registro per ciclo | otto schede tecniche | registro con segnalazioni | analisi delle fasce |
| ossatura | due tabelle a mano | riquadri, torta, otto EntityTable | riquadri e tre tabelle a mano | riquadri e due grafici |
| mascherato a video | «Nascosto per il tuo profilo», fuori somma | MaskedCell; il peso si vede | «Riservato», fuori somma | «0 €» e vuoto |
| TENANT_ADMIN | legge | legge e scrive | legge | legge (analytics:view) |
| fascia e compa-ratio | no | fasce in una scheda, senza persone | — | fasce senza persone |
| proposta d'agente | no | no | **sì** (segnalazioni) | no |
| da qui si decide | no | no (scrive, non decide) | no | — |

**PC-03:** Retribuzioni non è armonico. Quattro ossature e tre modi di mostrare il mascherato. La stessa proposta d'aumento sta in due voci, e da nessuna delle due si decide. La fascia compare in due pagine e in nessuna accanto alla retribuzione della persona.

## Confronto con il mercato (B6)

Ricerche del 2026-12-07: tre per Ciclo di vita, tre per Tempo di lavoro, tre per Retribuzioni, contando anche quelle fatte prima di scrivere i verdetti. Cito solo ciò che ho letto e di cui ho l'indirizzo. Due letture di quel primo giro le ho perse e non le cito: una pagina di formazione SAP sul Compensation e un articolo Zalaris sul divario di genere. Per questo SAP SuccessFactors qui manca; una pagina di prodotto SAP richiesta direttamente ha risposto 403.

**Inserimento.** Workday sta ritirando la Onboarding Dashboard (release 27R1) e raccomanda gli Onboarding Plans. La dashboard seguiva i compiti dell'inserimento con «a visual progress indicator». Fonte: https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/onboarding/onboarding-dashboard/dan1370797177262.html (aggiornata il 2026-03-13, letta il 2026-12-07). Noi diamo un elenco di nomi senza avanzamento.

**Uscite.** Nel processo d'uscita su Workday di una università, il capo:
- sceglie un motivo primario, volontario o involontario, con il dettaglio;
- aggiunge i motivi secondari, diversi dal primario;
- indica la data di cessazione, l'ultimo giorno di lavoro e la data fino a cui si paga;
- avvia l'uscita solo per i suoi riporti, e il partner HR la approva.

Fonte: https://workday.neiu.edu/sites/default/files/2023-03/Job%20Aid_Termination%20PDF.pdf (letta il 2026-12-07).

Il manuale Workday per gli amministratori segna i motivi come involontari, di pensionamento o selezionabili dal capo. Dice anche che la cessazione può chiudere la posizione e che l'affiancamento serve a formare il sostituto: https://doc.workday.com/workday-education/en-us/course-manuals/hcm-core-supplemental-for-administrators/termination-and-business-process-templates.html (letta il 2026-12-07).

Noi abbiamo motivo e data nel database e non li mostriamo.

**Cambi di ruolo.** Lo stesso manuale tratta il cambio di lavoro come un processo (Change Job), nel quale si dice se la posizione lasciata resta disponibile per affiancare il sostituto. Noi mostriamo da dove a dove, senza tipo né seguito della posizione.

**Presenze e ferie.** Workday dà al capo un cruscotto con saldi e analisi del tempo («Time and absence dashboard showing time off balances and time analysis»). Mette a disposizione dei capi analisi delle assenze («provide absence analytics to managers») e un rapporto di confronto sulle ferie godute. Il dipendente chiede il saldo all'assistente. Fonte: https://www.workday.com/en-au/products/workforce-management/absence.html (letta il 2026-12-07).

I rapporti del tempo libero comprendono:
- i saldi per organizzazione e per persona, passati, correnti o proiettati;
- i riporti per organizzazione;
- il calendario settimanale delle assenze dei riporti (Time Off and Leave Calendar).

Fonte: https://doc.workday.com/admin-guide/en-us/human-capital-management/absence/time-off/time-off-reports-and-dashboards/ang1502721059774.html (aggiornata il 2026-03-13, letta il 2026-12-07). Noi non mostriamo un saldo in nessuna pagina.

**Straordinari e turni.** Workday Scheduling offre:
- un cruscotto dell'ottimizzazione del lavoro con la copertura per ruolo e sede;
- una previsione della domanda («AI-based forecasting that uses external data to predict business needs»);
- regole sulle tutele, come pasti e pause;
- i lavoratori suggeriti per un turno scoperto, ordinati per corrispondenza;
- il controllo del costo del lavoro e del rischio di esaurimento;
- agenti («Trusted AI agents orchestrated by Sana that anticipate, advise, and act in a governed way»).

Fonte: https://www.workday.com/en-us/products/workforce-management/scheduling.html (letta il 2026-12-07). Noi mostriamo orari di fatto e distribuzioni di richieste, senza copertura, soglie né agente.

**Cicli di revisione e retribuzioni.** Workday Compensation:
- modella subito il costo di promozioni e cicli di merito;
- mostra il budget assegnato contro lo speso e avvisa quando si superano linee guida o budget;
- calcola il merito dal compa-ratio;
- dà al capo i grafici del Manager Insights Hub;
- ha un agente delle paghe che segnala le anomalie;
- ha la Pay Equity Discovery Board, che mostra i possibili divari per genere, etnia ed età («Uncover pay bias and stay audit-ready with continuous analysis»).

Fonte: https://www.workday.com/en-us/products/human-resource-management/compensation.html (letta il 2026-12-07). Noi non abbiamo budget, compa-ratio né divario, e l'Analisi retributiva guarda le fasce.

**Welfare.** Il Benefits Insights Hub di Workday è un cruscotto con «enrollment rate, cost per employee, and plan utilization benchmarks» e promette «AI-driven insights and benchmarks». Fonte: https://www.workday.com/en-us/products/human-resource-management/benefits.html (letta il 2026-12-07). Noi abbiamo costo e adesioni di oggi, senza tasso né riferimento. In cambio abbiamo le segnalazioni dell'agente che confrontano adesioni e contratti, che nei testi letti non ho trovato.

**Il punto originale.** Le segnalazioni del welfare e la dichiarazione onesta dei Turni («qui si vede come si lavora davvero») sono la strada giusta. Va estesa a ferie, straordinari e uscite, che hanno il dato e non hanno l'agente.
