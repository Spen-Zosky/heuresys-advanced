-- ============================================================================
-- Inversa di carica-catalogo-processi.sql: rimette com'erano le righe toccate da una corsa, leggendo il
-- giornale staging.catalogo_processi_undo. Senza -v run=<uuid> rimette l'ultima corsa non annullata.
--
--   psql -v ON_ERROR_STOP=1 -f db/scripts/processi/carica-catalogo-processi-inversa.sql
--   psql -v ON_ERROR_STOP=1 -v run=<uuid> -f db/scripts/processi/carica-catalogo-processi-inversa.sql
--
-- Ordine: traduzioni, partecipanti, unita' di processo, attivita', processi (il contrario della corsa).
-- Le righe CREA si cancellano, le MODIFICA tornano ai valori di prima, le CANCELLA si reinseriscono
-- con lo stesso id. GUARDIA: una riga creata dalla corsa che nel frattempo e' citata da regole,
-- richieste, deleghe o fasi ferma tutto. POST-CONDIZIONE: sentinelle di 000462 a zero; il giornale
-- della corsa e' marcato annullato.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?run}
\else
  \set run ''
\endif
BEGIN;

LOCK TABLE sys.sys_tenant_processes, sys.sys_tenant_process_steps, sys.sys_organization_unit_processes,
           sys.sys_process_participants, sys.sys_reference_translations, sys.sys_tenant_process_step_mappings
  IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE sys.sys_tenant_process_activity_rules, sys.sys_approval_requests, sys.sys_user_delegations,
           sys.sys_project_phases IN SHARE MODE;

CREATE TEMP TABLE corsa ON COMMIT DROP AS
SELECT coalesce(nullif(:'run', '')::uuid,
                (SELECT u.run_id FROM staging.catalogo_processi_undo u WHERE u.annullato_il IS NULL
                  ORDER BY u.eseguito_il DESC LIMIT 1)) AS run_id;

CREATE TEMP TABLE g ON COMMIT DROP AS
SELECT u.* FROM staging.catalogo_processi_undo u
 WHERE u.run_id = (SELECT run_id FROM corsa) AND u.annullato_il IS NULL;

DO $$
DECLARE n int;
BEGIN
  IF (SELECT run_id FROM corsa) IS NULL THEN RAISE EXCEPTION 'guardia: nessuna corsa da annullare'; END IF;
  SELECT count(*) INTO n FROM g;
  IF n = 0 THEN RAISE EXCEPTION 'guardia: la corsa % non ha righe da annullare', (SELECT run_id FROM corsa); END IF;
  SELECT count(*) INTO n FROM g
   WHERE g.tabella = 'sys_tenant_process_steps' AND g.azione = 'CREA'
     AND (EXISTS (SELECT 1 FROM sys.sys_tenant_process_activity_rules r WHERE r.tenant_process_activity_rule_step_id = g.riga_id)
       OR EXISTS (SELECT 1 FROM sys.sys_approval_requests a WHERE a.approval_request_tenant_process_step_id = g.riga_id)
       OR EXISTS (SELECT 1 FROM sys.sys_user_delegations d WHERE d.user_delegation_tenant_process_step_id = g.riga_id)
       OR EXISTS (SELECT 1 FROM sys.sys_project_phases f WHERE f.project_phase_process_step_id = g.riga_id));
  IF n <> 0 THEN RAISE EXCEPTION 'guardia: % attivita'' create dalla corsa sono citate oggi: niente annullato', n; END IF;
  SELECT count(*) INTO n FROM g
   WHERE g.tabella = 'sys_tenant_processes' AND g.azione = 'CREA'
     AND (EXISTS (SELECT 1 FROM sys.sys_approval_requests a WHERE a.approval_request_tenant_process_id = g.riga_id)
       OR EXISTS (SELECT 1 FROM sys.sys_projects p WHERE p.project_tenant_process_id = g.riga_id)
       OR EXISTS (SELECT 1 FROM sys.sys_tenant_process_activity_rules r WHERE r.tenant_process_activity_rule_process_id = g.riga_id)
       OR EXISTS (SELECT 1 FROM sys.sys_organization_unit_processes o WHERE o.org_unit_process_tenant_process_id = g.riga_id));
  IF n <> 0 THEN RAISE EXCEPTION 'guardia: % sottoprocessi creati dalla corsa sono citati oggi: niente annullato', n; END IF;
  RAISE NOTICE 'annullo la corsa %: % righe di giornale', (SELECT run_id FROM corsa), (SELECT count(*) FROM g);
END $$;

-- 1. Traduzioni scritte o cambiate dalla corsa.
DELETE FROM sys.sys_reference_translations t USING g
 WHERE g.tabella = 'sys_reference_translations' AND g.azione = 'CREA' AND t.reference_translation_id = g.riga_id;
UPDATE sys.sys_reference_translations t SET text = r.text, source = r.source, updated_at = r.updated_at
  FROM (SELECT (jsonb_populate_record(NULL::sys.sys_reference_translations, g.prima)).* FROM g
         WHERE g.tabella = 'sys_reference_translations' AND g.azione = 'MODIFICA') r
 WHERE t.reference_translation_id = r.reference_translation_id;

-- 2. Partecipanti creati dalla corsa.
DELETE FROM sys.sys_process_participants pp USING g
 WHERE g.tabella = 'sys_process_participants' AND g.azione = 'CREA' AND pp.process_participant_id = g.riga_id;

-- 3. Unita' di processo: create via, cambiate di ruolo indietro, cancellate di nuovo dentro con i loro
--    partecipanti; poi i partecipanti cambiati (ruolo, riga) tornano com'erano.
DELETE FROM sys.sys_organization_unit_processes o USING g
 WHERE g.tabella = 'sys_organization_unit_processes' AND g.azione = 'CREA' AND o.organization_unit_process_id = g.riga_id;
UPDATE sys.sys_organization_unit_processes o SET org_unit_process_role = r.org_unit_process_role, updated_at = r.updated_at
  FROM (SELECT (jsonb_populate_record(NULL::sys.sys_organization_unit_processes, g.prima)).* FROM g
         WHERE g.tabella = 'sys_organization_unit_processes' AND g.azione = 'MODIFICA') r
 WHERE o.organization_unit_process_id = r.organization_unit_process_id;
INSERT INTO sys.sys_organization_unit_processes
SELECT (jsonb_populate_record(NULL::sys.sys_organization_unit_processes, g.prima)).* FROM g
 WHERE g.tabella = 'sys_organization_unit_processes' AND g.azione = 'CANCELLA';
INSERT INTO sys.sys_process_participants
SELECT (jsonb_populate_record(NULL::sys.sys_process_participants, g.prima)).* FROM g
 WHERE g.tabella = 'sys_process_participants' AND g.azione = 'CANCELLA';
UPDATE sys.sys_process_participants pp
   SET process_participant_role = r.process_participant_role,
       process_participant_org_unit_process_id = r.process_participant_org_unit_process_id,
       updated_at = r.updated_at
  FROM (SELECT DISTINCT ON (g.riga_id) (jsonb_populate_record(NULL::sys.sys_process_participants, g.prima)).* FROM g
         WHERE g.tabella = 'sys_process_participants' AND g.azione = 'MODIFICA'
         ORDER BY g.riga_id, g.undo_id) r  -- la prima riga di giornale e' lo stato di prima della corsa
 WHERE pp.process_participant_id = r.process_participant_id;

-- 4. Attivita': create via; cambiate indietro (i codici si parcheggiano prima, sono unici per processo);
--    cancellate di nuovo dentro, con le loro corrispondenze APQC e le loro traduzioni.
DELETE FROM sys.sys_tenant_process_steps st USING g
 WHERE g.tabella = 'sys_tenant_process_steps' AND g.azione = 'CREA' AND st.tenant_process_step_id = g.riga_id;
UPDATE sys.sys_tenant_process_steps st SET tenant_process_step_code = 'tmp-' || st.tenant_process_step_id::text
  FROM g WHERE g.tabella = 'sys_tenant_process_steps' AND g.azione = 'MODIFICA' AND st.tenant_process_step_id = g.riga_id;
UPDATE sys.sys_tenant_process_steps st
   SET tenant_process_step_process_id = r.tenant_process_step_process_id,
       tenant_process_step_code = r.tenant_process_step_code,
       tenant_process_step_name = r.tenant_process_step_name,
       tenant_process_step_ordinal = r.tenant_process_step_ordinal,
       tenant_process_step_input = r.tenant_process_step_input,
       tenant_process_step_output = r.tenant_process_step_output,
       tenant_process_step_org_unit_id = r.tenant_process_step_org_unit_id,
       tenant_process_step_executor_kind = r.tenant_process_step_executor_kind,
       tenant_process_step_executor_position_id = r.tenant_process_step_executor_position_id,
       tenant_process_step_executor_job_role_id = r.tenant_process_step_executor_job_role_id,
       tenant_process_step_executor_text = r.tenant_process_step_executor_text,
       tenant_process_step_work_nature = r.tenant_process_step_work_nature,
       tenant_process_step_delivery_model = r.tenant_process_step_delivery_model,
       tenant_process_step_typical_hours_per_cycle = r.tenant_process_step_typical_hours_per_cycle,
       tenant_process_step_metadata = r.tenant_process_step_metadata,
       updated_at = r.updated_at
  FROM (SELECT (jsonb_populate_record(NULL::sys.sys_tenant_process_steps, g.prima)).* FROM g
         WHERE g.tabella = 'sys_tenant_process_steps' AND g.azione = 'MODIFICA') r
 WHERE st.tenant_process_step_id = r.tenant_process_step_id;
INSERT INTO sys.sys_tenant_process_steps
SELECT (jsonb_populate_record(NULL::sys.sys_tenant_process_steps, g.prima)).* FROM g
 WHERE g.tabella = 'sys_tenant_process_steps' AND g.azione = 'CANCELLA';
INSERT INTO sys.sys_tenant_process_step_mappings
SELECT (jsonb_populate_record(NULL::sys.sys_tenant_process_step_mappings, g.prima)).* FROM g
 WHERE g.tabella = 'sys_tenant_process_step_mappings' AND g.azione = 'CANCELLA';
INSERT INTO sys.sys_reference_translations
SELECT (jsonb_populate_record(NULL::sys.sys_reference_translations, g.prima)).* FROM g
 WHERE g.tabella = 'sys_reference_translations' AND g.azione = 'CANCELLA'
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE SET text = EXCLUDED.text, source = EXCLUDED.source;

-- 5. Processi: cambiati indietro, sottoprocessi creati via.
UPDATE sys.sys_tenant_processes tp
   SET tenant_process_name = r.tenant_process_name,
       tenant_process_description = r.tenant_process_description,
       tenant_process_owner_position_id = r.tenant_process_owner_position_id,
       tenant_process_metadata = r.tenant_process_metadata,
       tenant_process_is_active = r.tenant_process_is_active,
       updated_at = r.updated_at
  FROM (SELECT (jsonb_populate_record(NULL::sys.sys_tenant_processes, g.prima)).* FROM g
         WHERE g.tabella = 'sys_tenant_processes' AND g.azione = 'MODIFICA') r
 WHERE tp.tenant_process_id = r.tenant_process_id;
DELETE FROM sys.sys_tenant_processes tp USING g
 WHERE g.tabella = 'sys_tenant_processes' AND g.azione = 'CREA' AND tp.tenant_process_id = g.riga_id;

UPDATE staging.catalogo_processi_undo u SET annullato_il = clock_timestamp()
  FROM g WHERE u.undo_id = g.undo_id;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (
    SELECT riga FROM sys.v_tenant_processes_cross_tenant
    UNION ALL SELECT riga FROM sys.v_tenant_process_steps_cross_tenant
    UNION ALL SELECT riga FROM sys.v_tenant_process_activity_rules_cross_tenant
    UNION ALL SELECT riga FROM sys.v_approval_requests_process_cross_tenant
    UNION ALL SELECT riga FROM sys.v_projects_process_cross_tenant) x;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % difetti nelle sentinelle di 000462', n; END IF;
  RAISE NOTICE 'inversa: corsa % annullata (% righe di giornale)', (SELECT run_id FROM corsa), (SELECT count(*) FROM g);
END $$;

COMMIT;
