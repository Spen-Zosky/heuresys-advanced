-- ============================================================================================
-- 000529 — Gli strumenti dei talenti del cockpit: la valutazione delle uscite, la copertura dei
--          ruoli critici dal vivo e la stima delle uscite.
--          (ADR-0063 D2 e D3; proposte P-04, P-05 e P-07 del documento «Cockpit HR e
--          Organizzazione: proposte strutturali da approvare», approvate da Enzo il 2026-11-28)
--
-- IL FATTO. Il pannello «Talenti e rimpiazzo» del cockpit HRMS_MANAGER ha tre strumenti che il
-- database non sa alimentare:
--   · il tasso di uscita conta tutte le cessazioni insieme: non distingue chi se ne va di sua
--     scelta da chi va in pensione o finisce un termine, né le uscite che l'organizzazione
--     rimpiange. Il benchmark del settore si fa sulle volontarie;
--   · la copertura dei ruoli critici salvata in `sys_critical_role_coverage_status` è un calcolo
--     di giugno su posizioni diverse da quelle critiche di oggi (D3 del giro forense del 15/11,
--     commento in apps/api/src/modules/talent-review/repository.ts). L'API la ricalcola dal vivo,
--     il database no: il giro notturno del cockpit e gli agenti non hanno una fonte;
--   · la stima delle uscite dei prossimi mesi non ha una casa.
--
-- CHE COSA CREA. Solo aggiunte; nessuna tabella esistente cambia.
--   · `sys.sys_employment_exit_assessments`: il giudizio su un'uscita. Categoria (VOLONTARIA,
--     INVOLONTARIA, PENSIONE, FINE_TERMINE, ALTRO), se l'organizzazione la rimpiange, chi l'ha
--     giudicata e quando. Una riga per persona e data di cessazione. Nasce PROPOSTA (dall'agente,
--     che legge il motivo di cessazione) o CONFERMATA da una persona; CONFERMATA vuol dire chi e
--     quando (vincolo). Tabella a sé e non colonne di `sys_user_employment`, che è importata
--     (000429): un giudizio scritto dall'API la renderebbe ibrida senza ragione.
--   · `sys.v_critical_role_coverage_live`: la copertura dei ruoli critici calcolata dal vivo, con
--     la stessa regola della rotta dell'API (candidati in forza dei pool della posizione critica,
--     per orizzonte di prontezza). La vista non maschera: è una fonte per il giro notturno e per
--     gli agenti, e la maschera dei piccoli numeri resta all'API, dove si sa chi guarda.
--   · `sys.sys_attrition_forecasts`: la stima delle uscite per tenant o unità, orizzonte di 3, 6 o
--     12 mesi, con la banda bassa e alta, il metodo e la sua versione. Una stima per tenant, unità,
--     data, orizzonte e metodo.
--   · Guardie: persona e unità nello stesso tenant della riga (I5); un giudizio nasce proposto,
--     lo conferma una persona e da confermato non si riscrive (ADR-0063 D3).
--
-- LA TABELLA VECCHIA DELLA COPERTURA NON SI RITIRA QUI. `sys_critical_role_coverage_status` la
-- riempie il seme di riconciliazione db/seeds/reconciliation/32_critical_role_coverage_status.sql
-- e la prova reconciliation-f4-bucketc ne asserisce le righe. Ritirarla vuol dire emendare quel
-- seme e quella prova (ADR-0035): è un passo a sé. L'API non la usa più come fonte dal 15/11.
--
-- I DATI. Le due tabelle nascono vuote: il giudizio sulle uscite lo prepara l'agente e lo
-- conferma la persona; la stima la scrive il modello di previsione. Motivo in
-- db/scripts/audit-storia36-empty-tables.txt.
-- GDPR: il giudizio parla della persona uscita (EVALUATION, RETAIN, come le valutazioni: difesa in
--   giudizio); la chiave verso la persona è RESTRICT, come le altre di appartenenza (000304).
-- CLASSIFICAZIONE E REGISTRO: due tabelle classificate in 000429 e registrate in 000062.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli DROP/ADD, vista e funzioni CREATE OR REPLACE, trigger DROP
--   IF EXISTS e CREATE, GDPR con ON CONFLICT DO NOTHING.
-- ROLLBACK DICHIARATO (le tabelle sono nuove e vuote alla nascita):
--   DELETE FROM sys.sys_gdpr_data_map WHERE (gdpr_map_table_schema, gdpr_map_table_name,
--     gdpr_map_subject_fk) = ('sys','sys_employment_exit_assessments','exit_assessment_user_id');
--   DROP TABLE sys.sys_attrition_forecasts, sys.sys_employment_exit_assessments;
--   DROP VIEW sys.v_critical_role_coverage_live;
--   DROP FUNCTION sys.sys_cockpit_talenti_guardia_tenant();
--   e le righe in 000429, 000062, audit-storia36-empty-tables.txt e faldone/classi.ts.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ── 1. Il giudizio sulle uscite ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_employment_exit_assessments (
  exit_assessment_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exit_assessment_tenant_id  uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  exit_assessment_user_id    uuid NOT NULL,
  exit_assessment_exit_date  date NOT NULL,
  exit_assessment_category   varchar(16) NOT NULL,
  exit_assessment_regretted  boolean,
  exit_assessment_status     varchar(16) NOT NULL DEFAULT 'PROPOSTA',
  exit_assessment_origin     varchar(24) NOT NULL,
  exit_assessment_rationale  text,
  exit_assessment_judged_by  uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  exit_assessment_judged_at  timestamptz,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_employment_exit_assessments DROP CONSTRAINT IF EXISTS sys_exit_assessments_user_fk;
ALTER TABLE sys.sys_employment_exit_assessments ADD CONSTRAINT sys_exit_assessments_user_fk
  FOREIGN KEY (exit_assessment_user_id) REFERENCES sys.sys_users(user_id) ON DELETE RESTRICT;
ALTER TABLE sys.sys_employment_exit_assessments DROP CONSTRAINT IF EXISTS sys_exit_assessments_category_check;
ALTER TABLE sys.sys_employment_exit_assessments ADD CONSTRAINT sys_exit_assessments_category_check
  CHECK (exit_assessment_category IN ('VOLONTARIA', 'INVOLONTARIA', 'PENSIONE', 'FINE_TERMINE', 'ALTRO'));
ALTER TABLE sys.sys_employment_exit_assessments DROP CONSTRAINT IF EXISTS sys_exit_assessments_status_check;
ALTER TABLE sys.sys_employment_exit_assessments ADD CONSTRAINT sys_exit_assessments_status_check
  CHECK (exit_assessment_status IN ('PROPOSTA', 'CONFERMATA'));
ALTER TABLE sys.sys_employment_exit_assessments DROP CONSTRAINT IF EXISTS sys_exit_assessments_origin_check;
ALTER TABLE sys.sys_employment_exit_assessments ADD CONSTRAINT sys_exit_assessments_origin_check
  CHECK (exit_assessment_origin IN ('PROPOSTA_AGENTE', 'DECISIONE_PERSONA'));
-- confermata vuol dire: chi e quando
ALTER TABLE sys.sys_employment_exit_assessments DROP CONSTRAINT IF EXISTS sys_exit_assessments_confirmed_check;
ALTER TABLE sys.sys_employment_exit_assessments ADD CONSTRAINT sys_exit_assessments_confirmed_check
  CHECK (exit_assessment_status <> 'CONFERMATA'
      OR (exit_assessment_judged_by IS NOT NULL AND exit_assessment_judged_at IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS sys_exit_assessments_user_date_uq
  ON sys.sys_employment_exit_assessments (exit_assessment_user_id, exit_assessment_exit_date);
CREATE INDEX IF NOT EXISTS sys_exit_assessments_tenant_idx
  ON sys.sys_employment_exit_assessments (exit_assessment_tenant_id, exit_assessment_exit_date DESC);

DROP TRIGGER IF EXISTS sys_exit_assessments_set_updated_at ON sys.sys_employment_exit_assessments;
CREATE TRIGGER sys_exit_assessments_set_updated_at BEFORE UPDATE ON sys.sys_employment_exit_assessments
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_employment_exit_assessments IS
  'ADR-0063 D3, mig 000529: giudizio su un''uscita (categoria, rimpianta), proposto dall''agente e confermato dalla persona.';

-- ── 2. La copertura dei ruoli critici dal vivo ──────────────────────────────────────────────
-- Stessa regola di listCriticalCoverage (talent-review/repository.ts, dopo la PR #614): posizioni
-- critiche la cui posizione è attiva, candidati distinti dei pool della posizione critica, solo
-- persone in forza (personaInForza in lib/scope/persone.ts). Emendata il 2026-11-29 (PR #623).
CREATE OR REPLACE VIEW sys.v_critical_role_coverage_live AS
SELECT cp.critical_position_tenant_id   AS tenant_id,
       cp.critical_position_id          AS critical_position_id,
       cp.critical_position_position_id AS position_id,
       count(DISTINCT sc.successor_candidate_user_id)
         FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_NOW')      AS ready_now,
       count(DISTINCT sc.successor_candidate_user_id)
         FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_6_MONTHS') AS ready_6mo,
       count(DISTINCT sc.successor_candidate_user_id)
         FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_1_YEAR')   AS ready_1y,
       count(DISTINCT sc.successor_candidate_user_id)
         FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_2_YEARS')  AS ready_2y,
       count(DISTINCT sc.successor_candidate_user_id)                             AS candidates,
       (CASE
          WHEN count(*) FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_NOW') > 0      THEN 'READY_NOW'
          WHEN count(*) FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_6_MONTHS') > 0 THEN 'READY_6_MONTHS'
          WHEN count(*) FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_1_YEAR') > 0   THEN 'READY_1_YEAR'
          WHEN count(*) FILTER (WHERE sc.successor_candidate_readiness_level = 'READY_2_YEARS') > 0  THEN 'READY_2_YEARS'
          WHEN count(sc.successor_candidate_user_id) > 0 THEN 'ALTRO'
          ELSE 'NESSUNO' END)::varchar(16)                                         AS best_readiness
  FROM sys.sys_critical_positions cp
  LEFT JOIN sys.sys_succession_pools sp
         ON sp.succession_pool_position_id = cp.critical_position_position_id
        AND sp.succession_pool_tenant_id = cp.critical_position_tenant_id
  LEFT JOIN sys.sys_successor_candidates sc
         ON sc.successor_candidate_pool_id = sp.succession_pool_id
        AND EXISTS (SELECT 1 FROM sys.sys_users su
                     WHERE su.user_id = sc.successor_candidate_user_id
                       AND su.user_type IS DISTINCT FROM 'SERVICE'
                       AND su.user_status IS DISTINCT FROM 'DEACTIVATED'
                       AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ue
                                        WHERE ue.user_employment_user_id = su.user_id
                                          AND ue.user_employment_termination_date <= (now() AT TIME ZONE 'Europe/Rome')::date))
 WHERE EXISTS (SELECT 1 FROM sys.sys_positions attiva
                WHERE attiva.position_id = cp.critical_position_position_id AND attiva.position_is_active)
 GROUP BY cp.critical_position_tenant_id, cp.critical_position_id, cp.critical_position_position_id;

COMMENT ON VIEW sys.v_critical_role_coverage_live IS
  'ADR-0063 D2, mig 000529: copertura dei ruoli critici dal vivo, una riga per posizione critica la cui posizione è attiva; non maschera, la maschera dei piccoli numeri resta all''API.';

-- ── 3. La stima delle uscite ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_attrition_forecasts (
  attrition_forecast_id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attrition_forecast_tenant_id      uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  -- vuota = il tenant intero
  attrition_forecast_unit_id        uuid REFERENCES sys.sys_organization_units(organization_unit_id) ON DELETE CASCADE,
  attrition_forecast_computed_on    date NOT NULL,
  attrition_forecast_horizon_months smallint NOT NULL,
  attrition_forecast_estimate_pct   numeric(6,2) NOT NULL,
  attrition_forecast_low_pct        numeric(6,2) NOT NULL,
  attrition_forecast_high_pct       numeric(6,2) NOT NULL,
  attrition_forecast_headcount      integer NOT NULL,
  attrition_forecast_method         varchar(32) NOT NULL,
  attrition_forecast_method_version varchar(32) NOT NULL,
  attrition_forecast_basis          text NOT NULL,
  created_at                        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_attrition_forecasts DROP CONSTRAINT IF EXISTS sys_attrition_forecasts_horizon_check;
ALTER TABLE sys.sys_attrition_forecasts ADD CONSTRAINT sys_attrition_forecasts_horizon_check
  CHECK (attrition_forecast_horizon_months IN (3, 6, 12));
ALTER TABLE sys.sys_attrition_forecasts DROP CONSTRAINT IF EXISTS sys_attrition_forecasts_band_check;
ALTER TABLE sys.sys_attrition_forecasts ADD CONSTRAINT sys_attrition_forecasts_band_check
  CHECK (attrition_forecast_low_pct >= 0 AND attrition_forecast_high_pct <= 100
     AND attrition_forecast_low_pct <= attrition_forecast_estimate_pct
     AND attrition_forecast_estimate_pct <= attrition_forecast_high_pct
     AND attrition_forecast_headcount >= 0);
ALTER TABLE sys.sys_attrition_forecasts DROP CONSTRAINT IF EXISTS sys_attrition_forecasts_method_check;
ALTER TABLE sys.sys_attrition_forecasts ADD CONSTRAINT sys_attrition_forecasts_method_check
  CHECK (attrition_forecast_method IN ('TASSO_STORICO', 'RISCHIO_INDIVIDUALE', 'MODELLO_STATISTICO')
     AND length(btrim(attrition_forecast_method_version)) > 0
     AND length(btrim(attrition_forecast_basis)) > 0);

CREATE UNIQUE INDEX IF NOT EXISTS sys_attrition_forecasts_uq
  ON sys.sys_attrition_forecasts (attrition_forecast_tenant_id,
     COALESCE(attrition_forecast_unit_id, '00000000-0000-0000-0000-000000000000'::uuid),
     attrition_forecast_computed_on, attrition_forecast_horizon_months, attrition_forecast_method);

COMMENT ON TABLE sys.sys_attrition_forecasts IS
  'ADR-0063 D2, mig 000529: stima delle uscite per tenant o unità, con banda e metodo; la scrive il modello di previsione.';

-- ── 4. Le guardie del tenant (I5) e della decisione (ADR-0063 D3) ───────────────────────────
-- Emendato il 2026-11-28 prima del primo rilascio (revisione di sicurezza della PR #596): ogni
-- collegamento si controlla da sé, e un giudizio sull'uscita nasce proposto. Diventa confermato
-- solo per un aggiornamento che porta chi giudica, e il quando lo scrive il database; un giudizio
-- confermato non si riscrive. Il confronto dei campi è sys.sys_cockpit_campi_cambiati (000528).
-- Emendato il 2026-11-29 (PR #623): chi conferma un giudizio è una persona in forza, e la
-- conferma non cambia il contenuto del giudizio.
CREATE OR REPLACE FUNCTION sys.sys_cockpit_talenti_guardia_tenant() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_tenant uuid; v_altro uuid; v_campi text[];
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) -> (TG_ARGV[0]) IS DISTINCT FROM to_jsonb(OLD) -> (TG_ARGV[0]) THEN
    RAISE EXCEPTION 'cockpit: una riga non cambia tenant' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_TABLE_NAME = 'sys_employment_exit_assessments' THEN
    v_tenant := NEW.exit_assessment_tenant_id;
    SELECT user_tenant_id INTO v_altro FROM sys.sys_users WHERE user_id = NEW.exit_assessment_user_id;
    IF v_altro IS DISTINCT FROM v_tenant THEN
      RAISE EXCEPTION 'cockpit: la persona uscita è di un altro tenant' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.exit_assessment_judged_by IS NOT NULL THEN
      SELECT user_tenant_id INTO v_altro FROM sys.sys_users WHERE user_id = NEW.exit_assessment_judged_by;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la persona che giudica l''uscita è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.exit_assessment_status <> 'PROPOSTA' OR NEW.exit_assessment_judged_by IS NOT NULL
         OR NEW.exit_assessment_judged_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: un giudizio sull''uscita nasce proposto; lo conferma dopo una persona' USING ERRCODE = 'check_violation';
      END IF;
    ELSIF OLD.exit_assessment_status = 'PROPOSTA' THEN
      IF NEW.exit_assessment_status = 'CONFERMATA' THEN
        IF NEW.exit_assessment_judged_by IS NULL THEN
          RAISE EXCEPTION 'cockpit: un giudizio sull''uscita si conferma solo con la persona che giudica' USING ERRCODE = 'check_violation';
        END IF;
        IF NOT sys.sys_cockpit_persona_in_forza(NEW.exit_assessment_judged_by) THEN
          RAISE EXCEPTION 'cockpit: un giudizio sull''uscita lo conferma una persona in forza, non un''utenza di servizio' USING ERRCODE = 'check_violation';
        END IF;
        v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
          ARRAY['exit_assessment_status', 'exit_assessment_judged_by', 'exit_assessment_judged_at'], ARRAY[]::text[]);
        IF cardinality(v_campi) > 0 THEN
          RAISE EXCEPTION 'cockpit: la conferma di un giudizio non ne cambia il contenuto (%)', array_to_string(v_campi, ', ')
            USING ERRCODE = 'check_violation';
        END IF;
        NEW.exit_assessment_judged_at := now();
      ELSIF NEW.exit_assessment_judged_by IS NOT NULL OR NEW.exit_assessment_judged_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: un giudizio non confermato non ha chi l''ha giudicato' USING ERRCODE = 'check_violation';
      END IF;
    ELSE
      v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD), ARRAY[]::text[],
        ARRAY['exit_assessment_judged_by=sys_users.user_id']);
      IF cardinality(v_campi) > 0 THEN
        RAISE EXCEPTION 'cockpit: un giudizio confermato non si riscrive (%)', array_to_string(v_campi, ', ')
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'sys_attrition_forecasts' THEN
    v_tenant := NEW.attrition_forecast_tenant_id;
    IF NEW.attrition_forecast_unit_id IS NOT NULL THEN
      SELECT organization_unit_tenant_id INTO v_altro FROM sys.sys_organization_units
       WHERE organization_unit_id = NEW.attrition_forecast_unit_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: l''unità della stima è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_exit_assessments_guardia_tenant ON sys.sys_employment_exit_assessments;
CREATE TRIGGER sys_exit_assessments_guardia_tenant BEFORE INSERT OR UPDATE ON sys.sys_employment_exit_assessments
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_talenti_guardia_tenant('exit_assessment_tenant_id');
DROP TRIGGER IF EXISTS sys_attrition_forecasts_guardia_tenant ON sys.sys_attrition_forecasts;
CREATE TRIGGER sys_attrition_forecasts_guardia_tenant BEFORE INSERT OR UPDATE ON sys.sys_attrition_forecasts
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_talenti_guardia_tenant('attrition_forecast_tenant_id');

-- ── 5. GDPR: il giudizio parla della persona uscita ─────────────────────────────────────────
INSERT INTO sys.sys_gdpr_data_map (
  gdpr_map_table_schema, gdpr_map_table_name, gdpr_map_subject_fk,
  gdpr_map_data_class, gdpr_map_erasure_strategy, gdpr_map_reference_kind,
  gdpr_map_retention_days, gdpr_map_age_column, gdpr_map_legal_basis
) VALUES
  ('sys', 'sys_employment_exit_assessments', 'exit_assessment_user_id',
   'EVALUATION', 'RETAIN', 'SUBJECT', NULL, NULL,
   'Giudizio sull''uscita della persona (ADR-0063 D3, mig 000529): è un giudizio dell''organizzazione, conservato come le valutazioni per la difesa in giudizio (000186).')
ON CONFLICT (gdpr_map_table_schema, gdpr_map_table_name, gdpr_map_subject_fk) DO NOTHING;

-- ── 6. Le post-condizioni ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n_viste int; n_critiche int;
BEGIN
  -- la vista ha una riga per posizione critica la cui posizione è attiva, né una di più né una di meno
  SELECT count(*) INTO n_viste FROM sys.v_critical_role_coverage_live;
  SELECT count(*) INTO n_critiche FROM sys.sys_critical_positions cp
   WHERE EXISTS (SELECT 1 FROM sys.sys_positions attiva
                  WHERE attiva.position_id = cp.critical_position_position_id AND attiva.position_is_active);
  IF n_viste <> n_critiche THEN
    RAISE EXCEPTION '000529: la copertura dal vivo ha % righe per % posizioni critiche attive', n_viste, n_critiche;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sys.sys_gdpr_data_map
                  WHERE gdpr_map_table_name = 'sys_employment_exit_assessments'
                    AND gdpr_map_subject_fk = 'exit_assessment_user_id') THEN
    RAISE EXCEPTION '000529: il giudizio sulle uscite non è nel registro GDPR';
  END IF;
  RAISE NOTICE '000529: copertura dal vivo su % posizioni critiche attive; giudizi sulle uscite %, stime %.',
    n_critiche, (SELECT count(*) FROM sys.sys_employment_exit_assessments),
    (SELECT count(*) FROM sys.sys_attrition_forecasts);
END $$;

-- Le tabelle nuove sono classificate (000429, I23) e registrate (000062) prima che questo file
-- le crei: se una manca, v_tabelle_non_classificate o il registro della riconciliazione la
-- vedrebbero scoperta dopo il deploy. Si controlla qui, dove la tabella nasce.
DO $$
DECLARE attese text[] := ARRAY['sys_employment_exit_assessments', 'sys_attrition_forecasts']; n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_classificazione_direzione_dato WHERE tabella = ANY (attese);
  IF n <> 2 THEN
    RAISE EXCEPTION '000529: le due tabelle nuove non sono tutte classificate in 000429 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_reconciliation_registry WHERE reconciliation_registry_table_name = ANY (attese);
  IF n <> 2 THEN
    RAISE EXCEPTION '000529: le due tabelle nuove non sono tutte registrate in 000062 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.v_tabelle_non_classificate WHERE tabella = ANY (attese);
  IF n <> 0 THEN
    RAISE EXCEPTION '000529: % tabelle nuove in v_tabelle_non_classificate', n;
  END IF;
END $$;

COMMIT;
