-- Inversa di filiali-sedi.sql.
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/filiali-sedi-inversa.sql
-- Senza -v applica=1 è una prova a secco (ROLLBACK). Toglie i 7 record sede scritti dalla corsa (elenco esplicito dal
-- giornale) e rimette la metadata di MI-HQ e MI-OPS com'era.
-- GUARDIA: ogni riga scritta è ancora, parola per parola, quella della corsa (riga_dopo); nessun altro record punta ai 7.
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
  SELECT count(*) INTO n FROM staging.rtl_filiali_sedi_undo WHERE run_id = v_run AND annullato_il IS NULL;
  IF n <> 9 THEN RAISE EXCEPTION 'guardia: attese 9 righe aperte nel giornale per %, trovate %', v_run, n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_filiali_sedi_undo g JOIN sys.sys_branches b ON b.branch_id = g.chiave
   WHERE g.run_id = v_run AND g.annullato_il IS NULL AND (to_jsonb(b) - 'updated_at') = (g.riga_dopo - 'updated_at');
  IF n <> 9 THEN RAISE EXCEPTION 'guardia: % righe sede non sono più quelle scritte dalla corsa; niente scritto', 9 - n; END IF;
  -- Il trigger di updated_at riscriverebbe now(): per un ritorno esatto lo si sospende dentro questa transazione
  -- (se la transazione finisce in ROLLBACK, anche la sospensione torna com'era).
  ALTER TABLE sys.sys_branches DISABLE TRIGGER sys_branches_set_updated_at;
  FOR r IN SELECT chiave, azione, riga_prima FROM staging.rtl_filiali_sedi_undo WHERE run_id = v_run AND annullato_il IS NULL LOOP
    IF r.azione = 'INSERT' THEN
      DELETE FROM sys.sys_branches WHERE branch_id = r.chiave;
    ELSE
      UPDATE sys.sys_branches SET branch_metadata = (r.riga_prima->'branch_metadata'), updated_at = (r.riga_prima->>'updated_at')::timestamptz WHERE branch_id = r.chiave;
    END IF;
  END LOOP;
  ALTER TABLE sys.sys_branches ENABLE TRIGGER sys_branches_set_updated_at;
  UPDATE staging.rtl_filiali_sedi_undo SET annullato_il = clock_timestamp() WHERE run_id = v_run AND annullato_il IS NULL;
END $$;
\if :applica
  COMMIT;
  \echo 'INVERSA APPLICATA.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO dell''inversa: niente scritto (ROLLBACK).'
\endif
