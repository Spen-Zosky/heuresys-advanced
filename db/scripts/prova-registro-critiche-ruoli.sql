-- db/scripts/prova-registro-critiche-ruoli.sql
--
-- 000533: un ruolo che NON ha diritti su registro, rilevanza e giornale deve poter scrivere la
-- criticità di una posizione, e il legame deve scattare lo stesso. Il ruolo di prova nasce dentro
-- la transazione e l'intera prova si annulla: non resta niente, e rilanciarla dà lo stesso esito.
--
-- Serve un ruolo che possa creare ruoli, su una copia usa-e-getta:
--   sudo -u postgres psql -X -v ON_ERROR_STOP=1 -d <copia> -f db/scripts/prova-registro-critiche-ruoli.sql
\set ON_ERROR_STOP on
SELECT current_database() ~ '(_ci$|prova|rehearsal)' AS copia \gset
\if :copia
\else
  \echo 'RIFIUTO: il database non si dichiara di prova nel nome'
  \quit 1
\endif

BEGIN;
CREATE ROLE prova_533_estraneo NOLOGIN;
GRANT USAGE ON SCHEMA sys TO prova_533_estraneo;
GRANT SELECT, UPDATE ON sys.sys_positions TO prova_533_estraneo;

CREATE TEMP TABLE bersaglio ON COMMIT DROP AS
SELECT p.position_id FROM sys.sys_positions p
 WHERE p.position_criticality IS DISTINCT FROM 'CRITICAL'
   AND NOT EXISTS (SELECT 1 FROM sys.sys_critical_positions c WHERE c.critical_position_position_id = p.position_id)
 ORDER BY p.position_id LIMIT 1;
GRANT SELECT ON bersaglio TO prova_533_estraneo;

SET LOCAL ROLE prova_533_estraneo;
DO $$
BEGIN
  IF has_table_privilege('sys.sys_critical_positions', 'INSERT, DELETE') THEN
    RAISE EXCEPTION 'prova 533: il ruolo di prova ha diritti sul registro, la prova non dimostra niente';
  END IF;
END $$;
UPDATE sys.sys_positions SET position_criticality = 'CRITICAL' WHERE position_id = (SELECT position_id FROM bersaglio);
RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.sys_critical_positions c JOIN bersaglio b ON b.position_id = c.critical_position_position_id) THEN
    RAISE EXCEPTION 'prova 533: la posizione non è entrata nel registro';
  END IF;
END $$;

SET LOCAL ROLE prova_533_estraneo;
UPDATE sys.sys_positions SET position_criticality = 'LOW' WHERE position_id = (SELECT position_id FROM bersaglio);
RESET ROLE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM sys.sys_critical_positions c JOIN bersaglio b ON b.position_id = c.critical_position_position_id)
     OR NOT EXISTS (SELECT 1 FROM staging.registro_critiche_undo u JOIN bersaglio b ON b.position_id = u.position_id) THEN
    RAISE EXCEPTION 'prova 533: l''uscita dal registro o il giornale non sono scattati';
  END IF;
  RAISE NOTICE 'prova 533: OK, il ruolo estraneo scrive la criticità e il legame scatta nei due passaggi';
END $$;
ROLLBACK;
