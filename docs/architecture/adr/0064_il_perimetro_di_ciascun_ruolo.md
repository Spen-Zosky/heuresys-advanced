# ADR-0064 — Il perimetro di ciascun ruolo: scopo, che cosa vede, che cosa modifica, che cosa gli è escluso, chi decide

- **Status**: PROPOSTO. Diventa ACCETTATO quando Enzo Spenuso lo approva nel thread «Definire il perimetro dei ruoli».
- **Date**: 2026-11-29
- **Redatto da**: Claude Code, thread «Definire il perimetro dei ruoli» del progetto «ENZO: heuresys ecosystem».
- **Richiesta**: Enzo Spenuso, 2026-11-29 alle 16:35 ora di Roma: «accetto tutti. crea qualcosa di simile ad un ADR che definisce in modo chiaro, articolato e preciso il perimetro di ciascuno di questi ruoli e che fa da riferimento definitivo e costante».
- **Basi decise da Enzo** (il 2026-11-29 alle 17:00 ora di Roma Enzo ha approvato anche le raccomandazioni su gradi di linea, capo filiale e rete di RTL: «concordo con le tue raccomandazioni. adesso vanno fate riflettere sia nell'organigramma che nell'ADR dei perimetri», R11 e R12):
  - la definizione del TENANT_ADMIN, 2026-11-29 alle 16:27 ora di Roma (riportata in §3.B3);
  - i consigli sul perimetro di DPO, Custode delle segnalazioni, Responsabile della sicurezza, responsabili di divisione, di direzione e di filiale, Dipendente, accettati con «accetto tutti» alle 16:35;
  - le regole già decise e richiamate in §2 (Backstage e agenti, struttura della barra laterale, permessi legati ai ruoli, incarichi delicati);
  - la correzione del 2026-11-29 alle 16:44 ora di Roma: «abbiamo un HR&ORG_MANAGER (al momento è valentina conti) che è il capo della divisione che ha sotto di sè una Direzione HR ed una Direzione Organizzazione e che HRMS_MANAGER in realtà è il Capo della Direzione HR» (R10).
- **Builds on**: ADR-0027 (due assi), ADR-0032 (il mandato di piattaforma vede retribuzioni e valutazioni mascherate), ADR-0035 (ritirare non è cancellare), ADR-0036 (perimetri gerarchici e funzionali, le cinque eccezioni del §5), ADR-0040 (l'agente legge ciò che legge la persona), ADR-0050 (il mandato come atto a due persone), ADR-0055 (la piattaforma concede con un motivo), ADR-0057 (il modello dei ruoli), ADR-0063 (l'organizzazione ghost, il Backstage, il Capo filiale dell'emendamento E1); la nomenclatura dei titoli dei responsabili e la Direzione Organizzazione e Processi decise da Enzo il 2026-11-28 (PR #606).
- **Emenda, se accettato**: I22 di `CLAUDE.md`, che oggi nomina `HRMS_MANAGER` come plenipotenziario sui dati di business: con R10 il plenipotenziario è l'HR_ORG_MANAGER, e HRMS_MANAGER resta il capo della Direzione Risorse Umane. Le regole di memoria del progetto che nominano HRMS_MANAGER per il Backstage e il cockpit valgono per l'HR_ORG_MANAGER.
- **Non tocca**: gli altri invarianti di `CLAUDE.md`; la mascheratura di ADR-0032; le cinque eccezioni di ADR-0036 §5, che valgono per ogni ruolo descritto qui.

Metro ADR-0063: asse 1, 9; criterio 1

Il metro: ogni funzione è anche dell'agente (criterio 1) solo se il perimetro della persona è definito, perché l'agente legge e propone dentro quel perimetro e mai fuori (ADR-0040, ADR-0063 D3, D8). Assi della sezione 3 del piano di attuazione: governo e sicurezza, e chi usa l'IA.

> **In parole semplici.**
> 1. Questo documento dice, per ogni ruolo della piattaforma, a che cosa serve, che cosa vede, che cosa può cambiare, che cosa non vede mai e chi decide. È il riferimento: quando il codice dice altro, è il codice che va corretto.
> 2. I permessi appartengono ai ruoli, mai alle persone. Quando si nomina una persona, si intende il ruolo che tiene.
> 3. Il TENANT_ADMIN è un tecnico della Divisione IT: integra Heuresys nei sistemi dell'azienda e fa l'help desk tecnico. Non ha nessun ruolo sui contenuti HR.
> 4. La Divisione Risorse Umane e Organizzazione ha un capo, l'HR_ORG_MANAGER, e sotto di sé due direzioni: la Direzione Risorse Umane, guidata dall'HRMS_MANAGER, e la Direzione Organizzazione e Processi, guidata dall'ORG_MANAGER. Oggi nel codice il ruolo HR_ORG_MANAGER non esiste e l'organigramma di RTL non ha la Direzione Risorse Umane (§4.2).
> 5. Il grado nella linea e la funzione sono due cose diverse. Il grado (capo divisione, capo direzione, capo filiale) è uguale in tutte le divisioni e lo dà l'organigramma a chi è titolare dell'unità. La funzione (HR_ORG_MANAGER, HRMS_MANAGER, ORG_MANAGER, TENANT_ADMIN, sicurezza, privacy) si aggiunge solo dove una divisione governa qualcosa per tutta l'azienda.
> 6. Nessuna filiale sta direttamente sotto una divisione. In RTL le filiali vanno sotto la Direzione Rete Commerciale; le aree non servono.
> 7. Solo PLATFORM_ADMIN e HR_ORG_MANAGER vedono il Backstage e le voci degli agenti. Solo PLATFORM_ADMIN cambia la struttura della barra laterale, e la cambia per tutti.
> 8. Oggi i permessi reali si discostano dal perimetro in alcuni punti, elencati in §4. Non si correggono qui: si propongono a Enzo come seguito.

---

## §1 — Contesto

Nel codice ci sono 24 ruoli, più l'HR_ORG_MANAGER che questo ADR introduce (R10) (`packages/shared/src/schemas/role-codes.ts`, specchio del catalogo `sys.sys_auth_roles`). Il loro perimetro oggi è scritto in tre posti diversi: i permessi concessi dalle migrazioni (`sys.sys_auth_role_permissions`), gli insiemi di ruoli in `apps/api/src/lib/scope/` (`resolver.ts`, `mandati.ts`, `mask.ts`) e i commenti delle migrazioni che hanno creato ciascun ruolo. Nessun documento diceva per ogni ruolo, in un posto solo, che cosa deve vedere e che cosa no. Il 2026-11-29 Enzo ha definito il TENANT_ADMIN e ha accettato i consigli sugli altri ruoli: questo ADR li raccoglie e li rende il riferimento.

## §2 — Regole comuni a tutti i ruoli

**R1. I permessi sono dei ruoli, mai delle persone.** Nessun accesso si concede a un'utenza. Quando Enzo nomina una persona («Valentina Conti») in materia di permessi intende il suo ruolo (regola del 2026-11-28).

**R2. Due assi.** Il perimetro di una persona è l'intersezione dell'asse gerarchico (su chi: la propria catena nell'albero delle unità) e dell'asse funzionale (che cosa: `edit`, `read`, `mask`, `none` per classe di dato) (ADR-0027, ADR-0036, I16-I20). Il ruolo di comando nasce dall'organigramma e non si concede a mano (ADR-0057 R2); il ruolo funzionale si concede con un motivo, al massimo uno per persona salvo eccezione dichiarata (ADR-0057 R4).

**R3. Le cinque eccezioni valgono per tutti** (ADR-0036 §5): le segnalazioni sono isolate nel solo canale del Custode; i dati di categoria particolare hanno un accesso separato; la retribuzione dei vertici si vede solo da un livello pari o superiore dell'albero; le valutazioni non comunicate restano invisibili finché non sono comunicate all'interessato; il perimetro dell'intero tenant con le classi sensibili mascherate è del solo DPO.

**R4. Backstage e agenti.** Il Backstage (l'organizzazione ghost, ADR-0063 D2) e le voci degli agenti (capacità, riepilogo settimanale, controllo degli agenti) sono visibili solo a PLATFORM_ADMIN e HR_ORG_MANAGER (permessi `ghost_unit:read`, `ghost_unit:reform`, `agent_capability:activate`). Finché il ruolo HR_ORG_MANAGER non esiste nel codice, questi permessi li porta HRMS_MANAGER, che oggi è il ruolo tenuto dal capo della divisione (§4.2). La regola di Enzo del 2026-11-28 nominava Valentina Conti, cioè il ruolo che tiene: il capo della Divisione Risorse Umane e Organizzazione.

**R5. L'assistente è di tutti, con i permessi della persona.** Ogni persona del tenant usa l'assistente (`agent_conversation:use:self`); l'agente legge ciò che la persona legge e propone ciò che la persona può confermare (ADR-0040, ADR-0063 D3, D8). L'agente non usa mai i mandati di Custode delle segnalazioni e di Responsabile della sicurezza, nemmeno in lettura (ADR-0050 D6 emendato, `MANDATI_MAI_ALL_AGENTE`). Nessuna scrittura parte senza la conferma della persona; il modo `LIBERA` resta spento (ADR-0063 D4).

**R6. La struttura della barra laterale** (gruppi, rami, ordine, nomi) la modifica solo PLATFORM_ADMIN, e la modifica per tutti. Gli altri ruoli non vedono nemmeno i comandi per spostare, rinominare, eliminare, aggiungere o copiare; non esiste un salvataggio per persona (regola di Enzo del 2026-11-29).

**R7. Gli incarichi delicati non si tolgono da un pari.** L'utenza di chi tiene un ruolo pari o superiore non si cambia, non si disattiva e non si cancella da un collega dello stesso grado: un mandato forte si toglie con l'atto a due persone di ADR-0050 D4. Il grado è: 3 piano di piattaforma, 2 mandato forte (`MANDATE_ROLES`), 1 ogni altro ruolo (PR #641, `gradoDeiRuoli` e `puoAmministrareUtenzaDi` in `lib/scope/mandati.ts`).

**R8. Chi propone e chi decide sui contenuti HR.** Sui dati di business del tenant l'ultima parola è dell'HR_ORG_MANAGER (I22). Le decisioni sulle persone le prende la Direzione Risorse Umane (HRMS_MANAGER), quelle su struttura e processi la Direzione Organizzazione e Processi (ORG_MANAGER), dentro gli indirizzi dell'HR_ORG_MANAGER. I responsabili di linea propongono per la propria struttura; le decisioni di ordinaria gestione che un processo assegna loro (approvare una richiesta di ferie, redigere la valutazione di un collaboratore nel ciclo) restano loro.

**R9. Chi concede i ruoli.** I ruoli di comando li calcola l'organigramma. I ruoli funzionali del tenant li concede l'HR_ORG_MANAGER, con il motivo; un mandato forte si concede e si toglie con l'atto a due persone (ADR-0050 D4). I ruoli del piano di piattaforma e il ruolo HR_ORG_MANAGER li concede solo PLATFORM_ADMIN. In RTL Bank, finché è un tenant dimostrativo, il nome del titolare lo sceglie Enzo (ADR-0057 R4).

**R10. La Divisione Risorse Umane e Organizzazione** (correzione di Enzo del 2026-11-29 alle 16:44 ora di Roma). La funzione HR e organizzativa del tenant è una divisione con due direzioni sotto:
- il capo della divisione tiene il ruolo **HR_ORG_MANAGER** (Responsabile Risorse Umane e Organizzazione; Enzo lo chiama HR&ORG_MANAGER, e nel codice il nome si scrive senza la «&»): è il decisore sui dati di business del tenant (I22) e sulle superfici apicali (Backstage, agenti, consolidamento, concessione dei ruoli);
- il capo della **Direzione Risorse Umane** tiene il ruolo **HRMS_MANAGER**: governa i contenuti delle persone (anagrafica di lavoro, competenze, formazione, carriere, successione, valutazioni, retribuzioni, amministrazione del personale);
- il capo della **Direzione Organizzazione e Processi** tiene il ruolo **ORG_MANAGER**: governa la struttura (unità, posizioni, riporti, modello operativo) e i processi.
I nomi delle unità e dei titoli seguono la nomenclatura decisa da Enzo il 2026-11-28 (PR #606): «Responsabile della Divisione Risorse Umane e Organizzazione», «Responsabile della Direzione Risorse Umane», «Responsabile della Direzione Organizzazione e Processi». I tre sono ruoli funzionali che seguono la posizione: chi regge l'unità tiene il ruolo, chi la lascia lo perde. Nel Backstage la divisione ha il suo Capo ghost (ADR-0063 D2); le due direzioni stanno al terzo livello e oggi non hanno un Capo ghost proprio: le serve la squadra di subagenti del Capo della divisione.

**R11. Il grado nella linea e la funzione.** Sono due assi distinti e si sommano.
- **Il grado nella linea** è uguale in tutte le divisioni e non si scrive a mano: lo assegna l'organigramma a chi è titolare dell'unità, così ruolo e organigramma non possono divergere (ADR-0057 R2). I gradi sono: vertice (CEO), **capo divisione**, **capo direzione**, **capo filiale**, capo di un'unità foglia (TEAM_LEADER). Il perimetro gerarchico lo dà l'albero: chi è capo vede la sua unità e tutto ciò che le sta sotto, mai le catene sorelle (I16-I20). I tre gradi capo divisione, capo direzione e capo filiale sostituiscono l'unico `MANAGER` di oggi.
- **La funzione** è un ruolo funzionale che si aggiunge al grado solo dove una divisione o una direzione governa qualcosa per tutta l'azienda: HR_ORG_MANAGER, HRMS_MANAGER e ORG_MANAGER nella Divisione Risorse Umane e Organizzazione (R10); TENANT_ADMIN nell'IT; il Responsabile della sicurezza; il DPO per la privacy. Una divisione nuova funziona subito con il solo grado; una funzione nuova si aggiunge con una decisione di Enzo che emenda questo ADR.

**R12. La rete delle filiali.** Nessuna filiale sta direttamente sotto una divisione: sta sotto una direzione. In RTL, banca regionale con dieci filiali, le aree territoriali non servono: le filiali stanno sotto la **Direzione Rete Commerciale** (oggi Direzione Coordinamento Commerciale, che si rinomina e tiene il codice `DIR-COORD`; la guida il «Responsabile della Direzione Rete Commerciale»), che assegna gli obiettivi, segue i risultati e guida i capi filiale. Le aree restano spente e non si riattivano. I due ex responsabili d'area sono **coordinatori territoriali** di staff del responsabile della direzione (Milano, Brescia-Bergamo), senza unità sotto: non sono un livello gerarchico sopra le filiali. Perché una filiale possa stare sotto una direzione, la regola di annidamento delle unità ammette BRANCH sotto DEPARTMENT (emendamento della 000274, nella PR del thread che cambia l'organigramma). La **Direzione Governo e Supporto Rete** resta una direzione di servizio: pianificazione e budget della rete, controlli e qualità, processi operativi e normativa, supporto amministrativo e formazione commerciale; serve le filiali ma non le comanda. Ogni filiale ha così un solo capo in linea: capo divisione, poi capo direzione, poi capo filiale. Nel Backstage resta un solo Capo filiale ghost per tutte le filiali (ADR-0063 D2, emendamento E1).

## §3 — Il perimetro ruolo per ruolo

Per ogni ruolo: **scopo**, **vede**, **modifica**, **escluso**, **chi decide** (chi concede il ruolo e chi decide su ciò che il ruolo propone). I nomi in italiano sono quelli dell'interfaccia (`apps/web/src/locales/it/shell.json`). I ruoli segnati «perimetro proposto» non erano nei consigli del 2026-11-29: il perimetro descrive ciò che fanno oggi, ripulito dove contrasta con le regole di §2, e diventa definitivo con l'approvazione di questo ADR.

### A. Il piano di piattaforma

**A1. PLATFORM_ADMIN — Amministratore piattaforma** (il ruolo di Enzo, owner della piattaforma).
- **Scopo**: possiede e governa la piattaforma per tutti i tenant: configurazione, ruoli di piattaforma, modelli, agenti, rilasci, struttura dei menu.
- **Vede**: tutti i tenant e tutte le superfici, comprese quelle tecniche; il Backstage e le voci degli agenti. Retribuzioni e valutazioni gli arrivano mascherate (ADR-0032), perché il suo è un mandato tecnico.
- **Modifica**: la configurazione della piattaforma e dei tenant; la struttura della barra laterale per tutti (R6); il catalogo delle capacità degli agenti; i ruoli di piattaforma e il ruolo HRMS_MANAGER (R9).
- **Escluso**: il canale delle segnalazioni e l'identità di chi segnala (ADR-0036 §5); i dati di categoria particolare; retribuzioni e valutazioni in chiaro.
- **Chi decide**: è il ruolo di chi possiede la piattaforma; non si concede ad altri senza una decisione di Enzo.

**A2. BLUEPRINT_MANAGER — Gestore dei modelli** (perimetro proposto).
- **Scopo**: costruisce e mantiene i modelli (blueprint, processi, tassonomie di piattaforma) che i tenant adottano.
- **Vede**: i modelli di piattaforma e i fascicoli di configurazione dei soli clienti che gli sono assegnati (`sys_platform_user_tenant_assignments`).
- **Modifica**: i modelli e i processi; il responsabile dei processi del tenant assegnato (ADR-0060 P3).
- **Escluso**: i dati delle persone; i clienti non assegnati; la concessione dei ruoli.
- **Chi decide**: lo concede PLATFORM_ADMIN. L'adozione di un modello in un tenant la decide l'HR_ORG_MANAGER del tenant.

**A3. IMPLEMENTATION_CONSULTANT — Consulente di avviamento** (perimetro proposto).
- **Scopo**: porta un cliente nuovo dalla firma all'esercizio: corse di ricerca, importazioni, modello operativo.
- **Vede**: i moduli dell'avviamento (blueprint del tenant, corse di ricerca, importazioni, anagrafica del tenant) dei soli clienti assegnati, compresi i candidati delle importazioni in chiaro.
- **Modifica**: le corse di ricerca e di importazione dei clienti assegnati.
- **Escluso**: i clienti non assegnati; l'approvazione dei candidati importati; la concessione dei ruoli; i contenuti HR del tenant dopo l'avviamento.
- **Chi decide**: lo concede PLATFORM_ADMIN; ciò che importa lo approva il tenant.

**A4. PLATFORM_OPERATOR — Operatore di piattaforma** (perimetro proposto).
- **Scopo**: segue il funzionamento tecnico dei clienti assegnati.
- **Vede**: in sola lettura i moduli tecnici dei soli clienti assegnati.
- **Modifica**: niente.
- **Escluso**: i dati delle persone; sessioni e utenze; i clienti non assegnati.
- **Chi decide**: lo concede PLATFORM_ADMIN.

**A5. SALES — Commerciale** (perimetro proposto).
- **Scopo**: segue il rapporto commerciale con i clienti assegnati.
- **Vede**: in sola lettura le informazioni commerciali e di configurazione dei soli clienti assegnati.
- **Modifica**: niente.
- **Escluso**: i dati delle persone; i clienti non assegnati.
- **Chi decide**: lo concede PLATFORM_ADMIN.

### B. I mandati del tenant

**B0. HR_ORG_MANAGER — Responsabile Risorse Umane e Organizzazione** (ruolo da introdurre, R10; in RTL lo regge oggi il capo della Divisione Risorse Umane e Organizzazione).
- **Scopo**: guida la Divisione Risorse Umane e Organizzazione ed è il decisore sui dati di business del tenant (I22).
- **Vede**: tutto il tenant in chiaro (mandato HR, I20), salvo le cinque eccezioni di R3; il Backstage e le voci degli agenti (R4); il consolidamento e gli scenari.
- **Modifica**: ogni dato di business del tenant; le utenze delle persone, dentro R7; decide il modo delle capacità degli agenti, il consolidamento e le riforme del Backstage; concede i ruoli funzionali del tenant (R9); decide sulle proposte delle due direzioni e dei responsabili di linea (R8).
- **Escluso**: le segnalazioni; i dati di categoria particolare fuori dal loro accesso separato; la configurazione tecnica e le integrazioni (sono del TENANT_ADMIN); i ruoli di piattaforma; la struttura della barra laterale.
- **Chi decide**: lo concede PLATFORM_ADMIN, con l'atto a due persone (ADR-0050 D4), a chi regge la divisione.

**B1. HRMS_MANAGER — Responsabile della Direzione Risorse Umane** (R10).
- **Scopo**: guida la Direzione Risorse Umane, sotto la divisione; governa i contenuti delle persone.
- **Vede**: tutto il tenant in chiaro per i contenuti delle persone (mandato HR, I20), salvo le cinque eccezioni di R3.
- **Modifica**: anagrafica di lavoro, competenze, formazione, carriere, successione, valutazioni, retribuzioni, amministrazione del personale, dentro R7; propone all'HR_ORG_MANAGER le decisioni di indirizzo.
- **Escluso**: la struttura organizzativa e i processi (sono dell'ORG_MANAGER, che lui legge); il Backstage e le voci degli agenti; il consolidamento in decisione; la concessione dei ruoli; le segnalazioni; la configurazione tecnica.
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone, a chi regge la Direzione Risorse Umane.

**B2. PEOPLE_MANAGER — Responsabile del personale** (perimetro proposto).
- **Scopo**: gestione operativa delle persone per conto della Direzione Risorse Umane.
- **Vede**: tutto il tenant per perimetro (mandato HR), con le cinque eccezioni di R3; in lettura i dati importati.
- **Modifica**: i dati nativi e ibridi delle persone (obiettivi, competenze, formazione, carriera, KPI, posizioni, organigramma), dentro R7.
- **Escluso**: i dati importati in scrittura; GDPR, avviamento, selezione, tassonomia, segnalazioni; il Backstage e gli agenti; la concessione dei ruoli.
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone; le decisioni di indirizzo restano dell'HR_ORG_MANAGER.

**B3. TENANT_ADMIN — Amministratore tenant** (definizione di Enzo del 2026-11-29).
- **Scopo**: è il responsabile della gestione tecnologica e lavora nella Divisione IT. Presidia l'integrazione di Heuresys Advanced nei sistemi informativi dell'azienda. Si interfaccia con l'help desk tecnico del fornitore della piattaforma ed è a sua volta l'help desk tecnico degli utilizzatori interni. È responsabile degli interventi utili all'interoperabilità: l'onboarding tecnologico, i sistemi di connessione con gli altri sistemi aziendali (per esempio SAP o Zucchetti), gli estrattori e i connettori. Non ha alcun ruolo sui contenuti.
- **Vede**: la configurazione tecnica del tenant; le utenze (nome, email, stato, ruoli, ultimo accesso) per fare l'help desk; lo stato delle integrazioni, delle importazioni e dei connettori; il modello operativo in lettura (`operating_model:read`) per l'onboarding; la struttura delle unità come contenitori, senza i dati delle persone.
- **Modifica**: la configurazione tecnica del tenant; i connettori, gli estrattori e le corse di importazione tecnica; il ciclo di vita tecnico delle utenze (creazione, attivazione, sblocco, reimpostazione dell'accesso) dentro R7.
- **Escluso**: tutti i contenuti HR (dati delle persone, competenze, valutazioni, retribuzioni, formazione, KPI, obiettivi, carriere, successione, scenari, consolidamento, selezione); il Backstage e le voci degli agenti (R4); la concessione dei ruoli; le operazioni GDPR sui dati delle persone; le segnalazioni.
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone, a una persona della Divisione IT.

**B4. DPO — Responsabile protezione dati** (consiglio accettato il 2026-11-29).
- **Scopo**: controllo sulla protezione dei dati. È un ruolo di controllo, non di gestione.
- **Vede**: i registri dei trattamenti, le richieste degli interessati, i consensi e i registri degli accessi. Vede i dati di una persona solo dentro una pratica aperta (accesso, rettifica, cancellazione) che la riguarda.
- **Modifica**: le pratiche degli interessati (apre, istruisce, chiude, esporta, cancella nei casi di legge); non modifica mai i contenuti HR.
- **Escluso**: i dati delle persone fuori da una pratica aperta; retribuzioni e valutazioni fuori dalla pratica; le segnalazioni; il Backstage e gli agenti.
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone.

**B5. WHISTLEBLOWING_CUSTODIAN — Custode segnalazioni** (consiglio accettato il 2026-11-29).
- **Scopo**: gestisce il canale delle segnalazioni del D.Lgs. 24/2023.
- **Vede**: solo il canale delle segnalazioni e il proprio fascicolo.
- **Modifica**: lo stato e l'istruttoria delle segnalazioni.
- **Escluso**: l'identità di chi segnala, che nessuno vede, nemmeno PLATFORM_ADMIN: non si memorizza (`modules/whistleblowing/repository.ts`); il resto della piattaforma oltre al proprio fascicolo. L'agente non usa mai questo mandato (R5).
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone.

**B6. SECURITY_ADMIN — Amministratore sicurezza** (consiglio accettato il 2026-11-29).
- **Scopo**: controllo della sicurezza degli accessi, dal lato del controllo.
- **Vede**: utenze, accessi, sessioni, secondo fattore (2FA), registri e incidenti di sicurezza.
- **Modifica**: la politica del secondo fattore; la revoca delle sessioni e il blocco di un'utenza compromessa, dentro R7.
- **Escluso**: i contenuti HR, come il TENANT_ADMIN; la concessione dei ruoli; il Backstage e gli agenti. L'agente non usa mai questo mandato (R5).
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone.

**B7. DATA_STEWARD — Custode del dato** (perimetro proposto).
- **Scopo**: custodisce il dato che arriva da fuori.
- **Vede**: le corse di importazione, la sincronizzazione delle fonti, la provenienza, il registro dei conflitti fra dato importato e dato nativo; i candidati delle importazioni mascherati.
- **Modifica**: la risoluzione dei conflitti e le corse di importazione.
- **Escluso**: la scrittura sui dati nativi; i contenuti HR in chiaro; il Backstage e gli agenti.
- **Chi decide**: lo concede l'HR_ORG_MANAGER.

**B8. TAXONOMY_STEWARD — Referente tassonomia** (perimetro proposto).
- **Scopo**: governa le competenze e i ruoli professionali del proprio tenant.
- **Vede**: il catalogo delle competenze, dei ruoli professionali e dei sinonimi del tenant.
- **Modifica**: lo stesso catalogo, nel solo tenant.
- **Escluso**: la tassonomia di piattaforma (di PLATFORM_ADMIN); i dati delle persone.
- **Chi decide**: lo concede l'HR_ORG_MANAGER.

**B9. RECRUITER — Selezionatore** (perimetro proposto).
- **Scopo**: conduce la selezione dall'inizio alla fine.
- **Vede**: le richieste di personale, i candidati, i colloqui e le offerte del tenant.
- **Modifica**: lo stesso ciclo della selezione.
- **Escluso**: i dati dei dipendenti oltre a ciò che serve alla selezione interna; retribuzioni e valutazioni dei dipendenti.
- **Chi decide**: lo concede l'HR_ORG_MANAGER; l'offerta la approva chi il processo indica.

**B10. HIRING_MANAGER — Responsabile assunzione** (perimetro proposto).
- **Scopo**: è il responsabile della struttura che assume.
- **Vede**: le richieste e i candidati della propria struttura (sotto-albero).
- **Modifica**: il riscontro dei colloqui.
- **Escluso**: le offerte; le strutture fuori dal proprio sotto-albero.
- **Chi decide**: lo concede l'HR_ORG_MANAGER.

**B11. PROCESS_OWNER — Responsabile di processo** (perimetro proposto).
- **Scopo**: governa i processi di cui regge la posizione di responsabile.
- **Vede**: i propri processi, le attività, le approvazioni e i loro indicatori; il lavoro, non le persone.
- **Modifica**: la descrizione e gli indicatori dei propri processi; propone le modifiche al disegno.
- **Escluso**: i dati personali oltre ai nomi di chi svolge le attività; i processi di cui non è responsabile.
- **Chi decide**: lo concede l'HR_ORG_MANAGER; il ridisegno lo decide l'HR_ORG_MANAGER (ADR-0060 P3).

**B12. ORG_MANAGER — Responsabile della Direzione Organizzazione e Processi** (R10; ruolo da introdurre: nel catalogo c'è già `ORG_DIRECTOR`, «Direttore organizzativo», senza titolari, e il seguito decide se riusarlo con questo nome o ritirarlo).
- **Scopo**: guida la Direzione Organizzazione e Processi, sotto la divisione; governa la struttura e i processi del tenant.
- **Vede**: l'organigramma completo, le posizioni, i riporti, il modello operativo, i processi e i loro indicatori; delle persone ciò che serve alla struttura (chi regge che cosa), senza retribuzioni né valutazioni individuali.
- **Modifica**: unità, posizioni, riporti, modello operativo, processi e loro responsabili, dentro R7; propone all'HR_ORG_MANAGER i riordini.
- **Escluso**: i contenuti delle persone (sono dell'HRMS_MANAGER); il Backstage e le voci degli agenti; la concessione dei ruoli; le segnalazioni; la configurazione tecnica.
- **Chi decide**: lo concede l'HR_ORG_MANAGER con l'atto a due persone, a chi regge la Direzione Organizzazione e Processi; un riordino lo decide l'HR_ORG_MANAGER.

### C. I ruoli di comando (calcolati dall'organigramma, ADR-0057 R2)

**C1. CEO — Amministratore delegato** (perimetro proposto).
- **Scopo**: vertice dell'azienda.
- **Vede**: tutta l'azienda per catena: organico, competenze, valutazioni comunicate, formazione, piani di successione e retribuzioni individuali, salvo le eccezioni di R3.
- **Modifica**: ciò che un processo gli assegna (approvazioni); propone sul resto.
- **Escluso**: le segnalazioni; i dati di categoria particolare; il Backstage e gli agenti; la configurazione.
- **Chi decide**: lo calcola l'organigramma; sui contenuti decide l'HR_ORG_MANAGER (R8).

**C2. Capo divisione** (grado di linea, R11; codice proposto `DIVISION_HEAD`, oggi `MANAGER`; consiglio accettato il 2026-11-29).
- **Scopo**: guida una divisione.
- **Vede**: le persone della propria divisione e di tutte le direzioni e le unità sotto: organico, competenze, valutazioni comunicate, formazione, piani di successione e **retribuzioni individuali**.
- **Modifica**: ciò che un processo gli assegna (approvazioni, valutazioni dei collaboratori diretti nel ciclo); propone il resto.
- **Escluso**: le catene sorelle; la retribuzione di chi sta sopra di lui (R3); le segnalazioni; il Backstage e gli agenti, salvo che tenga la funzione HR_ORG_MANAGER.
- **Chi decide**: lo assegna l'organigramma al titolare della divisione; sulle persone decide la Direzione Risorse Umane (R8).

**C3. Capo direzione** (grado di linea, R11; codice proposto `DEPARTMENT_HEAD`, oggi `MANAGER`; consiglio accettato il 2026-11-29).
- **Scopo**: guida una direzione.
- **Vede**: le persone della propria direzione e delle unità sotto, come C2; delle retribuzioni **solo i totali della struttura**, non gli importi individuali.
- **Modifica**, **Escluso**, **Chi decide**: come C2, riferiti alla direzione.

**C4. BRANCH_MANAGER — Capo filiale** (grado di linea, R11 e R12; consiglio accettato il 2026-11-29).
- **Scopo**: guida una filiale; è il terzo grado di linea, sotto il capo della direzione da cui la filiale dipende.
- **Vede**: le persone della propria filiale: organico, presenze, ferie, competenze, formazione e valutazioni comunicate dei suoi collaboratori; delle retribuzioni **solo i totali della filiale**, mai i dati individuali.
- **Modifica**: conferma ferie e presenze dei collaboratori; propone assunzioni, trasferimenti, formazione e valutazioni.
- **Escluso**: le altre filiali; le retribuzioni individuali; le segnalazioni; il Backstage e gli agenti.
- **Chi decide**: lo assegna l'organigramma a chi è titolare di un'unità di tipo filiale; le decisioni sulle persone restano alla Direzione Risorse Umane (R8). Nel Backstage c'è un solo Capo filiale ghost per tutte le filiali (ADR-0063 E1).

**C5. TEAM_LEADER — Capo squadra** (perimetro proposto).
- **Scopo**: guida un'unità foglia (un ufficio o una squadra senza unità sotto).
- **Vede**: le persone della propria unità: organico, presenze, ferie, competenze, valutazioni comunicate, formazione.
- **Modifica**: ciò che un processo gli assegna; propone il resto.
- **Escluso**: retribuzioni, individuali e totali; le altre unità; il Backstage e gli agenti.
- **Chi decide**: lo calcola l'organigramma; decide l'HR_ORG_MANAGER.

### D. Il ruolo di tutti

**D1. USER — Dipendente** (consiglio accettato il 2026-11-29).
- **Scopo**: ogni persona del tenant; ce l'hanno tutti (ADR-0057 R3).
- **Vede**: il proprio fascicolo completo (anche retribuzione e valutazioni comunicate); l'organigramma; la rubrica (nome, ruolo, struttura, contatti). Usa l'assistente con i propri permessi (R5).
- **Modifica**: i propri dati modificabili, le proprie richieste (ferie, formazione, obiettivi di carriera), le autovalutazioni.
- **Escluso**: valutazioni, retribuzioni e ogni altro dato delle altre persone.
- **Chi decide**: è di tutti; sulle sue richieste decide chi il processo indica.

### E. Ruoli senza titolari o ritirati

**E1. TEAM_MEMBER — Membro del team**: non si concede più dal 2026-11-10 (ADR-0057 R3); l'appartenenza a una squadra sta in `sys.sys_team_members`.

**E2. READ_ONLY — Sola lettura**: oggi senza titolari in RTL (ADR-0057 §3). Il suo ritiro con il metodo di ADR-0035 è una proposta del seguito (§5).

## §4 — Il perimetro confrontato con i permessi reali di oggi

**Come è stato misurato.** Lettura di `main` al commit `476a47e` (2026-11-29): le migrazioni in `db/migrations/`, l'allowlist del TENANT_ADMIN (`000210` più le estensioni marcate `TENANT_ADMIN-ALLOWLIST-EXTEND`, ricostruita con lo stesso metodo di `apps/api/test/rbac-tenant-admin-allowlist.test.ts`), gli insiemi di ruoli in `apps/api/src/lib/scope/` e la barra laterale in `apps/web`. La tabella viva `sys.sys_auth_role_permissions` di produzione non è stata letta da questo thread (l'utenza in sola lettura non ha accesso alle tabelle `sys_auth_*`): la conferma dal vivo si fa con la query qui sotto da un thread che ha l'accesso.

```sql
SELECT r.auth_role_code, p.auth_permission_code
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r USING (auth_role_id)
  JOIN sys.sys_auth_permissions p USING (auth_permission_id)
 ORDER BY 1, 2;
```

| # | Ruolo | Perimetro di questo ADR | Oggi nel codice | Esito |
|---|---|---|---|---|
| 1 | TENANT_ADMIN | nessun contenuto HR | è nel mandato HR (`HR_MANDATED_ROLES`, `lib/scope/resolver.ts`): vede in chiaro tutto il tenant; l'allowlist conta 215 permessi, fra cui `compensation_intelligence:read/update`, `assessment:*`, `goal:*`, `kpi:*`, `career_succession:*`, `skill:*`, `learning:*`, `performance-review:*`, `scenario:create/read` (000524), `consolidation:read` (000465), `agent_capability:read` (000481), `gdpr:read/export/erase`, `candidate:*`, `offer:manage`, `tenant_blueprint:approve` | **differenza** |
| 2 | TENANT_ADMIN | non concede ruoli | `role:assign` nell'allowlist e `TENANT_ADMIN` in `CAN_GRANT_ROLES` (`lib/scope/mandati.ts`) | **differenza** |
| 3 | TENANT_ADMIN | non vede le voci degli agenti | le voci degli agenti si aprono con `agent_capability:activate`, che non ha (PR #638 in corso); vede ancora il Catalogo dei KPI e le Tassonomie, che sono contenuti (nota della PR #638) | in corso, resta il catalogo |
| 4 | TENANT_ADMIN | `operating_model:read` per l'onboarding | ha anche `operating_model:update/delete`; la migrazione 000539 è in arrivo | in corso |
| 5 | HR_ORG_MANAGER | decisore sui contenuti, Backstage, agenti, concede i ruoli funzionali | il ruolo non esiste (`role-codes.ts`); i suoi poteri sono di HRMS_MANAGER: `ghost_unit:*` (000526), `agent_capability:activate` (000481), `consolidation:decide/run` (000465), `CAN_GRANT_ROLES` (000531), I22 | **differenza** |
| 5a | HRMS_MANAGER | capo della Direzione Risorse Umane, solo contenuti delle persone | è il plenipotenziario del tenant (I22) e porta Backstage, agenti, consolidamento e concessione dei ruoli | **differenza** |
| 5b | ORG_MANAGER | capo della Direzione Organizzazione e Processi | il ruolo non esiste; c'è `ORG_DIRECTOR` («Direttore organizzativo», 000145) senza titolari; il capo della direzione non lo tiene | **differenza** |
| 6 | DPO | dati delle persone solo dentro una pratica aperta | perimetro dell'intero tenant con le classi sensibili mascherate (`TENANT_WIDE_MASKED_ROLES`), cioè vede tutte le persone sempre | **differenza** |
| 7 | DPO | registri dei trattamenti, consensi, registri degli accessi | nel codice non c'è un registro dei trattamenti né una superficie dei registri degli accessi per il DPO; il modulo `gdpr` ha lettura, esportazione, cancellazione e conservazione | **lacuna** |
| 8 | WHISTLEBLOWING_CUSTODIAN | solo il canale, identità mai vista | isolamento assoluto (ADR-0036 §5, sentinella 000414), identità non memorizzata, agente escluso (`MANDATI_MAI_ALL_AGENTE`) | allineato |
| 9 | SECURITY_ADMIN | controllo, non concede ruoli | `role:assign` e `CAN_GRANT_ROLES` (000425), `delegation:manage` | **differenza** |
| 10 | SECURITY_ADMIN | registri e incidenti di sicurezza | sessioni, revoca, 2FA e matrice dei ruoli ci sono; una superficie per i registri e gli incidenti no | **lacuna** |
| 10a | capo divisione, capo direzione, capo filiale | tre gradi distinti, assegnati dall'organigramma | un solo ruolo `MANAGER` per divisioni e direzioni, `BRANCH_MANAGER` per le filiali; `sys.v_ruoli_di_comando_attesi` (000495) calcola già il grado dal titolare dell'unità, ma non distingue divisione e direzione | **differenza** |
| 11 | MANAGER come responsabile di divisione | retribuzioni individuali della propria catena | `MANAGER` non ha `compensation_intelligence:read` (000005); ce l'hanno CEO, HRMS_MANAGER, PEOPLE_MANAGER, TENANT_ADMIN | **differenza** |
| 12 | MANAGER come responsabile di direzione, BRANCH_MANAGER | solo i totali delle retribuzioni della struttura | non c'è una vista dei totali per struttura distinta dagli importi individuali; il codice non distingue la divisione dalla direzione, perché il ruolo è uno solo | **lacuna** |
| 13 | MANAGER | propone, decide l'HR_ORG_MANAGER | `user:update`, `organization_unit:update`, `position:update`, `user_position_assignment:create/update` concessi da 000005: scrive direttamente | **differenza** |
| 14 | PLATFORM_ADMIN | la struttura della barra laterale vale per tutti | solo PLATFORM_ADMIN riordina (`layout.tsx`, `puoRiordinare`), ma l'ordine si salva nelle sue preferenze personali (`sidebarOrder`) e lo vede solo lui; il controllo è solo nel frontend | **differenza** |
| 15 | PLATFORM_ADMIN | retribuzioni e valutazioni mascherate | ADR-0032, `lib/scope/mask.ts` | allineato |
| 16 | tutti | utenze dei pari intoccabili | PR #641 (`TARGET_RANK_FORBIDDEN`), non ancora unita | in corso |
| 17 | READ_ONLY | senza titolari | esiste nel catalogo e ha permessi; nessun titolare in RTL | da ritirare |
| 18 | ruoli del perimetro proposto (A2-A5, B2, B7-B11, C1, C5) | come in §3 | coerenti con le migrazioni che li hanno creati (000422, 000426-000432, 000449); da confermare con la query dal vivo | da misurare |

### §4.2 — L'organigramma di RTL in produzione

**Come è stato misurato.** Lettura in sola lettura del database `heuresys_advanced` in produzione, con l'utenza `heuresys_datastore_ro`, il 2026-11-29 intorno alle 16:50 ora di Roma: le unità sotto `DIV-HR` con tipo, padre e responsabile (`sys.sys_organization_units`), e le posizioni dei responsabili con il loro riporto (`sys.sys_positions`, `sys.sys_user_position_assignments`). I ruoli concessi alle persone stanno in `sys.sys_auth_*`, che quell'utenza non legge: si citano dal modello dei ruoli in vigore (`db/scripts/modello-ruoli.sql`, ADR-0057 D1).

| Unità | Nome | Tipo | Sotto | Responsabile | Titolo della posizione | Riporta a |
|---|---|---|---|---|---|---|
| DIV-HR | Divisione Risorse Umane e Organizzazione | DIVISION | DG | Conti, Valentina | Responsabile della Divisione Risorse Umane e Organizzazione | Direttore Generale |
| DIR-ORG | Direzione Organizzazione e Processi | DEPARTMENT | DIV-HR | Barbieri, Paolo | Responsabile della Direzione Organizzazione e Processi | Responsabile della Divisione |
| UFF-ORG | Ufficio Sviluppo e Formazione | OFFICE | DIV-HR | Russo, Beatrice | Responsabile dell'Ufficio Sviluppo e Formazione | Responsabile della Divisione |
| UFF-PERS | Ufficio Amministrazione del Personale | OFFICE | DIV-HR | Colombo, Maria | Responsabile dell'Ufficio Amministrazione del Personale | Responsabile della Divisione |

Al terzo livello sotto `DIV-HR` non c'è nessuna unità.

| # | Atteso (R10) | Oggi | Esito |
|---|---|---|---|
| O1 | una divisione con a capo l'HR_ORG_MANAGER | la divisione c'è, guidata da Conti, Valentina; il suo ruolo funzionale è HRMS_MANAGER, con TENANT_ADMIN (`modello-ruoli.sql`, ADR-0057 D1) | **differenza** di ruolo |
| O2 | una Direzione Risorse Umane sotto la divisione, con a capo l'HRMS_MANAGER | la direzione non esiste: i due uffici HR (Sviluppo e Formazione, Amministrazione del Personale) riportano direttamente alla divisione | **differenza** di struttura |
| O3 | una Direzione Organizzazione e Processi, con a capo l'ORG_MANAGER | la direzione c'è, guidata da Barbieri, Paolo; il suo ruolo funzionale è BLUEPRINT_MANAGER (ADR-0057 D2), non ORG_MANAGER | **differenza** di ruolo |
| O4 | il TENANT_ADMIN è una persona della Divisione IT | è tenuto dal capo della Divisione Risorse Umane e Organizzazione | **differenza** |
| O5 | il Capo ghost della divisione (ADR-0063 D2) | da verificare nel Backstage: `sys_ghost_units` non è leggibile con l'utenza di sola lettura | da misurare |

### §4.3 — La rete di RTL in produzione

**Come è stato misurato.** Stessa lettura in sola lettura di §4.2, il 2026-11-29 alle 16:53 ora di Roma, sotto `DIV-RETAIL`.

| Livello sotto la divisione | Unità | Tipo | Stato | Responsabile |
|---|---|---|---|---|
| 1 | Direzione Coordinamento Commerciale (DIR-COORD) | DEPARTMENT | attiva | Martini, Riccardo |
| 1 | Direzione Governo e Supporto Rete (DIR-RETE) | DEPARTMENT | attiva | Villa, Olivia |
| 1 | Area Milano e Provincia (AREA-MI) | AREA | spenta | Leone, Xenia |
| 1 | Area Brescia-Bergamo (AREA-BSBG) | AREA | spenta | Pellegrini, Marta |
| 1 | dieci filiali (FIL-*) | BRANCH | attive | un responsabile ciascuna |

La Divisione Retail Banking (DIV-RETAIL, DIVISION) è guidata da Caputo, Sergio e riporta alla Direzione Generale. Sotto le direzioni e le filiali non c'è nessuna unità.

| # | Atteso (R12) | Oggi | Esito |
|---|---|---|---|
| N1 | nessuna filiale direttamente sotto una divisione | le dieci filiali stanno direttamente sotto DIV-RETAIL | **differenza** |
| N2 | le filiali sotto la Direzione Rete Commerciale | la direzione si chiama ancora Direzione Coordinamento Commerciale e non ha unità sotto | **differenza** |
| N3 | aree spente; i due ex responsabili d'area coordinatori territoriali di staff nella Direzione Rete Commerciale | le due aree sono spente ma hanno ancora il responsabile registrato | **differenza** |
| N3a | BRANCH ammessa sotto DEPARTMENT | la regola di annidamento (000274) oggi non lo ammette | **differenza** |
| N4 | Governo e Supporto Rete direzione di servizio | è una direzione attiva senza unità sotto | allineato |

## §5 — Il seguito, da proporre a Enzo una volta sola

Le differenze non si correggono in questo ADR. Diventano voci di lavoro solo con il sì di Enzo:

1. TENANT_ADMIN fuori dal mandato HR: togliere `TENANT_ADMIN` da `HR_MANDATED_ROLES`, `CAN_GRANT_ROLES` e dai permessi di contenuto dell'allowlist, lasciando quelli tecnici (righe 1-4).
2. DPO: dal perimetro dell'intero tenant al perimetro della pratica aperta; costruire il registro dei trattamenti e la superficie dei registri degli accessi (righe 6-7).
3. SECURITY_ADMIN: togliere la concessione dei ruoli; costruire la superficie dei registri e degli incidenti (righe 9-10).
4. Responsabili di linea: retribuzioni individuali ai responsabili di divisione, totali per struttura ai responsabili di direzione e di filiale, distinzione per tipo di unità (righe 11-12).
5. Responsabili di linea: dalle scritture dirette alle proposte che decide l'HR_ORG_MANAGER, salvo le decisioni che un processo assegna loro (riga 13).
6. Barra laterale: la struttura scelta da PLATFORM_ADMIN vale per tutti e il controllo passa anche nell'API (riga 14).
7. Ritiro di READ_ONLY con il metodo di ADR-0035 (riga 17).
8. La misura dal vivo della matrice completa, ruolo per ruolo (riga 18).
9. Introdurre l'HR_ORG_MANAGER (righe 5, 5a, 5b; O1, O3). Proposta: un codice nuovo `HR_ORG_MANAGER` in `role-codes.ts` e in una migrazione nuova, con i permessi di oggi di HRMS_MANAGER; i predicati di `lib/scope/` che nominano HRMS_MANAGER per i poteri apicali (Backstage, agenti, consolidamento, `CAN_GRANT_ROLES`, `USER_ACCOUNT_MANDATE_ROLES`) passano all'HR_ORG_MANAGER; poi HRMS_MANAGER si restringe ai contenuti delle persone e ORG_MANAGER prende struttura e processi. Il ruolo va a chi regge la divisione, senza cambiare il codice di HRMS_MANAGER, che le migrazioni e le prove citano centinaia di volte: rinominarlo costerebbe molto e non si potrebbe tornare indietro facilmente.
10. Creare la Direzione Risorse Umane sotto la divisione e spostarvi i due uffici HR, con uno script fuori catena con giornale e inversa, come per la Direzione Organizzazione e Processi (O2). Il responsabile della nuova direzione lo sceglie Enzo.
11. Dare l'ORG_MANAGER a chi regge la Direzione Organizzazione e Processi e il TENANT_ADMIN a una persona della Divisione IT (O3, O4).
12. Misurare il Capo ghost della divisione nel Backstage (O5).
13. I tre gradi di linea al posto di `MANAGER`: codici `DIVISION_HEAD` e `DEPARTMENT_HEAD` (proposti) accanto a `BRANCH_MANAGER`, assegnati da `sys.v_ruoli_di_comando_attesi` secondo il tipo dell'unità; poi le retribuzioni individuali solo al capo divisione (righe 10a, 11, 12).
14. La rete di RTL (N1-N3), con uno script fuori catena con giornale e inversa: ammettere BRANCH sotto DEPARTMENT emendando la 000274; rinominare la Direzione Coordinamento Commerciale (`DIR-COORD`) in Direzione Rete Commerciale; spostarvi sotto le dieci filiali; portarvi i due ex responsabili d'area come coordinatori territoriali di staff, senza unità sotto; lasciare spente le due aree. Conseguenza sui ruoli: il responsabile della Direzione Rete Commerciale ha ora unità attive sotto di sé e il suo ruolo di comando atteso passa da TEAM_LEADER a MANAGER (capo direzione con R11); il Capo filiale ghost non cambia. Questa voce l'ha già approvata Enzo il 2026-11-29 e la esegue il thread dedicato all'organigramma, in produzione dopo il rilascio.

## §6 — Conseguenze

- Questo ADR è il riferimento del perimetro di ogni ruolo. Un permesso, un insieme di ruoli in `lib/scope/` o una voce di menu che lo contraddice è un difetto.
- Un ruolo nuovo nasce con la sua scheda in §3, prima della migrazione che lo crea.
- Un cambiamento di perimetro si fa emendando questo ADR, con la decisione di Enzo.
