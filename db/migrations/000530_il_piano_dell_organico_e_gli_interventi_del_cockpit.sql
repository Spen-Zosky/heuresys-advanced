-- ============================================================================================
-- 000530 — Il piano dell'organico e gli interventi del cockpit, con il loro esito misurato.
--          (ADR-0063 D3; proposte P-06 e N-05, e la seconda metà della P-03, del documento
--          «Cockpit HR e Organizzazione: proposte strutturali da approvare», approvate da Enzo il
--          2026-11-28)
--
-- IL FATTO. Due cose che il cockpit HRMS_MANAGER mostra e che il database non sa tenere:
--   · il piano dell'organico: quante posizioni e quanto costo ogni unità ha a bilancio per un
--     periodo. Senza, «posizioni coperte» si misura contro ciò che esiste e non contro ciò che si
--     è deciso di avere, e la decisione trimestrale sull'organico non ha un riferimento;
--   · gli interventi: dal cockpit si agisce (risposta di Enzo all'intervista del 28/11), ma niente
--     passa senza la conferma della persona (ADR-0063 D3). L'agente prepara un intervento legato
--     all'allarme che lo ha fatto nascere, la persona lo mette in coda e lo conferma o lo scarta,
--     e a 30 e 90 giorni si misura che cosa è cambiato. `sys_agent_proposals` (000483) non è la
--     casa giusta: scade entro un'ora per vincolo ed è legata a una conversazione.
--
-- CHE COSA CREA. Solo aggiunte; nessuna tabella esistente cambia.
--   · `sys.sys_headcount_plans`: una riga per tenant, unità e periodo, con posizioni e costo a
--     bilancio. Nasce BOZZA, diventa APPROVATO solo con chi e quando (vincolo); un solo piano
--     approvato aperto per unità e inizio del periodo.
--   · `sys.sys_cockpit_interventions`: l'intervento preparato. Strumento e allarme d'origine,
--     piano, effetto atteso, fonti (sempre: ogni risposta porta le sue fonti, ADR-0063), controllo
--     di equità obbligatorio quando tocca persone. Stati PREPARATO, IN_CODA, CONFERMATO,
--     SCARTATO, ESEGUITO, FALLITO: confermato ed eseguito vogliono chi ha confermato e quando,
--     scartato vuole il motivo, eseguito vuole la data. L'esito a 30 e 90 giorni: valore dello
--     strumento a quella data, misurato e non stimato.
--   · Guardie: unità e persone nello stesso tenant della riga (I5); un intervento non si esegue
--     se non è stato confermato.
--
-- I DATI. Le due tabelle nascono vuote: il piano lo scrive la persona che tiene il ruolo, gli
-- interventi li prepara l'agente. Motivo in db/scripts/audit-storia36-empty-tables.txt.
-- CLASSIFICAZIONE E REGISTRO: due tabelle classificate in 000429 e registrate in 000062.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli DROP/ADD, funzioni CREATE OR REPLACE, trigger DROP IF
--   EXISTS e CREATE.
-- ROLLBACK DICHIARATO (le tabelle sono nuove e vuote alla nascita):
--   DROP TABLE sys.sys_cockpit_interventions, sys.sys_headcount_plans;
--   DROP FUNCTION sys.sys_cockpit_azione_guardia();
--   e le righe in 000429, 000062, audit-storia36-empty-tables.txt e faldone/classi.ts.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ── 1. Il piano dell'organico ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_headcount_plans (
  headcount_plan_id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  headcount_plan_tenant_id        uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  headcount_plan_unit_id          uuid NOT NULL REFERENCES sys.sys_organization_units(organization_unit_id) ON DELETE CASCADE,
  headcount_plan_period_start     date NOT NULL,
  headcount_plan_period_end       date NOT NULL,
  headcount_plan_budget_positions integer NOT NULL,
  headcount_plan_budget_cost      numeric(15,2),
  headcount_plan_currency         varchar(3),
  headcount_plan_status           varchar(16) NOT NULL DEFAULT 'BOZZA',
  headcount_plan_note             text,
  headcount_plan_approved_by      uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  headcount_plan_approved_at      timestamptz,
  created_by                      uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  created_at                      timestamptz NOT NULL DEFAULT now(),
  updated_at                      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_headcount_plans DROP CONSTRAINT IF EXISTS sys_headcount_plans_status_check;
ALTER TABLE sys.sys_headcount_plans ADD CONSTRAINT sys_headcount_plans_status_check
  CHECK (headcount_plan_status IN ('BOZZA', 'APPROVATO', 'RITIRATO'));
ALTER TABLE sys.sys_headcount_plans DROP CONSTRAINT IF EXISTS sys_headcount_plans_values_check;
ALTER TABLE sys.sys_headcount_plans ADD CONSTRAINT sys_headcount_plans_values_check
  CHECK (headcount_plan_period_end >= headcount_plan_period_start
     AND headcount_plan_budget_positions >= 0
     AND (headcount_plan_budget_cost IS NULL OR headcount_plan_budget_cost >= 0)
     AND ((headcount_plan_budget_cost IS NULL) = (headcount_plan_currency IS NULL)));
-- approvato vuol dire: chi e quando
ALTER TABLE sys.sys_headcount_plans DROP CONSTRAINT IF EXISTS sys_headcount_plans_approved_check;
ALTER TABLE sys.sys_headcount_plans ADD CONSTRAINT sys_headcount_plans_approved_check
  CHECK (headcount_plan_status <> 'APPROVATO'
      OR (headcount_plan_approved_by IS NOT NULL AND headcount_plan_approved_at IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS sys_headcount_plans_one_approved_uq
  ON sys.sys_headcount_plans (headcount_plan_tenant_id, headcount_plan_unit_id, headcount_plan_period_start)
  WHERE headcount_plan_status = 'APPROVATO';
CREATE INDEX IF NOT EXISTS sys_headcount_plans_tenant_idx
  ON sys.sys_headcount_plans (headcount_plan_tenant_id, headcount_plan_period_start DESC);

DROP TRIGGER IF EXISTS sys_headcount_plans_set_updated_at ON sys.sys_headcount_plans;
CREATE TRIGGER sys_headcount_plans_set_updated_at BEFORE UPDATE ON sys.sys_headcount_plans
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_headcount_plans IS
  'ADR-0063 D3, mig 000530: piano dell''organico per unità e periodo (posizioni e costo a bilancio); approvato solo con chi e quando.';

-- ── 2. Gli interventi del cockpit ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_interventions (
  cockpit_intervention_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_intervention_tenant_id       uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_intervention_indicator_id    uuid NOT NULL REFERENCES sys.sys_cockpit_indicators(cockpit_indicator_id) ON DELETE RESTRICT,
  cockpit_intervention_snapshot_id     uuid REFERENCES sys.sys_cockpit_indicator_snapshots(cockpit_snapshot_id) ON DELETE SET NULL,
  cockpit_intervention_alert_level     varchar(16),
  cockpit_intervention_agent_code      varchar(64) NOT NULL,
  cockpit_intervention_title           varchar(200) NOT NULL,
  cockpit_intervention_plan            text NOT NULL,
  cockpit_intervention_expected_effect text NOT NULL,
  cockpit_intervention_sources         text NOT NULL,
  cockpit_intervention_affects_people  boolean NOT NULL,
  cockpit_intervention_equity_check    text,
  cockpit_intervention_status          varchar(16) NOT NULL DEFAULT 'PREPARATO',
  cockpit_intervention_queued_by       uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  cockpit_intervention_queued_at       timestamptz,
  cockpit_intervention_decided_by      uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  cockpit_intervention_decided_at      timestamptz,
  cockpit_intervention_reject_reason   text,
  cockpit_intervention_executed_at     timestamptz,
  cockpit_intervention_failure_reason  text,
  cockpit_intervention_baseline_value  numeric(18,4),
  cockpit_intervention_outcome_30d     numeric(18,4),
  cockpit_intervention_outcome_30d_on  date,
  cockpit_intervention_outcome_90d     numeric(18,4),
  cockpit_intervention_outcome_90d_on  date,
  cockpit_intervention_outcome_note    text,
  created_at                           timestamptz NOT NULL DEFAULT now(),
  updated_at                           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_status_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_status_check
  CHECK (cockpit_intervention_status IN ('PREPARATO', 'IN_CODA', 'CONFERMATO', 'SCARTATO', 'ESEGUITO', 'FALLITO'));
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_level_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_level_check
  CHECK (cockpit_intervention_alert_level IS NULL
      OR cockpit_intervention_alert_level IN ('AVVISO', 'ATTENZIONE', 'INFORMAZIONE'));
-- ogni intervento porta le sue fonti, e quello che tocca persone porta il controllo di equità
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_text_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_text_check
  CHECK (length(btrim(cockpit_intervention_title)) > 0
     AND length(btrim(cockpit_intervention_plan)) > 0
     AND length(btrim(cockpit_intervention_expected_effect)) > 0
     AND length(btrim(cockpit_intervention_sources)) > 0
     AND (NOT cockpit_intervention_affects_people
          OR (cockpit_intervention_equity_check IS NOT NULL
              AND length(btrim(cockpit_intervention_equity_check)) > 0)));
-- in coda vuol dire chi e quando
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_queued_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_queued_check
  CHECK (cockpit_intervention_status = 'PREPARATO' OR cockpit_intervention_queued_at IS NOT NULL);
-- confermato, eseguito o fallito vogliono la conferma della persona (ADR-0063 D3)
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_decided_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_decided_check
  CHECK (cockpit_intervention_status NOT IN ('CONFERMATO', 'ESEGUITO', 'FALLITO', 'SCARTATO')
      OR (cockpit_intervention_decided_by IS NOT NULL AND cockpit_intervention_decided_at IS NOT NULL));
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_reject_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_reject_check
  CHECK (cockpit_intervention_status <> 'SCARTATO'
      OR (cockpit_intervention_reject_reason IS NOT NULL AND length(btrim(cockpit_intervention_reject_reason)) > 0));
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_executed_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_executed_check
  CHECK ((cockpit_intervention_status IN ('ESEGUITO', 'FALLITO')) = (cockpit_intervention_executed_at IS NOT NULL)
     AND (cockpit_intervention_status <> 'FALLITO'
          OR (cockpit_intervention_failure_reason IS NOT NULL AND length(btrim(cockpit_intervention_failure_reason)) > 0)));
-- l'esito si misura solo dopo l'esecuzione, e con la sua data
ALTER TABLE sys.sys_cockpit_interventions DROP CONSTRAINT IF EXISTS sys_cockpit_interventions_outcome_check;
ALTER TABLE sys.sys_cockpit_interventions ADD CONSTRAINT sys_cockpit_interventions_outcome_check
  CHECK ((cockpit_intervention_outcome_30d IS NULL) = (cockpit_intervention_outcome_30d_on IS NULL)
     AND (cockpit_intervention_outcome_90d IS NULL) = (cockpit_intervention_outcome_90d_on IS NULL)
     AND ((cockpit_intervention_outcome_30d IS NULL AND cockpit_intervention_outcome_90d IS NULL)
          OR cockpit_intervention_status = 'ESEGUITO'));

CREATE INDEX IF NOT EXISTS sys_cockpit_interventions_queue_idx
  ON sys.sys_cockpit_interventions (cockpit_intervention_tenant_id, cockpit_intervention_status, created_at DESC);
CREATE INDEX IF NOT EXISTS sys_cockpit_interventions_indicator_idx
  ON sys.sys_cockpit_interventions (cockpit_intervention_indicator_id);

DROP TRIGGER IF EXISTS sys_cockpit_interventions_set_updated_at ON sys.sys_cockpit_interventions;
CREATE TRIGGER sys_cockpit_interventions_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_interventions
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_cockpit_interventions IS
  'ADR-0063 D3, mig 000530: interventi preparati dall''agente dal cockpit, confermati o scartati dalla persona, con l''esito misurato a 30 e 90 giorni.';

-- ── 3. Le guardie ───────────────────────────────────────────────────────────────────────────
-- Unità e persone nello stesso tenant della riga (I5); un intervento si esegue solo se era
-- confermato, e una decisione presa non torna indietro.
CREATE OR REPLACE FUNCTION sys.sys_cockpit_azione_guardia() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_tenant uuid; v_persone uuid[]; v_altro uuid; v_cosa text;
BEGIN
  IF TG_TABLE_NAME = 'sys_headcount_plans' THEN
    v_tenant := NEW.headcount_plan_tenant_id;
    SELECT organization_unit_tenant_id INTO v_altro FROM sys.sys_organization_units
     WHERE organization_unit_id = NEW.headcount_plan_unit_id;
    IF v_altro IS NOT NULL AND v_altro <> v_tenant THEN
      RAISE EXCEPTION 'cockpit: l''unità del piano è di un altro tenant' USING ERRCODE = 'check_violation';
    END IF;
    v_persone := ARRAY[NEW.headcount_plan_approved_by, NEW.created_by];
    v_cosa := 'una persona del piano';
  ELSE
    v_tenant := NEW.cockpit_intervention_tenant_id;
    v_persone := ARRAY[NEW.cockpit_intervention_queued_by, NEW.cockpit_intervention_decided_by];
    v_cosa := 'una persona dell''intervento';
    IF TG_OP = 'UPDATE' THEN
      IF NEW.cockpit_intervention_status IN ('ESEGUITO', 'FALLITO')
         AND OLD.cockpit_intervention_status NOT IN ('CONFERMATO', 'ESEGUITO', 'FALLITO') THEN
        RAISE EXCEPTION 'cockpit: un intervento si esegue solo dopo la conferma (era %)', OLD.cockpit_intervention_status
          USING ERRCODE = 'check_violation';
      END IF;
      IF OLD.cockpit_intervention_status IN ('SCARTATO', 'ESEGUITO', 'FALLITO')
         AND NEW.cockpit_intervention_status IS DISTINCT FROM OLD.cockpit_intervention_status THEN
        RAISE EXCEPTION 'cockpit: un intervento % non cambia più stato', OLD.cockpit_intervention_status
          USING ERRCODE = 'check_violation';
      END IF;
    ELSIF NEW.cockpit_intervention_status IN ('ESEGUITO', 'FALLITO') THEN
      RAISE EXCEPTION 'cockpit: un intervento nasce preparato, non eseguito' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  SELECT u.user_tenant_id INTO v_altro
    FROM unnest(v_persone) AS p(id) JOIN sys.sys_users u ON u.user_id = p.id
   WHERE u.user_tenant_id <> v_tenant LIMIT 1;
  IF v_altro IS NOT NULL THEN
    RAISE EXCEPTION 'cockpit: % è di un altro tenant', v_cosa USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_headcount_plans_guardia ON sys.sys_headcount_plans;
CREATE TRIGGER sys_headcount_plans_guardia BEFORE INSERT OR UPDATE ON sys.sys_headcount_plans
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_azione_guardia();
DROP TRIGGER IF EXISTS sys_cockpit_interventions_guardia ON sys.sys_cockpit_interventions;
CREATE TRIGGER sys_cockpit_interventions_guardia BEFORE INSERT OR UPDATE ON sys.sys_cockpit_interventions
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_azione_guardia();

-- ── 4. La post-condizione ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_trigger
   WHERE tgname IN ('sys_headcount_plans_guardia', 'sys_cockpit_interventions_guardia') AND NOT tgisinternal;
  IF n <> 2 THEN
    RAISE EXCEPTION '000530: attese 2 guardie, trovate %', n;
  END IF;
  RAISE NOTICE '000530: piani dell''organico %, interventi del cockpit %.',
    (SELECT count(*) FROM sys.sys_headcount_plans), (SELECT count(*) FROM sys.sys_cockpit_interventions);
END $$;

COMMIT;
