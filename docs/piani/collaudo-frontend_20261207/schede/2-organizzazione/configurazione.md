---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per il sottogruppo ORGANIZZAZIONE › Configurazione (rami Piattaforma, Dati di base, Modello organizzativo, dieci pagine), con la tavola delle sorelle per ramo e il confronto con il mercato.
---

# ORGANIZZAZIONE › Configurazione — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. La posizione delle dieci voci nel menu è in `apps/web/src/lib/menu-albero.ts:248-257` (rami `cfg_piattaforma`, `cfg_dati`, `cfg_modello`). Le etichette sono in `apps/web/src/locales/it/shell.json:80-89`. La voce di `/admin/dati-di-riferimento` non ha chiave nel dizionario: il menu mostra l'etichetta del registro delle interfacce, «Dati di riferimento». La prende da `000555_le_voci_di_menu_delle_pagine_gia_esistenti_della_sidebar_v7.sql:69`, la stessa in italiano e in inglese.

Nei verdetti i file sono citati con il nome breve. Le pagine sono relative a `apps/web/src/app/(authenticated)/`. I componenti stanno in `components/` e i dizionari in `locales/` (dentro `apps/web/src`). I moduli dell'API stanno in `apps/api/src/modules/`. Il pacchetto `@heuresys/ui 1.7.2 dist/index.mjs`, pubblicato su npm, è stato letto il 2026-12-07.

Sei pagine su dieci usano il pannello comune `components/data-table-panel.tsx`, che porta tre difetti in tutte:
- un clic sulla riga apre una finestra che ripete la riga (`:258-266`, `:289-305`);
- le intestazioni sono in maiuscolo a 11 px (`:247`);
- una colonna intestata «Codice» viene nascosta come secondaria (`:52-58`, `:201-202`).

## Piattaforma › Tenant — /tenants

Chi la usa: PLATFORM_ADMIN (tutti i clienti). TENANT_ADMIN e IMPLEMENTATION_CONSULTANT la vedono ristretta alla propria azienda o alle assegnate (`tenants/service.ts:68-74`). Che cosa dovrebbe decidere: quali clienti sono pronti, quali sono bloccati e perché.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuova azienda cliente | codice, nome, settore, paese, dimensione | `tenants/page.tsx:130-210` | solo con tenant:create | modulo sopra il titolo della pagina |
| Elenco | nome, paese, dimensione, stato, Archivia | `tenants/page.tsx:75-126`, `/v1/tenants` | tutti o il proprio, non detto | tabella di 4 colonne, 25 righe |

Giudizio in breve: è un'anagrafica, non il governo dei clienti.
- Manca il settore, che è obbligatorio (I21).
- Non ci sono persone, utenze, ultimo accesso o modello attivo, né chi ha creato o modificato.
- Il modulo di creazione sta sopra il titolo.
- L'archiviazione chiede `window.confirm` con il solo nome.
- I testi mescolano «Registry», «country» e «ND».

## Piattaforma › Contenuti — /content

Chi la usa: chi ha content:read del tenant. PLATFORM_ADMIN vede i documenti di tutti i tenant (`content/repository.ts:5-6`). Che cosa dovrebbe decidere: quali documenti vanno scritti, rivisti o pubblicati.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuovo documento | sei campi e il testo | `content/page.tsx:233-325` | content:create | modulo in testa alla scheda |
| Cerca nei contenuti | risultati della ricerca nel testo | `content/page.tsx:328-386` | come l'elenco | carta |
| Filtri ed elenco | titolo, tipo, categoria, aggiornato, stato | `content/page.tsx:96`, `:192-212` | tenant; per la piattaforma tutti, senza colonna Tenant | tabella, al più 200 righe |
| Categorie | nome, slug, Elimina | `content/page.tsx:503-526` | tenant | elenco |

Giudizio in breve: è la base di conoscenza HR del tenant, messa nel ramo Piattaforma della Configurazione.
- La pagina si apre con il modulo di creazione.
- Ha due ricerche diverse per la stessa intenzione.
- Tronca a 200 righe mentre il conto dice il totale.
- Non mostra l'autore, che pure è nel contratto.
- Una categoria si elimina al primo clic.

## Piattaforma › Richieste di contatto — /leads

Chi la usa: la piattaforma (leads:read, `leads/routes.ts:31-34`). Che cosa dovrebbe decidere: a chi rispondere per primo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Filtro | stato | `leads/page.tsx:143-161` | piattaforma | menu |
| Elenco | persona ed email, azienda e ruolo, provenienza, data e versione del consenso, stato | `leads/page.tsx:58-124`, `/v1/leads` | piattaforma | tabella, al più 100 righe |

Giudizio in breve: il messaggio scritto dalla persona, cioè il contenuto della richiesta, non si vede da nessuna parte.
- Lo stato si cambia da un menu sulla riga, senza conferma.
- La data non è nel formato della casa.
- La versione del consenso compare grezza in ogni riga.
- Oltre 100 richieste l'elenco si tronca in silenzio.

## Piattaforma › Stato del sistema — /system-health

Chi la usa: PLATFORM_ADMIN e PLATFORM_OPERATOR (observability:read). Il secondo vede solo i clienti assegnati (`observability/service.ts:51-68`). Che cosa dovrebbe decidere: se la piattaforma sta bene adesso e che cosa fare se no.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Indicatori | disponibilità dell'API (24 h), pool, permessi in memoria, tenant attivi, accessi e riusi bloccati | `SystemHealthLive.tsx:195-286` | piattaforma; accessi senza perimetro (`observability/service.ts:65`) | cinque riquadri senza soglie |
| Aziende | codice, nome, stato, utenti, ultima attività | `SystemHealthLive.tsx:298-343` | perimetro dell'operatore | tabella scritta a mano |
| Richieste ed errori | endpoint in errore (primi 8), serie a 3 h | `SystemHealthLive.tsx:350-409` | processo dell'API, dall'avvio | componente con titoli inglesi; colonna delle tendenze vuota |
| Database | istruzioni SQL lente | `SystemHealthLive.tsx:413-461` | database dell'app | tabella con «Tenant» sempre «app-db» |
| Registro | ultimi 20 eventi | `observability/repository.ts:185-200` | perimetro | sono azioni self-service delle persone, presentate come «RBAC changes · auth events · migrations» |
| Ruoli e permessi | una frase e un collegamento | `SystemHealthLive.tsx:501-506` | role_matrix:read | scheda che rimanda altrove |

Giudizio in breve: è la pagina più vicina a un quadro di governo, ma in tre punti l'etichetta dice più del dato.
- La «disponibilità» è la quota di richieste senza errore 5xx e vale 100 quando non ci sono richieste (`observability/metrics-store.ts:150-160`).
- Il «registro» sono le azioni self-service delle persone.
- Il «p95» è stimato.

In più:
- Nessun riquadro ha una soglia.
- I componenti condivisi portano testi inglesi fissi.
- Il titolo è diverso dalla voce.
- La Dashboard Piattaforma ripete il tema.

## Dati di base › Consolidamento con il prototipo — /consolidation

Chi la usa: il Direttore HR (HRMS_MANAGER) e i suoi delegati (`consolidation/page.tsx:45-49`). Che cosa dovrebbe decidere: quali dati del tenant prendono la forma del prototipo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Registro delle corse | corse consegnate, numeri | `registro-corse.tsx` | tenant | menu e tabella delle stesse corse, 10 righe |
| Vocabolario comune | equivalenze da approvare o ritirare | `vocabolario-comune.tsx` | tenant | elenco con comandi visibili a tutti |
| Organigramma del cliente | struttura | `organigramma-cliente.tsx` | tenant | chiuso |
| Sessione | avvio, giri, prova, chiusura del gruppo, abbinamenti certi | `consolidation/page.tsx:293-444` | tenant | carta con passi |
| Proposte | la tua azienda, prototipo, esito, fiducia, motivazione, decisione | `consolidation/page.tsx:73-120`, `:446-465` | tenant | tabella con decisione |
| Allineamento | proposte per dominio | `scheda-allineamento.tsx:429-478` | tenant | tabella di 8 colonne senza pagine |

Giudizio in breve: è l'unica pagina del sottogruppo in cui un agente propone e una persona decide, con le motivazioni.
- Il lavoro di decisione sta in fondo, dopo tre sezioni di contesto.
- Il comando che fa solo la prova si chiama «Apporta modifiche» (`locales/it/hr.json:532`).
- «Conferma gli abbinamenti certi», le decisioni in blocco, l'avvio e la chiusura scrivono senza finestra di riepilogo.
- La fiducia è un numero da 0 a 100 senza unità, e il glossario la spiega con il significato sbagliato.
- Le violazioni si leggono con i nomi delle viste del database.

## Dati di base › Tassonomie — /admin/tassonomie

Chi la usa: la piattaforma, che scrive (`lib/scrive-in-piattaforma.ts:16-19`). TENANT_ADMIN legge (`000210_tenant_admin_permission_allowlist.sql:106`, `:162`). Che cosa dovrebbe decidere: se i cataloghi sono completi e corretti.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Professioni | nome, codice, livello | `catalogo-classi.tsx:146-200` | tutto lo schema, senza perimetro del tenant | tabella da 100 righe con ricerca |
| Attività economiche | come sopra, con corrispondenze | `corrispondenze.tsx` | come sopra | tabella |
| Fasce dimensionali | fasce | `cataloghi-impresa.tsx` | catalogo | modulo |
| Modelli operativi | modelli | `cataloghi-impresa.tsx` | catalogo | modulo |

Giudizio in breve: quattro carte impilate, senza schede e senza sintesi.
- Il catalogo è piatto: il padre non si vede.
- Un tenant vede tutto il catalogo invece del suo perimetro (I21).
- Le correzioni del catalogo comune partono senza conferma.
- Il messaggio d'errore parla sempre delle «professioni».
- Lo stesso contenuto si aggiorna in un'altra pagina.

## Dati di base › Acquisizione dei dati di base — /seed-acquisition/runs

Chi la usa: la piattaforma, e chi ha seed_acquisition:approve per le decisioni (`proposte-corsa.tsx:72`). Che cosa dovrebbe decidere: quali proposte acquisite entrano nel catalogo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Esecuzioni | codice (nascosto dal pannello), inizio, fine, stato, Apri | `seed-acquisition/runs/page.tsx:15-42` | non detto | tabella con date ISO |
| Proposte della corsa | chiave naturale e dominio, motivazione, tre decisioni | `proposte-corsa.tsx:48-63`, `:71-91` | corsa | elenco sotto la tabella, senza pagine |

Giudizio in breve: chi decide non vede che cosa approva, perché la proposta mostra solo la chiave e il dominio. La sola garanzia è una motivazione di dieci caratteri.
- Le date sono stringhe ISO (`slice(0, 19)`).
- L'unica colonna che distingue le corse sparisce, perché è intestata «Codice».
- «Esecuzione» e «corsa» indicano la stessa cosa.
- Il titolo è diverso dalla voce.

## Dati di base › Dati di riferimento — /admin/dati-di-riferimento

Chi la usa: PLATFORM_ADMIN e DATA_STEWARD (`000555_le_voci_di_menu_delle_pagine_gia_esistenti_della_sidebar_v7.sql:14-22`). Che cosa dovrebbe decidere: se aggiornare un catalogo ufficiale dalla sua fonte.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Fonti | nome, ultimo aggiornamento riuscito, ultima corsa, Aggiorna ora | `admin/dati-di-riferimento/page.tsx:66-108` | piattaforma | tabella con conferma e lavoro in corso |
| Corse precedenti | fonte, inizio, fine, voci, inserite e aggiornate, stato | `admin/dati-di-riferimento/page.tsx:111-140` | piattaforma | tabella senza pagine |

Giudizio in breve: è la pagina migliore del sottogruppo.
- I nomi vengono dal dizionario e i formati sono italiani.
- La conferma c'è e l'esito è scritto in una frase.

Restano alcuni difetti:
- Il conto delle corse è il numero di righe lette, non il totale (`reference-sync/service.ts:105-106` con `LIMIT 50` in `reference-sync/repository.ts:273-274`).
- La corsa non dice chi l'ha lanciata né perché è fallita.
- L'attesa non ha barra.
- La voce non è tradotta.
- Il titolo è diverso dalla voce.

## Modello organizzativo › Modelli di impianto — /blueprints

Chi la usa: la piattaforma e i consulenti d'avvio. Che cosa dovrebbe decidere: quale modello attivare per un'azienda.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Attivazioni | variante, stato, in vigore dal; Proponi attivazione | `blueprints/page.tsx:120-212` | tutte, dette «per questa azienda» | pannello sopra il titolo |
| Varianti | nome, famiglia, settore «codice · nome» | `blueprints/page.tsx:100-135`, `:214-235` | catalogo | tabella, 25 righe |
| Famiglie e varianti | correzione e creazione | `famiglie-varianti.tsx:91-136` | catalogo | pannello in fondo |

Giudizio in breve: tre elenchi senza sintesi.
- Il primo elenco sta sopra il titolo.
- La didascalia dice «per questa azienda» per un elenco di tutte.
- Il nome della variante di un'attivazione si cerca solo fra le 25 righe della pagina corrente.
- Lo stato ha sempre lo stesso colore.
- Le scritture non chiedono conferma, anche quando non si possono togliere.

## Modello organizzativo › Fascicoli di configurazione — /tenant-blueprints

Chi la usa: la piattaforma e i consulenti (tenant_blueprint:write per creare). Che cosa dovrebbe decidere: a che punto è la configurazione di ogni azienda o trattativa.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuovo fascicolo | codice, nome | `tenant-blueprints/page.tsx:94-137` | tenant_blueprint:write | modulo sopra il titolo, a tutta larghezza |
| Elenco | nome e codice, azienda o «TRATTATIVA», stato | `tenant-blueprints/page.tsx:26-60`, `:139-159` | non detto | tabella senza conto |

Giudizio in breve: un modulo e un elenco.
- L'avanzamento del fascicolo (identità, modello, processi) non si vede dall'elenco.
- Il titolo non porta il conto.
- L'errore di creazione è il testo grezzo dell'API.
- Il modulo non sta nel contenitore della pagina.

## Le pagine sorelle insieme (B5)

### Ramo Piattaforma

| | Tenant | Contenuti | Richieste di contatto | Stato del sistema |
|---|---|---|---|---|
| natura | anagrafica dei clienti | redazione di contenuti HR del tenant | richieste commerciali dal sito | salute tecnica |
| perimetro | piattaforma o proprio, non detto | tenant; piattaforma su tutti senza colonna | piattaforma | piattaforma o assegnati, misto |
| ossatura | modulo sopra il titolo, tabella | titolo, schede, modulo, ricerca, filtri, tabella | titolo, filtro, tabella | titolo, indicatori, cinque schede |
| titolo contro voce | uguale | uguale | uguale | «Stato della piattaforma» / «Stato del sistema» |
| chi ha cambiato che cosa | no | no (autore nel contratto, non a video) | no | registro sbagliato (azioni self-service) |
| conferma delle scritture | `window.confirm` col nome | nessuna sull'eliminazione | nessuna sul cambio di stato | nessuna scrittura |

PC-03 e NV-08: il ramo mette insieme quattro nature diverse. Contenuti è del tenant e Richieste di contatto è commerciale: una mappa precedente le teneva in un ramo «Sito» (`lib/menu-albero.ts:79-80`).

### Ramo Dati di base

| | Consolidamento | Tassonomie | Acquisizione | Dati di riferimento |
|---|---|---|---|---|
| natura | decisione del Direttore HR | cataloghi | proposte da approvare | aggiornamento dei cataloghi dalle fonti |
| chi | HRMS_MANAGER e delegati | piattaforma (lettura anche TENANT_ADMIN) | piattaforma, seed_acquisition:approve | PLATFORM_ADMIN, DATA_STEWARD |
| nome dell'unità di lavoro | corsa | — | esecuzione e corsa | corsa |
| date | — | — | ISO grezze | gg/mm/aaaa hh:mm |
| contenitore | `max-w-7xl` | `max-w-6xl` | `max-w-7xl` più pannello fuori | `max-w-6xl` |
| fiducia | 0-100 senza unità | 0-1 (`corrispondenze.tsx`) | — | — |

Il ramo mescola due cose:
- il lavoro di decisione del cliente (Consolidamento);
- la cura dei cataloghi della piattaforma (le altre tre).

Tassonomie e Dati di riferimento trattano gli stessi cataloghi in due pagine. Acquisizione e Dati di riferimento mostrano corse con due tabelle e due nomi diversi.

### Ramo Modello organizzativo

| | Modelli di impianto | Fascicoli di configurazione |
|---|---|---|
| ossatura | pannello sopra il titolo, tabella, pannello in fondo | modulo sopra il titolo, tabella |
| conto nel titolo | sì | no |
| perimetro | tutte le attivazioni, dette «per questa azienda» | non detto |
| nome del concetto | modello di impianto, modello operativo | fascicolo |

Le due pagine sono armoniche nel difetto: tutte e due mettono un pannello di scrittura sopra il titolo. Nei nomi non lo sono: lo stesso oggetto si chiama prototipo, modello di impianto, modello operativo e fascicolo nelle pagine del sottogruppo.

## Confronto con il mercato (B6)

Tre fonti, lette il 2026-12-07:
- **SAP SuccessFactors.** Il Check Tool elenca i problemi di configurazione con la gravità, la soluzione proposta e, dove si può, una correzione rapida; i controlli di salute girano periodici (https://help.sap.com/doc/66762f12ca9a45b5830c3cb3ec465690/2605/en-US/SF_EC_Configuration_Check_Tool_en.pdf). Il Change Audit dice chi ha cambiato che cosa e quando, anche sui dati di configurazione (https://help.sap.com/docs/successfactors-platform/implementing-and-managing-data-protection-and-privacy/audit-trail-overview).
- **Workday.** Il Configuration Change Tracker mostra le modifiche di configurazione per utente e per periodo, con la traccia di ogni modifica (https://doc.workday.com/admin-guide/en-us/manage-workday/tenant-configuration/implementation-tools/customer-central/configuration-change-tracker/concept--configuration-change-tracker.html). Tenant Compare mette a confronto due configurazioni, con le istanze abbinate e non abbinate e le differenze attributo per attributo (https://doc.workday.com/admin-guide/en-us/manage-workday/tenant-configuration/implementation-tools/customer-central/tenant-compare/compare-tenant-configuration-data.html).

Rispetto a questi, il sottogruppo è fatto di elenchi di righe. Nessuna pagina dice che cosa non va nella configurazione né chi l'ha cambiata. Il consolidamento è l'equivalente più vicino al confronto fra tenant, ma la differenza si vede solo dopo la prova di un intero gruppo.
