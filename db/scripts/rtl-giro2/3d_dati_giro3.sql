-- Giro 3 del ragionamento, onda 3d (voce G3-8, 14/12/2026): i dati di RTL Bank che il giro 2 aveva lasciato incoerenti.
-- Regole (il perché e le misure in docs/piani/ragionamento-piattaforma_20261208/giro3/ONDA3D.md):
--   D1 un obiettivo chiuso non ha check-in dopo la chiusura: i check-in del seed (STORIA36::C2::CHK::<obiettivo>::<i>) si ridatano
--      con la regola del seed corretta (02_performance: il limite è anche la chiusura); un check-in che non viene dal seed e cade
--      dopo la chiusura va all'ultimo giorno lavorativo prima della chiusura in cui la persona non era assente;
--   D2 un obiettivo di carriera vale una volta per persona e posto: dei doppioni resta il più vecchio, gli altri diventano WITHDRAWN;
--   D3 il titolo del contratto in vigore è il titolo del posto che la persona occupa (regola di seed_user_role_coherence.sql,
--      persa quando l'onda 2a ha spostato le persone);
--   D4 il ciclo annuale 2026 si apre come quelli degli anni prima (16 novembre) ed è nella fase di autovalutazione: scadenze
--      31/12/2026 e 22/1/2027 al posto di quelle già passate; ogni persona in organico assunta entro il 1/10 ha la sua valutazione,
--      senza voti e senza testi; il voto complessivo scritto ad aprile sull'unica valutazione che c'era si toglie (nessun capo
--      valuta prima che il ciclo si apra);
--   D5 le misure dei KPI senza unità prendono quella della loro definizione; le nove definizioni globali usate da RTL che non
--      l'avevano sono percentuali (valori fra 5 e 100).
-- Non cambia: date di chiusura degli obiettivi, avanzamenti, stati dei check-in, buste, valori delle misure.
-- Idempotente. Giornale: staging.rtl_giro2_undo (onda '3d'); ritorno: 3d_ritorno.sql; guardie: verifica_3d.sql.
\set ON_ERROR_STOP on
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
BEGIN;
SET LOCAL TimeZone = 'Europe/Rome';

CREATE TABLE IF NOT EXISTS staging.rtl_giro2_undo (
  salvato_il timestamptz NOT NULL DEFAULT now(),
  onda       text NOT NULL,
  tabella    text NOT NULL,
  chiave     uuid NOT NULL,
  campo      text NOT NULL,
  prima      jsonb,
  dopo       jsonb,
  PRIMARY KEY (onda, tabella, chiave, campo)
);

-- D1. Check-in dopo la chiusura.
CREATE TEMP TABLE g3d_chk ON COMMIT DROP AS
WITH ob AS (
  SELECT g.goal_id, g.goal_subject_user_id AS subj, g.goal_start_date AS inizio, g.goal_due_date AS scadenza,
         (g.goal_completed_at AT TIME ZONE 'Europe/Rome')::date AS chiuso
    FROM sys.sys_goals g
   WHERE g.goal_tenant_id = :'rtl' AND g.goal_status = 'COMPLETED' AND g.goal_completed_at IS NOT NULL
     AND EXISTS (SELECT 1 FROM sys.sys_goal_check_ins c
                  WHERE c.check_in_goal_id = g.goal_id AND c.check_in_date > (g.goal_completed_at AT TIME ZONE 'Europe/Rome')::date)),
ci AS (
  SELECT c.check_in_id, c.check_in_date AS prima, ob.*,
         CASE WHEN c.check_in_natural_key ~ ('^STORIA36::C2::CHK::' || ob.goal_id || '::[1-3]$')
              THEN right(c.check_in_natural_key, 1)::int END AS i
    FROM ob JOIN sys.sys_goal_check_ins c ON c.check_in_goal_id = ob.goal_id)
SELECT ci.check_in_id, ci.prima,
       CASE WHEN ci.i IS NOT NULL THEN
         (SELECT max(k.cal_date) FROM staging.storia36_calendar k
           WHERE k.is_workday
             AND k.cal_date <= LEAST(ci.inizio + 14
                   + ((LEAST(COALESCE(ci.scadenza, DATE '2026-07-26'), DATE '2026-07-26',
                             make_date(extract(year FROM ci.inizio)::int, 12, 20), ci.chiuso)
                       - ci.inizio - 14) * ci.i / 3),
                   DATE '2026-07-26')
             AND k.cal_date >= ci.inizio
             AND NOT EXISTS (SELECT 1 FROM sys.sys_attendance a WHERE a.attendance_subject_user_id = ci.subj AND a.attendance_date = k.cal_date
                               AND a.attendance_status IN ('VACATION','SICK','PAID_LEAVE','UNPAID_LEAVE','ABSENT')))
       WHEN ci.prima > ci.chiuso THEN
         (SELECT max(k.cal_date) FROM staging.storia36_calendar k
           WHERE k.is_workday AND k.cal_date < ci.chiuso AND k.cal_date >= ci.inizio
             AND NOT EXISTS (SELECT 1 FROM sys.sys_attendance a WHERE a.attendance_subject_user_id = ci.subj AND a.attendance_date = k.cal_date
                               AND a.attendance_status IN ('VACATION','SICK','PAID_LEAVE','UNPAID_LEAVE','ABSENT')))
       ELSE ci.prima END AS dopo
  FROM ci;
DO $$ DECLARE n bigint; BEGIN
  SELECT count(*) INTO n FROM g3d_chk WHERE dopo IS NULL;
  IF n > 0 THEN RAISE EXCEPTION 'onda 3d, D1: % check-in senza un giorno possibile prima della chiusura', n; END IF;
END $$;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_goal_check_ins', check_in_id, 'data', to_jsonb(prima), to_jsonb(dopo) FROM g3d_chk WHERE prima IS DISTINCT FROM dopo
ON CONFLICT DO NOTHING;
UPDATE sys.sys_goal_check_ins c SET check_in_date = t.dopo
  FROM g3d_chk t WHERE c.check_in_id = t.check_in_id AND t.prima IS DISTINCT FROM t.dopo;

-- D2. Obiettivi di carriera doppi: resta il più vecchio.
CREATE TEMP TABLE g3d_car ON COMMIT DROP AS
SELECT t.user_target_position_id AS id, t.user_target_position_review_status AS prima, 'WITHDRAWN'::text AS dopo
  FROM (SELECT x.*, row_number() OVER (PARTITION BY x.user_target_position_user_id, x.user_target_position_position_id
                                       ORDER BY x.created_at, x.user_target_position_id) AS n
          FROM sys.sys_user_target_positions x
         WHERE x.user_target_position_tenant_id = :'rtl' AND x.user_target_position_review_status <> 'WITHDRAWN') t
 WHERE t.n > 1;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_user_target_positions', id, 'stato', to_jsonb(prima), to_jsonb(dopo) FROM g3d_car
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_target_positions t SET user_target_position_review_status = g.dopo
  FROM g3d_car g WHERE t.user_target_position_id = g.id;

-- D3. Titolo del contratto in vigore = titolo del posto occupato.
CREATE TEMP TABLE g3d_con ON COMMIT DROP AS
SELECT c.user_contract_id AS id, c.user_contract_job_title AS prima, p.position_title AS dopo
  FROM sys.sys_user_contracts c
  JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = c.user_contract_user_id
   AND a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_status = 'ACTIVE'
   AND a.user_position_assignment_end_date IS NULL
  JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
 WHERE c.user_contract_tenant_id = :'rtl' AND c.user_contract_status = 'ACTIVE'
   AND c.user_contract_job_title IS DISTINCT FROM p.position_title;
DO $$ DECLARE n bigint; BEGIN
  SELECT count(*) - count(DISTINCT id) INTO n FROM g3d_con;
  IF n > 0 THEN RAISE EXCEPTION 'onda 3d, D3: % contratti con più di un posto principale in vigore', n; END IF;
END $$;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_user_contracts', id, 'titolo', to_jsonb(prima), to_jsonb(dopo) FROM g3d_con
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_contracts c SET user_contract_job_title = g.dopo FROM g3d_con g WHERE c.user_contract_id = g.id;

-- D4. Ciclo annuale 2026 nella fase di autovalutazione, una valutazione per persona.
CREATE TEMP TABLE g3d_ciclo ON COMMIT DROP AS
SELECT y.review_cycle_id AS id,
       jsonb_build_object('stato', y.review_cycle_status, 'aperto', y.review_cycle_opened_at,
                          'auto', y.review_cycle_self_deadline, 'capo', y.review_cycle_manager_deadline) AS prima,
       jsonb_build_object('stato', 'SELF_ASSESSMENT', 'aperto', TIMESTAMPTZ '2026-11-16 09:00 Europe/Rome',
                          'auto', DATE '2026-12-31', 'capo', DATE '2027-01-22') AS dopo
  FROM sys.sys_review_cycles y WHERE y.review_cycle_tenant_id = :'rtl' AND y.review_cycle_code = 'RTL-2026-ANNUAL';
DO $$ DECLARE n bigint; BEGIN
  SELECT count(*) INTO n FROM g3d_ciclo;
  IF n <> 1 THEN RAISE EXCEPTION 'onda 3d, D4: il ciclo RTL-2026-ANNUAL c''è % volte', n; END IF;
END $$;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_review_cycles', id, 'fase', prima, dopo FROM g3d_ciclo WHERE prima IS DISTINCT FROM dopo
ON CONFLICT DO NOTHING;
UPDATE sys.sys_review_cycles y
   SET review_cycle_status = g.dopo ->> 'stato', review_cycle_opened_at = (g.dopo ->> 'aperto')::timestamptz,
       review_cycle_self_deadline = (g.dopo ->> 'auto')::date, review_cycle_manager_deadline = (g.dopo ->> 'capo')::date
  FROM g3d_ciclo g WHERE y.review_cycle_id = g.id AND g.prima IS DISTINCT FROM g.dopo;

-- Il voto complessivo scritto prima che il ciclo si aprisse.
CREATE TEMP TABLE g3d_voto ON COMMIT DROP AS
SELECT r.review_id AS id, r.review_overall_rating AS prima
  FROM sys.sys_performance_reviews r JOIN g3d_ciclo y ON y.id = r.review_cycle_id
 WHERE r.review_overall_rating IS NOT NULL;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_performance_reviews', id, 'voto', to_jsonb(prima), 'null'::jsonb FROM g3d_voto
ON CONFLICT DO NOTHING;
UPDATE sys.sys_performance_reviews r SET review_overall_rating = NULL FROM g3d_voto g WHERE r.review_id = g.id;
-- La casella del nine box segue il voto (la stessa regola che controlla W2 dell'onda 2b): senza voto complessivo
-- e senza voto calibrato la casella è vuota. Rilievo della prova su copia del 14/12 su f82353d (W2 = 1).
CREATE TEMP TABLE g3d_casella ON COMMIT DROP AS
SELECT r.review_id AS id, r.review_performance_box AS prima,
       CASE WHEN r.review_calibrated_rating IS NULL THEN NULL
            WHEN r.review_calibrated_rating < 2.5 THEN 1 WHEN r.review_calibrated_rating < 3.75 THEN 2 ELSE 3 END AS dopo
  FROM sys.sys_performance_reviews r JOIN g3d_voto g ON g.id = r.review_id;
DELETE FROM g3d_casella WHERE prima IS NOT DISTINCT FROM dopo;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_performance_reviews', id, 'casella', to_jsonb(prima), to_jsonb(dopo) FROM g3d_casella
ON CONFLICT DO NOTHING;
UPDATE sys.sys_performance_reviews r SET review_performance_box = g.dopo FROM g3d_casella g WHERE r.review_id = g.id;

-- Le valutazioni che mancano: chi è in organico oggi, assunto entro il 1/10/2026 (come per gli anni prima nel seed).
-- Valutatore: chi occupa il posto a cui riporta il posto principale della persona; per le 4 persone del vertice, che non ne hanno,
-- la deroga di 000288 e di C2c (più sotto).
-- Autovalutazione in corso per una parte delle persone scelta con un'impronta fissa della persona (47 su 157 nella
-- misura a vuoto del 14/12/2026), non iniziata per le altre.
CREATE TEMP TABLE g3d_rev ON COMMIT DROP AS
SELECT uuid_generate_v5('6ba7b811-9dad-11d1-80b4-00c04fd430c8'::uuid, 'heuresys:giro3:3d:valutazione:' || u.user_id) AS id,
       u.user_id, m.capo,
       CASE WHEN ('x' || substr(md5(u.user_id::text || ':3d:auto'), 1, 8))::bit(32)::int & 1023 < 410 THEN 'IN_PROGRESS' ELSE 'NOT_STARTED' END AS auto
  FROM sys.sys_users u
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
  LEFT JOIN LATERAL (
    SELECT a2.user_position_assignment_user_id AS capo
      FROM sys.sys_user_position_assignments a
      JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
      JOIN sys.sys_user_position_assignments a2 ON a2.user_position_assignment_position_id = p.position_reports_to_position_id
       AND a2.user_position_assignment_kind = 'PRIMARY' AND a2.user_position_assignment_status = 'ACTIVE'
     WHERE a.user_position_assignment_user_id = u.user_id AND a.user_position_assignment_kind = 'PRIMARY'
       AND a.user_position_assignment_status = 'ACTIVE'
     ORDER BY a2.user_position_assignment_start_date, a2.user_position_assignment_user_id LIMIT 1) m ON true
 WHERE u.user_tenant_id = :'rtl'
   AND e.user_employment_hire_date <= DATE '2026-10-01'
   AND (e.user_employment_termination_date IS NULL OR e.user_employment_termination_date > DATE '2026-12-14')
   AND NOT EXISTS (SELECT 1 FROM sys.sys_performance_reviews r JOIN g3d_ciclo y ON y.id = r.review_cycle_id
                    WHERE r.review_subject_user_id = u.user_id);
INSERT INTO sys.sys_performance_reviews (
  review_id, review_tenant_id, review_natural_key, review_subject_user_id, review_reviewer_user_id,
  review_period_start, review_period_end, review_type, review_status, review_self_assessment_status,
  review_cycle_id, review_metadata, created_at, updated_at)
-- Valutatore come lo vuole la custodia C2c (verify-storia36.sql): il capo gerarchico; per il vertice senza capo, o quando il
-- capo sarebbe la persona stessa, il proprietario della piattaforma (la stessa deroga di 000288). Prova su copia del 14/12 su a243d51: con il
-- valutatore vuoto per i 4 del vertice C2c era rossa. (Che il Direttore Generale lo valuti il Consiglio è una voce aperta
-- dell'ADR-0069, non di questa onda.)
SELECT g.id, :'rtl', 'GIRO3::3D::REV::' || g.user_id || '::2026', g.user_id,
       COALESCE(NULLIF(g.capo, g.user_id), (SELECT user_id FROM sys.sys_users WHERE user_email = 'enzo.spenuso@heuresys.com')),
       DATE '2026-01-01', DATE '2026-12-31', 'ANNUAL', 'IN_PROGRESS', g.auto,
       (SELECT id FROM g3d_ciclo), jsonb_build_object('giro3', '3d'),
       TIMESTAMPTZ '2026-11-16 09:00 Europe/Rome', TIMESTAMPTZ '2026-11-16 09:00 Europe/Rome'
  FROM g3d_rev g
ON CONFLICT DO NOTHING;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo)
SELECT '3d', 'sys_performance_reviews', id, 'ins' FROM g3d_rev
ON CONFLICT DO NOTHING;
DO $$ DECLARE n bigint; BEGIN
  SELECT count(*) INTO n FROM sys.sys_performance_reviews r JOIN g3d_rev g ON g.id = r.review_id WHERE r.review_reviewer_user_id IS NULL;
  IF n > 0 THEN RAISE EXCEPTION 'onda 3d, D4: % valutazioni nuove senza valutatore', n; END IF;
END $$;

-- D5. Unità dei KPI.
CREATE TEMP TABLE g3d_def ON COMMIT DROP AS
SELECT DISTINCT d.kpi_definition_id AS id
  FROM sys.sys_kpi_measurements m JOIN sys.sys_kpi_definitions d ON d.kpi_definition_id = m.kpi_measurement_kpi_id
 WHERE m.kpi_measurement_tenant_id = :'rtl' AND d.kpi_definition_unit IS NULL;
DO $$ DECLARE n bigint; BEGIN
  SELECT count(*) INTO n FROM sys.sys_kpi_measurements m JOIN g3d_def d ON d.id = m.kpi_measurement_kpi_id
   WHERE m.kpi_measurement_value < 0 OR m.kpi_measurement_value > 100;
  IF n > 0 THEN RAISE EXCEPTION 'onda 3d, D5: % misure fuori da 0-100 su una definizione senza unità: non è una percentuale', n; END IF;
END $$;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_kpi_definitions', id, 'unita', 'null'::jsonb, to_jsonb('%'::text) FROM g3d_def
ON CONFLICT DO NOTHING;
UPDATE sys.sys_kpi_definitions d SET kpi_definition_unit = '%' FROM g3d_def g WHERE d.kpi_definition_id = g.id;
CREATE TEMP TABLE g3d_mis ON COMMIT DROP AS
SELECT m.kpi_measurement_id AS id, d.kpi_definition_unit AS dopo
  FROM sys.sys_kpi_measurements m JOIN sys.sys_kpi_definitions d ON d.kpi_definition_id = m.kpi_measurement_kpi_id
 WHERE m.kpi_measurement_tenant_id = :'rtl' AND m.kpi_measurement_unit IS NULL AND d.kpi_definition_unit IS NOT NULL;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '3d', 'sys_kpi_measurements', id, 'unita', 'null'::jsonb, to_jsonb(dopo) FROM g3d_mis
ON CONFLICT DO NOTHING;
UPDATE sys.sys_kpi_measurements m SET kpi_measurement_unit = g.dopo FROM g3d_mis g WHERE m.kpi_measurement_id = g.id;

SELECT (SELECT count(*) FROM g3d_chk WHERE prima IS DISTINCT FROM dopo) AS check_in_ridatati,
       (SELECT count(*) FROM g3d_car) AS doppioni_ritirati,
       (SELECT count(*) FROM g3d_con) AS titoli_di_contratto,
       (SELECT count(*) FROM g3d_rev) AS valutazioni_2026_aggiunte,
       (SELECT count(*) FROM g3d_voto) AS voti_tolti,
       (SELECT count(*) FROM g3d_casella) AS caselle_ricalcolate,
       (SELECT count(*) FROM g3d_def) AS definizioni_kpi,
       (SELECT count(*) FROM g3d_mis) AS misure_kpi,
       (SELECT count(*) FROM staging.rtl_giro2_undo WHERE onda = '3d') AS giornale_3d;
COMMIT;
