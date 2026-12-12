# Piano HEURESYS-AI-20261212 · corsia Advanced, G1 (progetto e fixture)

Mandato rev. 2 di Enzo del 12/12/2026 (`Mandato_Claude_Heuresys.md`, SHA-256 `ac3595e2…`, copia locale non versionata nella root del worktree). Scheda unica del lotto: `~/buddy-handoff/mandati-coordinatori-20261212/SCHEDA_HEURESYS-AI-20261212.md` sulla VM (dossier privato, non nel repo). Questo file è il piano tecnico della corsia A: lo scrive solo il writer della corsia A (thread «Eseguire il mandato HEURESYS-AI-20261212», ramo `claude/project-thread-yplftc`, base `ec07c8bca080d10577d0a62ad0016808ce780e78`).

## Che cosa non si chiude in questo ciclo

- G1 lato Datastore e ogni cambio al confine Datastore→Advanced: aspettano il writer della corsia D, che il coordinatore deve assegnare; la corsia A è il revisore del contratto, non il suo owner.
- G2 e oltre: la prova del flusso intero parte solo con G1 chiuso su entrambe le corsie e con il banco isolato provato (X-03).
- Push, PR e CI: stanotte no (runner e coda del governatore fermi per scelta di Enzo). Merge, rilascio, migrazioni in produzione, dati reali, invii: fuori mandato senza autorizzazione distinta di Enzo.

## Voci

| Id | Cosa | Chi | Fatta quando | Stato |
|---|---|---|---|---|
| A-G1-1 | Matrice processo × ruolo dei domini del tenant (O0) | Claude A | ogni dominio ha ingresso, chi propone, chi decide, regola che autorizza, esecutore, chi rilegge, livello di evidenza; i buchi marcati «non assegnato» | fatta in bozza (sezione 1) |
| A-G1-2 | Stati e autorità del lotto KPI (O1) | Claude A | diagramma con stati, autorità di ogni passaggio e rami laterali, con il file che oggi realizza ciascun passaggio | fatta in bozza (sezione 2) |
| A-G1-3 | Mappa dati e registri da riusare | Claude A | per ogni oggetto del flusso la tabella o il file esistente; nessuna seconda coda | fatta in bozza (sezione 3) |
| A-G1-4 | Decisioni architetturali brevi sulle incompatibilità | Claude A | una decisione per incompatibilità, con alternativa scartata e motivo | fatta in bozza (sezione 4) |
| A-G1-5 | Banco isolato con due tenant sintetici e fixture versionate (X-03) | Claude A | database usa-e-getta col segno di copia, due tenant inventati, tre profili; verifica di endpoint e identità prima della prima mutazione; uscita esterna spenta | fixture e seminatore scritti (`db/scripts/banco-ai/`, tipi verdi), esecuzione in attesa della finestra (sezione 5.1) |
| A-G1-6 | Perimetro di scrittura e condizioni di stop | Claude A | elenco di path, esclusioni, stop | fatta (sezione 6) |
| A-G1-7 | Revisione del contratto Datastore→Advanced lato consumatore (D-01) | Claude A come revisore | test di contratto v0.2/v0.3 lato consumatore, senza cambiare il produttore | aspetta il writer D |

## 1. Matrice processo × ruolo (O0, Advanced)

Legenda: C codice presente a `ec07c8bc`; R uso provato; NV non verificato in questo ciclo. Un ruolo che non c'è si scrive «non assegnato», non si inventa.

| Dominio | Ingresso | Chi propone | Chi decide (ruolo/posizione) | Regola che autorizza l'atto | Chi applica | Chi rilegge | Evidenza |
|---|---|---|---|---|---|---|---|
| KPI e descrizioni | assistente dalla pagina aperta; scheda KPI | assistente-hr con `hrx_kpi_defs_upsert` (classe B) | il richiedente autenticato (ADR-0063 D3); process owner proposto: HRMS_MANAGER | `write-gate.ts` (allowlist, classe d'azione, conferma); `requirePermission` della rotta | oggi la chiamata MCP dentro il turno del modello (`PATCH /v1/kpi-definitions/:id`); obiettivo: effetto di approvazione deterministico | non assegnato (nessuna rilettura dopo l'effetto) | C; R NV |
| Organizzazione e cambiamento | segnalatori, ghost, scenari | consigliere / scenari (F3) | sponsor e HRMS_MANAGER nel mandato | ADR-0063 D3, struttura ombra (F3a) | nessuna scrittura sulle tabelle vere dallo scenario | non assegnato | C parziale |
| Processi | blueprint e fascicolo dal Datastore | giudice consolidamento, assistente | Direttore HR (HRMS_MANAGER) e deleghe | ADR-0059, apply-effect `tenant-blueprint-application` | `approvals/effects/tenant-blueprint-application.ts` | sentinelle del consolidamento | C; dipende dalla corsia D |
| Talenti e successione | segnalatore «posizione critica senza successore pronto» | segnalatori (regola, nessun modello) | HRMS_MANAGER / PEOPLE_MANAGER | perimetro della segnalazione (000522) | nessuno: solo segnalazione | casella della piattaforma | C; R D |
| Competenze e formazione | pagina posizione / persona | non assegnato | manager e HR | — | — | — | NV |
| Obiettivi, valutazione, compensi | — | non assegnato | manager, HR; equità F6b | `lib/equita` | nessuna azione autonoma ammessa | — | C parziale |
| Selezione | requisizione | non assegnato | hiring manager / HR | — | — | — | NV |
| Persone e self-service | `/me` | assistente-hr | la persona / il responsabile della catena | ADR-0011, perimetro I16-I22 | `approvals/effects/time-off-request.ts`, `position-assignment.ts` | non assegnato | C |

## 2. Stati e autorità del lotto KPI (O1)

```
osservato ─▶ proposta pronta ─▶ attesa decisione ─▶ decisione registrata ─▶ esecuzione autorizzata ─▶ effetto applicato ─▶ effetto verificato
                    │                   │                     │                          │
                    └─▶ obsoleta        ├─▶ rifiutata          ├─▶ revocata               └─▶ da riconciliare (esito ignoto)
                                        └─▶ scaduta            └─▶ obsoleta (versione cambiata: nuovo diff, nuova decisione)
```

| Passaggio | Autorità | Oggi (file) | Obiettivo |
|---|---|---|---|
| osservato → proposta | assistente-hr, in lettura con i permessi della persona | `sdk-agent.ts`, strumenti MCP | proposta tipizzata: oggetto, versione (`updated_at`), impronta dello stato prima, prima/dopo, motivo, scadenza, richiedente, tenant |
| proposta → attesa decisione | nessuna (registrazione) | `approval-bridge.ts`: una `Map` in memoria con scadenza di 120 s; non sopravvive al riavvio | richiesta durevole in `sys.sys_approval_requests` (sezione 4, D-1) |
| attesa → decisione | il richiedente autenticato (ADR-0063 D3) | clic Consenti/Nega sulla scheda del ponte | passo di approvazione assegnato al richiedente, decisione legata a persona, tenant, oggetto, versione e impronta |
| decisione → esecuzione | esecutore deterministico dell'API | la scrittura parte dal turno del modello che riprende dopo il sì | `applyRequest` + effetto registrato per `kpi_definition` (D-3): permesso, revoca, scadenza e versione ricontrollati nella stessa transazione |
| esecuzione → effetto | esecutore | `PATCH` senza controllo di versione (`kpi-definitions/repository.ts` `updateKpiPartial`) | `UPDATE … WHERE updated_at = <versione proposta>`: zero righe = obsoleta, nessuna scrittura |
| effetto → verificato | esecutore + client | nessuna rilettura | rilettura del record nella stessa transazione, ricevuta nei metadati della richiesta, conferma del frontend |

## 3. Mappa dati e registri da riusare

| Oggetto | Registro esistente | Note |
|---|---|---|
| Intento durevole e decisione | `sys.sys_approval_requests` + `sys.sys_approval_steps` (000132; tenant, `resource_type`, `resource_id`, `metadata jsonb`, `applied_at`; legame a processo e passo da 000462) | `resource_type` senza CHECK: un tipo nuovo non chiede migrazione |
| Esecutore | `approvals/service.ts` `applyRequest` + `approvals/effects/registry.ts` | APPROVED → APPLIED e l'effetto nella stessa transazione: è già l'outbox di cui il mandato parla, dentro lo stesso confine transazionale |
| Diario delle decisioni del cancello | `audit-sink.ts` (file, argomenti redatti e impronta) | resta il diario dell'agente; non diventa la fonte della decisione |
| Oggetto | `sys.sys_kpi_definitions` (`updated_at`, `updated_by`) | la versione è `updated_at`; nessuna colonna nuova nel primo incremento |
| Richieste dell'agente con spesa | `sys.sys_agent_requests` (000501) | non si riusa per le decisioni di business: decide PLATFORM_ADMIN, nasce per la spesa |
| Avviso al decisore | `sys.sys_inbox_notifications` via `emitNotification` | già usato dalle approvazioni |

## 4. Decisioni architetturali brevi

- **D-1 · Dove vive l'intento.** Si estende il motore delle approvazioni (`resource_type = 'kpi_definition'`, proposta nei metadati). Scartate: `sys_agent_requests` (autorità e scopo diversi) e una tabella nuova (sarebbe una seconda coda). Il ponte in memoria resta per le letture oltre soglia e come avviso, non come fonte della decisione.
- **D-2 · Versione e impronta.** Versione = `updated_at` letto alla proposta; impronta SHA-256 dei campi toccati prima della modifica. Il confronto si fa nell'`UPDATE` condizionato, immediatamente prima dell'effetto. Nessuna colonna nuova.
- **D-3 · Esecutore.** Un effetto registrato `kpi_definition` in `approvals/effects/`, deterministico, senza modello: ricontrolla permesso del richiedente, tenant, scadenza, versione; scrive; rilegge; mette la ricevuta nei metadati. Nessun replay del turno del modello né del gettone.
- **D-4 · Ripetizione e riavvio.** `markApplied` accetta solo APPROVED: un secondo apply risponde 409 e l'esito si legge dal registro (X-07, A-02). Dopo un riavvio fra decisione e risposta, il client rilegge la richiesta: se APPLIED mostra la ricevuta, se APPROVED riprova una volta sola.
- **D-5 · Obsoleta, scaduta, revocata.** Il primo incremento non tocca il CHECK degli stati (PENDING/APPROVED/REJECTED/APPLIED): l'effetto rifiuta con codice tipizzato e la transazione annulla; la vista proietta «obsoleta» o «scaduta» dai metadati. Uno stato terminale proprio, se servirà, è una migrazione separata con numero prenotato via `governo.py`.
- **D-6 · Interruttore.** Il percorso nuovo nasce spento (variabile d'ambiente letta dal gateway), acceso solo sul banco isolato; spento, il comportamento è quello di oggi.
- **D-7 · LIBERA.** Resta spenta (ADR-0063 D4); nessuna capacità del lotto la usa.

## 5. Banco isolato (X-03), progetto

- **Database:** usa-e-getta, creato dalla catena delle migrazioni (come `db/scripts/ci-rehearsal.sh`) con nome di collaudo e segno `COPIA`, mai `heuresys_advanced`, `heuresys_advanced_anteprima` (occupato dal blocco A-016…A-022) né `heuresys_ci` (condiviso dalla CI). Prima della prima mutazione: `SELECT current_database()`, porta e assenza del segno di produzione, scritti nel verbale.
- **Tenant sintetici:** due tenant inventati, ALFA e BETA, con pochi utenti inventati; nessuna riga copiata da RTL o da Heuresys System. Fixture versionate come file SQL o JSON nel ramo, con la loro impronta.
- **Profili:** HRMS_MANAGER di ALFA (decide), dipendente di ALFA senza permesso sul KPI (profilo ristretto), HRMS_MANAGER di BETA (altro tenant).
- **Uscita esterna:** nessun modello chiamato nelle prove dell'esecutore (prove pure e di integrazione sull'API); nessun invio, nessun provider.
- **Se l'isolamento non si prova:** solo prove pure e in sola lettura, come da mandato.

### 5.1 Esecuzione (ripresa del 12/12, d'intesa con il governatore della CI)

Simulazione scritta prima di eseguire. Deve già essere vero: nessuna corsa in volo su `heuresys_ci` (cluster `ci`, porta 5436, `pg_lsclusters`) e `runner-ci` libero in `governo.py`; il filtro dei permessi della VM ammette `createdb`/`psql` verso il 5436 (al 12/12 17:21 UTC no: si aspetta l'avviso del coordinatore, non si aggira).

| Passo | Comando | Effetto | Prova che può fallire |
|---|---|---|---|
| B-1 | `governo.py prenota prendi runner-ci …`, poi `ENV_FILE=/etc/heuresys-runner.env REHEARSAL_PGPORT=5436 bash db/scripts/ci-rehearsal.sh --keep`, poi `prenota rilascia` | copia di `heuresys_ci` (strumento del repo: copia di file, ACL replicata, catena applicata, sentinelle) | la prova generale esce 1 se la catena o le sentinelle cadono; rifiuta se `heuresys_ci` ha connessioni |
| B-2 | `ALTER DATABASE <heuresys_rehearsal_…> RENAME TO heuresys_banco_ai_1` | il banco ha il suo nome, fuori dallo spazio che la prova generale ripulisce | — |
| B-3 | `semina-banco.mts` **prima** del commento | nessuna scrittura | deve uscire «rifiutato» (manca il commento COPIA): rosso visto prima |
| B-4 | `COMMENT ON DATABASE heuresys_banco_ai_1 IS 'COPIA banco HEURESYS-AI-20261212 corsia A'` | segno di copia | — |
| B-5 | `semina-banco.mts` due volte | prima corsa: due tenant con `provisionTenant`, tre profili; seconda: `scritture: false` | post-condizione: nessun profilo del banco fuori da BANCO_ALFA/BANCO_BETA |
| B-6 | a fine lotto, chi l'ha aperto lo chiude (copia di prova, regola del 05/12) | spazio restituito | nessuna connessione aperta prima di chiudere |

**Come è andata (12/12, 17:33-17:40 UTC).** B-1 con `ci-rehearsal.sh` è stato rifiutato dal filtro della VM (blocco dei segreti: lo script carica il file d'ambiente della CI); `runner-ci` presa e rilasciata in 6 secondi, niente creato. Via eseguita, senza file d'ambiente: `sudo -u postgres createdb -p 5436 -O heuresys -T heuresys_ci heuresys_banco_ai_1` (runner-ci 17:34:46-17:34:56, zero connessioni sul modello), ACL del modello replicata a mano, commento COPIA. La catena non è stata riapplicata: il registro `sys.sys_schema_migrations` della copia arriva a 000561, la stessa ultima migrazione di `main` a `ec07c8bc`. Il seminatore genera un file SQL (`semina-banco.mts <uscita.sql>`), applicato con `sudo -n -u postgres psql -p 5436 -X -q -v ON_ERROR_STOP=1 -d heuresys_banco_ai_1 -f - < <file>` (forma ammessa dal filtro: percorso intero, niente `$` sulla riga). B-3: senza il commento la semina esce 3 con «rifiuto: … non porta il commento COPIA», zero tenant BANCO_ scritti. B-5: prima corsa, due tenant e cinque utenti (due amministratori TENANT_ADMIN+USER con credenziale da ruotare, Alfieri e Bertoli HRMS_MANAGER+USER, Bassi USER), due politiche MFA; seconda corsa, conteggi di tenant/utenti/ruoli/identità/credenziali/politiche uguali (4/197/447/177/999/4) e `updated_at` fermo.

Limite dichiarato: la copia di `heuresys_ci` contiene anche i tenant di sempre; le prove del banco leggono e scrivono solo BANCO_ALFA e BANCO_BETA, e le fixture (`db/scripts/banco-ai/fixture-tenant-sintetici.json`) non copiano righe da RTL. I profili hanno il ruolo per la prova, non una posizione: il banco non ha un modello organizzativo, e una prova che dipende dalla catena delle unità lo dichiara non provabile qui.

## 6. Perimetro di scrittura e stop

- **Scrive:** `docs/piani/heuresys-ai-20261212/**`; `db/scripts/banco-ai/**` (banco, cartella nuova); `db/scripts/pacchetto/manifesto-consegna*.mjs`, `accogli-pacchetto.mjs` e `contratto/consegna/**` per il consumatore `/1`+`/2` (DA-D1 a); dopo G1, `apps/api/src/modules/approvals/effects/kpi-definition.ts` (nuovo) e la sua registrazione in `effects/index.ts`; `apps/agent-gateway/src/approval-bridge.ts` e `write-gate.ts` per l'interruttore; test nuovi.
- **Non scrive:** `apps/api/src/modules/kpi-measurements/**`, `cockpit/**` (#785); le viste dei processi (#802); `db/migrations/**` senza numero prenotato; il checkout condiviso `~/heuresys-advanced`; il repo del datastore.
- **Stop:** owner condiviso o incerto su un file; un'altra PR che tocca gli stessi file; isolamento non provato; qualunque passo che porterebbe a merge, rilascio, dati reali o invio.
