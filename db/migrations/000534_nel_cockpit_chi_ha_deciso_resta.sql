-- ============================================================================================
-- 000534 — Nel cockpit chi ha deciso resta, e gli agenti non scrivono decisioni.
--          (ADR-0063 D3; revisioni indipendenti delle PR #615 e #623, 2026-11-28 e 2026-11-29)
--
-- IL FATTO. La revisione indipendente della #615 ha visto dal vivo che nel cockpit poteva
-- decidere un'utenza di servizio, che la conferma poteva riscrivere ciò che confermava, che il
-- registro dei riconoscimenti si poteva cancellare e che la cancellazione della persona che ha
-- deciso falliva sui vincoli invece di essere un freno dichiarato. Le prime tre si correggono
-- nei file che creano le guardie, le 000528-000530 (ADR-0035: la catena si riapplica a ogni
-- deploy, quindi si emenda la fonte; una funzione ridefinita più avanti lascerebbe, fra un file e
-- l'altro, la guardia debole). Qui resta ciò che quei file non possono fare da sé:
--   · chi ha deciso un giudizio, un piano o un intervento: chiave da SET NULL a RESTRICT. La
--     chiave nasce in linea nel CREATE TABLE delle 000529 e 000530, che a ogni deploy non la
--     ricreano: si sostituisce una volta, poi la si trova già giusta;
--   · il ruolo degli agenti (heuresys_agenti, deploy/postgres/ruolo-agenti.sql) perde UPDATE e
--     DELETE su soglie, giudizi, piani e interventi, e INSERT, UPDATE e DELETE sui
--     riconoscimenti: gli agenti preparano, le persone decidono (ADR-0063 D3). Le stesse revoche
--     in ruolo-agenti.sql.
--
-- CLASSIFICAZIONE E REGISTRO: nessuna tabella nuova, niente da aggiungere in 000429 e 000062.
-- IDEMPOTENTE: chiavi sostituite solo se diverse, revoche ripetibili.
-- ROLLBACK DICHIARATO: le chiavi tornano SET NULL con
--   ALTER TABLE ... DROP CONSTRAINT <nome>_fk; ADD ... ON DELETE SET NULL; i privilegi con
--   GRANT UPDATE, DELETE ON <tabella> TO heuresys_agenti.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ── 0. La misura prima ──────────────────────────────────────────────────────────────────────
CREATE TEMP TABLE _prima_000534 ON COMMIT DROP AS
SELECT (SELECT count(*) FROM sys.sys_cockpit_thresholds)          AS soglie,
       (SELECT count(*) FROM sys.sys_cockpit_alert_acks)          AS riconoscimenti,
       (SELECT count(*) FROM sys.sys_employment_exit_assessments) AS giudizi,
       (SELECT count(*) FROM sys.sys_headcount_plans)             AS piani,
       (SELECT count(*) FROM sys.sys_cockpit_interventions)       AS interventi,
       (SELECT count(*) FROM sys.sys_users)                       AS persone;

-- ── 1. Chi ha deciso resta: le tre colonne passano da SET NULL a RESTRICT ─────────────────
-- I vincoli delle 000529 e 000530 chiedono chi ha deciso non vuoto: con ON DELETE SET NULL la
-- cancellazione della persona falliva sul vincolo invece che sulla chiave. Si dichiara il freno
-- dove nasce la regola: una persona che ha deciso non si cancella (si anonimizza, ed è la
-- strategia della radice sys_users nel registro GDPR, 000304). Le colonne finiscono in «_by»:
-- sono colonne di chi agisce, fuori dal registro delle appartenenze (000304, gdpr.integration).
-- La chiave nasce in linea nel CREATE TABLE delle 000529 e 000530, che a ogni deploy non la
-- ricreano: questo file la sostituisce una volta e poi la trova già giusta.
DO $fk$
DECLARE r record; v_nome text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('sys_employment_exit_assessments', 'exit_assessment_judged_by',      'sys_exit_assessments_judged_by_fk'),
      ('sys_headcount_plans',             'headcount_plan_approved_by',     'sys_headcount_plans_approved_by_fk'),
      ('sys_cockpit_interventions',       'cockpit_intervention_decided_by', 'sys_cockpit_interventions_decided_by_fk')
    ) AS v(tabella, colonna, nome)
  LOOP
    FOR v_nome IN
      SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
       WHERE c.contype = 'f' AND c.conrelid = format('sys.%I', r.tabella)::regclass
         AND c.confrelid = 'sys.sys_users'::regclass AND a.attname = r.colonna
         AND (c.confdeltype <> 'r' OR c.conname <> r.nome)
    LOOP
      EXECUTE format('ALTER TABLE sys.%I DROP CONSTRAINT %I', r.tabella, v_nome);
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = r.nome
                    AND conrelid = format('sys.%I', r.tabella)::regclass) THEN
      EXECUTE format('ALTER TABLE sys.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES sys.sys_users(user_id) ON DELETE RESTRICT',
                     r.tabella, r.nome, r.colonna);
    END IF;
  END LOOP;
END $fk$;

-- ── 2. Gli agenti preparano, non decidono ───────────────────────────────────────────────────
-- Il ruolo esiste solo dove è stato creato (deploy/postgres/ruolo-agenti.sql): altrove, CI e
-- prove, non c'è niente da togliere.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'heuresys_agenti') THEN
    REVOKE UPDATE, DELETE ON sys.sys_cockpit_thresholds FROM heuresys_agenti;
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_alert_acks FROM heuresys_agenti;
    REVOKE UPDATE, DELETE ON sys.sys_employment_exit_assessments FROM heuresys_agenti;
    REVOKE UPDATE, DELETE ON sys.sys_headcount_plans FROM heuresys_agenti;
    REVOKE UPDATE, DELETE ON sys.sys_cockpit_interventions FROM heuresys_agenti;
  END IF;
END $$;

-- ── 3. Le post-condizioni ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; v_t text;
BEGIN
  -- ciò che doveva cambiare
  SELECT count(*) INTO n FROM pg_constraint
   WHERE conname IN ('sys_exit_assessments_judged_by_fk', 'sys_headcount_plans_approved_by_fk',
                     'sys_cockpit_interventions_decided_by_fk') AND confdeltype = 'r';
  IF n <> 3 THEN
    RAISE EXCEPTION '000534: attese 3 chiavi RESTRICT su chi ha deciso, trovate %', n;
  END IF;
  SELECT count(*) INTO n FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
   WHERE c.contype = 'f' AND c.confrelid = 'sys.sys_users'::regclass
     AND a.attname IN ('exit_assessment_judged_by', 'headcount_plan_approved_by', 'cockpit_intervention_decided_by');
  IF n <> 3 THEN
    RAISE EXCEPTION '000534: le colonne di chi ha deciso hanno % chiavi, attese 3', n;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'heuresys_agenti') THEN
    FOREACH v_t IN ARRAY ARRAY['sys.sys_cockpit_thresholds', 'sys.sys_employment_exit_assessments',
                               'sys.sys_headcount_plans', 'sys.sys_cockpit_interventions', 'sys.sys_cockpit_alert_acks'] LOOP
      IF has_table_privilege('heuresys_agenti', v_t, 'UPDATE') OR has_table_privilege('heuresys_agenti', v_t, 'DELETE') THEN
        RAISE EXCEPTION '000534: il ruolo degli agenti può ancora riscrivere una decisione in %', v_t;
      END IF;
    END LOOP;
    IF has_table_privilege('heuresys_agenti', 'sys.sys_cockpit_alert_acks', 'INSERT') THEN
      RAISE EXCEPTION '000534: il ruolo degli agenti può ancora riconoscere un allarme';
    END IF;
  END IF;

  -- ciò che non doveva cambiare: nessuna riga in più o in meno
  IF (SELECT row(soglie, riconoscimenti, giudizi, piani, interventi, persone) FROM _prima_000534)
     IS DISTINCT FROM
     row((SELECT count(*) FROM sys.sys_cockpit_thresholds), (SELECT count(*) FROM sys.sys_cockpit_alert_acks),
         (SELECT count(*) FROM sys.sys_employment_exit_assessments), (SELECT count(*) FROM sys.sys_headcount_plans),
         (SELECT count(*) FROM sys.sys_cockpit_interventions), (SELECT count(*) FROM sys.sys_users)) THEN
    RAISE EXCEPTION '000534: sono cambiate delle righe, e non dovevano';
  END IF;
  RAISE NOTICE '000534: 3 chiavi RESTRICT su chi ha deciso; il ruolo degli agenti non riscrive le decisioni.';
END $$;

COMMIT;

-- FINE 000534
