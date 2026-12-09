---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per il sottogruppo ORGANIZZAZIONE › Diagnosi (Rete organizzativa, Analisi organizzativa, Salute organizzativa, Analisi VRIO), con la tavola delle pagine sorelle e il confronto con il mercato.
---

# ORGANIZZAZIONE › Diagnosi — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`. Nomi brevi nei verdetti: `data-table-panel.tsx` (la tabella comune, `apps/web/src/components/`), `lib/glossario.ts`, `locales/<lingua>/*.json` (in `apps/web/src`).

Il metro del sottogruppo: un'analisi dice come si calcola e su quali dati, e porta a un'azione.

## Rete organizzativa — /analytics/org-network

Chi la usa: chi ha `analytics:view` (`analytics/routes.ts:91-97`), con perimetro di piattaforma, tenant o catena (`analytics/service.ts:47-59`).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | posizioni attive, scoperte, al vertice, responsabili, ampiezza media del controllo, livelli sotto il vertice | `analytics/org-network/page.tsx:151-192`, `analytics/repository.ts:843-864` | badge «Ambito TENANT/TEAM/PLATFORM» | sei StatsCard con descrizione |
| Profondità | posizioni per livello | `page.tsx:195-205` | come sopra | barre ECharts |
| Ampiezza e portata | primi 15 responsabili per riporti diretti e per riporti in tutta la catena | `page.tsx:208-250`, `analytics/repository.ts:866-899` | come sopra | due barre orizzontali affiancate |

Giudizio in breve: ben spiegata (note di calcolo per ogni grafico), ma non è una rete: misura la gerarchia dei riporti. Nessuna soglia, nessun responsabile fuori norma segnalato, nessun clic, nessuna storia; il perimetro si legge come un codice. Due difetti di perimetro: con un ruolo di catena senza posizioni la query si allarga a tutto il tenant (`analytics/repository.ts:802-805`), e il mandato di piattaforma somma tutti i tenant senza filtro (`analytics/repository.ts:799`). L'ampiezza media mancante si scrive 0 (`page.tsx:182`).

## Analisi organizzativa — /organization

Chi la usa: chi elenca le unità; chi ha `organization_unit:create` crea.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Creazione | modulo nuova unità | `organization/_components/org-unit-forms.tsx` | | modulo sopra la tabella |
| Elenco | nome, tipo, unità superiore, stato, «Modifica» | `organization/page.tsx:30-58` | tenant | DataTablePanel con pagine del server |
| Modifica | nome, superiore, responsabile, attiva | `org-unit-forms.tsx:237-300` | | modulo fra testata e tabella |

Giudizio in breve: la voce promette un'analisi e apre l'anagrafica delle unità con titolo «Unità organizzative». «Modifica» compare a tutti e a chi non ha il permesso apre un editor che dice «non hai i permessi»; spostare o disattivare un'unità è un clic senza conferma; il titolo dell'editor è il codice dell'unità. È la pagina che più tradisce il sottogruppo.

## Salute organizzativa — /org-director/health

Chi la usa: chi ha `org_director:read`, dato anche a TENANT_ADMIN (`000145_capability_rbac_seed.sql:45-52`, `000210_tenant_admin_permission_allowlist.sql:172`).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Sintesi | indice dell'organizzazione e unità per banda | `org-director/health/page.tsx:139-156`, `org-health/service.ts:183-189` | tenant; tutti i tenant per la piattaforma (`org-health/service.ts:31-35`) | sei riquadri |
| Unità | indice, posizione relativa, copertura, sei dimensioni con il campione, stato | `page.tsx:45-108`, `org-health/service.ts:150-214` | come sopra | EntityTable di dieci colonne, la più debole in testa |
| Metodo | come si calcola | `page.tsx:174-183` | | paragrafo in fondo |

Giudizio in breve: la pagina più matura del sottogruppo (domanda chiara, metodo scritto, «—» al posto dello zero). Ma pesi e bande arrivano dall'API e non si mostrano, «Copertura» riceve l'aiuto del glossario sulle posizioni coperte, «Posizione» indica il rango, le dimensioni mascherate sembrano dati mancanti, non c'è andamento né azione, e il consigliere che legge questo indice (`advisor/service.ts:34-39`) non si vede. Un'unità di una persona mostra il coinvolgimento e la prestazione di quella persona («campione di 1») a tutti tranne che alla piattaforma.

## Analisi VRIO — /org-director/vrio

Chi la usa: chi ha `capability:read` (`capability-composition/routes.ts:51-62`).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Sintesi | capacità per verdetto | `org-director/vrio/page.tsx:150-161` | tenant; tutti per la piattaforma (`capability-composition/service.ts:96`) | sei riquadri |
| Capacità | valore, rarità, inimitabilità, organizzazione (percentile e misura grezza), verdetto, evidenza | `page.tsx:54-110`, `capability-composition/service.ts:322-360` | come sopra | EntityTable di sette colonne |
| Metodo | soglie e pesi del valore | `page.tsx:129-138, 179-181` | | testo |

Giudizio in breve: un'idea di valore strategico, ma il nome inganna. Rarità e inimitabilità si calcolano dentro il tenant (1 − possessori/organico), i percentili confrontano le capacità della stessa banca fra loro, e i verdetti parlano di «vantaggio competitivo» come se ci fosse il confronto con i concorrenti; il glossario stesso definisce la rarità rispetto all'esterno. «Verdetto» ed «Evidenza» ricevono aiuti di altri concetti. Testi misti con «capability», VRIO non sciolto, «Barney» non spiegato. Nessuna azione, nonostante il consigliere usi la stessa classificazione.

## Le pagine sorelle insieme (B5)

| | Rete organizzativa | Analisi organizzativa | Salute organizzativa | Analisi VRIO |
|---|---|---|---|---|
| natura | statistica della gerarchia | anagrafica con moduli | indice composito per unità | classificazione delle capacità |
| come si calcola | note per grafico | (niente da calcolare) | metodo in fondo, pesi nascosti | metodo in fondo, pesi del valore sì, dell'inimitabilità no |
| azione proposta | no | (modifica dell'anagrafica) | no | no |
| andamento | no | no | no | no |
| perimetro dichiarato | badge con il codice | no | no | no |
| piattaforma | somma tutti i tenant | — | somma tutti i tenant | somma tutti i tenant |
| colore e stato | — | stato penultimo | stato in coda | verdetto prima dell'evidenza |

PC-03 e NV-08: il sottogruppo non è armonico. Tre analisi e un'anagrafica; nessuna ossatura comune (domanda, come si calcola, risultato, eccezioni, azione). Salute e VRIO sono gemelle curate, Rete è curata ma diversa, Analisi organizzativa non è un'analisi. Nessuna delle quattro mostra le raccomandazioni del consigliere, che pure legge Salute e VRIO.

## Confronto con il mercato (B6)

- Rete organizzativa: Visier Org Design mostra ampiezza media del controllo, livelli, organico e costo, segnala le ampiezze oltre soglia e i livelli in eccesso, e confronta uno scenario futuro con la base (https://www.visier.com/docs/descriptions/application/visier-org-design/, dal risultato di ricerca del 2026-12-07). Un'analisi di rete organizzativa vera misura come comunicano le persone e come passa l'informazione (Microsoft Viva Insights, https://learn.microsoft.com/en-us/viva/insights/advanced/analyst/network-collaboration-insights, dal risultato di ricerca del 2026-12-07). Noi diamo i numeri della gerarchia senza soglie né scenari, con il nome di un'altra analisi.
- Analisi organizzativa: lo stesso Visier Org Design legge le unità con le loro misure e i loro rischi; noi un elenco.
- Salute organizzativa e Analisi VRIO: non ho letto un equivalente diretto; nel confronto con Visier manca l'andamento e il passo verso lo scenario.
