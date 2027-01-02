-- ============================================================================
-- Inversa di nomenclatura-titoli.sql.
--
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/nomenclatura-titoli-inversa.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK).
-- Rimette dal giornale i titoli e il titolo originale delle posizioni, il nome dei bacini di
-- successione, tipo, nome, legame e funzione di controllo delle unità; rimette le traduzioni inglesi
-- sovrascritte e toglie quelle create dalla corsa; poi riforma l'organizzazione ghost, che chiude le
-- righe aperte dalla corsa e riapre quelle di prima (la storia ghost conserva entrambe: è la sua natura).
-- GUARDIA: le posizioni toccate hanno ancora il titolo scritto dalla corsa.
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
  SELECT count(*) INTO n FROM staging.rtl_nomenclatura_titoli_undo WHERE run_id = v_run AND annullato_il IS NULL;
  IF n = 0 THEN RAISE EXCEPTION 'guardia: nessuna riga aperta nel giornale per il run_id %', v_run; END IF;

  IF EXISTS (SELECT 1 FROM sys.sys_positions p JOIN staging.rtl_nomenclatura_titoli_undo g
               ON g.tabella = 'sys_positions' AND g.chiave = p.position_id AND g.run_id = v_run AND g.annullato_il IS NULL
              WHERE p.position_title = g.riga_prima->>'position_title') THEN
    RAISE EXCEPTION 'guardia: una posizione ha già il titolo di prima; niente scritto';
  END IF;

  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_nomenclatura_titoli_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND tabella = 'sys_positions' LOOP
    UPDATE sys.sys_positions
       SET position_title = r.riga_prima->>'position_title',
           position_title_original = r.riga_prima->>'position_title_original',
           updated_at = now()
     WHERE position_id = r.chiave;
  END LOOP;

  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_nomenclatura_titoli_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND tabella = 'sys_succession_pools' LOOP
    UPDATE sys.sys_succession_pools SET succession_pool_name = r.riga_prima->>'succession_pool_name', updated_at = now()
     WHERE succession_pool_id = r.chiave;
  END LOOP;

  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_nomenclatura_titoli_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND tabella = 'sys_organization_units' LOOP
    UPDATE sys.sys_organization_units
       SET organization_unit_type = r.riga_prima->>'organization_unit_type',
           organization_unit_type_id = (r.riga_prima->>'organization_unit_type_id')::uuid,
           organization_unit_name = r.riga_prima->>'organization_unit_name',
           organization_unit_relation = r.riga_prima->>'organization_unit_relation',
           organization_unit_control_function = r.riga_prima->>'organization_unit_control_function',
           updated_at = now()
     WHERE organization_unit_id = r.chiave;
  END LOOP;

  FOR r IN SELECT azione, riga_prima FROM staging.rtl_nomenclatura_titoli_undo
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

  DELETE FROM sys.sys_organization_unit_history
   WHERE organization_unit_history_id IN (SELECT chiave FROM staging.rtl_nomenclatura_titoli_undo
                                           WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                             AND tabella = 'sys_organization_unit_history');

  PERFORM sys.sys_ghost_riforma('86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid);

  UPDATE staging.rtl_nomenclatura_titoli_undo SET annullato_il = clock_timestamp()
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
