-- Inversa di rtl-saldi-2026-allinea-ccnl.sql:
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> -f db/scripts/rtl-saldi-2026-allinea-ccnl-inversa.sql
-- Riporta il totale dei soli saldi di quel giro al valore di prima e toglie il segno dai metadati.
BEGIN;
UPDATE sys.sys_time_off_balances b
   SET balance_total_days = u.totale_prima, updated_at = now(),
       balance_metadata = (b.balance_metadata - 'allineato_ccnl_run') - 'totale_prima'
  FROM staging.saldi_2026_allinea_undo u
 WHERE u.run_id = :'run_id'::uuid AND u.balance_id = b.balance_id AND u.annullato_il IS NULL
   AND b.balance_total_days = u.totale_dopo;
UPDATE staging.saldi_2026_allinea_undo SET annullato_il = clock_timestamp()
 WHERE run_id = :'run_id'::uuid AND annullato_il IS NULL;
COMMIT;
