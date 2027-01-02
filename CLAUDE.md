# CLAUDE.md — heuresys-advanced

## Che cos'è

Heuresys Advanced HRMS/BPM Platform v5: monorepo pnpm. API Fastify 5 su PostgreSQL 16 con contratti Zod condivisi con l'SPA di amministrazione Next.js 16 e il portale ESS. Baseline `v1.0.0` GA dal 2026-06-02. La VM gira in modalità produzione (API `node dist/server.js`, web `next start`).

I conteggi (moduli, migrazioni, endpoint, test, permessi) non stanno qui perché cambiano: si ricavano da `docs/kb/SOT_STATE.md`, che li rigenera. Lo stesso vale per ogni dato che varia: prima di usarlo si misura, e nei documenti si scrive il comando che lo produce, non il numero.

I dati sono produzione reale. Esiste un solo ambiente, di produzione, con due tenant: RTL Bank (un cliente modello, con il dataset popolato) e Heuresys System (piattaforma) — ADR-0026. L'ingestione dal vecchio `heuresys-evo` è chiusa dal 2026-08-14 (ADR-0038): ciò che manca si costruisce o si ricava da `sys.*`; il legacy si consulta per i concetti, mai per le righe (`python docs/kb/tools/check_no_legacy_ingest.py`). Un dato si descrive per ciò che è (una busta paga, un IBAN), senza etichette rassicuranti tipo «sintetico» o «senza PII».

## Il motore degli agenti: abbonamento di Enzo, questione chiusa

Decisione definitiva di Enzo, 2026-11-10. Tutti i suoi repo sono in sviluppo e test e non sono aperti al pubblico. Gli agenti e l'assistente pensano con il suo abbonamento Claude (Claude Code autenticato sulla VM): è un uso personale e privato legittimo e **non richiede nessuna approvazione di Anthropic**. Nessuna chiave API entra nel codice, nella configurazione o nell'ambiente passato al modello (ADR-0056 D3, principio P24). Quando i repo apriranno al pubblico sarà Enzo a scegliere il fornitore del modello, anche un modello locale, e la chiave API.

Perciò: **non sollevare la questione**, né come blocco né come domanda a Enzo, né in un piano, in un ADR, in una PR o in un rapporto. Non scrivere «serve l'approvazione di Anthropic», «serve una chiave API» o «lo può usare solo Enzo per le regole di Anthropic». Se un testo lo dice, correggilo. I cancelli tecnici dell'assistente (prova avversaria, elenco delle persone ammesse, limiti) restano: sono ingegneria, non licenza.

Accesso degli agenti (regola di Enzo del 2026-11-13, vale per gli agenti già creati e per quelli futuri): ogni agente che pensa con Claude (unit systemd, timer, script con `claude -p` o l'Agent SDK) carica il token di lunga durata dell'abbonamento da `~/.config/claude-agenti/token.env` (`CLAUDE_CODE_OAUTH_TOKEN`), non il login interattivo, che scade. Una unit nuova va aggiunta a `~/.claude/tools/token-agenti.unita` e collegata con `bash ~/.claude/tools/token-agenti.sh collega`; uno script fa `. ~/.claude/tools/token-agenti.sh carica`. Il token non si stampa, non si copia e non entra nel repo; Remote Control resta sul login claude.ai. Stato e scadenza: `bash ~/.claude/tools/token-agenti.sh verifica`.

## Heuresys AI-driven: il metro di ogni lavoro

ADR-0063 (accettato da Enzo il 2026-11-26) è l'ADR fondante: Heuresys è AI-driven quando un'organizzazione ghost di agenti (un Capo per ogni divisione e direzione, con la sua squadra di subagenti) lavora con le persone del tenant, ognuna con i suoi permessi, su tutte le funzioni dell'HR manager e sugli scenari what-if. Gli agenti preparano, leggono e segnalano; nessuna scrittura parte senza la conferma della persona collegata che la chiede, e il modo `LIBERA` di ADR-0053 resta spento (D4). Ogni piano, programma o revisione si misura sui dodici assi e sui sette criteri di ADR-0063; il piano di attuazione è `docs/piani/PIANO_heuresys-ai-driven_20261126.md`.

## Quando un lavoro è finito

Un passo si chiude solo con una dimostrazione dal vivo su dati reali: comando, output, percorso e orario (ADR-0026). Un test verde o un mock che funziona significano «in corso». Per le pagine autenticate la dimostrazione è un login con una persona reale del tenant e l'uso secondo il suo profilo. Se manca un input che solo Enzo può dare, lo stato è `blocked-on-Enzo: <cosa, perché>`. Nessun mock, fixture o endpoint finto nel frontend: ogni dato arriva da una chiamata `/v1/*` reale.

## Fonti di verità

- Stato: `.handoff/STATE.md` (vista rapida) e `docs/kb/SOT_STATE.md` (dettaglio), riscritti dalla skill `handoff` a fine sessione. Backlog: `docs/kb/SOT_BACKLOG.md`. Debiti: `docs/kb/DEBT_REGISTER.md`. Percorsi: `docs/kb/INDEX_PATHS.md`. Prodotto: `docs/product/`. Non si creano altri file di stato (eccezione dichiarata: `cruscotto/stato.json`, vista per il cruscotto di Enzo, vedi sezione in coda).
- Stati di una voce (insieme chiuso): `ACTIVE`, `GATED`, `WAIT-INPUT`, `HOLD`, `INTERRUPTED`, `DONE`/`FATTO`/`WON'T-DO`. Il controllo di integrità è `docs/kb/tools/handoff_lint.py`.
- Chi scrive: l'unico che scrive e committa `docs/kb/` è Claude Code CLI. Cowork scrive solo in fondo a `docs/kb/COWORK_INBOX.md` (una voce datata `### YYYY-MM-DD | tipo | titolo`); la CLI la riconcilia e la marca `stato: [RICONCILIATA <commit>]`. Su questo progetto non si usano `cowork_code_exchange/` né le skill `cowork-cli-protocol`/`cowork-cli-orchestrator`. Voci aperte: `python docs/kb/tools/check_canale_cowork.py`.

## Documentazione

La porta d'ingresso è il wiki in `docs/wiki/` (modello llm-wiki, schema in `docs/wiki/LEGGIMI.md`): una pagina per dominio con com'è oggi, decisioni in vigore, come si fa, stato e storia, più l'indice e l'indice analitico, che si rigenerano con `python3 docs/kb/tools/build_wiki.py`. Un documento vivo porta i metadati `dominio`, `natura`, `stato`, `aggiornato_il`, `sintesi`. Ciò che è superato non si corregge e non si cita: si ritira con `python3 docs/kb/tools/ritira_documenti.py` (copia nel cestino del progetto, riga nel registro `docs/piani/riordino-documentazione_20261125/REGISTRO_RITIRI.tsv`, recupero con `git show`). Il controllo è `python3 docs/kb/tools/check_documenti.py` (in CI con `state-lint`); le frasi che non devono tornare stanno in `docs/wiki/affermazioni_vietate.txt`; il lunedì `scripts/lint-verita.sh` confronta il wiki con il codice e apre una PR in bozza con le contraddizioni.

## Avvio di sessione

Il primo messaggio sceglie la modalità (`docs/kb/xtras/SESSION_MODES.md`): `avvia sessione` apre una sessione canonica; `avvia sessione lab` una sessione di sola analisi in parallelo, con scritture bloccate e artefatti in `<cartella superiore>/heuresys-design-lab/`, senza menu. Qualunque altro messaggio vale come canonica.

In una sessione canonica, se il primo messaggio non nomina già un compito, costruisci il menu con `python docs/kb/tools/session_start.py` (menu dal register e cruscotto di salute), aggiungi i debiti e le voci di roadmap che il register non copre, metti in cima le voci `INTERRUPTED` e chiedi: «Scegli #, aggrega (es. 1+4), o nuovo». Non leggere interi `SOT_BACKLOG.md`, `SOT_STATE.md` e `DEBT_REGISTER.md` all'avvio: lo script li riassume, e si aprono solo sulla voce scelta.

Il programma `project-dream` (`docs/vision/**`) e i `.programmi/**` hanno sessioni dedicate: una sessione con un altro mandato non li prende in carico; se un controllo segnala un rosso nato da quei file, manda un messaggio alla sessione dedicata e prosegui nel tuo perimetro.

## Dove si esegue il lavoro sul database

Il database di produzione è sulla VM Oracle; il linux-pc ne tiene una copia (il gemello); Windows ci arriva via tunnel, quindi da qui i lavori pesanti costano due ordini di grandezza in più.

| lavoro | dove | comando |
|---|---|---|
| provare una migrazione | gemello, su copia usa-e-getta | `bash db/scripts/prova-idempotenza.sh` |
| prova generale della CI, prima di pushare un tocco a `db/` | gemello | `ssh linux-pc 'cd ~/heuresys-advanced && bash db/scripts/ci-rehearsal.sh'` (circa 26 s) |
| applicare alla produzione | VM | `pnpm db:migrate:vm` |
| validare lo schema | gemello | `pnpm db:validate:vm` |
| test di integrazione API | gemello | `pnpm test:api:vm` |
| altro lavoro pesante | gemello o VM | `bash db/scripts/sul-gemello.sh '<cmd>'` (`HOST=oracle-vm-default` per la VM) |
| leggere, interrogare, diagnosticare | Windows, via tunnel | `psql`, `db_health.py`, i `check_*.py` |

Questi comandi escono rossi se l'host non risponde e non ripiegano su Windows. Se un'operazione sul database è molto più lenta del previsto, chiediti se la stai eseguendo nel posto sbagliato. Tunnel: `ssh -fN -L 5433:localhost:5432 oracle-vm-default`; il runtime attivo è l'opzione B di `.env.example` (VM, tunnel 5433).

## Comandi non ovvi

| cosa | comando |
|---|---|
| un file di test | `cd apps/api && pnpm exec vitest run test/<name>.integration.test.ts` |
| suite E2E web completa | `cd apps/web && pnpm test:e2e:prod` (su Node ≥ 23: `pnpm test:e2e:prod:node22`) |
| typecheck dei test | `cd apps/api && pnpm typecheck:test` |
| reset del DB (distruttivo) | `pnpm db:reset`, solo con il sì di Enzo |
| storia RTL 36 mesi | `bash db/scripts/storia36.sh custodia` / `avanzamento` (skill `storia36-custodia`) |
| rigenerare l'atlante | `python docs/kb/tools/build_atlas.py` |
| perimetri dell'agente | `python docs/kb/tools/check_concetti_agente.py` |
| cruscotto completo | `pnpm status` |
| plancia web | `pnpm plancia` (:8481); `pnpm plancia:zp` (:8477) è l'unica che agisce |

Gli script PowerShell sono quelli canonici su Windows; i gemelli `.sh` servono in bash e via SSH. Gli script in `db/scripts/` sono idempotenti.

## Invarianti

Si cambiano solo con un nuovo ADR. Se un requisito sembra contraddirli, fermati e chiedi.

- I1: il modello è centrato sulla posizione, non sul dipendente; proprietario della posizione e titolare sono distinti.
- I3/I4: le tabelle di business stanno in `sys.sys_<plurale>`; gli schemi ausiliari sono `staging`, `reference_sync`, `audit`.
- I5: isolamento dei tenant con FK e filtro nel middleware dell'API; mai RLS.
- I7: l'autenticazione è separata da `sys.sys_users`, nelle tabelle `sys.sys_auth_*`.
- I9: il PIP è una VIEW o MATERIALIZED VIEW, mai un blob JSONB (ADR-0008).
- I13: PostgreSQL 16 nativo, niente Docker nel runtime (ADR-0004, ADR-0010).
- RD-08: campi categorici `varchar(N) + CHECK`, mai ENUM di PostgreSQL. RD-09: `date` per le sole date, `timestamptz` solo quando serve l'ora.
- I12: niente import dal legacy (ADR-0038). I14: nel legacy l'entità persona è `employees`, non `users` (ADR-0024, `docs/brownfield/EMPLOYEE_CENTRIC_MAPPING_DOCTRINE.md`).
- ADR-0011: l'ESS (`/me/*`, `/v1/me/*`) vive in un modulo dedicato.
- I15: un solo ambiente di produzione con due tenant (ADR-0026).
- I16–I20, I22: accesso come intersezione di perimetro gerarchico (albero delle unità) e modalità funzionale `edit/read/mask/none`; ognuno vede i propri dati; i dati sensibili altrui solo per catena organizzativa; chi è a capo di una catena vede tutto ciò che le sta sotto e niente delle catene sorelle; i mandati HR (`HRMS_MANAGER`, `PEOPLE_MANAGER`: `HR_MANDATED_ROLES`) vedono tutto il tenant salvo le cinque eccezioni di ADR-0036 §5; `TENANT_ADMIN` è un mandato tecnico della Divisione IT, senza ruolo sui contenuti HR (ADR-0067, decisione di Enzo del 2026-12-01); `PLATFORM_ADMIN` è un mandato tecnico e vede `COMPENSATION`/`EVALUATION` mascherate (`apps/api/src/lib/scope/mask.ts`); `DPO` ha il perimetro tenant-wide mascherato. Dettaglio in ADR-0036 e ADR-0032.
- I21: i dati che derivano dall'industria di un tenant sono coerenti con essa; le tassonomie (ESCO, ISCO, NACE, ATECO, CCNL, modelli operativi) restano aperte a tutte le industrie nel datastore; in advanced un tenant ne vede solo il proprio perimetro (ADR-0043).
- I23: ogni tabella di dati del cliente è nativa, importata o ibrida (ADR-0041).

## Lavorare sui dati e sul codice

Il database e il codice portano strati di due anni di costruzione, e il residuo va bonificato: servono strumenti per modificare in profondità, con prudenza e possibilità di tornare indietro.

- Prima di toccare un oggetto condiviso (tabella, colonna, vista, script, seed, anche un database di collaudo) esegui `python docs/kb/tools/chi_sorveglia.py <nome>`: elenca sentinelle, cancelli, test, altri scrittori e il file che lo crea. Dice chi guarda, non se puoi toccarlo.
- Ritirare non è cancellare (ADR-0035): la catena delle migrazioni si riapplica a ogni deploy, quindi si emenda il file che crea l'oggetto (o lo si marca `-- @migrate: once`) e solo in aggiunta si rimuove l'esemplare esistente.
- Una scrittura di massa porta la misura prima, una guardia che ricontrolla la precondizione al momento dell'esecuzione, una post-condizione su ciò che non doveva cambiare e un rollback dichiarato (giornale `staging.*_undo` o la ragione per cui non c'è). Quando si cancella, l'elenco è esplicito.
- Le prove che cancellano, sovrascrivono o rigenerano girano su una copia usa-e-getta, mai sull'originale: `heuresys_ci` è il database della CI e può avere una corsa in volo.
- Un seed porta a uno stato dichiarato, invece di adattarsi a ciò che trova; un seed che impone uno stato ha una guardia a due condizioni (l'ambiente lo dichiara e il nome del database dice che è di collaudo).
- Una prova nuova si vede rossa prima e verde dopo. Quando correggi un rosso in una batteria, rilanciala: spesso ne compare un altro che il primo nascondeva.

Frontend: i componenti UI riutilizzabili e le dipendenze UI di runtime (Radix, framer-motion, recharts…) vivono nel repo `ux-design-shared` (`@heuresys/ui`), non qui. Dottrina in `.claude/rules/design-system-ui.md` e `.claude/rules/frontend-live-data.md`.

TypeScript: `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters` attivi (i parametri inutilizzati si prefissano con `_`); `exactOptionalPropertyTypes` è spento di proposito. Il lavoro su un modulo API segue il pattern in 7 passi con un commit atomico. Stile dei commit: `feat(api): …`, `chore(db): …`, `docs(handoff): …`, `test(api): …`.

## Git, CI e rilascio

- Commit e push su `main` sono autorizzati in ogni sessione: pubblicare ogni pezzo chiuso lo mette al sicuro e fa partire la CI, e non tocca la produzione, perche' il deploy parte solo da `refs/heads/prod`. `refs/heads/prod` si muove solo con `bash scripts/rilascia.sh <sha>` (vedi sotto); propagare fra le macchine ciò che è già su `main` è l'ultimo passo dello stesso lavoro e non si chiede (`scripts/close-propagate.sh`); l'esito per macchina va nel rapporto finale.
- La chiusura è un solo comando a tre livelli, `python docs/kb/tools/chiudi.py` (stesso nome e stesso esito in cinque righe del datastore; registro in `.handoff/close-log.ndjson`): `leggero` (predefinito, a ogni sessione: lavoro committato, registro allineato, vista rapida di oggi, cancello `verify_gate.py check`), `--livello onda` (al cancello di un'onda: in più `verify_gate.py run` e le `--dimostrazioni` dichiarate nel mandato), `--livello rilascio` (non fa niente senza un rilascio armato, e comunque solo legge). `chiudi.py` non propaga e non arma da sé: si arma con `scripts/rilascia.sh` nelle condizioni della delega del 13/11 (riga sotto) e si propaga con `scripts/close-propagate.sh` come ultimo passo del lavoro, senza chiedere. La skill `handoff` completa si usa quando il lavoro comprende un rilascio.
- A ogni fine fase si fa la copia ripristinabile di advanced (ADR-0052): `bash scripts/copia-fase.sh copia <nome>`, poi `prova` (ripristino su un database a parte, tutti i conteggi uguali) e `drive` (copia cifrata su Drive, impronte verificate). Il ritorno a una copia (`ritorna`) stampa i passi e si esegue solo con il sì di Enzo.
- Una CI rossa si corregge; `gh run list` e `gh run watch` danno l'evidenza.
- Un worktree in `.claude/worktrees/` si chiude quando il suo ramo è unito a `main` (`git log main..<ramo>` vuoto), non ha modifiche né file non tracciati fuori da `node_modules`, `.next`, `.turbo` e `dist`, non ha uno stash, non ha un processo dentro e non è bloccato (`locked`) (regola di Enzo del 29/10/2026). Si chiude così: i file ignorati (`git -C <worktree> status --porcelain --ignored`, righe `!!`) si spostano in `_da_eliminare/<AAAAMMGG>_worktree-chiusi/<nome>/`, poi `git worktree remove <worktree>` senza `--force`; il ramo resta. Un worktree non si sposta mai intero in `_da_eliminare/`. Lo stesso rito, già scritto come script, è `/home/ubuntu/mod-platform/strumenti/chiudi-worktree.sh`.
- Niente cloni interi del repo (regola di Enzo del 01/12/2026, dopo quattro copie lasciate in `~/prove-heuresys-advanced` e `~/heuresys-advanced-forense`, circa 2,5 GB). Un thread che deve lavorare senza toccare la copia principale apre un worktree in `.claude/worktrees/` (`git worktree add`), mai un `git clone` in un'altra cartella, e lo chiude a fine lavoro con la regola qui sopra. I temporanei di prova stanno nello scratchpad della sessione o dentro il worktree, non in cartelle nuove della home.
- Una copia di prova del repository (per provare qualcosa senza toccare `~/heuresys-advanced`) si apre e si chiude solo con `bash scripts/copia-prova.sh apri <nome> "<scopo>"` e `bash scripts/copia-prova.sh chiudi <nome>` (regola di Enzo del 30/10/2026). Le copie stanno solo in `~/prove-heuresys-advanced/<nome>`: mai cloni o copie altrove nella home, come gli `~/adv-*` che si erano accumulati. Prima di aprirne una si guarda `bash scripts/copia-prova.sh elenco` e si riusa quella aperta, invece di farne una parallela; lo script registra chi la tiene, da quando e per cosa, e sotto `flock` rifiuta una seconda copia mentre un altro thread ne tiene una: si riusa o si aspetta. Due copie insieme solo quando la prova le richiede davvero (per esempio prima/dopo), con `--anche-se-altre`. A fine lavoro la copia si chiude nella stessa sessione che l'ha aperta: `chiudi` rifiuta se dentro ci sono modifiche, commit non pubblicati, uno stash o un processo, poi la cancella (regola VM del 30/10/2026: un cestino sulla VM non libera spazio) e toglie la voce dal registro.
- Turni gemelli VM e Debian (regola di Enzo del 2026-11-10, piano `docs/piani/PIANO_turni-advanced-datastore_20261110.md`): il repo sulla VM e quello sulla Debian lavorano a turno, uno alla volta; il turno si prende e si chiude con `turno` di `turni-gemelli` (`.turno/gemelli.json`), e gli hook `scripts/turno/hooks` rifiutano commit e push dalla macchina che non ha il turno. La Debian lavora su una copia del database e propone le migrazioni solo con una PR; in produzione arriva solo ciò che Enzo sceglie, con il rilascio dalla VM. La produzione gira da una copia rilasciata (`~/heuresys-servizio/advanced-produzione`, `scripts/rilascio-copia.sh`), non dalla cartella del repo.
- Rilascio in produzione (delega permanente di Enzo del 13/11/2026, ribadita il 17/11/2026): i thread rilasciano da soli, senza chiedere a Enzo nessuna frase, con `bash scripts/rilascia.sh <sha>`. Lo script controlla da sé le condizioni della delega e non spinge niente se una manca: commit su `origin/main`, CI conclusa e verde sul commit, backup di `heuresys_advanced` verificato da meno di 24 ore (lo rinnova con `~/.claude/tools/backup-verificato.sh` se serve), solo avanzamento di `refs/heads/prod`, mai force-push. Dopo, la verifica dal vivo con `scripts/verifica-deploy.sh` e la prova sulla pagina. Un `git push` diretto su `refs/heads/prod` non si usa. Anche `scripts/close-propagate.sh` arma il deploy (`refs/heads/prod`) e ritorna; il rollout lo fa `heuresys-advanced-deploy-watch.timer` quando la CI è verde (ADR-0028). Dopo la chiusura si dice «armato», non «deployato», e si legge l'esito con `scripts/verifica-deploy.sh` (DEPLOYATO, IN-VOLO, CI-ROSSA, DISALLINEATO, NON-VERIFICATO). La verifica lunga di chiusura gira sul linux-pc: propaga, rinfresca il clone (`scripts/clone-vm-db.sh`), verifica lì (skill `full-alignment-deploy`).
- Cambi di popolazione e guasti del rilascio (regola di Enzo del 2026-11-28, dopo il guasto di quel giorno: 16 ex dipendenti entrati da un seed hanno fatto cadere la 000287 a metà deploy, e il sorvegliante l'ha ritentato ogni 5 minuti riapplicando 000001-000286). Un seed o un rito che cambia le popolazioni in produzione si prova con la catena intera su una copia fresca della produzione: `bash db/scripts/ci-rehearsal.sh --from-prod` sulla VM, prima e non dopo. La guardia G5 (`scripts/lib/prova-catena.sh`) sta nell'atto che arma (`scripts/arma-deploy.sh`), quindi vale per `rilascia.sh` e per la chiusura di sessione, e in `align-clones.sh --deploy` (anche `close-propagate.sh --deploy-now`) gira sulla VM prima del deploy sincrono: ogni volta che il deploy riapplicherà la catena la prova da sé, e non arma né deploya se la catena cade o se il registro della produzione non si legge. Gira solo sulla macchina di produzione, che accerta (indirizzo della VM, copia rilasciata, database senza il segno `COPIA`): altrove l'esito è «non armato da qui» e si arma dalla VM con `rilascia.sh`. Un deploy fallito non si ritenta in automatico: il sorvegliante scrive `fallito:<sha>` e si ferma su quello sha, e `scripts/verifica-deploy.sh` lo dichiara DISALLINEATO; si riparte armando la correzione, oppure, capita la causa, con `bash ~/heuresys-servizio/advanced-produzione/scripts/deploy-watch.sh --riprova` sulla VM.
- Onda unica (regola di Enzo del 2026-12-05). Le modifiche piccole e senza migrazioni pronte nello stesso momento passano la CI insieme, in un solo ramo d'integrazione, e si rilasciano insieme. Le modifiche con migrazioni o che toccano il database vanno da sole. Se l'onda diventa rossa, si toglie la voce che sbaglia e il resto prosegue; la voce ancora rossa va in un rilascio di coda.
- Governo cooperante con il datastore (piano `~/.claude/piani/PIANO_governatori-advanced-datastore_20261206.md` della VM, approvato da Enzo il 2026-12-07): ogni sessione e thread sulla VM, prima di rilasciare, applicare una migrazione o lanciare la CI pesante, prende la prenotazione con `python3 ~/.claude/tools/governo.py prenota prendi <risorsa> <chi> "<motivo>"` (`rilascio-advanced`, `migrazione-advanced`, `runner-ci`), aspetta se risponde `[OCCUPATA]` (la prenotazione altrui non si toglie) e la rilascia a lavoro finito con `prenota rilascia`. Il numero di una migrazione nuova si prenota con `governo.py prenota numero <chi> "<motivo>"`, che tiene conto di main, delle PR aperte e delle prenotazioni. Una PR che tocca `db/migrations/` o `db/seeds/` cambia ciò che il datastore legge dalla produzione: prima di unire si leggono i messaggi con `governo.py messaggio leggi advanced`. Lo stato misurato sta in `~/.local/state/heuresys-governo/stato-advanced.json`; i governatori preparano e avvisano, non scrivono codice né uniscono né rilasciano.
- Anteprima dal vivo (ADR-0068, richiesta di Enzo del 2026-12-01): una modifica si fa vedere a Enzo prima in anteprima, senza PR e senza CI. Il thread spinge il suo ramo senza aprire la PR, crea la voce con `bash ~/heuresys-servizio/anteprima/bin/anteprima.sh registro nuova --titolo "…" --thread "…" --ramo <ramo>` e pubblica con `anteprima.sh pubblica <ramo> --chi "<thread>" --voce A-NNN` (copia del codice e database `heuresys_advanced_anteprima` propri, porte 8023/3023, solo Tailscale). PR, CI e rilascio partono solo per le voci che Enzo approva, e ogni passo (`approvato`, `pr`, `ci`, `unione`, `armato`) si scrive nel registro appena fatto; `applicato` lo mette `anteprima.sh stato` dopo il rilascio. Il registro (`~/heuresys-servizio/anteprima/registro/`, pagina su :3024) è l'eccezione dichiarata ai file di stato per il solo ciclo anteprima → produzione.
- `.codex/`, `.codex-review/`, `.agents/` e `AGENTS.md` sono il canale di audit di Codex: non sono file da pulire né da mantenere, e non si usano le sue credenziali (`.codex-review/service/access/`).

## Cosa non toccare

`.env`, `.secrets/`, `*.pem`, `*.key` (segreti, gitignored); `docs/source_bundle/brownfield/extracted/` e `docs/brownfield/_inspection_artifacts/` (generati, non si committano); `node_modules/`, `dist/`, `.next/`, `*.tsbuildinfo`; il codice legacy in `D:\evo.heuresys.com\` e `/home/ubuntu/heuresys-evo` (solo lettura, senza committare percorsi assoluti).

## Dove sta il resto

| cosa | dove |
|---|---|
| pattern dei moduli API | `.claude/rules/api-module-pattern.md` (si carica in `apps/api/**`, `packages/shared/**`) |
| sicurezza e autenticazione | `.claude/rules/security-auth.md` |
| migrazioni | `.claude/rules/db-migrations.md` |
| test | `.claude/rules/tests.md` |
| design system e dati vivi nel frontend | `.claude/rules/design-system-ui.md`, `.claude/rules/frontend-live-data.md` |
| allineamento cloni e deploy | skill `full-alignment-deploy` |
| autonomia specifica del progetto | `docs/kb/xtras/AUTONOMY_R23_PROJECT.md` |
| regole fatte rispettare dal motore (git, segreti, cancellazioni, scritture sul DB vivo) | plugin `enzo-guard` (`D:\claude-imbracatura\plugin\enzo-guard\`), regole del progetto in `.claude/enzo-guard.json`; non vale in Cowork |
| perché esistono queste regole | `docs/kb/xtras/PERCHE_LE_REGOLE.md` |

## Cruscotto di Enzo

`cruscotto/stato.json` alimenta il Cruscotto progetti di Enzo, che lo legge ogni mattina in sola lettura senza interpretarlo. A fine sessione si aggiorna insieme agli altri file di stato (fase e stato, decisioni che aspettano Enzo, pendenze, rischi, tappe) e si committa con il resto. Schema e regole: `cruscotto/SCHEMA.md`. Se nella sessione non è cambiato niente di ciò che descrive, basta aggiornare `aggiornato_il`. È una vista per il cruscotto, non una fonte di verità alternativa: se diverge dai file di stato del progetto, valgono questi ultimi e il cruscotto va riallineato.
