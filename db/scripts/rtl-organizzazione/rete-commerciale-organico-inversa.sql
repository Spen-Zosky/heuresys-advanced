-- Inversa di rete-commerciale-organico.sql.
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/rete-commerciale-organico-inversa.sql
-- Senza -v applica=1 è una prova a secco (ROLLBACK). Rimette nota e organico previsto di prima dal giornale.
-- GUARDIA: nota e organico di ogni unità sono ancora, parola per parola, quelli scritti dalla corsa (riga_dopo del giornale).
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
  SELECT count(*) INTO n FROM staging.rtl_rete_commerciale_organico_undo WHERE run_id = v_run AND annullato_il IS NULL;
  IF n <> 6 THEN RAISE EXCEPTION 'guardia: attese 6 righe aperte nel giornale per %, trovate %', v_run, n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_rete_commerciale_organico_undo g
    JOIN sys.sys_organization_units u ON u.organization_unit_id = g.chiave
   WHERE g.run_id = v_run AND g.annullato_il IS NULL AND g.riga_dopo IS NOT NULL
     AND u.organization_unit_headcount_note = g.riga_dopo->>'nota'
     AND u.organization_unit_planned_headcount IS NOT DISTINCT FROM (g.riga_dopo->>'organico')::int;
  IF n <> 6 THEN RAISE EXCEPTION 'guardia: nota o organico di % unità non sono più quelli scritti dalla corsa; niente scritto', 6 - n; END IF;
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_organico_undo WHERE run_id = v_run AND annullato_il IS NULL LOOP
    UPDATE sys.sys_organization_units
       SET organization_unit_headcount_note = r.riga_prima->>'organization_unit_headcount_note',
           organization_unit_planned_headcount = (r.riga_prima->>'organization_unit_planned_headcount')::int,
           updated_at = now()
     WHERE organization_unit_id = r.chiave;
  END LOOP;
  UPDATE staging.rtl_rete_commerciale_organico_undo SET annullato_il = clock_timestamp() WHERE run_id = v_run AND annullato_il IS NULL;
END $$;
\if :applica
  COMMIT;
  \echo 'INVERSA APPLICATA.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO dell''inversa: niente scritto (ROLLBACK).'
\endif
