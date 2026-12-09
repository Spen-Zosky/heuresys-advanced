---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per AGENTI E ASSISTENTI (Backstage, Cockpit, Capacità, Accessi, Segnalazioni e Richieste degli agenti, Riepilogo settimanale, Consulente organizzativo, Conversazioni con gli agenti), con le tavole delle pagine sorelle, il confronto con il mercato e i criteri nuovi proposti.
---

# AGENTI E ASSISTENTI: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/` e le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue:
- `backstage/_components/*.tsx` sono in `apps/web/src/app/(authenticated)/organization/`;
- `data-table-panel.tsx` è in `apps/web/src/components/`;
- `lib/scope/data-classes.ts` è in `apps/api/src/`;
- gli schemi `schemas/*.ts` sono in `packages/shared/src/`;
- i testi sono in `apps/web/src/locales/it/`;
- l'ADR fondante è `docs/architecture/adr/0063_heuresys_ai_driven_l_organizzazione_ghost.md`.

Il gruppo ha tre sottogruppi (`shell.json:189-194`):

| Sottogruppo | Voci |
|---|---|
| Organizzazione ghost | Backstage, Cockpit |
| Controllo degli agenti | Capacità degli agenti, Accessi degli agenti, Segnalazioni degli agenti, Richieste dell'agente, Riepilogo settimanale |
| Assistenti | Consulente organizzativo, Conversazioni con gli agenti |

Il metro del gruppo è la vetrina della piattaforma agentica che ADR-0063 descrive. Chi apre queste pagine deve rispondere a cinque domande:
- chi sono gli agenti: un Capo per ogni divisione e direzione, con la sua squadra, la sua versione, le sue istruzioni, i suoi strumenti e la sua batteria di prove (ADR-0063, riga 55);
- che cosa hanno trovato e che cosa propongono, con la fonte, la regola, la data, chi ha confermato o scartato e perché (righe 68, 83-86);
- quanto costano e dove si fermano (riga 96);
- come si governano: sospendere, ritirare, approvare, con la conferma e la traccia;
- dove la persona conferma ciò che l'agente propone, perché nessuna scrittura parte senza di lei (D3, D4).

Fatti che valgono per tutto il gruppo:
- **Il Capo agente non si vede in nessuna pagina.** La scheda di un'unità ghost mostra l'unità reale (`backstage/_components/scheda-ghost.tsx:96-186`); del Capo resta la frase «Il Capo agente di … affianca …». Lo schema delle unità ghost non porta né versione né strumenti né prove (`schemas/ghost-units.ts:34-57`). Il solo cockpit acceso è quello della divisione HR, con le sue sette squadre (`admin.json:2823`, `admin.json:2877-2883`); gli altri Capi sono righe con «Nessun modello ancora».
- **Due pagine chiamano agente una regola.** Le Segnalazioni dicono «ciò che gli agenti dell'organizzazione ghost hanno trovato» (`hr.json:1998`), ma le scrivono tre regole con soglie fisse: «qui non pensa nessun modello» (`modules/agent-signals/service.ts:14`). Il Consulente sta sotto Assistenti e dichiara che «niente è generato da un modello linguistico» (`hr.json:1058`). ADR-0063 D9 vuole che una regola si chiami regola (riga 90).
- **Ciò che gli agenti propongono non ha un posto dove si conferma.** Gli interventi del cockpit sono «in attesa di conferma» senza un comando (`backstage/_components/cockpit.tsx:471`, `:581`); le proposte delle conversazioni sono un numero senza rimando (`agents/conversations/page.tsx:134-136`); le raccomandazioni del Consulente non aprono niente.
- **Le pagine di controllo leggono e non governano.** Nessuna pagina sospende un agente o una capacità per un cliente, revoca un accesso o apre la conversazione da cui nasce una decisione del cancello.
- **Il permesso della voce e quello della rotta non coincidono.** Il 2026-11-29 Enzo ha chiuso le voci di Capacità, Accessi e Riepilogo a TENANT_ADMIN (`000538_…sql:10-13`, `000545_…sql:17-18`), ma rotte e pagine chiedono `agent_capability:read`, che TENANT_ADMIN ha (`000481_…sql:44`). Dall'indirizzo il mandato tecnico legge nomi di persone e operazioni fatte per loro conto. Lo stesso per il Consulente con `org_director:read` (`000210_…sql:172`).
- **Decisioni già prese, e rispettate dal codice.** Backstage e Cockpit si aprono a PLATFORM_ADMIN e HRMS_MANAGER (`000526_…sql:36-39`); approvare o ritirare un modello del cockpit resta a `cockpit:approve`; il modo senza conferma è spento in pagina e nell'API (`admin/agent-capabilities/page.tsx:111-112`, `modules/agent-capabilities/service.ts:145-150`). Nessun verdetto le tratta come difetti.

## Backstage — /organization/backstage

**Chi la usa.** PLATFORM_ADMIN e HRMS_MANAGER, con `ghost_unit:read` (`000526_…sql:36-39`, voce in `000538_…sql:44`). Le schede Cockpit e Conoscenza dell'assistente si vedono solo a questi due ruoli (`organization/backstage/page.tsx:131-135`); la riforma chiede `ghost_unit:reform`.

**Che cosa ci decide.** Com'è fatta l'organizzazione ghost che affianca quella reale, se la sua forma è ancora quella giusta, che cosa ha fatto il Capo agente della divisione HR.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riepilogo | unità, divisioni, direzioni, filiali servite, stato della forma | `organization/backstage/page.tsx:175-185` | cliente scelto | una riga di testo con una pillola |
| Cockpit | ruoli con modello e decisioni; cockpit HR di oggi | `cockpit-ruoli.tsx`, `cockpit.tsx` | cliente scelto | tabella comune e pannelli |
| Albero | unità ghost con l'unità reale affiancata | `organization/backstage/page.tsx:201` | cliente scelto | organigramma |
| Elenco, Storia, Deriva | unità attive, periodi, unità da riformare | `organization/backstage/page.tsx:202-204` | cliente scelto | tre tabelle comuni |
| Conoscenza dell'assistente | risposte dell'assistente da rivedere | `backstage/_components/conoscenza.tsx` | anche altri clienti | elenco |

**Giudizio in breve:**
- È la pagina più ricca del gruppo, ma mostra l'organizzazione reale vista da un'altra porta: delle unità ghost si vede tutto, dei Capi agente niente (scheda, versione, strumenti, prove, consumo).
- Tiene tre contesti in una pagina (la struttura, il cockpit, la conoscenza dell'assistente) e il cockpit ha anche una voce sua.
- Gli interventi preparati dal cockpit non si confermano e non si scartano; effetto atteso, fonti e controllo di equità arrivano dall'API e si perdono (`schemas/cockpit.ts:126-130` contro `cockpit.tsx:470-477`).
- Le decisioni sui modelli dei ruoli non chiedono il motivo che l'API accetta (`schemas/cockpit.ts:191` contro `cockpit-ruoli.tsx:57-62`); la storia della forma dice il motivo e non l'autore.
- «Livello» prende la spiegazione dell'inquadramento contrattuale dal glossario; barre a 10,5 px.
- Buono: la riforma con anteprima e motivo, la deriva fra forma e organizzazione reale, le schede in testa.

## Cockpit — /agents/cockpit

**Chi la usa.** Gli stessi due ruoli, con `ghost_unit:read` (voce in `000557_…sql:63`).

**Che cosa ci decide.** Come lavora oggi il Capo agente della divisione HR con le sue squadre, che cosa ha preparato e che cosa manca.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Cockpit dei ruoli | ruoli, modello, decisioni, stato | `cockpit-ruoli.tsx:81-102` | cliente scelto | tabella comune con approva, rimetti in prova, ritira |
| Striscia e allarmi | avvisi e attenzioni, misurato il | `cockpit.tsx:224-283`, `:389` | cliente scelto | spie e celle |
| Parametri di volo, squadre | indicatori per squadra con soglie | `cockpit.tsx:353-454` | cliente scelto | barre e pannelli |
| Interventi, mancanti | interventi preparati, strumenti senza dato | `cockpit.tsx:458-513` | cliente scelto | elenchi |

**Giudizio in breve:**
- È l'unica pagina del gruppo dove si vede un Capo agente al lavoro con la sua squadra, e regge l'idea; ma ripete la scheda Cockpit del Backstage con gli stessi due componenti in ordine inverso (`agents/cockpit/page.tsx:69-72`): due voci per un contesto.
- Solo la vista Oggi: Mese e Trimestre sono spenti (`cockpit.tsx:182-189`).
- Gli interventi aspettano una conferma che nessun comando dà.
- Il titolo dice «Cockpit», il pannello «Cockpit della divisione Risorse Umane e Organizzazione», e l'accesso negato riusa il testo del Backstage.
- Buono: le soglie dichiarate, l'avviso di prova («nessuna scrittura parte da qui»), la scheda dello strumento che dice che cosa manca.

## Capacità degli agenti — /admin/agent-capabilities

**Chi la usa.** La voce si apre con `agent_capability:activate`, quindi HRMS_MANAGER e PLATFORM_ADMIN (`000538_…sql:45`); pubblicare e ritirare chiedono `agent_capability:manage`. La pagina si apre con `agent_capability:read`, che ha anche TENANT_ADMIN.

**Che cosa ci decide.** Che cosa può fare ogni agente, su quali dati, con quale limite, come si annulla, e se per questo cliente chiede conferma.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Capacità | descrizione, codice e versione, modo, stato | `admin/agent-capabilities/page.tsx:60-73` | il tenant di chi guarda | elenco di carte |
| Dettagli | limite di righe, annullamento, operazioni | `admin/agent-capabilities/page.tsx:75-80` | come sopra | testo e codici a spaziatura fissa |
| Nuova capacità | codice, agente, limite | `admin/agent-capabilities/page.tsx:167-194` | — | modulo |

**Giudizio in breve:**
- La descrizione promette «su quali dati», ma gruppi di dati toccati ed esclusi, data di pubblicazione e chi ha deciso il modo arrivano dall'API e non si mostrano (`modules/agent-capabilities/repository.ts:29-35`, `:57-59`).
- Codici tecnici a video e moduli che chiedono di scrivere a mano il codice dell'agente, del concetto e dell'operazione.
- Il cambio di modo non chiede conferma; pubblicare e ritirare usano la conferma del browser senza riepilogo.
- Non dice se e quanto ogni capacità si usa, né offre un comando per sospendere un agente.
- Buono: il modo senza conferma spento con il motivo, i comandi riservati a chi ha il mandato, il rimando al Riepilogo settimanale.

## Accessi degli agenti — /agents/tokens

**Chi la usa.** La voce si apre con `agent_capability:activate` (`000545_…sql:58`); rotta e pagina con `agent_capability:read`.

**Che cosa ci decide.** Che cosa hanno fatto gli agenti per conto di chi, e che cosa ha fermato il cancello.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Finestra e totali | decisioni, passate, fermate, persone | `agents/tokens/page.tsx:62-87` | tutti i tenant per la piattaforma | selettori e frase |
| Per persona | letture, scritture, conversazioni, ultimo accesso, fermate | `agents/tokens/page.tsx:101-127` | come sopra, filtro del tenant nel browser | tabella a mano |
| Decisioni | quando, persona, tipo, operazione, ragione, esito | `agents/tokens/page.tsx:152-178` | come sopra | tabella a mano |

**Giudizio in breve:**
- È il registro del cancello e lo dice bene: ragioni in parole, persone che aprono la loro scheda, troncamento dichiarato.
- Non governa: dalle fermate e dalle scritture non si arriva a nessuna azione, nemmeno ad aprire la conversazione che l'API restituisce (`modules/agent-access/service.ts:63`).
- Capacità e classe d'azione stanno nel registro (`000482_…sql:57-61`) e la lettura non le prende.
- Il filtro del tenant lavora nel browser e i totali non lo seguono; due tabelle a mano senza pagine.
- Dall'indirizzo la apre anche TENANT_ADMIN, e vede per nome le persone del cliente.

## Segnalazioni degli agenti — /agents/signals

**Chi la usa.** Chiunque abbia `notification:read:self` (`000544_…sql:61`): ognuno vede solo le segnalazioni mandate a sé.

**Che cosa ci decide.** Che cosa è stato trovato nel mio perimetro e che cosa devo guardare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Filtro e conteggio | stato, numero di righe | `agents/signals/page.tsx:60-71` | le mie | selettore e frase |
| Segnalazioni | che cosa, su che cosa, perché con soglia, gravità, a chi, viste, scadenza, stato | `agents/signals/page.tsx:80-120`, `:129-143` | le mie, al più 200 | tabella a mano di otto colonne |

**Giudizio in breve:**
- La pagina più vicina al metro: ogni riga dice che cosa, perché con i numeri e la soglia, perché arriva a me, e apre il soggetto.
- Ma le scrive una regola, non un agente, e il titolo dice il contrario.
- Non si può dire se una segnalazione è utile o inutile, né chiuderla con il motivo (ADR-0063 D7, riga 86); non porta un'azione proposta.
- Sta sotto Controllo degli agenti ma mostra solo la casella di chi guarda: nessuno vede tutte le segnalazioni del cliente.
- La lettura si ferma a 200 righe senza dirlo; la gravità non ha colore.

## Richieste dell'agente — /admin/agent-requests

**Chi la usa.** Solo PLATFORM_ADMIN, con `agent_request:read:all` (`000555_…sql:20`, `:70`); decide chi ha `agent_request:decide`.

**Che cosa ci decide.** Che cosa vuole fare l'agente, quanto costa, se lo lascio fare; e quanto spendono gli agenti.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Richieste | titolo, chi, perimetro, data, previsione e tetto, stato, testo, motivo del rifiuto | `admin/agent-requests/page.tsx:48-80` | tutti i clienti, senza colonna del cliente | elenco di carte con Accetta e Rifiuta |
| Chiamate | numero, costo, durata | `admin/agent-requests/page.tsx:127-144` | le ultime 100 chiamate | una frase |

**Giudizio in breve:**
- «Accetta» autorizza la spesa al primo clic, mentre il rifiuto chiede il motivo (`admin/agent-requests/page.tsx:68`).
- Il costo in testa si presenta come un totale ed è la somma delle ultime 100 chiamate, senza periodo (`modules/agent-requests/service.ts:114`).
- Ogni chiamata porta agente, modello, esito, token e costo: niente consumo per agente, che ADR-0063 vuole visibile.
- Non si vede chi ha deciso una richiesta né quando; l'agente che chiede non è nominato.
- Importi in dollari a quattro decimali.

## Riepilogo settimanale — /admin/agent-weekly-summary

**Chi la usa.** La voce si apre con `agent_capability:activate` (`000538_…sql:46`); rotta e pagina con `agent_capability:read`.

**Che cosa ci decide.** Che cosa è stato scritto con l'assistente nella settimana, e se qualcosa è passato senza conferma.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Settimana e tenant | dal, al, tenant | `admin/agent-weekly-summary/page.tsx:79-91` | tutti i tenant per la piattaforma | pulsanti e selettore |
| Totali e allarme | confermate, negate, senza conferma, persone, conversazioni | `admin/agent-weekly-summary/page.tsx:94-110` | tutti i tenant, anche col filtro | cinque riquadri e frase rossa |
| Per persona, Scritture | conti per persona; quando, chi, tenant, operazione, esito | `admin/agent-weekly-summary/page.tsx:112-171` | filtro nel browser | due tabelle a mano |

**Giudizio in breve:**
- La pagina più chiara del sottogruppo: le scritture senza conferma devono restare zero, e se compaiono scatta l'allarme rosso.
- Una settimana alla volta, senza confronto né andamento.
- Con un tenant scelto i riquadri restano di tutti, le tabelle si filtrano nel browser.
- La scrittura arriva con la sua conversazione e non la apre; le persone non aprono la loro scheda.
- Titolo «Riepilogo settimanale dell'assistente» sotto una voce del gruppo degli agenti.

## Consulente organizzativo — /org-director/advisor

**Chi la usa.** Chi ha `org_director:read`: PLATFORM_ADMIN, TENANT_ADMIN, ORG_DIRECTOR e HRMS_MANAGER (`000145_…sql:51`, voce in `000230_…sql:19`).

**Che cosa ci decide.** Che cosa conviene cambiare nell'organizzazione, e perché.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Raccomandazioni | soggetto, regola, azione, fonti con campo e valore, priorità | `org-director/advisor/page.tsx:80-124` | il tenant; per la piattaforma tutti i clienti mescolati | tabella comune, 10 per pagina |
| Metodo | raccomandazioni, regole, scartate, versione delle regole | `org-director/advisor/page.tsx:169-178` | — | una riga |

**Giudizio in breve:**
- Il contenuto è buono: ogni raccomandazione porta l'azione in una frase e le fonti con il valore; le scartate dal controllo delle fonti si contano.
- Ma sta sotto Assistenti e non è un assistente: sono regole fisse, e la pagina stessa lo dice.
- La raccomandazione non porta da nessuna parte: il soggetto è testo, le fonti non si aprono, non si prende in carico né si scarta.
- A ogni apertura si ricalcola e sostituisce la precedente: niente storia, niente data di calcolo a video.
- «Priorità» apre la spiegazione della priorità di una richiesta; «Modello advisor-rules-v1» a video.

## Conversazioni con gli agenti — /agents/conversations

**Chi la usa.** Chi ha `agent_conversation:use:self` (`000544_…sql:62`): ognuno vede le sue.

**Che cosa ci decide.** Che cosa ho chiesto all'assistente, e che cosa aspetta ancora la mia conferma.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Conversazioni | titolo, agente, iniziata, aggiornata, stato dell'ultimo giro | `agents/conversations/page.tsx:58-107` | le mie, al più 200 | tabella a mano |
| Giri | richiesta, quando, stato, risposta, proposte in attesa | `agents/conversations/page.tsx:114-140` | la conversazione aperta | elenco sotto la riga |

**Giudizio in breve:**
- Utile come storico, ma la cosa che conta, le proposte che aspettano la mia conferma, è un numero dentro un giro, senza la proposta e senza il rimando alla finestra dell'assistente dove si conferma.
- In testa non c'è quante proposte aspettano.
- Motivo di arresto e ora di fine arrivano e non si mostrano.
- La voce dice «agenti», la pagina «l'assistente».

## Le pagine sorelle insieme (B5)

### Organizzazione ghost

| | Backstage | Cockpit |
|---|---|---|
| natura | struttura ghost, cockpit, conoscenza | cockpit dei ruoli e cockpit HR di oggi |
| perimetro | cliente scelto, non nell'indirizzo | cliente scelto, non nell'indirizzo |
| ossatura | riepilogo e sei schede | due componenti del Backstage in ordine inverso |
| larghezza | `max-w-[96rem]` | `max-w-[96rem]` |
| titolo contro voce | uguale | «Cockpit» / «Cockpit»; il pannello dice «Cockpit della divisione Risorse Umane e Organizzazione» |
| Capo agente | una frase nella scheda dell'unità | il solo Capo HR con le sue squadre |
| conferma degli interventi | no | no |

**PC-03, Organizzazione ghost.** Le due pagine sono una pagina e mezza: il Cockpit è la scheda Cockpit del Backstage. Il sottogruppo manca della cosa che il nome promette, cioè l'anagrafe dei Capi agente con la loro scheda.

### Controllo degli agenti

| | Capacità | Accessi | Segnalazioni | Richieste | Riepilogo |
|---|---|---|---|---|---|
| natura | registro di configurazione | registro del cancello | casella personale | coda di spesa e costo | riepilogo delle scritture |
| perimetro | tenant di chi guarda | tutti i tenant, filtro nel browser | le mie | tutti i clienti, senza colonna | tutti i tenant, filtro nel browser |
| ossatura | carte con dettaglio in riga | due schede di tabelle a mano | tabella a mano | carte | riquadri e due tabelle a mano |
| pagine | no | no | no (200) | no | no (troncamento dichiarato) |
| andamento | no | no | no | no | no |
| comandi di governo | pubblica, ritira, modo | nessuno | nessuno | accetta, rifiuta | nessuno |
| conferma | del browser; il modo senza | — | — | rifiuto sì, accetto no | — |
| chi ha deciso | no | per conto di chi | — | no | per conto di chi |
| titolo contro voce | «Capacità dell'agente» / «Capacità degli agenti» | uguale | uguale | uguale | «… dell'assistente» / «Riepilogo settimanale» |
| permesso voce contro rotta | activate / read | activate / read | uguale | uguale | activate / read |

**PC-03, Controllo degli agenti.** Cinque pagine, cinque ossature, nessun rimando fra loro salvo Capacità verso Riepilogo. Lo stesso agente compare in cinque pagine senza un posto dove vederlo intero: che cosa può fare, che cosa ha fatto, che cosa ha trovato, quanto ha speso, che cosa ha scritto. Le Segnalazioni sono una casella personale messa fra le pagine di governo.

### Assistenti

| | Consulente organizzativo | Conversazioni con gli agenti |
|---|---|---|
| natura | raccomandazioni da regole fisse | storico dei dialoghi con l'assistente |
| chi pensa | regole, nessun modello | l'assistente |
| ossatura | tabella comune | tabella a mano con riga che si apre |
| proposte | azione in una frase, senza seguito | numero in attesa, senza rimando |
| titolo contro voce | uguale; registro «Consigli operativi» | uguale |

**PC-03, Assistenti.** Le due pagine non si parlano: la raccomandazione non apre una conversazione, la conversazione non dice quale consiglio l'ha mossa. Solo la seconda è un assistente.

**I nomi (ET-05, ET-12).** Nel gruppo convivono «agente», «agenti», «assistente», «Capo agente», «agente dell'organizzazione ghost» per oggetti che a volte sono gli stessi e a volte no (un assistente che risponde, un Capo che sorveglia, una regola che segnala). Il cliente si chiama «cliente», «tenant» e «Azienda». «Livello» è il gradino del Backstage e l'inquadramento del contratto collettivo; «Priorità» è un punteggio del Consulente e l'urgenza di una richiesta.

## Confronto con il mercato (B6)

Ricerche fatte il 2026-12-07, al più tre per sottogruppo. Si cita solo ciò che si è letto.

**Organizzazione ghost.** Workday, Agent System of Record.
- Il registro degli agenti elenca ogni agente con lo stato e l'ultimo cambio di configurazione; dall'agente si apre il profilo con le abilità e l'analisi; il ciclo di vita è registra, configura, attiva, disattiva, archivia; la traccia distingue l'agente che lavora da sé da quello che agisce per una persona (https://doc.workday.com/admin-guide/en-us/workday-ai/agents/setup-considerations--agent-system-of-record.html).
- Il pannello di analisi mostra uso e costo degli agenti (https://doc.workday.com/admin-guide/en-us/workday-ai/agents/view-analytics-for-agents.html, aggiornato il 2026-10-02).
- Ogni agente ha la sua identità e la sua traccia (https://doc.workday.com/admin-guide/en-us/workday-ai/agent-security/concept--agent-security.html).
- Da noi il Capo agente non ha una scheda, una versione a video, un ciclo di vita né un consumo.

**Controllo degli agenti.** Microsoft 365 e Copilot Studio.
- La panoramica degli agenti nell'interfaccia di amministrazione mostra 30 giorni d'attività, le tendenze d'uso e le azioni urgenti: richieste da approvare, agenti senza proprietario, agenti a rischio; l'approvazione spetta a un amministratore dedicato (https://learn.microsoft.com/en-us/microsoft-365/admin/manage/agent-365-overview, aggiornata il 2026-10-23).
- Dall'agente si blocca e si sblocca, si elimina e si ripristina, si assegna un proprietario (https://learn.microsoft.com/en-us/microsoft-agent-365/admin/agent-actions, 2026-09-23).
- L'inventario degli agenti di Copilot Studio mette in quarantena con una finestra di conferma che elenca gli agenti toccati (https://learn.microsoft.com/en-us/microsoft-copilot-studio/guidance/kit-agent-inventory, 2026-09-10).
- Le nostre cinque pagine leggono bene, ma nessuna ha un andamento, un'azione urgente in testa o un comando per fermare un agente.

**Assistenti.** SAP SuccessFactors Joule, SAP People Intelligence, Visier.
- In Joule ogni raccomandazione è una proposta che la persona rivede e conferma (https://help.sap.com/doc/fdb3c3eed1934ed082dc79d331e3a786/cloud/en-US/fe4ce41078d1405eb47115c046fe9c97.pdf); la risposta di un agente chiude con la sezione «Source and AI Reasoning» (https://help.sap.com/docs/successfactors-platform/setting-up-and-using-joule-in-sap-successfactors/joule-agents-overview).
- SAP People Intelligence manda l'allerta quando un indicatore passa la soglia, ne spiega le cause e propone azioni per ruolo, legate ai flussi dove si eseguono (https://www.sap.com/use-cases/joule-assistant/people-intelligence-ai, 2026-10-06).
- Vee di Visier spiega il perché e il «e quindi», e suggerisce la domanda dopo, nel rispetto della sicurezza per ruolo (https://www.visier.com/resources/blog/ai-digital-assistant-vee-for-hr, 2026-11-24).
- Il nostro Consulente ha le fonti con il valore, e questo è al livello del mercato; gli manca il seguito. Le Conversazioni non mostrano la proposta né il luogo della conferma.

## Criteri nuovi proposti

- **La pagina di controllo offre i comandi di governo.**
  - Domanda: chi controlla un agente può sospenderlo, ritirarlo o revocargli una capacità dalla pagina dove ne vede il comportamento, con la conferma, il motivo e la traccia?
  - Prove: `agents/tokens/page.tsx:96-185`, nessun comando; `modules/agent-access/service.ts:63`.
- **Una regola non si chiama agente.**
  - Domanda: ciò che la pagina attribuisce a un agente lo fa davvero un agente, o una regola con soglie fisse?
  - Prove: `modules/agent-signals/service.ts:14` contro `hr.json:1998`; `modules/advisor/service.ts:33-57` sotto la voce Assistenti.
- **Il costo ha periodo e perimetro.**
  - Domanda: un costo o un consumo a video dice su quale periodo e su quali agenti è calcolato, e lo calcola sul periodo intero?
  - Prove: `modules/agent-requests/service.ts:114`; `schemas/agent-requests.ts:130`.
- **Il Capo agente ha la sua scheda.**
  - Domanda: dall'organizzazione ghost si apre ogni Capo con versione, istruzioni, strumenti, batteria di prove, consumo e storia delle decisioni?
  - Prove: `backstage/_components/scheda-ghost.tsx:96-186` e `schemas/ghost-units.ts:34-57` contro ADR-0063, riga 55.
- **Una decisione di governo porta il suo motivo.**
  - Domanda: approvare, ritirare, accettare o rifiutare chiede il motivo e lo mostra dopo, con chi e quando?
  - Prove: `backstage/_components/cockpit-ruoli.tsx:57-62` contro `modules/cockpit/service.ts:153`; `admin/agent-requests/page.tsx:68`.
