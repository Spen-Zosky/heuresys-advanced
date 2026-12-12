-- ============================================================================
-- storia36 — batteria dei DOSSIER (asse orizzontale della verifica)
-- Registro e metodo: docs/kb/storia36/DOSSIER_REGISTRY.md (questo file è la
-- forma ESEGUIBILE del registro: in caso di divergenza fa fede questo).
--
-- Uso:
--   psql -v ON_ERROR_STOP=1 -f db/scripts/verify-storia36-dossier.sql
--   psql -v ON_ERROR_STOP=1 -v selftest=1 -f ...   (con self-test di falsificabilità)
--
-- Ogni check è un'ASSERZIONE DI PROPRIETÀ ricalcolata dal catalogo di sistema,
-- mai una fotografia. Le sezioni per-dossier vengono riempite dal cluster che
-- tocca il dossier (vedi piano, Task C1..C11).
-- ============================================================================

\set ON_ERROR_STOP on
\if :{?selftest}
\else
\set selftest 0
\endif

-- ----------------------------------------------------------------------------
-- COMPLETEZZA: ogni tabella sys.* appartiene ad ALMENO una famiglia
-- (dossier di business ∪ CATALOGO derivato ∪ allowlist PIATTAFORMA).
-- Una tabella nuova non classificata → ECCEZIONE (registro ROSSO).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION staging.storia36_assert_dossier_completeness()
RETURNS void
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_unmapped text;
BEGIN
  WITH RECURSIVE fk AS (
    SELECT cr.relname AS child, cf.relname AS parent, na.attname AS col
    FROM pg_constraint co
    JOIN pg_class cr ON cr.oid = co.conrelid
    JOIN pg_namespace nr ON nr.oid = cr.relnamespace
    JOIN pg_class cf ON cf.oid = co.confrelid
    JOIN pg_namespace nf ON nf.oid = cf.relnamespace
    CROSS JOIN LATERAL unnest(co.conkey) AS k(attnum)
    JOIN pg_attribute na ON na.attrelid = cr.oid AND na.attnum = k.attnum
    WHERE co.contype = 'f' AND nr.nspname = 'sys' AND nf.nspname = 'sys'
  ),
  -- edge di business: escluse le colonne audit-actor (lezione I14: l'attore che
  -- SCRIVE una riga non è il soggetto della riga). Tre forme di write-audit:
  -- *_by, *_actor*, e la variante lunga (created|updated|deleted)_by_user_id.
  -- Le colonne-RUOLO (approver, reviewer, validator, performer...) restano
  -- business: fanno parte del record, non del suo audit trail.
  biz AS (
    SELECT DISTINCT child, parent FROM fk
    WHERE col !~ '_by$' AND col !~ '_actor'
      AND col !~ '(created|updated|deleted)_by_user_id$'
  ),
  hubs(hub, dossier) AS (VALUES
    ('sys_tenancies',                 'TENANT'),
    ('sys_users',                     'PERSONA'),
    ('sys_positions',                 'POSIZIONE'),
    ('sys_organization_units',        'UNITA_ORG'),
    ('sys_teams',                     'TEAM'),
    ('sys_blueprint_process_registry','PROCESSO'),
    ('sys_kpi_definitions',           'CASCATA_KPI')
  ),
  reach AS (
    SELECT h.hub COLLATE "C" AS tbl, h.dossier FROM hubs h
    UNION
    SELECT b.child, r.dossier FROM biz b JOIN reach r ON b.parent = r.tbl
  ),
  member AS (SELECT DISTINCT tbl FROM reach),
  -- CATALOGO: reference data referenziata (anche transitivamente) dai membri
  refd AS (
    SELECT b.parent AS tbl FROM biz b WHERE b.child IN (SELECT tbl FROM member)
    UNION
    SELECT b.parent FROM biz b JOIN refd r ON b.child = r.tbl
  ),
  -- PIATTAFORMA: allowlist esplicita e giustificata (il residuo senza FK né
  -- verso né dai dossier). Una riga = una giustificazione. Aggiungere qui
  -- SOLO dopo aver capito perché la derivazione non la cattura.
  allowlist(tbl) AS (VALUES
    ('sys_activity_classification_mappings'),  -- crosswalk fra schemi di classificazione attività (satellite catalogo; popolamento C11)
    ('sys_auth_permissions'),                  -- catalogo permessi RBAC platform-global (I7, enforcement plane)
    ('sys_auth_role_permissions'),             -- mapping ruolo×permesso platform-global (cache RBAC all'avvio API)
    ('sys_blueprint_family_activity_classes'), -- crosswalk famiglia-modelli↔classificazione ATECO (#131 T5): due FK USCENTI verso cataloghi, nessuna entrante da dati di business — la derivazione non puo' catturarla, come per gli altri crosswalk qui elencati
    ('sys_esco_occupation_embeddings'),        -- cache embedding (pgvector) del piano occupazioni ESCO
    ('sys_esco_occupation_mappings'),          -- crosswalk ESCO↔job_roles (satellite catalogo; C11)
    ('sys_gdpr_data_map'),                     -- registro governance dati (metadato di piattaforma, non dato tenant)
    ('sys_job_role_embeddings'),               -- cache embedding dei job roles
    ('sys_kpi_weighting_rules'),               -- regole di pesatura KPI platform-global (config, nessuna FK)
    ('sys_leads'),                             -- lead GTM dal canale pubblico (pre-tenant; C11)
    ('sys_occupation_classification_mappings'),-- crosswalk fra schemi occupazione ISCO↔CP2021 (C11)
    ('sys_occupation_classifications'),        -- catalogo classificazioni occupazioni (aggancio ai dati business senza FK diretta)
    ('sys_reconciliation_registry'),           -- registro riconciliazioni (infra)
    ('sys_reference_translations'),            -- i18n dei dati di riferimento (infra piattaforma)
    ('sys_schema_migrations'),                 -- registro migrazioni (infra)
    ('sys_skill_proficiency_levels'),          -- catalogo livelli proficiency: agganciato via varchar+CHECK (RD-08), non FK
    ('sys_translatable_field'),                -- registro campi traducibili (i18n infra)
    ('sys_ui_interfaces'),                     -- registro interfacce UI (piattaforma)
    ('sys_ui_interface_data_classes'),         -- classi di dato per voce di menu (mig 000315, #99 F7):
                                               -- e' la gemella di sys_ui_interfaces, non un dato di persona.
                                               -- Da qui discende la visibilita' della sidebar (ADR-0036 M1),
                                               -- quindi appartiene alla piattaforma, non a un dossier
    ('sys_dashboards'),                        -- definizione dei cruscotti (mig 000316, #142). La sua UNICA
                                               -- chiave esterna punta a `sys_ui_interfaces`, che e' gia' qui
                                               -- come piattaforma: e' la DESCRIZIONE di una schermata, non il
                                               -- dato che vi compare dentro. Nessuna FK verso tenancies o
                                               -- users, e nessuna FK entrante da dati di business — percio'
                                               -- la derivazione non puo' catturarla, come per i crosswalk.
    ('sys_dashboard_blocks'),                  -- i riquadri di un cruscotto: discendono da `sys_dashboards`,
                                               -- quindi ne condividono la natura (mig 000316, #142)
    ('sys_dashboard_block_data_classes'),      -- classi di dato per riquadro (mig 000326, #142): sta a
                                               -- `sys_dashboard_blocks` come `sys_ui_interface_data_classes`
                                               -- sta a `sys_ui_interfaces` — e' cio' che decide chi vede quel
                                               -- riquadro (ADR-0036 M1), non cio' che il riquadro mostra
    ('sys_blueprint_content_units'),           -- le quattro `blueprint_content_*` sono il CONTENUTO di una
    ('sys_blueprint_content_positions'),       -- versione di variante: unita', posizioni, competenze e KPI
    ('sys_blueprint_content_skills'),          -- del modello. Tutte e quattro hanno un'unica FK, verso
    ('sys_blueprint_content_kpis'),            -- `sys_blueprint_variant_versions` (piano blueprint), e ZERO
                                               -- FK entranti: la derivazione CATALOGO cattura cio' che i
                                               -- dossier referenziano, e nessuno referenzia queste. Sono il
                                               -- modello PRIMA che diventi l'azienda di qualcuno — quando lo
                                               -- diventa, le righe che nascono sono in `sys.*` tenant-scoped
                                               -- e ricadono nel dossier TENANT per la loro strada.
    ('sys_research_sources'),                  -- registro delle fonti ammesse alla ricerca (mig 000333, #132
                                               -- F4): dice da quali domini si puo' leggere, cioe' e' governo
                                               -- della piattaforma. Le sue uniche FK vanno a `sys_users` come
                                               -- ATTORE (created_by / updated_by / approved_by): sono di
                                               -- audit, non di appartenenza, ed e' per questo che la
                                               -- derivazione — che ignora le colonne di attore — non la vede.
                                               -- Una fonte non e' il dato di una persona: e' un permesso di
                                               -- lettura verso l'esterno, con chi l'ha firmato accanto.
    ('sys_tenant_boundary_author_columns'),    -- elenco delle colonne di attore che la sentinella del confine
                                               -- fra clienti ignora (mig 000386): configurazione di un
                                               -- controllo, nessuna FK, nessuna riga di un cliente.
    ('sys_industry_forbidden_terms'),          -- termini che un settore non ospita (mig 000388, I21): una
                                               -- dichiarazione per settore, non per tenant; nessuna FK.
    ('sys_permessi_plenipotenziari_ammessi'),  -- allowlist dei permessi riservati ai plenipotenziari (mig
                                               -- 000418, S-1): governo RBAC di piattaforma, chiave testuale.
    ('sys_ritiri_ammessi'),                    -- eccezioni ammesse alla guardia G-D2 (mig 000420, R-1):
                                               -- governo RBAC di piattaforma, chiave testuale.
    ('sys_classificazione_direzione_dato'),    -- direzione del dato di ogni tabella sys.* (mig 000429, I23,
                                               -- ADR-0041): metadato sulle tabelle, come sys_gdpr_data_map.
    ('sys_conflitti_ibridi'),                  -- registro dei conflitti nativo/importato sulle tabelle ibride
                                               -- (mig 000446, X-4): governo delle importazioni, indirizza le
                                               -- righe per (tabella, id) senza FK, come il registro delle
                                               -- riconciliazioni. Nota: porta valori di righe di un cliente
                                               -- senza una FK al tenant; se un giorno si popola, il suo posto
                                               -- e' il dossier TENANT con quella FK, non questa lista.
    ('sys_platform_vocabulary_equivalences'),  -- vocabolario comune a tutti i tenant (mig 000464, AC-3, R-7):
                                               -- equivalenze fra termini approvate dalla piattaforma, nessuna
                                               -- colonna di tenant. La sua unica FK va a `sys_users` come
                                               -- ATTORE (approved_by), che la derivazione ignora, come per
                                               -- sys_research_sources: chi firma non e' il soggetto della riga.
    ('sys_mandate_act_audit'),                 -- giornale degli atti di mandato (mig 000475, ADR-0050 D4),
                                               -- scritto da un trigger e SENZA chiavi esterne per scelta: deve
                                               -- sopravvivere alla cancellazione delle persone. Porta tenant e
                                               -- persona come uuid nudi, come sys_conflitti_ibridi porta righe
                                               -- di un cliente: e' audit, non il dato; il dato vivo e'
                                               -- `sys_mandate_acts`, che i dossier gia' raggiungono.
    ('sys_agent_capability_operations')        -- elenco chiuso delle operazioni di una capacita' degli agenti
                                               -- con la classe A/B/C (mig 000480, ADR-0053 A1, ADR-0056 D2).
                                               -- La sua unica FK sale a `sys_agent_capabilities`, che e'
                                               -- CATALOGO (la referenziano le attivazioni per tenant); la
                                               -- derivazione CATALOGO sale verso i genitori e non scende ai
                                               -- figli di un catalogo, e nessuno referenzia le operazioni.
                                               -- E' il catalogo stesso, non il dato di un tenant.
    ,
    ('sys_ui_structure_versions'),             -- versioni della struttura della barra laterale (mig 000542):
                                               -- uguale per tutti i tenant, nessuna FK verso tenant o persone
                                               -- (chi l'ha scritta e' un uuid nudo, come in sys_mandate_act_audit).
    ('sys_ui_structure_nodes'),                -- i nodi di una versione: la loro unica FK sale alla versione.
    ('sys_cockpit_model_indicators'),          -- strumenti di un modello di cockpit (mig 000564, ADR-0063 D2):
                                               -- le sue FK salgono a modelli, strumenti e squadre, tutti
                                               -- CATALOGO della piattaforma, e nessuno la referenzia; la
                                               -- derivazione CATALOGO sale ai genitori e non scende ai figli
                                               -- di un catalogo, come per sys_agent_capability_operations.
                                               -- Il dato del tenant e' sys_cockpit_deployment_kpis, che il
                                               -- dossier TENANT raggiunge da solo.
    ('sys_assistant_knowledge_proposals')      -- proposte settimanali per la mappa dei concetti dell'assistente
                                               -- (mig 000552, ADR-0065 R3b): aggregate su tutti i tenant
                                               -- (solo conteggi e domande rese generiche), nessuna colonna di
                                               -- tenant o di persona e nessuna FK: e' governo della conoscenza
                                               -- della piattaforma. La gemella sys_assistant_question_routes
                                               -- ha il tenant e ricade nel dossier TENANT per derivazione.
  ),
  alltab AS (
    SELECT c.relname AS tbl
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'sys' AND c.relkind = 'r'
  ),
  -- MODELLO: il contenuto di una versione di variante (ADR-0039; mig 000327, 000397,
  -- 000454, 000458). I pacchetti del datastore lo fanno crescere a famiglie intere
  -- (45 tabelle al 2026-10-22), e una riga di allowlist per tabella diventava rossa a
  -- ogni pacchetto senza che niente fosse fuori posto. Non e' un prefisso che zittisce:
  -- una `sys_blueprint_content_*` ci sta SOLO se tutte le sue FK (anche di attore)
  -- restano dentro il piano del modello — `sys_blueprint_variant_versions` o un'altra
  -- `sys_blueprint_content_*` — e nessuna tabella fuori dal piano la referenzia. Una
  -- FK verso un tenant, una persona o un catalogo la fa uscire, e torna rossa qui.
  modello_cand AS (
    SELECT tbl FROM alltab WHERE tbl LIKE 'sys\_blueprint\_content\_%'
  ),
  modello AS (
    SELECT m.tbl FROM modello_cand m
    WHERE NOT EXISTS (
            SELECT 1 FROM fk
            WHERE fk.child = m.tbl
              AND fk.parent <> 'sys_blueprint_variant_versions'
              AND fk.parent NOT IN (SELECT tbl FROM modello_cand))
      AND NOT EXISTS (
            SELECT 1 FROM fk
            WHERE fk.parent = m.tbl
              AND fk.child NOT IN (SELECT tbl FROM modello_cand))
  )
  SELECT string_agg(a.tbl, ', ' ORDER BY a.tbl) INTO v_unmapped
  FROM alltab a
  WHERE a.tbl NOT IN (SELECT tbl FROM member)
    AND a.tbl NOT IN (SELECT tbl FROM refd)
    AND a.tbl NOT IN (SELECT tbl FROM modello)
    AND a.tbl NOT IN (SELECT al.tbl COLLATE "C" FROM allowlist al);

  IF v_unmapped IS NOT NULL THEN
    RAISE EXCEPTION USING
      MESSAGE = format('DOSSIER completezza VIOLATA — tabelle sys.* non mappate in alcuna famiglia: %s', v_unmapped),
      HINT = 'Capire a quale dossier/famiglia appartengono (derivazione in docs/kb/storia36/DOSSIER_REGISTRY.md), MAI zittire.';
  END IF;
END;
$fn$;

SELECT staging.storia36_assert_dossier_completeness();
\echo '[OK] dossier: completezza 206-tabelle (membri ∪ CATALOGO ∪ allowlist)'

-- ============================================================================
-- Batterie per-dossier (riempite dal cluster che tocca il dossier)
-- ============================================================================

-- === PERSONA ====================================================
-- (C1+: la batteria per-persona 162/162 vive in verify-storia36-person.sql;
--  qui entrano le asserzioni aggregate del dossier persona)

-- === PROCESSO ===================================================
-- (C7: OU responsabili esistenti e correnti · ruoli assegnati a utenti ATTIVI ·
--  owner in una OU responsabile · KPI template → requisiti posizioni)

-- === UNITA_ORG ==================================================
-- (C6: manager definito · posizioni afferenti con titolare o vacancy dichiarata ·
--  history continua senza periodi scoperti)

-- === POSIZIONE ==================================================
-- (C5: requisiti skill/KPI/learning · comp profile · incumbent · riporto ·
--  rilevanza successoria · PIP coerente con le sorgenti)

-- === TEAM =======================================================
-- (C1+: lead singolo in sync con membership · membri = utenti attivi ·
--  derivazione da OU)

-- === CASCATA_KPI ================================================
-- (C7: definizione → template processo/OU → requisito posizione → target utente
--  → misurazioni, coerenti a ogni gradino)

-- === TENANT =====================================================
-- (trasversale: ogni riga di ogni dossier dentro il perimetro I5; unica
--  esclusione motivata: sys_blueprint_process_registry, registro globale)

-- I5 su sys_attendance (C1): il tenant della riga = il tenant del soggetto.
-- (La vista v_tenant_boundary_violations copre solo le position assignments —
--  scoperta della review adversarial 2026-07-27: 18 righe cross-tenant mai
--  viste da nessuna batteria. C12 generalizza a ogni tabella (tenant, subject).)
CREATE OR REPLACE FUNCTION staging.storia36_assert_attendance_tenant()
RETURNS void
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_cnt bigint;
BEGIN
  SELECT count(*) INTO v_cnt
  FROM sys.sys_attendance a
  JOIN sys.sys_users u ON u.user_id = a.attendance_subject_user_id
  WHERE a.attendance_tenant_id IS DISTINCT FROM u.user_tenant_id;
  IF v_cnt > 0 THEN
    RAISE EXCEPTION 'TENANT/attendance: % righe con tenant diverso dal tenant del soggetto (I5)', v_cnt;
  END IF;
END;
$fn$;

SELECT staging.storia36_assert_attendance_tenant();
\echo '[OK] dossier TENANT: attendance dentro il perimetro I5 (tenant riga = tenant soggetto)'

-- ============================================================================
-- SELFTEST (eseguito con -v selftest=1): la falsificabilità del check.
-- Inietta una tabella orfana in transazione → il check DEVE scattare → cleanup.
-- Un check mai visto fallire non prova nulla.
-- ============================================================================
\if :selftest
DO $$
DECLARE
  v_scattato boolean := false;
BEGIN
  EXECUTE 'CREATE TABLE sys.zzz_storia36_selftest_orphan(x int)';
  BEGIN
    PERFORM staging.storia36_assert_dossier_completeness();
  EXCEPTION WHEN OTHERS THEN
    v_scattato := true;
  END;
  EXECUTE 'DROP TABLE sys.zzz_storia36_selftest_orphan';
  IF NOT v_scattato THEN
    RAISE EXCEPTION 'SELFTEST FALLITO: il check di completezza dossier NON è scattato sulla tabella orfana iniettata';
  END IF;
  RAISE NOTICE '[OK] SELFTEST dossier-completezza: violazione iniettata rilevata e ripulita';
END $$;

-- SELFTEST I5/attendance: una riga spostata sull'altro tenant deve far scattare
-- il check (iniezione in subtransazione, rollback dall'eccezione)
DO $$
DECLARE
  v_scattato boolean := false;
BEGIN
  BEGIN
    UPDATE sys.sys_attendance
       SET attendance_tenant_id = '8bc5bc59-f2d2-4a8a-882a-ea26ac367858'  -- Heuresys System
     WHERE ctid = (SELECT ctid FROM sys.sys_attendance LIMIT 1);
    PERFORM staging.storia36_assert_attendance_tenant();
    RAISE EXCEPTION 'ST_NOT_FIRED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'TENANT/attendance:%' THEN v_scattato := true;
    ELSIF SQLERRM <> 'ST_NOT_FIRED' THEN RAISE;
    END IF;
  END;
  IF NOT v_scattato THEN
    RAISE EXCEPTION 'SELFTEST FALLITO: il check I5/attendance NON è scattato sulla riga cross-tenant iniettata';
  END IF;
  RAISE NOTICE '[OK] SELFTEST I5/attendance: violazione iniettata rilevata, rollback';
END $$;
\endif
