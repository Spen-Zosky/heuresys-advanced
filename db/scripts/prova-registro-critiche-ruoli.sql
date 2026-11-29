-- db/scripts/prova-registro-critiche-ruoli.sql
--
-- 000533: i trigger girano con i diritti di chi scrive. La prova usa un ruolo estraneo, creato per
-- l'occasione, e dimostra due cose: con i soli diritti sulle posizioni la scrittura di una criticità
-- è rifiutata; con gli stessi diritti dei ruoli che scrivono posizioni (registro, rilevanza,
-- giornale) passa, e il legame scatta nei due passaggi. In più controlla che ogni ruolo vero che
-- scrive posizioni abbia quei diritti. Tutto sta in una transazione annullata: non resta niente, e
-- rilanciarla dà lo stesso esito.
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

-- ── i ruoli veri ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE senza text;
BEGIN
  SELECT string_agg(r.rolname, ', ') INTO senza FROM pg_roles r
   WHERE NOT r.rolsuper AND r.rolname !~ '^pg_'
     AND (has_table_privilege(r.oid, 'sys.sys_positions', 'INSERT') OR has_table_privilege(r.oid, 'sys.sys_positions', 'UPDATE'))
     AND NOT (has_table_privilege(r.oid, 'sys.sys_critical_positions', 'INSERT')
          AND has_table_privilege(r.oid, 'sys.sys_critical_positions', 'DELETE')
          AND has_table_privilege(r.oid, 'sys.sys_position_succession_relevance', 'INSERT')
          AND has_table_privilege(r.oid, 'sys.sys_position_succession_relevance', 'UPDATE')
          AND has_table_privilege(r.oid, 'staging.registro_critiche_undo', 'INSERT'));
  IF senza IS NOT NULL THEN
    RAISE EXCEPTION 'prova 533: scrivono posizioni ma non registro, rilevanza o giornale: %', senza;
  END IF;
END $$;

-- ── il ruolo estraneo ───────────────────────────────────────────────────────────────────────
CREATE ROLE prova_533_estraneo NOLOGIN;
GRANT USAGE ON SCHEMA sys, staging TO prova_533_estraneo;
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
  BEGIN
    UPDATE sys.sys_positions SET position_criticality = 'CRITICAL' WHERE position_id = (SELECT position_id FROM bersaglio);
    RAISE EXCEPTION 'prova 533: senza diritti sul registro la scrittura è passata';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'prova 533: con i soli diritti sulle posizioni la scrittura è rifiutata';
  END;
END $$;
RESET ROLE;

-- gli stessi diritti dei ruoli che scrivono posizioni
GRANT SELECT, INSERT, UPDATE, DELETE ON sys.sys_critical_positions, sys.sys_position_succession_relevance TO prova_533_estraneo;
GRANT SELECT, INSERT ON staging.registro_critiche_undo TO prova_533_estraneo;

SET LOCAL ROLE prova_533_estraneo;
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
  RAISE NOTICE 'prova 533: OK, con i diritti dei ruoli scrittori il legame scatta nei due passaggi';
END $$;
ROLLBACK;
