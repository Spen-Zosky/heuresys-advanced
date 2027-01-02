---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per il sottogruppo ORGANIZZAZIONE › Workflows (rami Processi e Progetti, dodici pagine), con le tavole delle pagine sorelle, il confronto fra i due rami e il confronto con il mercato.
---

# ORGANIZZAZIONE › Workflows — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Verdetti in `verdetti/2-organizzazione/` (un file per rotta).

Il sottogruppo si chiama «Workflows» (`locales/it/shell.json:195`), in inglese nella barra italiana, e ha due rami: Processi (`dash_processi`) e Progetti (`progetti`), costruiti in `lib/menu-albero.ts:264-275` e `:376`.

File citati nei verdetti con il nome breve:

- in `apps/web/src`:
  - `progetti-del-tenant.tsx`, `ispeziona/pagina.tsx`, `ispeziona/modello.ts`, `ispeziona/viste.tsx`, `matrice-processi.tsx`, `pubblicabilita.tsx` e `oggetto-contato.tsx` (in `components/`);
  - `data-table-panel.tsx`, `stato-pagina.tsx`, `intestazione-pagina.tsx`, `indicatori-leggibili.tsx` (in `components/`);
  - `dashboard/[famiglia]/page.tsx` e `vista-cruscotto.tsx` (in `app/(authenticated)/dashboard/`);
  - `assegna-unita.tsx` e `gestione-progetto.tsx` (accanto alle loro pagine);
  - `menu-testi.ts` e `menu-albero.ts` (in `lib/`);
  - i dizionari in `locales/it/`.
- in `apps/api/src/modules`: `processes/*`, `projects/*`, `approvals/*`, `organization-unit-processes/repository.ts`, `dashboard/blocchi.ts`, `dashboard/service.ts`.
- `project-plan.ts` (in `packages/shared/src/schemas`).
- le migrazioni in `db/migrations`.

## Workflows › Processi

### Processi del tenant — /tenant-processes

Chi la usa: chi ha `organization_unit_processes:read` (`000502_i_processi_del_tenant_hanno_una_voce_di_menu.sql:39-41`). Domanda: quali processi ha l'azienda, chi ne risponde, chi ci lavora. Titolo a video «Processi», voce «Processi del tenant».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | processo, responsabile (persona e posizione), sottoprocessi, attività, unità | `/v1/processes?level=1`, `processes/repository.ts:29-63` | tenant (tutti i tenant per un mandato di piattaforma, con filtro) | tabella da 25 righe; la riga apre la scheda del processo |
| Matrice | processi e sottoprocessi × unità, ruolo RACI per cella | `/v1/processes/matrice` | tenant | matrice in scala di grigi, scorrimento orizzontale, codice del processo come collegamento |
| Riga del glossario | i cinque sensi di «processo» | `oggetto-contato.tsx:22-89` | nessuno | riga e finestra |

Giudizio in breve: è un buon inventario della configurazione, ma non mostra un processo che vive. Mancano esecuzione, avanzamento, ritardi, colli di bottiglia e richieste ferme. La matrice legge il RACI sulla chiave del processo del tenant (`processes/repository.ts:57-58`), mentre la console del responsabile lo scrive sulla chiave del modello (`organization-unit-processes/repository.ts:105-109`). «Responsabile» qui è una persona, in /process-owner è un'unità.

### Ispeziona i processi — /tenant-processes/ispeziona

Chi la usa: chi ha `organization_unit_processes:read` (`000556_le_pagine_ispeziona_di_processi_e_progetti.sql:44-47`). Domanda: com'è fatto un processo e chi passa il lavoro a chi. Titolo «Ispeziona processo».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Scelta | processi di livello 1 | `/v1/processes?level=1` | tenant | tendina; l'id resta nell'indirizzo |
| Quattro viste | attività, unità, precedenze, ore tipiche | `/v1/processes/:id/scheda`, `ispeziona/modello.ts:48-66` | un processo | blocchi, grafo a forze, corsie per unità, tempi; area navigabile con esportazione SVG |
| Interazioni fra le unità | coppie da → a con i passaggi | `ispeziona/modello.ts:124-136` | un processo | tabella sotto le corsie |
| Note | testo libero per vista e per voce, pulsante «Copia tutte le note» | `localStorage` (`ispeziona/pagina.tsx:82`) | il browser | campo sotto ogni vista e in ogni finestra |

Giudizio in breve: è la pagina più ricca del ramo, ma con tre problemi.

- Le frecce sono inventate dall'ordine del catalogo (`ispeziona/modello.ts:51-54`), contro ciò che la scheda del processo dichiara.
- I tempi sono ore tipiche messe in fila, non tempi misurati.
- Le note «Scrivi che cosa cambiare in questa vista» sono uno strumento di revisione per chi sviluppa, esposto nel prodotto.

### Panoramica dei processi — /dashboard/process

Chi la usa: PROCESS_OWNER, TENANT_ADMIN e HRMS_MANAGER (`000316_modello_dei_cruscotti.sql:159-162`). Titolo «Dashboard Processi», voce «Panoramica dei processi».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Processi attivi | processo, «N sottoprocessi · N unità», numero di attività | `blocchi.ts:293-320` | tenant | tabella con testo composto dal server |
| Attività dei processi | tutte le attività con processo ed esecutore | `blocchi.ts:330-358` | unità della catena di chi guarda (`blocchi.ts:70`) | tabella intera |
| Approvazioni in coda | un numero, «In attesa di una decisione» | `blocchi.ts:362-371` | tenant | un contatore in mezza pagina |

Giudizio in breve: è il cruscotto generico per famiglia, con due inventari e un numero. Le tre viste hanno perimetri diversi senza dirlo. La coda non dice chi deve decidere né da quanto, mentre il server conosce scadenze e solleciti (`approvals/sla.ts:1-16`). È la pagina più povera del ramo.

### Catalogo dei processi — /processes

Chi la usa: chi ha `bpm_process:read` (`000050_sys_ui_interfaces_registry.sql:76`). Domanda: quali processi ha il modello di settore e quanto sono descritti bene. Titolo uguale alla voce.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Catalogo | numero d'ordine, nome, essenziale o facoltativo, «N di 8 criteri» | `/v1/blueprint-processes` sulla versione attiva (`(authenticated)/processes/page.tsx:38-51`) | versione del modello attivata dal tenant | tabella paginata dal server; il conteggio dei criteri apre la finestra delle mancanze |

Giudizio in breve: la finestra della pubblicabilità è un buon esempio di dialogo che aggiunge informazione (`pubblicabilita.tsx:52-74`). La pagina però è lavoro di chi costruisce il modello, parla il suo linguaggio («Distingue valori obbligatori, configurabili, derivati…») e sta fra le pagine operative. Elenca lo stesso insieme di /process-owner.

### Approvazioni — /approvals

Chi la usa: chi ha `approval:read` (`000134_approvals_ui_interface.sql:16`); crea chi ha `approval:create`. Domanda: che cosa aspetta una decisione e chi la deve prendere. Titolo uguale alla voce.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuova richiesta | titolo, descrizione, regola, priorità, processo, attività | `POST /v1/approvals` (`approvals/page.tsx:71-83`) | permesso `approval:create` | modulo in un riquadro che si apre |
| Filtri | stato, processo (con conteggi), attività | stato della pagina (`approvals/page.tsx:45-47`) | come l'elenco | tre tendine |
| Elenco | titolo, richiedente, processo e attività, regola, priorità, «N in attesa / M», data, stato | `/v1/approvals`, `approvals/service.ts:225-240` | richieste della propria catena e quelle su cui si decide | tabella paginata dal server, ordinata per data |

Giudizio in breve: elenco vero, paginato, con un perimetro corretto e il titolo che apre la decisione. Ma è un registro e non una coda.

- Le richieste concluse stanno mescolate con quelle in attesa.
- Non c'è la colonna di chi deve decidere, né i giorni di attesa, né la scadenza del passo, anche se `approval_step_due_at` e i solleciti esistono (`approvals/sla.ts:27-38`).
- I filtri non restano nell'indirizzo.
- Creare, approvare e rifiutare scrivono al primo clic.

### Responsabile di processo — /process-owner

Chi la usa: chi ha `process_owner:read` (`000149_process_owner_ui_interface.sql:15`); scrive chi ha `organization_unit_processes:create/delete` (`assegna-unita.tsx:34-37`). Titolo uguale alla voce.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Processi del modello | numero d'ordine, nome, tipo, pulsante «Vedi i ruoli» | `/v1/blueprint-processes`, pagina da 100 (`process-owner/page.tsx:78-87`) | versione del modello attiva | tabella |
| Ruoli delle unità | unità e ruolo RACI del processo scelto | `/v1/organization-unit-processes/by-process/:blueprintId` | un processo del modello | seconda intestazione di pagina (secondo h1) e tabella sotto l'elenco |
| Assegna e togli | unità, ruolo | `POST` e `DELETE /v1/organization-unit-processes` | permessi RACI | modulo; «Togli» con `window.confirm` senza nome dell'unità |

Giudizio in breve: il titolo promette chi risponde di ogni processo, ma la pagina mostra unità su un processo del modello, uno alla volta, e mai una persona. Scrive il RACI sulla chiave che le altre pagine non leggono. Ha due h1. Fa doppione con /processes e con la matrice di /tenant-processes.

## Workflows › Progetti

Tre delle cinque pagine sono lo stesso componente (`progetti-del-tenant.tsx:3-10`, «Tre viste sugli stessi dati di /projects»). Tutte leggono la stessa chiamata, `/v1/projects?limit=200`, e lo stesso vale per /projects e per la tendina di Ispeziona. Il perimetro lo decide il server (`projects/service.ts:82-93`): un mandato HR vede il tenant, gli altri i progetti a cui partecipano. I permessi sono `project:list` (`000558_le_voci_da_creare_della_sidebar_v7.sql:8-11`).

### Progetti del tenant — /tenant-projects

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | progetto, responsabile, inizio, fine (rosso «in ritardo»), avanzamento dichiarato, persone, stato | `/v1/projects?limit=200` più una chiamata `/v1/projects/:id` per progetto per il responsabile (`progetti-del-tenant.tsx:71-84`) | dal server, non detto sotto il titolo | tabella ordinata per nome |

Giudizio in breve: è l'elenco più completo del ramo e il ritardo si vede. Però:

- il responsabile costa una chiamata per progetto, e un errore diventa «nessun responsabile»;
- oltre 200 progetti l'elenco si tronca in silenzio;
- per chi non ha un mandato HR il titolo «del tenant» inganna;
- l'ordine non fa salire i ritardi;
- non c'è un Gantt.

### Andamento dei progetti — /dashboard/projects

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Cinque indicatori | progetti, aperti, in ritardo, avanzamento medio, persone nei progetti aperti | calcolati nel browser sulle righe caricate (`progetti-del-tenant.tsx:147-162`) | come l'elenco | StatsCard senza confronto né tendenza |
| Per stato | progetti per stato | `progetti-del-tenant.tsx:153` | come sopra | barre HTML statiche |
| Scadenze | fine entro 60 giorni e ritardi | `progetti-del-tenant.tsx:164-166` | come sopra | tabella |

Giudizio in breve: ha l'ossatura giusta (sintesi, composizione, eccezioni). Però:

- le misure si calcolano nel browser su al più 200 righe;
- «Persone nei progetti aperti» conta le appartenenze (`progetti-del-tenant.tsx:159`);
- l'avanzamento medio non dice su quanti progetti è calcolato;
- con un errore i contatori mostrano zero;
- il titolo promette un andamento nel tempo che non c'è.

### Panoramica dei Progetti — /projects

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuovo progetto | codice, nome, date | `POST /v1/projects` (`gestione-progetto.tsx:51-60`) | `project:manage` | modulo dietro un pulsante «Crea» con il submit che si chiama anch'esso «Crea» |
| Schede | nome, codice, stato, membri, avanzamento se dichiarato | `/v1/projects?limit=200` (`(authenticated)/projects/page.tsx:28-34`) | come sopra, e qui la descrizione lo dice | schede a due colonne, tutte in una pagina |

Giudizio in breve: la voce promette una «panoramica», la pagina è un elenco di schede con meno dati di /tenant-projects: niente date, niente responsabile, niente ritardo. Mostra il codice tecnico. Il titolo è «Progetti».

### Ispeziona i progetti — /projects/ispeziona

Stesso componente di Ispeziona i processi (`ispeziona/pagina.tsx`), su `/v1/projects/:id/scheda`. Le frecce vengono dalle dipendenze dichiarate (`ispeziona/modello.ts:79`), e questo è corretto. Però il modello del progetto usa solo le date pianificate (`ispeziona/modello.ts:68-84`) e ignora `actualStart`, `actualEnd`, `progressPct` e `status` delle fasi, che lo schema porta (`project-plan.ts:37-40`). La vista Tempi è quindi un piano senza consuntivo e senza linea di oggi. Le note di revisione sono presenti anche qui.

### Catalogo dei progetti — /project-catalog

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Schede | nome, stato, inizio, fine, avanzamento, persone, scopo e obiettivo | `/v1/projects?limit=200`, ordinate nel browser (`progetti-del-tenant.tsx:240-241`) | come sopra | schede a due colonne, tutte in una pagina |

Giudizio in breve: un «catalogo» ha senso per i processi (modelli riutilizzabili), non per i progetti. Qui è la terza copia dell'elenco, con in più scopo e obiettivo, che starebbero nella scheda del progetto.

### Approvazioni dei progetti — /project-approvals

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | titolo, richiedente, priorità, data, stato | `/v1/approvals?resourceType=PROJECT` (`project-approvals/page.tsx:19-23`) | come /approvals | tabella senza filtri |

Giudizio in breve: il visitatore trova sempre «Nessuna approvazione sui progetti». Nessun codice crea richieste di tipo `PROJECT`.

- In `apps/api/src` le richieste nascono con altri tipi.
- Nessuna migrazione scrive `PROJECT` come tipo di risorsa: le sole occorrenze sono valori di altri CHECK.
- Il modulo di /approvals non imposta il tipo.

La descrizione promette «avvio, chiusura, variazioni», flussi che non esistono. È una voce senza flusso che la alimenti.

## Le pagine sorelle insieme (B5)

### Ramo Processi

| | Processi del tenant | Ispeziona i processi | Panoramica dei processi | Catalogo dei processi | Approvazioni | Responsabile di processo |
|---|---|---|---|---|---|---|
| oggetto | processi del tenant | un processo del tenant | processi, attività, richieste | processi del modello | richieste | processi del modello e unità |
| perimetro | tenant | tenant | misto: tenant e catena | versione del modello | catena e decisioni proprie | versione del modello |
| ossatura | schede elenco e matrice | tendina e quattro diagrammi | griglia di viste generiche | tabella | modulo, filtri, tabella | tabella e secondo blocco sotto |
| contenitore | `max-w-7xl` | nessuno | nessuno | `max-w-7xl` | `max-w-7xl` | `max-w-7xl` |
| titolo contro voce | «Processi» / «Processi del tenant» | «Ispeziona processo» / «Ispeziona i processi» | «Dashboard Processi» / «Panoramica dei processi» | uguali | uguali | uguali |
| «responsabile» | persona della posizione | chi esegue la fase | assente | assente | assente | unità OWNER |
| essenziale e facoltativo | — | — | — | facoltativo giallo | — | facoltativo neutro, essenziale blu |

PC-03 e NV-08: le sei voci mescolano tre oggetti (processi del tenant, processi del modello, richieste), senza che il nome lo dica. /processes e /process-owner elencano lo stesso modello. ET-05: «responsabile» ha due definizioni. SP-05: tre contenitori diversi. RA-07: lo stesso valore ha colori diversi.

### Ramo Progetti

| | Progetti del tenant | Andamento dei progetti | Panoramica dei Progetti | Ispeziona i progetti | Catalogo dei progetti | Approvazioni dei progetti |
|---|---|---|---|---|---|---|
| chiamata | `/v1/projects?limit=200` + N | la stessa | la stessa | la stessa (tendina) | la stessa | `/v1/approvals?resourceType=PROJECT` |
| forma | tabella | contatori, barre, tabella | schede | diagrammi | schede | tabella |
| contenitore | `max-w-7xl` | `max-w-7xl` | `max-w-6xl` | nessuno | `max-w-6xl` | `max-w-7xl` |
| responsabile | sì (N+1) | no | no | per fase | no | — |
| ritardo | sì | sì | no | no | no | — |
| totale | righe caricate | righe caricate | `total` del server | — | righe caricate | `total` del server |
| persone | «Persone» | «Persone nei progetti aperti» (appartenenze) | «membri» | — | «Persone» | — |

PC-03: quattro voci mostrano lo stesso elenco di `/v1/projects` con nomi diversi, la quinta è vuota per costruzione. ET-05: tre parole per le persone. VD-01: il totale si conta in due modi.

## I due rami a confronto

Il ramo Progetti è nato come copia del ramo Processi: una voce per ogni voce sorella (elenco del tenant, panoramica, catalogo, ispeziona, approvazioni). Ma i due oggetti non hanno la stessa forma.

- Un processo ha un modello e un catalogo. Un progetto non ha un modello.
- Un processo ha richieste di approvazione. Un progetto oggi non ne ha nessuna.
- I nomi sono incrociati. «Panoramica dei processi» è il cruscotto, «Panoramica dei Progetti» è un elenco, e il cruscotto dei progetti si chiama «Andamento».
- L'equilibrio è rovesciato. I processi hanno molta struttura e niente esecuzione; i progetti hanno date e stati ma niente piano di portafoglio né consuntivo. In tutti e due mancano ciò che Enzo chiede: flussi vivi, Gantt con oggi e ritardi, colli di bottiglia, coda con chi deve decidere.

## Confronto con il mercato (B6)

- **Processi (esecuzione).** In Workday la vista dei processi di business in corso mostra per ogni passo la scadenza, il completamento e chi l'ha completato. I rapporti «awaiting action» dicono su chi pende la richiesta. Fonti, dal risultato di ricerca del 2026-12-07:
  - doc.workday.com, admin guide, Konzepte für Geschäftsprozess-Framework: https://doc.workday.com/admin-guide/de-de/manage-workday/gesch-ftsprozesse/konzepte-f-r-gesch-ftsprozess-framework/dan1370797847910.html
  - Workflow Aging Report, guida VUMC: https://www.vumc.org/myworkday/sites/default/files/public_files/Training/FIN/Workflow_Aging_Report.pdf

  Noi mostriamo l'inventario e un contatore.
- **Processi (analisi).** SAP Signavio Process Insights ricava dai log colli di bottiglia, tempi di ciclo e throughput, confrontati con riferimenti (https://learning.sap.com/courses/discovering-enterprise-automation-with-sap/identifying-inefficiencies-with-sap-signavio-process-insights, dal risultato di ricerca del 2026-12-07). SuccessFactors documenta i suoi processi di riferimento in Signavio Process Manager (https://groups.community.sap.com/t5/human-capital-management-blogs-by-sap/unlocking-the-power-of-sap-signavio-process-intelligence-for-hr-process/bc-p/13552946, dal risultato di ricerca del 2026-12-07). Noi abbiamo il modello e i diagrammi, ma senza dati di esecuzione, e con frecce ricavate dall'ordine.
- **Progetti.** Workday Projects dà un cruscotto della salute dei progetti in tempo reale, lo stato per gerarchia di progetti, l'utilizzo delle risorse e le ore effettive e previste (https://doc.workday.com/admin-guide/en-us/financial-management/projects/sel1439597740112.html). Il datasheet descrive piani con fasi, attività e tappe (https://www.workday.com/content/dam/web/se/documents/datasheets/datasheet-workday-projects-uk.pdf). Entrambi vengono dal risultato di ricerca del 2026-12-07. Noi mostriamo cinque contatori calcolati nel browser e tre copie dello stesso elenco.
