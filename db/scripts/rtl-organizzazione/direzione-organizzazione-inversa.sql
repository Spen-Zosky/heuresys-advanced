-- ============================================================================
-- Inversa di direzione-organizzazione.sql.
--
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/direzione-organizzazione-inversa.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK).
-- Rimette UFF-ORG e le due posizioni com'erano (dal giornale), spegne l'unità DIR-ORG e i
-- processi ORG01/ORG02 (non si cancellano: si spengono, e il codice resta occupato), toglie le
-- traduzioni inglesi scritte dalla corsa e rimette quelle che ha sovrascritto. La riga aggiunta a
-- staging.rtl_allinea_org_undo resta: descrive il riporto di prima ed è vera anche dopo l'inversa.
-- GUARDIA: le righe toccate non sono cambiate dopo la corsa (updated_at come lo ha lasciato la corsa
-- non si può sapere; si controlla che i campi scritti abbiano ancora il valore scritto).
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?run_id}
\else
  \echo 'manca -v run_id=<uuid>'
  SELECT 1/0 AS manca_la_variabile;
  \quit
\endif
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;
SELECT set_config('rtl.run_id', :'run_id', true);

DO $$
DECLARE v_run uuid := current_setting('rtl.run_id')::uuid; n int; r record;
BEGIN
  SELECT count(*) INTO n FROM staging.rtl_direzione_organizzazione_undo WHERE run_id = v_run AND annullato_il IS NULL;
  IF n = 0 THEN RAISE EXCEPTION 'guardia: nessuna riga aperta nel giornale per il run_id %', v_run; END IF;

  -- guardia: i campi scritti sono ancora quelli
  IF EXISTS (SELECT 1 FROM sys.sys_positions p JOIN staging.rtl_direzione_organizzazione_undo g
               ON g.tabella = 'sys_positions' AND g.chiave = p.position_id AND g.run_id = v_run AND g.annullato_il IS NULL
              WHERE p.position_title NOT IN ('Responsabile della Direzione Organizzazione e Processi', 'Responsabile dell''Ufficio Sviluppo e Formazione')) THEN
    RAISE EXCEPTION 'guardia: una delle due posizioni è stata cambiata dopo la corsa; niente scritto';
  END IF;

  -- unità e processi nuovi: si spengono, e per primi, perché Barbieri torni a guidare l'ufficio
  -- (un responsabile guida una sola unità: ux_organization_unit_manager_unico)
  UPDATE sys.sys_tenant_processes SET tenant_process_is_active = false
   WHERE tenant_process_id IN (SELECT chiave FROM staging.rtl_direzione_organizzazione_undo
                                WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_tenant_processes');
  UPDATE sys.sys_organization_units SET organization_unit_is_active = false, organization_unit_manager_user_id = NULL,
         organization_unit_effective_to = CURRENT_DATE
   WHERE organization_unit_id IN (SELECT chiave FROM staging.rtl_direzione_organizzazione_undo
                                   WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_organization_units');

  -- posizioni e ufficio: i campi toccati tornano dal giornale
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_organizzazione_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_positions' LOOP
    UPDATE sys.sys_positions
       SET position_title = r.riga_prima->>'position_title',
           position_organization_unit_id = (r.riga_prima->>'position_organization_unit_id')::uuid,
           position_reports_to_position_id = (r.riga_prima->>'position_reports_to_position_id')::uuid
     WHERE position_id = r.chiave;
  END LOOP;
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_organizzazione_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_organization_units' LOOP
    UPDATE sys.sys_organization_units
       SET organization_unit_name = r.riga_prima->>'organization_unit_name',
           organization_unit_manager_user_id = (r.riga_prima->>'organization_unit_manager_user_id')::uuid
     WHERE organization_unit_id = r.chiave;
  END LOOP;

  -- il ruolo di comando concesso dalla corsa si revoca (non si cancella: la concessione resta nella storia)
  UPDATE sys.sys_user_auth_roles SET user_auth_role_revoked_at = clock_timestamp()
   WHERE user_auth_role_revoked_at IS NULL
     AND user_auth_role_id IN (SELECT chiave FROM staging.rtl_direzione_organizzazione_undo
                                WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                  AND tabella = 'sys_user_auth_roles');

  -- la storia scritta dalla corsa si toglie (l'ha creata la corsa, e dopo l'inversa non è più vera)
  DELETE FROM sys.sys_organization_unit_history
   WHERE organization_unit_history_id IN (SELECT chiave FROM staging.rtl_direzione_organizzazione_undo
                                           WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                             AND tabella = 'sys_organization_unit_history');

  -- traduzioni: quelle sovrascritte tornano, quelle nuove della corsa si tolgono (le ha create la corsa)
  FOR r IN SELECT azione, riga_prima FROM staging.rtl_direzione_organizzazione_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND tabella = 'sys_reference_translations' LOOP
    IF r.azione = 'UPDATE' THEN
      UPDATE sys.sys_reference_translations SET text = r.riga_prima->>'text', source = r.riga_prima->>'source', updated_at = now()
       WHERE reference_translation_id = (r.riga_prima->>'reference_translation_id')::uuid;
    ELSE
      DELETE FROM sys.sys_reference_translations
       WHERE entity_table = r.riga_prima->>'entity_table' AND entity_id = (r.riga_prima->>'entity_id')::uuid
         AND field = r.riga_prima->>'field' AND locale = 'en';
    END IF;
  END LOOP;

  UPDATE staging.rtl_direzione_organizzazione_undo SET annullato_il = clock_timestamp()
   WHERE run_id = v_run AND annullato_il IS NULL;
  RAISE NOTICE 'inversa: % righe del giornale annullate', n;
END $$;

SELECT d.regola, d.violazioni FROM sys.fn_organization_integrity_violations() d ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'INVERSA APPLICATA.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO dell''inversa: niente scritto (ROLLBACK).'
\endif
