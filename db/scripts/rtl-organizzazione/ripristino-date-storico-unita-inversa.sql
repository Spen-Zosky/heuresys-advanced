-- Inversa di ripristino-date-storico-unita.sql: rimette le date di prima, dal giornale.
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/ripristino-date-storico-unita-inversa.sql
-- Il run_id lo stampa lo script di ripristino («NOTICE: run_id: ...») ed e' nel giornale
-- staging.rtl_ripristino_date_storico_undo. GUARDIE: la corsa esiste, ha esattamente 9 righe ancora aperte,
-- e ognuna ha oggi la data scritta dal ripristino (altrimenti niente e' scritto).
\set ON_ERROR_STOP on
\if :{?run_id}
\else
  \echo 'manca -v run_id=<uuid>'
  \quit
\endif
\if :{?applica}
\else
  \set applica 0
\endif
BEGIN;
\echo 'run_id:' :run_id
SELECT set_config('app.run_id', :'run_id', true);
DO $$
DECLARE n int; ok int;
BEGIN
  SELECT count(*) INTO n FROM staging.rtl_ripristino_date_storico_undo
   WHERE run_id = current_setting('app.run_id')::uuid AND annullato_il IS NULL;
  IF n <> 9 THEN
    RAISE EXCEPTION 'guardia: la corsa % ha % righe aperte nel giornale (attese 9): niente e'' scritto', current_setting('app.run_id'), n;
  END IF;
  SELECT count(*) INTO ok FROM staging.rtl_ripristino_date_storico_undo u
    JOIN sys.sys_organization_unit_history h ON h.organization_unit_history_id = u.chiave
   WHERE u.run_id = current_setting('app.run_id')::uuid AND u.annullato_il IS NULL
     AND h.organization_unit_history_effective_at = u.data_dopo;
  IF ok <> 9 THEN
    RAISE EXCEPTION 'guardia: % righe su 9 hanno ancora la data scritta dal ripristino: qualcuno le ha toccate dopo, niente e'' scritto', ok;
  END IF;
END $$;
UPDATE sys.sys_organization_unit_history h
   SET organization_unit_history_effective_at = u.data_prima
  FROM staging.rtl_ripristino_date_storico_undo u
 WHERE u.run_id = :'run_id'::uuid AND u.annullato_il IS NULL AND h.organization_unit_history_id = u.chiave;
UPDATE staging.rtl_ripristino_date_storico_undo SET annullato_il = clock_timestamp()
 WHERE run_id = :'run_id'::uuid AND annullato_il IS NULL;
\if :applica
  COMMIT;
  \echo 'INVERSA APPLICATA.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO dell''inversa: niente scritto (ROLLBACK).'
\endif
