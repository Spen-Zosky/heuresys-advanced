---
dominio: interfaccia
natura: piano
stato: attivo
aggiornato_il: 2026-11-30
sintesi: Le 24 pagine che la barra laterale approvata da Enzo nomina e che non esistono ancora, divise in quattro gruppi per valore e per ciò che il backend ha già; un gruppo per PR, chiuso dal rilascio e dalla prova dal vivo.
---

# Piano: le pagine mancanti della barra laterale (2026-11-30)

Metro ADR-0063: asse 10, 2, 6, 7; criterio 1, 4

Mandato di Enzo del 2026-11-30 nel thread «Costruire le pagine mancanti della sidebar»: «parti con le 9 e poi decidi tu come procedere con le altre, perché comunque dobbiamo farle tutte»; «naturalmente andranno portate tutte in produzione e deployate». Elenco di riferimento: `da_creare` di `struttura_default_enzo_v6.json` (cartella del progetto `sidebar-proposta/v6/`), 25 rotte; `/agents/cockpit` è del thread del cockpit, quindi qui sono 24.

Delle «9 da ricollegare» il thread della barra ne ha ricollegate 5 a pagine esistenti; le altre 4 (Colloqui, Offerte, Previsioni, Livelli gerarchici) non hanno una pagina e aprono questo piano (gruppo 1).

## Che cosa vuol dire «fatta»

Una pagina è fatta quando: (1) legge solo da `/v1/*` reali (nessun dato finto); (2) ha la voce nel registro `sys.sys_ui_interfaces` con il permesso che le rotte già esigono, così la guardia di pagina e la barra la mostrano solo a chi può usarla (nessun comando visibile che porti a 403); (3) è completa in italiano e in inglese, numeri it-IT, persone «Cognome, Nome», stato in ultima colonna, niente sigle a video; (4) la CI è verde e la PR è unita; (5) è in produzione (rilascio del thread «Stimare le probabilità degli scenari») e una prova dal vivo l'ha aperta; (6) il thread della barra è avvisato, e toglie `hidden` dalla voce.

Piattaforma agentica (ADR-0063): ogni pagina interroga `/v1/*` ed è una vista d'insieme senza parametri, quindi supera le prove P1-P4 di `docs/kb/tools/check_idoneita_agente.py` ed entra fra le pagine dove l'assistente legge con i permessi di chi guarda; le scritture restano dietro la conferma della persona.

## I gruppi, in ordine

| gruppo | pagine | perché in quest'ordine | backend |
|---|---|---|---|
| 1 | `/recruiting/interviews` Colloqui, `/recruiting/offers` Offerte, `/analytics/predictions` Previsioni, `/organization/hierarchy-levels` Livelli gerarchici | le 4 rimaste delle 9 (scelta di Enzo) | API esistenti: `/v1/interviews`, `/v1/job-offers`, `/v1/predictions`, `/v1/hierarchy-levels/check`; nessuna tabella nuova |
| 2 | `/organization/branches` Filiali e sedi, `/organization/teams` Team, `/scenarios` Scenari what-if, `/learning/paths` Percorsi formativi, `/me/notifications` Notifiche, `/agents/conversations`, `/agents/signals`, `/agents/tokens`, `/recruiting/matching` | API già pronte: valore alto a costo basso, e il gruppo agenti porta l'organizzazione ghost a vista | `/v1/branches`, `/v1/teams`, `/v1/scenari`, `/v1/learning-paths`, `/v1/notifications`, `/v1/agent-conversations`, `/v1/agent-signals`, `/v1/semantic-matching`; `agent-tokens` ha solo la POST: serve una lettura (mini-milestone API) |
| 3 | `/lifecycle/changes` Cambi di ruolo, `/lifecycle/onboarding` Inserimento, `/lifecycle/offboarding` Uscite, `/recruiting/internal-candidates`, `/recruiting/internal-mobility`, `/analytics/workforce-planning` | funzioni HR che si ricavano da dati che esistono (storia delle assegnazioni, ex dipendenti, posizioni vacanti, posizioni obiettivo) | letture nuove su tabelle esistenti (`sys_user_position_assignments`, `sys_organization_unit_history`, `sys_user_target_positions`, posizioni); endpoint nuovi con test di integrazione prima della pagina |
| 4 | `/shifts` Turni e orari, `/compensation/benefits` Welfare e benefit, `/compensation/merit-cycles` Cicli di revisione salariale, `/learning/mandatory` Formazione obbligatoria, `/me/requests` Le mie richieste | funzioni HR assenti: nessuna tabella le regge oggi | tabelle nuove con migrazione, revisione Fable prima dell'unione, prova a due passate (`ci-rehearsal.sh --from-prod`) dal thread del rilascio, dati RTL generati con la catena relazionale |

## Simulazione del gruppo 1

- Già vero: le quattro API e i loro permessi (`interview:feedback`, `offer:manage`, `predictions:read`, `organization_unit:read`).
- Effetto: quattro pagine in `apps/web/src/app/(authenticated)/`, i testi in `apps/web/src/locales/{it,en}/`, le schede Colloqui e Offerte nel gruppo della selezione (`section-tabs.tsx`, con il loro permesso), una migrazione che aggiunge le quattro voci al registro (solo `INSERT … ON CONFLICT DO NOTHING`, post-condizione: nessuna voce esistente cambia).
- Chi porta il risultato: la CI sulla PR; l'unione con CI verde fuori da un rilascio armato; il rilascio e la prova dal vivo dal thread del rilascio.
- Serve Enzo: no.
- Distruttiva: no.

## Simulazione del gruppo 2

- Già vero: le API e i loro permessi (`branch:list`, `team:list`/`team:read`, `scenario:read`, `learning:read`, `matching:read`, `notification:read:self`, `agent_conversation:use:self`). `/learning/paths` riusa il pannello dei percorsi che vive come scheda di `/learning`; `/me/notifications` riusa le preferenze di notifica della pagina Sicurezza.
- Effetto: otto pagine, i testi in italiano e in inglese, la migrazione 000544 con otto voci di registro e quattro dichiarazioni di classe (team ACTIVITY, scenari EVALUATION, percorsi e abbinamento SKILL); `notification` e `agent_conversation` entrano fra le resource senza dati di persona con la ragione scritta; il conteggio totale delle dichiarazioni si sposta da 000543 a 000544.
- `/agents/tokens` esce dal gruppo 2: i gettoni degli agenti non si salvano (la rotta emette e basta), quindi una lettura chiede prima di decidere che cosa mostrare (il diario `audit.agent_gateway_decisions`?). È una mini-milestone API a sé, dopo il gruppo 3.
- Serve Enzo: no. Distruttiva: no.

## Simulazione del gruppo 3

- Già vero: la storia degli incarichi (`sys_user_position_assignments`, stati ACTIVE e ENDED), le posizioni attive con la loro unità, gli obiettivi di carriera con la loro API (`/v1/user-target-positions`, `career_succession:read`), il risolutore dell'asse organizzativo (`resolveOrgReadScope`).
- Effetto: il modulo API `lifecycle` con quattro letture (`/v1/lifecycle/onboarding`, `/changes`, `/offboarding`, `/plan`) sotto `user:list` e il perimetro organizzativo, con la prova di integrazione (un trasferimento e un'uscita costruiti nella transazione del file); sei pagine (Inserimento, Cambi di ruolo, Uscite, Candidature interne (candidature agli annunci e posizioni obiettivo), Mobilità interna, Pianificazione dell'organico) con i testi nelle due lingue; la migrazione 000545 con sei voci e sei dichiarazioni di classe (user PERSONAL, career_succession EVALUATION); il conteggio totale delle dichiarazioni si sposta da 000544 a 000545 (55).
- `sys_organization_unit_history` non serve: la mobilità fra unità si legge dall'unità della posizione di prima e di dopo.
- Serve Enzo: no. Distruttiva: no.

## Accessi degli agenti (/agents/tokens)

- Lettura scelta: un gettone d'agente non si salva, quindi la pagina mostra le decisioni del cancello (`audit.agent_gateway_decisions`), che sono la traccia di ogni accesso. Nuova rotta `/v1/agent-access?days=7|30|90` (`agent_capability:read`, perimetro del riepilogo settimanale), prova di integrazione con righe del diario scritte nella transazione; voce nella 000545 (`agent_capability:activate` come le voci sorelle della 000538, nessuna classe).
- Serve Enzo: no. Distruttiva: no.

## Che cosa non si chiude in questa sessione

Il gruppo 4 ha tabelle nuove e una revisione Fable per ciascuna migrazione: può chiudersi in una sessione successiva. Lo stato si legge dalla tabella qui sotto.

## Stato

| gruppo | PR | unita | in produzione | voce visibile |
|---|---|---|---|---|
| 1 | #689 | sì | sì (2026-12-01) | sì |
| 2 | #707 | sì | si legge con `scripts/verifica-deploy.sh` | dopo la verifica dal vivo |
| 3 (con gli accessi degli agenti) | #707 | sì | si legge con `scripts/verifica-deploy.sh` | dopo la verifica dal vivo |
| 4a (Turni e orari, Cicli di revisione salariale, Formazione obbligatoria; migrazione 000550, nessuna tabella nuova) | #719 | sì | sì (2026-12-01) | sì |
| 4b (Le mie richieste: nessuna tabella nuova; migrazione 000551) | #725 | sì | si legge con `scripts/verifica-deploy.sh` | dopo la verifica dal vivo |
| 4c (Welfare e benefit: tabelle nuove; migrazione 000554) | PR del ramo `claude/project-thread-kardwe` | — | — | — |

### Gruppo 4a, senza tabelle nuove

- Turni e orari `/shifts`: GET `/v1/shifts?months=1|3|6|12` (`leave:read`, perimetro organizzativo), dalle presenze con entrata e uscita: orario abituale per persona (moda arrotondata alla mezz'ora), giorni lavorati, lavoro da remoto, ore medie, straordinario, notturno, festivo, e i turni ricorrenti del periodo.
- Cicli di revisione salariale `/compensation/merit-cycles`: GET `/v1/compensation/merit-cycles` (`compensation_intelligence:read`), dalle raccomandazioni retributive raggruppate per periodo, con lo stato dell'approvazione; gli importi mascherati con la regola della paga del modulo (`mascheraPaga`) escono dalle somme e si contano a parte.
- Formazione obbligatoria `/learning/mandatory`: GET `/v1/mandatory-training?view=open|all` (`learning:read`), dalle assegnazioni obbligatorie, con lo stato di scadenza calcolato a oggi (in scadenza entro 30 giorni).
- Voci nella 000550 (classi PERSONAL, COMPENSATION, SKILL; il conteggio delle dichiarazioni passa a 58). Prove: tre file di integrazione e `pagine-mancanti-g4.spec.ts`.
- Serve Enzo: no. Distruttiva: no.

### Gruppo 4b, Le mie richieste, senza tabelle nuove

- Che cosa deve già essere vero: il motore delle approvazioni (`modules/approvals`, migrazione 000132) accetta un `resource_type` libero e, senza un effetto registrato, l'applicazione è un semplice segno; le ferie lo usano già (`TIME_OFF_REQUEST`, `modules/time-off`). Quindi una richiesta della persona è una richiesta di approvazione, e non serve una tabella.
- Tre tipi, `resource_type = 'EMPLOYEE_REQUEST'` con il tipo nei metadati: certificato (di servizio, retributivo, Certificazione Unica), nota spese (data, categoria, importo, descrizione), richiesta generica (oggetto, testo). La nota spese va al responsabile diretto (stessa regola delle ferie); certificati e richieste generiche vanno ai responsabili della Direzione HR del tenant (`HRMS_MANAGER` attivi), con la regola «basta uno» (`ANY_OF`).
- API in `modules/me`: GET `/v1/me/requests` (`user_profile:read:self`: le proprie richieste, comprese le ferie, con stato e chi deve decidere) e POST `/v1/me/requests` (`user_profile:update:self`, con CSRF). La decisione si prende dove già si fa, in Approvazioni.
- Pagina `/me/requests` con due schede: le richieste, e il modulo della nuova richiesta con la conferma della persona. Voce nella 000551, gruppo `me`, prospettiva PERSONAL, nessuna classe (area personale, I17).
- Prove: integrazione (crea, elenca, il responsabile la vede in approvazione, un altro non la vede), e2e. Serve Enzo: no. Distruttiva: no.

### Gruppo 4c, Welfare e benefit

Tabelle nuove (catalogo dei piani del tenant e adesioni delle persone), con i dati di RTL generati dalla catena relazionale, revisione indipendente e prova della catena dal thread dei rilasci. Si apre dopo il 4b.

- Migrazione 000554 (numero dato dal thread dei rilasci): `sys.sys_benefit_plans` (catalogo per tenant: categoria, regola di adesione automatica o su adesione, quota fissa e percentuale della RAL a carico dell'azienda, quota della persona, validità, stato) e `sys.sys_user_benefit_enrollments` (una adesione per persona, piano e contratto, con stato ATTIVA, CESSATA, RINUNCIATA). Nome, descrizione e fornitore traducibili, inglese in `sys_reference_translations`.
- Dati di RTL: nove piani del credito; le adesioni si ricavano dai contratti con inizio entro il 2026-11-30, un contratto attivo per persona (il più recente), id deterministici. Le popolazioni di persone, contratti e buste paga restano uguali (post-condizione nella migrazione). Emendate 000062 (registro di riconciliazione) e 000429 (classificazione); il conteggio totale delle dichiarazioni di classe passa da 000550 a 000554 (59).
- API: GET `/v1/compensation/benefits` (`compensation_intelligence:read`, perimetro organizzativo): piani con adesioni attive e costo per l'azienda, adesioni con «Cognome, Nome» e unità, segnalazioni (persona sotto contratto senza un piano a adesione automatica, adesione attiva dopo la fine del contratto). Gli importi si mascherano con `mascheraPaga`.
- Pagina `/compensation/benefits` con tre schede (Piani, Adesioni, Segnalazioni). Voce nella 000554, gruppo persone, classe COMPENSATION.
- Prove: `benefits.integration.test.ts` (conteggi uguali al database, mascheramento, segnalazioni vere, perimetro del responsabile contenuto in quello HR), `pagine-mancanti-g4c.spec.ts`. Serve Enzo: no. Distruttiva: no (tabelle nuove, nessuna riga esistente cambia).
