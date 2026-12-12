---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per GESTIONE DELLE PERSONE › Analisi (Analisi della forza lavoro, Pianificazione dell'organico, Rischio di abbandono, Clima e sondaggi, Scenari what-if, Previsioni, Visualizzazioni), con le domande su metodo, orizzonte e perché, la tavola delle pagine sorelle e il confronto con il mercato.
---

# GESTIONE DELLE PERSONE › Analisi: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`, i contratti in `packages/shared/src/schemas/`. Nei verdetti i file si citano con il percorso più corto che li distingue. `data-table-panel.tsx`, `stato-pagina.tsx`, `intestazione-pagina.tsx` e `indicatori-leggibili.tsx` stanno in `apps/web/src/components/`. `lib/quadro-aree.ts`, `lib/glossario.ts` e `lib/menu-albero.ts` stanno in `apps/web/src/`. `lib/scope/*.ts` sta in `apps/api/src/`. I testi stanno in `apps/web/src/locales/<lingua>/`.

**Il metro del lotto.** La «sezione Risorse Umane dei Contesti» a sei riquadri non c'è nel codice di A-017. Come metro uso il cockpit dei ruoli ghost, che ADR-0063 mette alla base dell'organizzazione ghost: sei strumenti calcolati dal vivo, ognuno con valore, numeratore e denominatore (`modules/cockpit/repository.ts:4-7`), più soglia, polarità, cadenza e semaforo (`schemas/cockpit.ts:16-24`). Una pagina di analisi in armonia con quel metro direbbe:
- quanto vale la misura;
- se è sopra o sotto la soglia;
- da quando, cioè l'andamento sui 36 mesi di RTL;
- dove, cioè la scomposizione;
- perché, cioè le eccezioni spiegate;
- che cosa propone il Capo ghost.

Nessuna delle sette pagine porta soglia, polarità o semaforo. Il quadro in testa mostra lenti a regola fissa (`modules/quadro/lenti.ts:181`). I segnalatori degli agenti sono tre: posizione critica senza successore, ampiezza di controllo, posizione scoperta (`modules/agent-signals/service.ts:9-14`). Nessuno di loro guarda organico, rischio d'uscita, clima, scenari o previsioni.

## Le domande chieste

**Previsioni e scenari dichiarano metodo, orizzonte, incertezza e base storica?** No, nessuno dei due.

| | Previsioni (/analytics/predictions) | Scenari (/scenarios) | Rischio di abbandono (/insights) |
|---|---|---|---|
| metodo | nome del modello e «Affidabilità» in colonna; le misure di accuratezza dei modelli arrivano e si scartano (`modules/predictions/repository.ts:35`) | il calcolatore e le fonti di ogni risultato arrivano e si scartano (`schemas/scenari.ts:202-206`) | regola fissa a pesi (`modules/insights/service.ts:5-8`); a video solo la versione in codice (`insights/page.tsx:142`) |
| orizzonte | nessuno; «Valida fino al» non è l'orizzonte | `horizonMonths` scartato (`schemas/scenari.ts:203`) | nessuno |
| incertezza | «Affidabilità» senza aiuto (`analytics/predictions/page.tsx:124-136`) | la banda «da … a …» c'è (`scenarios/page.tsx:176-178`), ma non dice che cosa rappresenta (`locales/it/hr.json:1954`) | nessuna |
| base storica | valori importati dal sistema precedente e mai ricalcolati (`schemas/predictions.ts:4-5`), la cui ingestione è chiusa (ADR-0038) | data della base e note scartate (`schemas/scenari.ts:334-335`); ipotesi scartate (`schemas/scenari.ts:338`) | i ricalcoli restano nel dato (`modules/insights/repository.ts:360-363`) e non si mostrano |

**Il rischio di abbandono dà il perché di ogni persona e propone un'azione?** Il perché c'è ma è scritto in numeri, e l'azione manca.
- **Il perché in numeri.** La scomposizione sotto la tabella dà sei fattori come «valore 62 · peso 25% · contributo 15,5» (`insights/page.tsx:144-154`, `locales/it/admin.json:1715`), non una frase.
- **Il dato mancante diventa zero.** Un fattore senza dato si disegna come 0 (`insights/page.tsx:148`), mentre la regola lo toglie e ridistribuisce i pesi (`modules/insights/service.ts:9-10`).
- **Nessuna azione.** Non si propone niente: colloquio, revisione, piano di sviluppo.
- **Le previsioni hanno il dettaglio, ma non lo mostrano.** Hanno fattori, suggerimenti e azioni raccomandate per ogni persona (`schemas/predictions.ts:62-66`), che non arrivano a video.
- **Due fonti senza confronto.** Le due fonti del rischio dicono due numeri diversi per la stessa persona, e nessuna pagina li confronta.

## Analisi della forza lavoro (/analytics/workforce)

**Chi la usa:** i sei ruoli con `analytics:view` (`000057_analytics_permission_seed.sql:22-29`): PLATFORM_ADMIN, TENANT_ADMIN, BLUEPRINT_MANAGER, HRMS_MANAGER, PROCESS_OWNER, MANAGER.

**Che cosa ci decide:** dovrebbe dire dove manca personale e dove l'organico cala. Oggi dice quante persone ci sono.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testa | «Ambito TENANT», «Ambito TEAM», «Ambito PLATFORM» | `analytics/workforce/page.tsx:84-86`, `locales/it/analytics.json:3` | livello di chi guarda | pastiglia in codice, nessuna data |
| Riquadri | Organico totale, unità organizzative, titoli di posizione | `analytics/workforce/page.tsx:92-110`, GET /v1/analytics/workforce | persone in forza (`modules/analytics/repository.ts:64-66`) | tre StatsCard |
| Grafici | persone per unità, persone per titolo | `analytics/workforce/page.tsx:113-149`, `modules/analytics/repository.ts:108-130` | come sopra, raggruppato per nome | barre orizzontali ordinate, senza clic |

**Giudizio in breve:**
- **È una fotografia di oggi.** Non mostra andamento, confronto, scomposizione per sede, età, anzianità o contratto, né eccezioni (`modules/analytics/service.ts:61-72`). I 36 mesi di RTL non si vedono.
- **Il perimetro si allarga se è vuoto.** Il filtro di catena si aggiunge solo se la lista delle posizioni non è vuota (`modules/analytics/repository.ts:75`). Chi è TEAM senza dirigere un'unità vede i conteggi del tenant.
- **Si raggruppa per nome.** Due unità omonime si fondono in una barra (`modules/analytics/repository.ts:116`). Un'unità madre conta solo le persone dirette.

## Pianificazione dell'organico (/analytics/workforce-planning)

**Chi la usa:** chi ha `user:list`: la voce (`000545_le_voci_del_ciclo_di_vita_della_selezione_interna_e_dell_organico.sql:57`) e la rotta (`modules/lifecycle/routes.ts:38`) usano lo stesso permesso. Vale la catena (`modules/lifecycle/service.ts:18-25`).

**Che cosa ci decide:** quali unità hanno posizioni scoperte o si svuotano, e dove intervenire.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Finestra | date da/a | `analytics/workforce-planning/page.tsx:58`, `lifecycle/_comune.tsx:36-50` | — | scelta della finestra, fino a 36 mesi (`schemas/lifecycle.ts:16`) |
| Riquadri | posizioni vacanti, persone in forza, uscite, passaggi | `analytics/workforce-planning/page.tsx:81-91` | catena | quattro totali sommati nel browser (47-48) |
| Tabella | per unità: posizioni, coperte, vacanti, persone, arrivi, uscite, passaggi, saldo, copertura | `analytics/workforce-planning/page.tsx:95-134`, GET /v1/lifecycle/plan | catena; fuori dal mandato HR solo le unità con persone (`modules/lifecycle/repository.ts:193`) | tabella a mano, senza pagine, ordine per nome |

**Giudizio in breve:**
- **Il nome promette un piano che non c'è.** Non c'è un organico obiettivo, né un fabbisogno, né uno scarto (`modules/lifecycle/repository.ts:189-192`). La descrizione la dice «punto di partenza degli scenari» (`locales/it/hr.json:2392`), ma non porta a /scenarios.
- **Dati buoni, forma debole.** La domanda è giusta e la tabella è densa. Però le unità scoperte non vengono prima, i movimenti sono una somma e non un andamento, e la tabella scorre in orizzontale a 390 px.
- **Nomi diversi dalle sorelle.** «Vacanti» e «Persone in forza» qui, «Scoperta» e «Organico totale» nelle pagine vicine.

## Rischio di abbandono (/insights)

**Chi la usa:** i sei ruoli con `insights:view` (`000083_insights_permission_seed.sql:28`). Vale la catena (`modules/insights/service.ts:459-463`). Al mandato di piattaforma punteggio, fascia e fattori sono trattenuti (`modules/insights/service.ts:44-66`).

**Che cosa ci decide:** chi rischia di andarsene, perché, e con chi parlare per primo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testa | «Ambito TENANT · N persone valutate», comando «Ricalcola» | `insights/page.tsx:90-97`, `locales/it/admin.json:1685-1686` | catena | codice a video, ricalcolo senza conferma |
| Elenco | persona, punteggio 0-100, fascia | `insights/page.tsx:56-81`, GET /v1/insights | catena | DataTablePanel; nessuna unità, nessun fattore principale, nessuna data |
| Scomposizione | sei fattori normalizzati con peso e contributo, versione del modello | `insights/page.tsx:132-158` | la persona scelta | barre sotto la tabella, fuori vista |

**Giudizio in breve:**
- **Due misure per la stessa domanda.** Questa è una regola fissa mai confrontata con le uscite vere. La descrizione e il glossario la chiamano «probabilità» (`locales/it/admin.json:1684`, `locales/it/common.json:2515`). In /analytics/predictions c'è un'altra misura del rischio (VD-01 grave).
- **Il perché è in numeri e l'azione manca.** Un fattore senza dato appare come 0, e il valore parlante (`raw`, `schemas/insights.ts:28`) si scarta.
- **Aiuto sbagliato.** «Fascia» riceve l'aiuto della banda retributiva (`locales/it/common.json:2523`).

## Clima e sondaggi (/engagement)

**Chi la usa:** i sei ruoli con `surveys:read` (`000078_engagement_surveys_permission_seed.sql:24`). I riscontri li legge chi ha `engagement_feedback:read` (`000114_engagement_feedback_permission_seed.sql:26`).

**Che cosa ci decide:** dove il clima peggiora, perché, e quale piano d'azione aprire.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Sondaggi | titolo, stato, domande, risposte, inviti | `engagement/page.tsx:57-74` | tenant | DataTablePanel; nessun tasso di risposta, nessun periodo |
| Rilevazioni rapide | medie settimanali di umore, carico e soddisfazione | `engagement/page.tsx:27-40`, `modules/engagement/repository.ts:141-177` | tenant, soglia di 5 risposte (`modules/engagement/repository.ts:106`) | linee su tutte le settimane di sempre, asse senza scala |
| Riscontri e piani | testi liberi, stato, piani d'azione | `engagement/page.tsx:160`, `engagement/riscontri-piani.tsx:43` | tenant | elenchi a mano, 50 e 100 righe, stato cambiato senza conferma |

**Giudizio in breve:**
- **Non c'è un indice di clima.** Mancano anche la partecipazione e la scomposizione per unità. Il carico (più alto è peggio) sta sullo stesso asse di umore e soddisfazione (più alto è meglio).
- **Errori che sembrano vuoti.** In caricamento e in errore riscontri e piani dicono «Nessun riscontro» (`engagement/riscontri-piani.tsx:107`, 141).
- **L'andamento non cresce.** Nessun flusso del prodotto scrive rilevazioni rapide: l'area personale le legge soltanto (`modules/me/repository.ts:2462`).

## Scenari what-if (/scenarios)

**Chi la usa:** HRMS_MANAGER e TENANT_ADMIN con `scenario:read` (`000524_i_permessi_degli_scenari.sql:42`, 44).

**Che cosa ci decide:** fra le opzioni di una domanda «che cosa succede se», quale adottare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | scenario, ambito, tipo di analisi, aperto da, aggiornato il, stato | `scenarios/page.tsx:77-131`, GET /v1/scenari | tenant (`modules/scenari/service.ts:261-264`) | tabella a mano senza pagine |
| Dettaglio in riga | versione e data del calcolo, opzioni con «Nessuna azione» e «Raccomandata», risultati con banda | `scenarios/page.tsx:150-181` | lo scenario | carte affiancate |

**Giudizio in breve:**
- **Non si può porre un what-if.** Le rotte di calcolo esistono (`modules/scenari/routes.ts:36-61`), ma nessuna pagina e nessun agente le chiama. Le origini «L'assistente» e «Un agente segnalatore» non hanno chi le produca.
- **Si vede solo il numero finale.** Ipotesi, leve, controlli di equità, orizzonte, calcolatore e fonti si scartano (`schemas/scenari.ts:248`, 250, 338). La descrizione dice «si decide qui» (`locales/it/hr.json:1939`), ma non c'è un comando per decidere.
- **Un difetto su chi vede che cosa.** La rotta dichiara il perimetro di servizio e il servizio filtra solo per tenant: i permessi li hanno «i soli mandati HR» (`modules/scenari/service.ts:250-252`). Ma TENANT_ADMIN, che da ADR-0067 non è un mandato HR (`0067_amministratore_tenant_fuori_dai_mandati_hr.md:22`), tiene `scenario:read`. ADR-0067 lascia come seguito i permessi di contenuto di TENANT_ADMIN (`0067_amministratore_tenant_fuori_dai_mandati_hr.md:35`).

## Previsioni (/analytics/predictions)

**Chi la usa:** i sei ruoli con `predictions:read` (`000080_predictionsml_permission_seed.sql:23`). Vale la catena (`modules/predictions/service.ts:62-70`). Al mandato di piattaforma i giudizi sono trattenuti (`modules/predictions/service.ts:21-35`).

**Che cosa ci decide:** chi è a rischio e quanto è affidabile la stima.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Previsioni | persona, tipo, modello, valore 0-1, esito, affidabilità, «Valida fino al», data, stato | `analytics/predictions/page.tsx:122-162`, GET /v1/predictions | catena | tabella a mano fino a 500 righe, ordine per nome, filtro per tipo nel browser |
| Modelli | modelli del tenant | `analytics/predictions/page.tsx:177-204` | tenant | tabella a mano; accuratezza scartata |

**Giudizio in breve:**
- **La descrizione è falsa.** Dice «previsioni dei modelli del cliente… gli agenti le leggono per segnalare» (`locales/it/analytics.json:252`). Sono invece valori importati e congelati (`schemas/predictions.ts:4-5`), e nessun agente le legge.
- **Un tabulato senza il perché.** Il perché (`details`) e i filtri dell'API (`schemas/predictions.ts:96-102`) non si usano. Il rischio più alto non viene prima.
- **Un altro nome, un'altra misura.** «rischio di uscita» qui e «Rischio di abbandono» in /insights, con due misure diverse.

## Visualizzazioni (/visualizations)

**Chi la usa:** chi ha `visualization:read`: la voce (`000050_sys_ui_interfaces_registry.sql:81`) e le rotte (`modules/visualization-graphs/routes.ts:20`) usano lo stesso permesso. I ruoli che lo tengono non li ho letti.

**Che cosa ci decide:** niente sulle persone. È il registro dei grafi tecnici (organigramma, flussi di processo, mappe del modello d'impresa, `schemas/visualization-graphs.ts:10-14`) e delle loro esportazioni.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | nome, tipo, versione in uso, stato (sempre «Attivo») | `visualizations/page.tsx:56-94` | tenant; per la piattaforma tutti (`modules/visualization-graphs/service.ts:26`) | EntityTable paginata dal server |
| Distribuzione | grafi per tipo | `visualizations/page.tsx:129-141`, `modules/visualization-graphs/repository.ts:58-60` | come sopra | ciambella fino a nove parti, «Nessun dato.» anche in errore |
| Esportazioni | formato, peso, data, «Apri il grafo» | `visualizations/page.tsx:145-180` | tenant | elenco degli ultimi 10, senza il nome del grafo |

**Giudizio in breve:**
- **È fuori posto.** È uno strumento di chi costruisce i disegni, e sta fra le analisi delle persone (PC-01, NV-08).
- **Una ciambella che non serve.** La distribuzione per tipo non serve a decidere.
- **Una parola sbagliata e una oscillante.** «Browser grafici» ed «Export prodotti» sono termini inglesi (`locales/it/admin.json:1423`, 1433). «grafico» e «grafo» si alternano.

## Le pagine sorelle insieme (B5): Analisi

| | Forza lavoro | Pianificazione | Rischio di abbandono | Clima | Scenari | Previsioni | Visualizzazioni |
|---|---|---|---|---|---|---|---|
| natura | fotografia | consuntivo per unità | elenco con punteggio | elenco, andamento, lavoro | elenco con dettaglio | tabulato e modelli | registro di grafi |
| ossatura | tre StatsCard e due grafici | finestra, quattro riquadri, tabella a mano | DataTablePanel e scomposizione sotto | DataTablePanel, linee, elenchi a mano | tabella a mano con dettaglio in riga | due schede di tabelle a mano | EntityTable e ciambella |
| sintesi in testa | tre conteggi | quattro totali | solo «N persone valutate» | solo il numero dei sondaggi | solo «N scenari su M» | solo «N previsioni su M» | solo il numero dei grafici |
| andamento | no | somma della finestra | no | tutte le settimane | no | no | — |
| pagine della tabella | — | nessuna | server | server; 50 e 100 | nessuna | nessuna (fino a 500) | server |
| perimetro detto | «Ambito …» in codice | solo nel vuoto | «Ambito …» in codice | no (tenant) | no (tenant) | «tuo perimetro» | no |
| larghezza | 7xl, **space-y-8** | 7xl | 7xl | 7xl | 7xl | 7xl | 7xl |
| titolo contro voce | uguale | uguale | uguale | uguale | uguale | uguale | uguale |
| quadro in testa | sì (`lib/quadro-aree.ts:33`) | sì (72) | sì (44) | sì (50) | **no** | sì (72) | sì (67) |
| segnali d'agente | no | no | no | no | no | no | — |
| perché e azione | — | pastiglia di copertura | numeri, nessuna azione | piani a mano | «Raccomandata» senza leve | `details` scartato | — |

**PC-03:** Analisi non è armonico. Sette pagine hanno sette ossature. Due pagine misurano la stessa cosa con due calcolatori e due nomi. Due pagine dicono il perimetro in codice, le altre non lo dicono. Nessuna ha andamento, soglia ed eccezioni insieme. Le pagine che dovrebbero parlarsi non si collegano: l'organico non porta alla pianificazione, la pianificazione non porta agli scenari, il rischio non porta al clima. E Visualizzazioni non è un'analisi.

**ET-05 ed ET-12, i termini:**

| concetto | nomi a video | dove |
|---|---|---|
| persone in forza | «Organico totale», «Persone in forza» | `locales/it/analytics.json:11`, `locales/it/hr.json:2414` |
| posizione senza titolare | «Vacanti», «Scoperta» | `locales/it/hr.json:2411-2420`, `locales/it/common.json:2318` |
| rischio d'uscita | «Rischio di abbandono», «rischio di uscita», «rischio d'uscita» | `locales/it/admin.json:1683`, `locales/it/analytics.json:252`, `modules/quadro/lenti.ts:263` |
| «Ambito» | perimetro di chi guarda; tema dello scenario | `locales/it/analytics.json:3`, `locales/it/hr.json:1957` |
| «Fascia» | classe di rischio; banda retributiva | `locales/it/admin.json:1695-1700`, `locales/it/common.json:2522-2523` |
| disegno registrato | «grafico», «grafo» | `locales/it/admin.json:1417-1418`, 1437 |

## Confronto con il mercato (B6)

Ho fatto tre ricerche, tutte il 2026-12-07. Cito solo ciò che ho letto negli estratti.

**Rischio d'uscita e previsioni: Visier.**
- **Metodo e aggiornamento.** Le previsioni individuali di dimissione nascono da un modello random forest che guarda indietro 18 mesi e si aggiorna ogni settimana: https://docs.visier.com/visier-people/Visier%20People%20Metrics/predictions/predictive%20models.htm.
- **Accuratezza dichiarata.** Visier dice di essere fino a 8 volte più accurata dei capi sui tre mesi successivi. È un'affermazione del fornitore: https://www.visier.com/company/news/visiers-predictive-analytics-technology-found-to-be-up-to-8x-more-accurate-at-identifying-resignation-risk-employees/.
- **Il perché per persona.** Paycor, che rivende la funzione, mostra per ogni persona i cinque aspetti che pesano di più nella previsione: https://www.nasdaq.com/press-release/top-hr-software-provider-paycor-launches-new-predictive-resignation-feature-enabling.
- **Clima e gruppi.** Visier usa anche i dati di coinvolgimento e confronta gruppi: https://www.visier.com/blog/ask-visier-resignation-trends-forecasting/.

Noi abbiamo il contrario:
- un punteggio a regola fissa mai confrontato con le uscite;
- una probabilità importata e congelata;
- il perché in numeri normalizzati o non mostrato;
- nessun orizzonte e nessuna accuratezza a video.

**Pianificazione e scenari: SAP SuccessFactors.**
- **Il piano.** La domanda è legata agli obiettivi e l'offerta tiene conto delle uscite attese. Lo scarto si legge per unità, sede e mansione.
- **Gli scenari.** Uno scenario, per esempio di forte crescita, è la base della previsione. Ne seguono gli interventi: assumere, riqualificare, spostare.
- **I ruoli.** Ci sono il pianificatore e l'amministratore.

Fonte: https://blogs.sap.com/t5/human-capital-management-blogs-by-sap/plan-your-workforce-with-sap-best-practices-for-sap-successfactors/ba-p/13488557. La pagina di prodotto elenca la previsione con agenti fra le innovazioni in arrivo: https://www.sap.com/products/hcm/workforce-planning.html.

**Pianificazione: Oracle.** Fissa un tasso d'uscita obiettivo per mansione, le uscite per fascia d'età e il pensionamento per età: https://docs.oracle.com/en/cloud/saas/planning-budgeting-cloud/epbug/wf_strategic_workforce_planning.html.

**Pianificazione e scenari: Workday.** Non ho trovato una pagina di documentazione propria di Workday. Un webinar del 2022 descrive gli scenari di Adaptive Planning sui dati HCM e Prism, che segnalano le uscite non volute: https://info.workday.com/22-05-na-us-fev-wpl-XS-WDLiveMay20WorkforcePlanning_Virtual-fmev-lweb_2021-WebinarRegistration.html.

Noi abbiamo un motore di scenari con calcolatori a cascata, nel tempo e sotto vincoli. Ma:
- non c'è un comando per porre lo scenario;
- non c'è un organico obiettivo;
- la pagina di pianificazione è un consuntivo.

**Organico, clima e visualizzazioni.** Nei testi letti l'organico si legge insieme alle uscite e agli scenari, e il clima insieme al rischio d'uscita. Non ho trovato un equivalente di un registro di grafi fra le analisi. Il punto originale di Heuresys sarebbe che il Capo ghost legga queste misure insieme e proponga l'azione. Oggi i suoi segnalatori non le guardano.

## Criteri nuovi proposti

- **Previsione e scenario dichiarano metodo, orizzonte, incertezza e base storica.**
  - Domanda: chi legge una stima sa come è fatta, su quanto tempo vale, quanto può sbagliare e su quali dati poggia?
  - Prove: `scenarios/page.tsx:171-181` contro `schemas/scenari.ts:202-206` e `modules/predictions/repository.ts:35`.
- **Il perché di una persona è scritto in parole e porta un'azione.**
  - Prove: `insights/page.tsx:144-154`; `schemas/predictions.ts:62-66`.
- **Una misura, un calcolatore.**
  - Domanda: la stessa domanda riceve lo stesso numero in ogni pagina?
  - Prove: `modules/insights/service.ts:5-8` contro `schemas/predictions.ts:1-5`.
- **Una pagina what-if permette di porre il what-if.**
  - Prove: `modules/scenari/routes.ts:36-61`, che nessuna pagina chiama.
