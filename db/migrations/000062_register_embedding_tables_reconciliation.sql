-- 000062_register_embedding_tables_reconciliation.sql
-- Restore the reconciliation-registry invariant "0 UNCLASSIFIED" after D7-P0 (mig 000060)
-- added 4 new sys.* tables. The pgvector embedding sidecar tables are APP-GENERATED AI
-- infrastructure (populated by the Voyage P1 backfill pipeline, gated on VOYAGE_API_KEY) —
-- NOT a legacy-reconciliation target. They are classified EXCLUDE / bucket D, mirroring the
-- existing sys_inbox_notifications EXCLUDE row (runtime/app-generated, not imported).
--
-- The view sys.v_reconciliation_status marks any sys.* table absent from this registry as
-- UNCLASSIFIED; registering these 4 rows flips them to EXCLUDE and re-establishes 0 UNCLASSIFIED.
--
-- IDEMPOTENT: INSERT ... ON CONFLICT (table_name) DO NOTHING. Second run inserts 0.
-- Applied by migrate.{sh,ps1} under psql -1 -f (no inner BEGIN/COMMIT).
--
-- [S982 amendment] + sys_auth_mfa_factors (bucket D / EXCLUDE): the table (mig
-- 000005) PREDATES the registry and was never registered — it resolved
-- POPULATED via test-leftover rows, masking the gap, until the strict S982
-- test cleanup emptied it and THIS migration's 0-UNCLASSIFIED assert tripped
-- on the full-chain re-run. The row must live HERE (not in a later migration):
-- on a fresh rebuild the table exists and is empty when this assert runs.

INSERT INTO sys.sys_reconciliation_registry
  (reconciliation_registry_table_name,
   reconciliation_registry_bucket,
   reconciliation_registry_declared_status,
   reconciliation_registry_legacy_source,
   reconciliation_registry_rationale)
VALUES
  ('sys_skill_embeddings', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — app-generated AI infra (D7-P0 pgvector substrate, mig 000060). One vector(1024) per sys_skills row, populated by the Voyage P1 backfill (gated VOYAGE_API_KEY); not a legacy-reconciliation target.]'),
  ('sys_esco_occupation_embeddings', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — app-generated AI infra (D7-P0, mig 000060). One vector(1024) per distinct ESCO occupation URI, embedded by the Voyage P1 pipeline; not a legacy-reconciliation target.]'),
  ('sys_job_role_embeddings', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — app-generated AI infra (D7-P0, mig 000060). One vector(1024) per sys_job_roles row, populated by the Voyage P1 backfill; not a legacy-reconciliation target.]'),
  ('sys_user_profile_embeddings', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — app-generated AI infra (D7-P0, mig 000060). Mean-pooled vector(1024) per user derived from skill-evidence (never a Voyage call); not a legacy-reconciliation target.]'),
  ('sys_auth_mfa_factors', 'D', 'EXCLUDE', NULL,
   '[S982] App-generated auth data: user-enrolled MFA factors (TOTP/WEBAUTHN/EMAIL_OTP/SMS_OTP secrets+metadata). No legacy source (legacy heuresys-evo has no MFA). Registered late via S982 amendment: the table (mig 000005) predates the registry and resolved POPULATED via test-leftover rows until the strict S982 cleanup exposed the missing row.'),
  ('sys_user_timeline_events', 'A', 'IMPORT', 'employee_timeline',
   '[S1041] D5 (#49) — consultive person history imported from legacy employee_timeline (wave-2). Registered here, in the same amendment pattern as sys_auth_mfa_factors above, because the table classification was originally written ONLY by db/scripts/import-d5-timeline.sh into brownfield.table_mappings. That script runs where the legacy data lives; on the CI clone the table exists (mig 000222) but stays EMPTY and unmapped, so this very DO block raised "expected 0 UNCLASSIFIED, found 1" and reddened Test (api integration) from e4acd6d7 onward. A structural classification must not depend on an import having run. Amending 000062 rather than adding a later migration is required: this check runs before any higher-numbered file could register the table.'),
  ('sys_advisor_suggestions', 'D', 'EXCLUDE', NULL,
   '[S1041] F4 (#58) — traccia di audit delle raccomandazioni prescrittive, derivate dalle scorecard F1/F2/F3 da un motore a regole. Dato generato dall''applicazione, nessuna sorgente legacy. Registrata QUI e non dopo la mig 000228 che crea la tabella, per la stessa ragione di sys_user_timeline_events sopra: il controllo gira in questo file, e sul clone di CI la tabella nasce VUOTA (nessuno chiama l''advisor durante le migration) — senza questa riga risolveva UNCLASSIFIED e arrossava Test (api integration). Una classificazione strutturale non deve dipendere dal fatto che qualcuno abbia usato la funzione.'),
  ('sys_generated_record_origins', 'D', 'EXCLUDE', NULL,
   '[S1066] Tenant Builder P3/T1 (mig 000319) — registro dell''origine delle righe GENERATE da una versione di fascicolo. Dato prodotto dall''applicazione al momento della costruzione di un tenant: nessuna sorgente legacy esiste ne'' puo'' esistere, perche'' descrive righe che il legacy non ha mai avuto. Registrata QUI e non accanto alla 000319, per la stessa ragione delle due voci sopra: questo file esegue l''asserzione "0 UNCLASSIFIED", quindi nessuna migrazione di numero maggiore farebbe in tempo a classificarla. Intercettata da ci-rehearsal.sh alla SECONDA passata, che e'' esattamente il caso per cui esiste — in locale, applicata una volta sola, non si sarebbe vista.')
ON CONFLICT (reconciliation_registry_table_name) DO NOTHING;

-- [S1043] Le quattro tabelle del ciclo di valutazione (mig 000256) e una lacuna
-- preesistente. Registrate QUI e non dopo la migrazione che le crea, per la stessa
-- ragione gia' scritta sopra per `sys_advisor_suggestions`: il controllo gira in
-- questo file, e su un clone di CI una tabella VUOTA risolve UNCLASSIFIED.
--
-- Tre delle quattro hanno una sorgente legacy vera e si classificano IMPORT; la
-- quarta no, ed e' una scelta dichiarata: i 17 cicli di review del legacy sono tutti
-- «Test Auth Cycle» in stato draft, cioe' artefatti di collaudo, e importarli
-- sarebbe stato portare dentro spazzatura.
--
-- Con loro si chiude anche `sys_auth_password_reset_tokens`, che UNCLASSIFIED lo era
-- gia' — su produzione e' vuota perche' nessuno ha mai chiesto un reset, e su CI
-- risolveva POPULATED grazie a residui di test. E' lo STESSO difetto documentato
-- sopra per `sys_auth_mfa_factors`: una classificazione strutturale che sopravvive
-- solo finche' qualcuno usa la funzione non e' una classificazione.
INSERT INTO sys.sys_reconciliation_registry (
  reconciliation_registry_table_name, reconciliation_registry_bucket,
  reconciliation_registry_declared_status, reconciliation_registry_legacy_source,
  reconciliation_registry_rationale)
VALUES
  ('sys_review_cycles', 'D', 'EXCLUDE', NULL,
   '[S1043] Ciclo di valutazione (mig 000256). Modellato ex-novo: i 17 review_cycles del legacy sono tutti «Test Auth Cycle» in stato draft, artefatti di collaudo, e non sono stati importati. Nessuna sorgente legacy, quindi non e'' un bersaglio di riconciliazione.'),
  ('sys_calibration_sessions', 'A', 'IMPORT', 'calibration_sessions (86 nel legacy; 35 importate = quelle di RTL Bank, le altre 51 sono SmartFood/EcoNova/Heuresys e restano fuori per I21)',
   '[S1043] Sessioni di calibrazione, importate dal legacy dalla mig 000257 con provenienza in sys_source_lineage_records.'),
  ('sys_calibration_participants', 'A', 'IMPORT', 'calibration_participants (30 nel legacy; 20 importati = RTL Bank)',
   '[S1043] Partecipanti alle sessioni di calibrazione, importati dalla mig 000257.'),
  ('sys_user_delegations', 'D', 'EXCLUDE', NULL,
   '[S1061] #99 F6b — le deleghe (mig 000314), il quarto dominio funzionale di ADR-0036. Nessuna sorgente legacy: l''istituto non esiste nel vecchio sistema (verificato: nessuna colonna deleg/substitut/stand_in/proxy) e I12 vieta comunque di importare. Registrata QUI e non dopo la 000314 che crea la tabella, per la ragione gia'' scritta sopra: il controllo gira in QUESTO file, e la tabella nasce vuota su ogni database — la prova generale l''ha infatti fatta arrossare alla SECONDA passata, che e'' l''unica in cui il difetto si vede.'),
  ('sys_calibration_discussions', 'A', 'IMPORT', 'calibration_discussions (60 nel legacy; 40 importate = RTL Bank)',
   '[S1043] Discussioni di calibrazione con voto prima/dopo, importate dalla mig 000257.'),
  ('sys_auth_password_reset_tokens', 'D', 'EXCLUDE', NULL,
   '[S1043] Token di reimpostazione password: dato di runtime generato dall''applicazione, a vita breve, senza alcuna sorgente legacy. Era UNCLASSIFIED da sempre e non si vedeva perche'' sul clone di CI i residui dei test la lasciavano POPULATED — la stessa cecita'' descritta sopra per sys_auth_mfa_factors.'),
  ('sys_auth_mfa_exemption_eligible_users', 'D', 'EXCLUDE', NULL,
   '[S1049] Elenco nominativo degli account che possono ricevere un''esenzione MFA (mig 000284, #139). Nasce e resta VUOTO finche'' non esiste un account headless legittimo: nessuna sorgente legacy, nessun bersaglio di riconciliazione. Registrata QUI e non dopo la 000284 per la ragione gia'' scritta sopra per sys_auth_mfa_factors e sys_user_timeline_events — questo controllo gira PRIMA di qualunque file di numero superiore, quindi una tabella nuova non registrata in questo file fa fallire la catena alla PASSATA SUCCESSIVA, non alla prima. E'' esattamente cosi'' che si e'' manifestata: la prova generale su clone di CI era verde (alla sua unica passata la tabella non esisteva ancora quando la 000062 e'' stata valutata), e la catena e'' caduta al giro dopo, in produzione.'),
  -- [S1050] Le quattro tabelle del FASCICOLO di configurazione (#131 Tenant
  -- Builder P1, mig 000299). Stessa ragione di tutte le righe qui sopra: il
  -- controllo che pretende 0 UNCLASSIFIED gira in QUESTO file, quindi una
  -- tabella nuova va registrata qui e non dopo la migrazione che la crea.
  -- Intercettate dalla prova generale prima del push, non dalla CI dopo.
  ('sys_tenant_blueprints', 'D', 'EXCLUDE', NULL,
   '[S1050] Il fascicolo di configurazione di un''azienda (#131, mig 000299): identita'' del fascicolo, tenant facoltativo (un fascicolo puo'' esistere PRIMA dell''azienda, durante una trattativa). Configurazione decisa dalla piattaforma, nessuna sorgente legacy: il legacy heuresys-evo non ha alcuna nozione di fascicolo di configurazione.'),
  ('sys_tenant_blueprint_versions', 'D', 'EXCLUDE', NULL,
   '[S1050] Le versioni del fascicolo (#131, mig 000299), con la carta d''identita'' dell''azienda e il ciclo DRAFT -> IN_APPROVAL -> APPROVED -> APPLIED. Dato generato dalla piattaforma, nessuna sorgente legacy.'),
  ('sys_tenant_blueprint_process_decisions', 'D', 'EXCLUDE', NULL,
   '[S1050] Le decisioni ESPLICITE su ciascun processo del modello (#131, mig 000299): solo gli scostamenti, perche'' il silenzio significa «come dice il modello». Dato generato dalla piattaforma, nessuna sorgente legacy.'),
  ('sys_tenant_blueprint_snapshots', 'D', 'EXCLUDE', NULL,
   '[S1050] La fotografia immutabile scattata all''approvazione di una versione del fascicolo (#131, mig 000299). E'' una PROVA, protetta da un trigger che rifiuta UPDATE e DELETE. Dato generato dalla piattaforma, nessuna sorgente legacy.'),

  -- [S1083] LE SETTE TABELLE DEL CICLO DI SELEZIONE (#54 F2, mig 000364).
  -- Stessa ragione di tutte le righe qui sopra: il controllo che pretende 0
  -- UNCLASSIFIED gira in QUESTO file, quindi una tabella nuova va registrata qui
  -- e non dopo la migrazione che la crea. Intercettate dalla prova generale sul
  -- gemello, non dalla CI venticinque minuti dopo il push.
  --
  -- Tutte EXCLUDE, e la ragione merita di essere scritta perche'' e'' l''opposto
  -- di quella delle altre: qui una sorgente legacy ESISTE, ed e'' pure abbondante
  -- (19 tabelle popolate, con lo stesso ciclo costruito due volte: una famiglia
  -- senza prefisso e una `recruiting_*` piu'' ricca, che ha le offerte). Non si
  -- importa nulla lo stesso, perche'' I12 / ADR-0038 hanno chiuso il rubinetto il
  -- 2026-08-14: il legacy da'' i CONCETTI, non le righe. Il dominio si popolera''
  -- con l''uso, e la riconciliazione non ha bersaglio per costruzione.
  ('sys_job_requisitions', 'D', 'EXCLUDE', NULL,
   '[S1083] La richiesta di coprire una posizione vacante (#54 F2, mig 000364). Il legacy ha requisitions e recruiting_requisitions e NON si importa: I12 vieta di rimettere in circolo dati del brownfield. Nasce vuota, si popola con l''uso.'),
  ('sys_job_postings', 'D', 'EXCLUDE', NULL,
   '[S1083] L''annuncio nato da una requisizione (#54 F2, mig 000364), con visibilita'' interna, esterna o pubblica: quest''ultima e'' il percorso prospect di ADR-0026. Il legacy ha job_postings e non si importa (I12).'),
  ('sys_candidates', 'D', 'EXCLUDE', NULL,
   '[S1083] La persona ESTERNA che si candida (#54 F2, mig 000364). Non e'' un sys_users e potrebbe non diventarlo mai: consenso e scadenza di conservazione sono COLONNE con un CHECK, perche'' il registro GDPR sorveglia le FK verso sys_users e questa tabella non ne avrebbe. Il legacy ha candidates e recruiting_candidates e non si importa (I12).'),
  ('sys_candidate_applications', 'D', 'EXCLUDE', NULL,
   '[S1083] La candidatura, cioe'' un candidato su un annuncio (#54 F2, mig 000364). Lo stadio e'' il campo su cui si appoggera'' il Kanban di F4. Nessun import (I12).'),
  ('sys_interviews', 'D', 'EXCLUDE', NULL,
   '[S1083] Il colloquio di una candidatura (#54 F2, mig 000364). Il legacy ha interviews e recruiting_interviews e non si importa (I12).'),
  ('sys_interview_feedback', 'D', 'EXCLUDE', NULL,
   '[S1083] La valutazione di chi ha condotto un colloquio (#54 F2, mig 000364). La FK verso sys_users e'' quella dell''INTERVISTATORE, dichiarata nel registro GDPR come incarico funzionale. Il legacy ha interview_feedback e non si importa (I12).'),
  ('sys_job_offers', 'D', 'EXCLUDE', NULL,
   '[S1083] L''offerta su una candidatura (#54 F2, mig 000364). E'' l''entita'' che la prima versione del ciclo legacy non aveva e che la seconda ha dovuto aggiungere: e'' il segno che serve davvero. Il legacy ha recruiting_offers e non si importa (I12).'),

  -- [mandato K, R-0] L'asse "utente di piattaforma assegnato a certi clienti" (mig 000421).
  -- Stessa ragione di tutte le righe qui sopra: il controllo che pretende 0 UNCLASSIFIED gira
  -- in QUESTO file, quindi una tabella nuova va registrata qui e non dopo la migrazione che la
  -- crea. Intercettata dalla prova generale sul gemello, alla SECONDA passata (la prima, sulla
  -- copia gia' migrata di heuresys_ci, non l'avrebbe vista: la tabella esisteva gia' dalla
  -- prima applicazione).
  ('sys_platform_user_tenant_assignments', 'D', 'EXCLUDE', NULL,
   '[mandato K, R-0, D9=B] Quali clienti un ruolo di piattaforma ASSEGNATO (non PLATFORM_ADMIN) puo'' vedere (mig 000421). Dato governato dalla piattaforma stessa (chi assegna chi a chi): nessuna sorgente legacy esiste ne'' puo'' esistere, perche'' il legacy non ha alcuna nozione di ruolo di piattaforma con perimetro per-cliente.'),

  -- [mandato K, X-4, D5=C] Il registro dei conflitti fra gesto nativo e valore importato
  -- (mig 000446). Stessa ragione di tutte le righe sopra: il controllo che pretende 0
  -- UNCLASSIFIED gira in QUESTO file, quindi una tabella nuova va registrata qui e non dopo
  -- la migrazione che la crea. Trovata dalla prova generale sul gemello, alla SECONDA
  -- passata (la prima, sulla copia gia' migrata, non l'avrebbe vista).
  ('sys_conflitti_ibridi', 'D', 'EXCLUDE', NULL,
   '[mandato K, X-4, D5=C] Registro dei conflitti fra un gesto nativo e un valore importato sulle tabelle ibride (mig 000446). Dato generato dalla piattaforma nel momento in cui un futuro connettore di importazione trova un valore diverso da quello nativo: nessuna sorgente legacy esiste ne'' puo'' esistere, perche'' il legacy non ha alcuna nozione della distinzione nativo/importato.'),

  -- [onda 2, O2-01] Le 14 tabelle del contenuto v0.3 del modello (mig 000458): stessa ragione di tutte le righe sopra.
  ('sys_blueprint_content_strategies', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_strategy_items', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_capabilities', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_capability_links', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_job_role_links', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_decisions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_decision_rights', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_legal_entities', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_agents', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_agent_links', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_design_principles', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_perimeters', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_process_steps', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_position_responsibilities', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — contenuto di modello (pacchetto datastore v0.3, mig 000458, onda 2 O2-01). Righe di una versione di variante, prodotte dall''accoglienza del pacchetto del datastore: modello di piattaforma, non dati di un cliente ne'' righe importate dal legacy. Registrata qui e non in 000458: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_tenant_processes', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — struttura del processo del tenant (mig 000462, ADR-0049, onda 2). Righe nuove, scritte dal riempimento fuori catena a partire dal modello e dalle fasi del datastore: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000462: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_tenant_process_steps', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — struttura del processo del tenant (mig 000462, ADR-0049, onda 2). Righe nuove, scritte dal riempimento fuori catena a partire dal modello e dalle fasi del datastore: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000462: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_tenant_process_activity_rules', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — struttura del processo del tenant (mig 000462, ADR-0049, onda 2). Righe nuove, scritte dal riempimento fuori catena a partire dal modello e dalle fasi del datastore: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000462: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_blueprint_content_receipts', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro tecnico dei ricevimenti dei pacchetti del datastore (mig 000460, consolidamento C3). Lo scrive solo il caricatore: non ha sorgente nel legacy (ADR-0038), quindi non e'' un bersaglio di riconciliazione. Registrata qui e non in 000460: il controllo di 0 UNCLASSIFIED gira in questo file, e la seconda passata della catena lo vede.]'),
  ('sys_tenant_consolidations', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dell''agente di consolidamento del tenant (mig 000464, AC-3). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000464: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_tenant_consolidation_rounds', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dell''agente di consolidamento del tenant (mig 000464, AC-3). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000464: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_tenant_consolidation_working_items', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dell''agente di consolidamento del tenant (mig 000464, AC-3). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000464: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_tenant_consolidation_proposals', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dell''agente di consolidamento del tenant (mig 000464, AC-3). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000464: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_tenant_consolidation_decisions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dell''agente di consolidamento del tenant (mig 000464, AC-3). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000464: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_tenant_consolidation_links', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — collegamenti fra le voci del tenant e quelle del prototipo scritti dall''applicazione delle decisioni del consolidamento (mig 000488, AC-8). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000488: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_blueprint_runs', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro delle corse del datastore accolte come versioni di modello, per tenant (mig 000489). Righe nuove scritte solo dall''API (modulo tenant-consolidation): non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000489: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_alignment_decisions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — decisioni della scheda Allineamento del consolidamento, per tenant e corsa del modello (mig 000499). Righe nuove scritte solo dall''API (modulo tenant-consolidation): non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000499: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_platform_vocabulary_equivalences', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dell''agente di consolidamento del tenant (mig 000464, AC-3). Righe nuove scritte solo dall''API: non hanno sorgente nel legacy (ADR-0038), quindi non sono un bersaglio di riconciliazione. Registrata qui e non in 000464: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_mandate_acts', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — atti di mandato di ADR-0050 D4 (mig 000475): proposta, decisione di un secondo titolare, effetto. Righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000475: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_mandate_act_audit', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro di audit degli atti di mandato (ADR-0050 D4, mig 000475), popolato da trigger. Nessuna sorgente nel legacy. Registrata qui e non in 000475.]'),
  ('sys_agent_capabilities', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — catalogo delle capacita'' degli agenti (ADR-0053 A1, mig 000480): modello di piattaforma, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000480: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_agent_capability_operations', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — operazioni di una capacita'' degli agenti con la classe A/B/C (ADR-0056 D2, mig 000480): modello di piattaforma, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000480.]'),
  ('sys_agent_capability_activations', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — attivazioni di una capacita'' degli agenti per tenant (ADR-0053 A1, mig 000480): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000480.]'),
  ('sys_agent_conversations', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — conversazioni di una persona con l''assistente (ADR-0056 D4, mig 000483): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000483: il controllo di 0 UNCLASSIFIED gira in questo file.]'),
  ('sys_agent_activities', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — attivita'' dell''assistente in una conversazione (ADR-0056 D4, mig 000483): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000483.]'),
  ('sys_agent_activity_events', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — eventi di un''attivita'' dell''assistente (ADR-0056 D4, mig 000483): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000483.]'),
  ('sys_agent_proposals', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — proposte dell''assistente in attesa della persona (ADR-0056 D4, mig 000483): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000483.]'),
  ('sys_agent_requests', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — richieste dell''agente con previsione di spesa e tetto (tappa T2, mig 000501): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000501.]'),
  ('sys_agent_call_log', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro di costo e durata delle chiamate dell''agente (tappa T2, mig 000501): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000501.]'),
  ('sys_project_phases', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — fasi, attivita'' e tappe del piano di un progetto (V6, mig 000503): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000503.]'),
  ('sys_project_dependencies', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — dipendenze fra le fasi di un progetto (V6, mig 000503): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000503.]'),
  ('sys_process_facet_values', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — vocabolario chiuso delle faccette dei processi (ADR-0061 D4, mig 000507): catalogo di piattaforma, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000507.]'),
  ('sys_tenant_process_facets', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — faccette di un processo del tenant (ADR-0061 D4, mig 000507): righe scritte solo dall''API o proposte dall''agente, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000507.]'),
  ('sys_tenant_process_step_mappings', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — corrispondenza delle attivita'' del tenant con APQC (ADR-0061 D7, mig 000509): righe scritte solo dall''API o proposte dall''agente, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000509.]'),
  ('sys_scenarios', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — scenari what-if di una persona del tenant (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_versions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — versioni di uno scenario con l''impronta della fotografia (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_options', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — opzioni di una versione di scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_levers', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — leve di un''opzione di scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_assumptions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — ipotesi di una versione di scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_results', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — risultati calcolati di un''opzione di scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_sources', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — fonti cliccabili di ipotesi e risultati di scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_equity_checks', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — controlli di equita'' dichiarati di un''opzione di scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_shadow_units', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — struttura ombra: unita'' copiate per uno scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_shadow_positions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — struttura ombra: posizioni copiate per uno scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_scenario_shadow_assignments', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — struttura ombra: titolari copiati per uno scenario (ADR-0063 D5, mig 000515): righe scritte solo dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000515.]'),
  ('sys_agent_signals', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — segnalazioni degli agenti a una persona del tenant (ADR-0063 E6, mig 000522): righe scritte solo dal segnalatore, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000522.]'),
  ('sys_ghost_units', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — storia dell''organizzazione ghost (ADR-0063 D2, mig 000523): righe derivate dall''albero delle unita'' del tenant da sys.sys_ghost_riforma, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000523.]'),
  ('sys_cockpit_indicators', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — catalogo degli strumenti del cockpit dei ruoli ghost (ADR-0063 D2, mig 000528): righe dichiarate dalla migrazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000528.]'),
  ('sys_cockpit_thresholds', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — soglie del cockpit per tenant (ADR-0063 D3, mig 000528): proposte dall''agente e approvate dalla persona, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000528.]'),
  ('sys_cockpit_indicator_snapshots', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — fotografie degli strumenti del cockpit (ADR-0063 D2, mig 000528): righe scritte dal giro notturno, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000528.]'),
  ('sys_cockpit_alert_acks', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — riconoscimenti degli allarmi del cockpit (ADR-0063 D3, mig 000528): righe scritte dall''API, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000528.]'),
  ('sys_employment_exit_assessments', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — giudizi sulle uscite (ADR-0063 D3, mig 000529): proposti dall''agente e confermati dalla persona, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000529.]'),
  ('sys_attrition_forecasts', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — stime delle uscite (ADR-0063 D2, mig 000529): righe scritte dal modello di previsione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000529.]'),
  ('sys_headcount_plans', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — piano dell''organico (ADR-0063 D3, mig 000530): righe scritte e approvate dalla persona, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000530.]'),
  ('sys_cockpit_interventions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — interventi del cockpit (ADR-0063 D3, mig 000530): preparati dall''agente e confermati dalla persona, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000530.]'),
  ('sys_ui_structure_versions', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — versioni della struttura della barra laterale (mig 000542): scritte dall''API da PLATFORM_ADMIN, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000542.]'),
  ('sys_ui_structure_nodes', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — nodi della struttura della barra laterale (mig 000542): scritti dall''API da PLATFORM_ADMIN, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000542.]'),
  ('sys_cockpit_models', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — modelli di cockpit della piattaforma (ADR-0063 D2, mig 000548): catalogo scritto dalla catena, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000548.]'),
  ('sys_cockpit_deployments', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — stato del cockpit di un tenant (ADR-0063 D3, mig 000548): deciso dal mandato di piattaforma, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000548.]'),
  ('sys_cockpit_deployment_events', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — storia degli stati del cockpit (ADR-0063 D3, mig 000548): scritta dal database a ogni passaggio, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000548.]'),
  ('sys_cockpit_squads', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — squadre dei modelli di cockpit (ADR-0063 D2, mig 000564): catalogo della piattaforma scritto dalla catena, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000564.]'),
  ('sys_cockpit_model_indicators', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — strumenti dei modelli di cockpit (ADR-0063 D2, mig 000564): catalogo della piattaforma scritto dalla catena, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000564.]'),
  ('sys_cockpit_deployment_kpis', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — obiettivi del tenant agganciati alle squadre del suo cockpit (ADR-0063 D2-D3, mig 000564): decisi dalla persona, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000564.]'),
  ('sys_assistant_knowledge_sources', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — fonti della biblioteca dell''assistente con la chiave d''accesso (ADR-0065, mig 000546): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000546.]'),
  ('sys_assistant_knowledge_texts', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — testi distinti della biblioteca dell''assistente con vettore e indice testuale (ADR-0065, mig 000546): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000546.]'),
  ('sys_assistant_knowledge_chunks', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — pezzi della biblioteca dell''assistente (ADR-0065, mig 000546): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000546.]'),
  ('sys_assistant_knowledge_refresh_queue', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — registro dei pezzi da rifare della biblioteca dell''assistente (ADR-0065, mig 000546): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000546.]'),
  ('sys_content_document_audiences', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — pubblico dichiarato di un documento aziendale (ADR-0065, mig 000546): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000546.]'),
  ('sys_assistant_tenant_settings', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — scelte del tenant sull''assistente (interruttore della ricerca web) (ADR-0065, mig 000546): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000546.]'),
  ('sys_assistant_question_routes', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — strade delle risposte dell''assistente, senza la persona (ADR-0065 D11, mig 000552): righe scritte solo dall''applicazione, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000552.]'),
  ('sys_assistant_knowledge_proposals', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — proposte settimanali per la mappa dei concetti e la biblioteca (ADR-0065 D11, mig 000552): righe scritte solo dal giro settimanale, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000552.]'),
  ('sys_benefit_plans', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — catalogo dei piani di welfare e benefit del tenant (piano pagine mancanti 4c, mig 000554): scritto dalla catena per RTL, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000554.]'),
  ('sys_user_benefit_enrollments', 'D', 'EXCLUDE', NULL,
   '[sign-off: EXCLUDE — adesioni delle persone ai piani di welfare (piano pagine mancanti 4c, mig 000554): ricavate dai contratti dalla catena, nessuna sorgente nel legacy (ADR-0038). Registrata qui e non in 000554.]')
ON CONFLICT (reconciliation_registry_table_name) DO NOTHING;

DO $$
DECLARE n_unclassified int;
BEGIN
  SELECT count(*) INTO n_unclassified
  FROM sys.v_reconciliation_status
  WHERE resolved_status = 'UNCLASSIFIED';
  IF n_unclassified <> 0 THEN
    RAISE EXCEPTION '000062: expected 0 UNCLASSIFIED after registering embedding tables, found %', n_unclassified;
  END IF;
  RAISE NOTICE '000062: 4 embedding tables registered EXCLUDE; reconciliation registry 0 UNCLASSIFIED restored.';
END $$;
