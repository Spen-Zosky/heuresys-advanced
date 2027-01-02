-- Inversa di rtl-saldi-2026-allinea-ccnl.sql:
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v prova=1] -f db/scripts/rtl-saldi-2026-allinea-ccnl-inversa.sql
-- Riporta il totale dei soli saldi di quel giro al valore di prima e toglie il segno dai metadati.
-- Segna come annullate SOLO le righe che ripristina davvero: una riga il cui totale e' cambiato
-- dopo il giro (qualcuno l'ha toccata) resta aperta e viene elencata, non sovrascritta.
-- Con -v prova=1 conta e chiude con ROLLBACK.
\if :{?prova}
\else
  \set prova 0
\endif
\if :{?run_id}
\else
  \echo 'manca -v run_id=<uuid>'
  \quit 1
\endif

BEGIN;

CREATE TEMP TABLE _ripristinate ON COMMIT DROP AS
WITH r AS (
  UPDATE sys.sys_time_off_balances b
     SET balance_total_days = u.totale_prima, updated_at = now(),
         balance_metadata = (b.balance_metadata - 'allineato_ccnl_run') - 'totale_prima'
    FROM staging.saldi_2026_allinea_undo u
   WHERE u.run_id = :'run_id'::uuid AND u.balance_id = b.balance_id AND u.annullato_il IS NULL
     AND b.balance_total_days = u.totale_dopo
  RETURNING u.undo_id, b.balance_id
)
SELECT * FROM r;

UPDATE staging.saldi_2026_allinea_undo u SET annullato_il = clock_timestamp()
 WHERE u.undo_id IN (SELECT undo_id FROM _ripristinate);

SELECT (SELECT count(*) FROM staging.saldi_2026_allinea_undo WHERE run_id = :'run_id'::uuid) AS voci_del_giro,
       (SELECT count(*) FROM _ripristinate) AS ripristinate,
       (SELECT count(*) FROM staging.saldi_2026_allinea_undo WHERE run_id = :'run_id'::uuid AND annullato_il IS NULL) AS rimaste_aperte;

\if :prova
  \echo 'prova=1: ROLLBACK, nessuna scrittura resta'
  ROLLBACK;
\else
  COMMIT;
\endif
