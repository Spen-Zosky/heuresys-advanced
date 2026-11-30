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
--   · Guardie: unità, persone e fotografia nello stesso tenant della riga (I5); un piano nasce in
--     bozza e un intervento preparato, li decide solo una persona, e una decisione presa non si
--     riscrive; un intervento non si esegue se non è stato confermato (ADR-0063 D3).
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
-- Emendato il 2026-11-28 prima del primo rilascio, dopo la revisione di sicurezza della PR #596:
-- un intervento poteva nascere già confermato, chi e quando aveva deciso si potevano riscrivere
-- e la fotografia d'origine poteva essere di un altro tenant. Ora il database garantisce la
-- conferma della persona (ADR-0063 D3):
--   · unità, persone e fotografia stanno nello stesso tenant della riga, e la fotografia parla
--     dello stesso strumento dell'intervento (I5); una riga non cambia tenant;
--   · un piano nasce in bozza e un intervento nasce preparato o in coda, senza nessuna decisione;
--   · un piano si approva, un intervento si conferma o si scarta, solo con la persona che decide;
--     il quando lo scrive il database, e così l'ora della messa in coda e dell'esecuzione;
--   · le strade sono queste e non altre: preparato e in coda si scambiano; da lì si conferma o si
--     scarta; solo un confermato si esegue o fallisce; scartato, eseguito e fallito sono finali;
--   · una decisione presa non si riscrive: dopo la conferma restano liberi solo lo stato verso
--     l'esecuzione e, dopo l'esecuzione, la misura dell'esito; un piano approvato si ritira
--     soltanto. Il confronto dei campi è sys.sys_cockpit_campi_cambiati (000528).
--   · emendato il 2026-11-29 (PR #623, revisione indipendente): chi approva, conferma, scarta o
--     mette in coda è una persona in forza (sys.sys_cockpit_persona_in_forza, 000528); nel passaggio
--     alla decisione cambiano solo stato, chi decide, quando e il motivo dello scarto; chi ha messo
--     in coda un intervento non si riscrive.
CREATE OR REPLACE FUNCTION sys.sys_cockpit_azione_guardia() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_tenant uuid; v_persone uuid[]; v_altro uuid; v_altro_ind uuid; v_campi text[];
        v_vecchio text; v_nuovo text;
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) -> (TG_ARGV[0]) IS DISTINCT FROM to_jsonb(OLD) -> (TG_ARGV[0]) THEN
    RAISE EXCEPTION 'cockpit: una riga non cambia tenant' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_TABLE_NAME = 'sys_headcount_plans' THEN
    v_tenant := NEW.headcount_plan_tenant_id;
    SELECT organization_unit_tenant_id INTO v_altro FROM sys.sys_organization_units
     WHERE organization_unit_id = NEW.headcount_plan_unit_id;
    IF v_altro IS DISTINCT FROM v_tenant THEN
      RAISE EXCEPTION 'cockpit: l''unità del piano è di un altro tenant' USING ERRCODE = 'check_violation';
    END IF;
    v_persone := ARRAY[NEW.headcount_plan_approved_by, NEW.created_by];
    v_nuovo := NEW.headcount_plan_status;
    IF TG_OP = 'INSERT' THEN
      IF v_nuovo <> 'BOZZA' OR NEW.headcount_plan_approved_by IS NOT NULL OR NEW.headcount_plan_approved_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: un piano dell''organico nasce in bozza; lo approva dopo una persona' USING ERRCODE = 'check_violation';
      END IF;
    ELSE
      v_vecchio := OLD.headcount_plan_status;
      IF v_vecchio = 'BOZZA' THEN
        IF v_nuovo = 'APPROVATO' THEN
          IF NEW.headcount_plan_approved_by IS NULL THEN
            RAISE EXCEPTION 'cockpit: un piano si approva solo con la persona che lo approva' USING ERRCODE = 'check_violation';
          END IF;
          IF NOT sys.sys_cockpit_persona_in_forza(NEW.headcount_plan_approved_by) THEN
            RAISE EXCEPTION 'cockpit: un piano lo approva una persona in forza, non un''utenza di servizio' USING ERRCODE = 'check_violation';
          END IF;
          v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
            ARRAY['headcount_plan_status', 'headcount_plan_approved_by', 'headcount_plan_approved_at'], ARRAY[]::text[]);
          IF cardinality(v_campi) > 0 THEN
            RAISE EXCEPTION 'cockpit: l''approvazione di un piano non ne cambia il contenuto (%)', array_to_string(v_campi, ', ')
              USING ERRCODE = 'check_violation';
          END IF;
          NEW.headcount_plan_approved_at := now();
        ELSIF NEW.headcount_plan_approved_by IS NOT NULL OR NEW.headcount_plan_approved_at IS NOT NULL THEN
          RAISE EXCEPTION 'cockpit: un piano non approvato non ha chi l''ha approvato' USING ERRCODE = 'check_violation';
        END IF;
      ELSE
        IF v_vecchio = 'RITIRATO' AND v_nuovo <> 'RITIRATO' OR v_nuovo = 'BOZZA' THEN
          RAISE EXCEPTION 'cockpit: un piano % non torna %', lower(v_vecchio), lower(v_nuovo) USING ERRCODE = 'check_violation';
        END IF;
        v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
          CASE WHEN v_vecchio = 'APPROVATO' THEN ARRAY['headcount_plan_status', 'headcount_plan_note']
               ELSE ARRAY['headcount_plan_note'] END,
          ARRAY['headcount_plan_approved_by=sys_users.user_id', 'created_by=sys_users.user_id']);
        IF cardinality(v_campi) > 0 THEN
          RAISE EXCEPTION 'cockpit: un piano % non si riscrive (%)', lower(v_vecchio), array_to_string(v_campi, ', ')
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    END IF;

  ELSE
    v_tenant := NEW.cockpit_intervention_tenant_id;
    v_persone := ARRAY[NEW.cockpit_intervention_queued_by, NEW.cockpit_intervention_decided_by];
    IF NEW.cockpit_intervention_snapshot_id IS NOT NULL THEN
      SELECT cockpit_snapshot_tenant_id, cockpit_snapshot_indicator_id INTO v_altro, v_altro_ind
        FROM sys.sys_cockpit_indicator_snapshots WHERE cockpit_snapshot_id = NEW.cockpit_intervention_snapshot_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la fotografia dell''intervento è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF v_altro_ind IS DISTINCT FROM NEW.cockpit_intervention_indicator_id THEN
        RAISE EXCEPTION 'cockpit: la fotografia dell''intervento è di un altro strumento' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    v_nuovo := NEW.cockpit_intervention_status;
    IF TG_OP = 'INSERT' THEN
      IF v_nuovo NOT IN ('PREPARATO', 'IN_CODA')
         OR NEW.cockpit_intervention_decided_by IS NOT NULL OR NEW.cockpit_intervention_decided_at IS NOT NULL
         OR NEW.cockpit_intervention_reject_reason IS NOT NULL OR NEW.cockpit_intervention_executed_at IS NOT NULL
         OR NEW.cockpit_intervention_failure_reason IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: un intervento nasce preparato o in coda, senza nessuna decisione' USING ERRCODE = 'check_violation';
      END IF;
      IF v_nuovo = 'IN_CODA' THEN
        IF NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_intervention_queued_by) THEN
          RAISE EXCEPTION 'cockpit: un intervento lo mette in coda una persona in forza' USING ERRCODE = 'check_violation';
        END IF;
        NEW.cockpit_intervention_queued_at := now();
      ELSIF NEW.cockpit_intervention_queued_by IS NOT NULL OR NEW.cockpit_intervention_queued_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: un intervento preparato non è in coda' USING ERRCODE = 'check_violation';
      END IF;
    ELSE
      v_vecchio := OLD.cockpit_intervention_status;
      IF v_vecchio IN ('PREPARATO', 'IN_CODA') THEN
        IF v_nuovo IN ('ESEGUITO', 'FALLITO') THEN
          RAISE EXCEPTION 'cockpit: un intervento si esegue solo dopo la conferma (era %)', v_vecchio
            USING ERRCODE = 'check_violation';
        END IF;
        IF v_nuovo IN ('CONFERMATO', 'SCARTATO') THEN
          IF NEW.cockpit_intervention_decided_by IS NULL THEN
            RAISE EXCEPTION 'cockpit: un intervento si conferma o si scarta solo con la persona che decide'
              USING ERRCODE = 'check_violation';
          END IF;
          IF NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_intervention_decided_by) THEN
            RAISE EXCEPTION 'cockpit: un intervento lo decide una persona in forza, non un''utenza di servizio'
              USING ERRCODE = 'check_violation';
          END IF;
          -- la decisione vale per ciò che la persona ha visto: nel passaggio cambiano solo stato,
          -- chi decide, quando e, per lo scarto, il motivo
          v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
            ARRAY['cockpit_intervention_status', 'cockpit_intervention_decided_by', 'cockpit_intervention_decided_at',
                  'cockpit_intervention_queued_at', 'cockpit_intervention_reject_reason'], ARRAY[]::text[]);
          IF cardinality(v_campi) > 0 THEN
            RAISE EXCEPTION 'cockpit: la decisione su un intervento non ne cambia il contenuto (%)', array_to_string(v_campi, ', ')
              USING ERRCODE = 'check_violation';
          END IF;
          NEW.cockpit_intervention_decided_at := now();
          IF OLD.cockpit_intervention_queued_at IS NULL THEN
            NEW.cockpit_intervention_queued_at := now();
          ELSE
            NEW.cockpit_intervention_queued_at := OLD.cockpit_intervention_queued_at;
          END IF;
        ELSIF NEW.cockpit_intervention_decided_by IS NOT NULL OR NEW.cockpit_intervention_decided_at IS NOT NULL
           OR NEW.cockpit_intervention_reject_reason IS NOT NULL THEN
          RAISE EXCEPTION 'cockpit: un intervento non deciso non ha chi l''ha deciso' USING ERRCODE = 'check_violation';
        ELSIF v_nuovo = 'IN_CODA' THEN
          IF v_vecchio = 'PREPARATO' THEN
            IF NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_intervention_queued_by) THEN
              RAISE EXCEPTION 'cockpit: un intervento lo mette in coda una persona in forza' USING ERRCODE = 'check_violation';
            END IF;
            NEW.cockpit_intervention_queued_at := now();
          ELSE
            -- resta in coda: chi l'ha messo in coda non si riscrive; diventa vuoto solo se la persona
            -- non c'è più (ON DELETE SET NULL)
            IF NEW.cockpit_intervention_queued_by IS DISTINCT FROM OLD.cockpit_intervention_queued_by
               AND NOT (NEW.cockpit_intervention_queued_by IS NULL
                        AND NOT EXISTS (SELECT 1 FROM sys.sys_users WHERE user_id = OLD.cockpit_intervention_queued_by)) THEN
              RAISE EXCEPTION 'cockpit: chi ha messo in coda un intervento non cambia' USING ERRCODE = 'check_violation';
            END IF;
            NEW.cockpit_intervention_queued_at := OLD.cockpit_intervention_queued_at;
          END IF;
        ELSE
          -- torna preparato: esce dalla coda
          NEW.cockpit_intervention_queued_by := NULL;
          NEW.cockpit_intervention_queued_at := NULL;
        END IF;
        IF NEW.cockpit_intervention_executed_at IS NOT NULL OR NEW.cockpit_intervention_failure_reason IS NOT NULL THEN
          RAISE EXCEPTION 'cockpit: un intervento non confermato non ha esecuzione' USING ERRCODE = 'check_violation';
        END IF;
      ELSIF v_vecchio = 'CONFERMATO' THEN
        IF v_nuovo NOT IN ('CONFERMATO', 'ESEGUITO', 'FALLITO') THEN
          RAISE EXCEPTION 'cockpit: un intervento confermato si esegue o fallisce, non torna %', lower(v_nuovo)
            USING ERRCODE = 'check_violation';
        END IF;
        IF v_nuovo <> 'CONFERMATO' THEN
          NEW.cockpit_intervention_executed_at := now();
        END IF;
        v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
          ARRAY['cockpit_intervention_status', 'cockpit_intervention_executed_at',
                'cockpit_intervention_failure_reason', 'cockpit_intervention_baseline_value'],
          ARRAY['cockpit_intervention_queued_by=sys_users.user_id',
                'cockpit_intervention_decided_by=sys_users.user_id',
                'cockpit_intervention_snapshot_id=sys_cockpit_indicator_snapshots.cockpit_snapshot_id']);
        IF cardinality(v_campi) > 0 THEN
          RAISE EXCEPTION 'cockpit: un intervento confermato non si riscrive (%)', array_to_string(v_campi, ', ')
            USING ERRCODE = 'check_violation';
        END IF;
      ELSE
        IF v_nuovo IS DISTINCT FROM v_vecchio THEN
          RAISE EXCEPTION 'cockpit: un intervento % non cambia più stato', lower(v_vecchio) USING ERRCODE = 'check_violation';
        END IF;
        v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
          CASE WHEN v_vecchio = 'ESEGUITO'
               THEN ARRAY['cockpit_intervention_outcome_30d', 'cockpit_intervention_outcome_30d_on',
                          'cockpit_intervention_outcome_90d', 'cockpit_intervention_outcome_90d_on',
                          'cockpit_intervention_outcome_note']
               ELSE ARRAY[]::text[] END,
          ARRAY['cockpit_intervention_queued_by=sys_users.user_id',
                'cockpit_intervention_decided_by=sys_users.user_id',
                'cockpit_intervention_snapshot_id=sys_cockpit_indicator_snapshots.cockpit_snapshot_id']);
        IF cardinality(v_campi) > 0 THEN
          RAISE EXCEPTION 'cockpit: un intervento % non si riscrive (%)', lower(v_vecchio), array_to_string(v_campi, ', ')
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    END IF;
  END IF;

  SELECT u.user_tenant_id INTO v_altro
    FROM unnest(v_persone) AS p(id) JOIN sys.sys_users u ON u.user_id = p.id
   WHERE u.user_tenant_id <> v_tenant LIMIT 1;
  IF v_altro IS NOT NULL THEN
    RAISE EXCEPTION 'cockpit: una persona % è di un altro tenant',
      CASE WHEN TG_TABLE_NAME = 'sys_headcount_plans' THEN 'del piano' ELSE 'dell''intervento' END
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_headcount_plans_guardia ON sys.sys_headcount_plans;
CREATE TRIGGER sys_headcount_plans_guardia BEFORE INSERT OR UPDATE ON sys.sys_headcount_plans
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_azione_guardia('headcount_plan_tenant_id');
DROP TRIGGER IF EXISTS sys_cockpit_interventions_guardia ON sys.sys_cockpit_interventions;
CREATE TRIGGER sys_cockpit_interventions_guardia BEFORE INSERT OR UPDATE ON sys.sys_cockpit_interventions
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_azione_guardia('cockpit_intervention_tenant_id');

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

-- Le tabelle nuove sono classificate (000429, I23) e registrate (000062) prima che questo file
-- le crei: se una manca, v_tabelle_non_classificate o il registro della riconciliazione la
-- vedrebbero scoperta dopo il deploy. Si controlla qui, dove la tabella nasce.
DO $$
DECLARE attese text[] := ARRAY['sys_headcount_plans', 'sys_cockpit_interventions']; n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_classificazione_direzione_dato WHERE tabella = ANY (attese);
  IF n <> 2 THEN
    RAISE EXCEPTION '000530: le due tabelle nuove non sono tutte classificate in 000429 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_reconciliation_registry WHERE reconciliation_registry_table_name = ANY (attese);
  IF n <> 2 THEN
    RAISE EXCEPTION '000530: le due tabelle nuove non sono tutte registrate in 000062 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.v_tabelle_non_classificate WHERE tabella = ANY (attese);
  IF n <> 0 THEN
    RAISE EXCEPTION '000530: % tabelle nuove in v_tabelle_non_classificate', n;
  END IF;
END $$;

COMMIT;
