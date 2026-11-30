-- Inversa di ripristino-date-storico-unita.sql: rimette le date di prima, dal giornale.
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/ripristino-date-storico-unita-inversa.sql
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif
BEGIN;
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
