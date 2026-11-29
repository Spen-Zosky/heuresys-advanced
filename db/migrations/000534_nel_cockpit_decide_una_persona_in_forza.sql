-- ============================================================================================
-- 000534 — Nel cockpit decide una persona in forza, e decide ciò che ha visto.
--          (ADR-0063 D3; revisione indipendente della PR #615, 2026-11-28)
--
-- IL FATTO. Le 000528-000530 (PR #596 e #615) fanno nascere le soglie, gli interventi, i piani
-- dell'organico e i giudizi sulle uscite senza decisione, e rendono immutabile una decisione
-- presa. La revisione indipendente della #615 ha visto dal vivo quattro lacune:
--   1. chi decide può essere un'utenza di servizio (SERVICE) o disattivata: le guardie
--      controllavano il tenant, non che fosse una persona;
--   2. la conferma poteva riscrivere ciò che confermava: «stato = CONFERMATO, piano = altro
--      testo» passava, e restava confermato un piano che la persona non aveva visto;
--   3. la cancellazione della persona che ha deciso falliva sui vincoli (chi ha deciso non
--      vuoto) invece di essere un freno dichiarato;
--   4. il registro dei riconoscimenti degli allarmi rifiutava l'aggiornamento ma non la
--      cancellazione: «solo in aggiunta» valeva a metà.
-- In più il database garantiva la forma, non l'autore: il ruolo degli agenti (heuresys_agenti,
-- deploy/postgres/ruolo-agenti.sql) poteva scrivere una conferma a nome di chiunque. Gli agenti
-- preparano, le persone decidono (ADR-0063 D3): quel ruolo perde l'aggiornamento e la
-- cancellazione sulle tabelle delle decisioni.
-- E la vista della copertura dei ruoli critici dal vivo (000529) conta le sole posizioni
-- attive, come la rotta dell'API dopo la PR #614.
--
-- PERCHÉ UN FILE NUOVO. Le 000528-000530 sono in produzione: le funzioni si sostituiscono qui
-- (CREATE OR REPLACE), i trigger si ricreano qui, e a ogni deploy la catena le riapplica nello
-- stesso ordine, quindi lo stato finale è sempre quello di questo file.
--
-- CHE COSA CAMBIA. Nessuna tabella nuova, nessuna riga di business.
--   · sys.sys_cockpit_persona_in_forza(uuid): la regola di personaInForza
--     (apps/api/src/lib/scope/persone.ts): non SERVICE, non DEACTIVATED, non cessata.
--   · Le tre guardie (sys_cockpit_guardia_tenant, sys_cockpit_talenti_guardia_tenant,
--     sys_cockpit_azione_guardia): chi approva, conferma, scarta, giudica, mette in coda o
--     riconosce un allarme è una persona in forza; nel passaggio alla decisione cambiano solo
--     stato, chi decide, quando e il motivo dello scarto.
--   · Il registro dei riconoscimenti non si cancella a mano; segue solo le cancellazioni a
--     valle (il tenant o lo strumento che se ne va), che arrivano da un vincolo dentro un altro
--     trigger (pg_trigger_depth() > 1).
--   · Chi ha deciso un giudizio, un piano o un intervento: chiave da SET NULL a RESTRICT.
--   · v_critical_role_coverage_live: solo le posizioni critiche la cui posizione è attiva.
--   · heuresys_agenti: niente UPDATE e DELETE su soglie, giudizi, piani e interventi; niente
--     INSERT, UPDATE e DELETE sui riconoscimenti. Le stesse revoche in ruolo-agenti.sql.
--
-- CLASSIFICAZIONE E REGISTRO: nessuna tabella nuova, niente da aggiungere in 000429 e 000062.
-- IDEMPOTENTE: funzioni CREATE OR REPLACE, trigger DROP IF EXISTS e CREATE, chiavi sostituite
--   solo se diverse, revoche ripetibili.
-- ROLLBACK DICHIARATO: riapplicare le 000528-000530 riporta le funzioni, i trigger e la vista di
--   prima; le chiavi tornano SET NULL con
--   ALTER TABLE ... DROP CONSTRAINT <nome>_fk; ADD ... ON DELETE SET NULL; i privilegi con
--   GRANT UPDATE, DELETE ON <tabella> TO heuresys_agenti; DROP FUNCTION sys.sys_cockpit_persona_in_forza(uuid).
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

-- ── 1. Chi decide è una persona in forza ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sys.sys_cockpit_persona_in_forza(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM sys.sys_users u
     WHERE u.user_id = p_user
       AND u.user_type IS DISTINCT FROM 'SERVICE'
       AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
       AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ue
                        WHERE ue.user_employment_user_id = u.user_id
                          AND ue.user_employment_termination_date <= current_date))
$$;
COMMENT ON FUNCTION sys.sys_cockpit_persona_in_forza(uuid) IS
  '000534: vero se l''utenza è una persona in forza oggi (non SERVICE, non DEACTIVATED, non cessata). Chi approva, conferma, giudica, mette in coda o riconosce nel cockpit deve esserlo.';

-- ── 2. Il registro dei riconoscimenti non si riscrive e non si cancella ─────────────────────
CREATE OR REPLACE FUNCTION sys.sys_cockpit_alert_acks_solo_aggiunta() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_campi text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF pg_trigger_depth() <= 1 THEN
      RAISE EXCEPTION 'sys_cockpit_alert_acks: il registro dei riconoscimenti non si cancella (riga %)', OLD.cockpit_alert_ack_id
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD), ARRAY[]::text[],
    ARRAY['cockpit_alert_ack_user_id=sys_users.user_id',
          'cockpit_alert_ack_snapshot_id=sys_cockpit_indicator_snapshots.cockpit_snapshot_id']);
  IF cardinality(v_campi) > 0 THEN
    RAISE EXCEPTION 'sys_cockpit_alert_acks: il registro dei riconoscimenti non si riscrive (riga %: %)',
      OLD.cockpit_alert_ack_id, array_to_string(v_campi, ', ') USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_alert_acks_solo_aggiunta ON sys.sys_cockpit_alert_acks;
CREATE TRIGGER sys_cockpit_alert_acks_solo_aggiunta BEFORE UPDATE OR DELETE ON sys.sys_cockpit_alert_acks
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_alert_acks_solo_aggiunta();

-- ── 3. La guardia delle soglie, delle fotografie e dei riconoscimenti (000528) ──────────────
CREATE OR REPLACE FUNCTION sys.sys_cockpit_guardia_tenant() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_tenant uuid; v_indicatore uuid; v_altro uuid; v_altro_ind uuid; v_campi text[];
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) -> (TG_ARGV[0]) IS DISTINCT FROM to_jsonb(OLD) -> (TG_ARGV[0]) THEN
    RAISE EXCEPTION 'cockpit: una riga non cambia tenant' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_TABLE_NAME = 'sys_cockpit_indicator_snapshots' THEN
    v_tenant := NEW.cockpit_snapshot_tenant_id;
    v_indicatore := NEW.cockpit_snapshot_indicator_id;
    IF NEW.cockpit_snapshot_unit_id IS NOT NULL THEN
      SELECT organization_unit_tenant_id INTO v_altro FROM sys.sys_organization_units
       WHERE organization_unit_id = NEW.cockpit_snapshot_unit_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: l''unità della fotografia è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.cockpit_snapshot_threshold_id IS NOT NULL THEN
      SELECT cockpit_threshold_tenant_id, cockpit_threshold_indicator_id INTO v_altro, v_altro_ind
        FROM sys.sys_cockpit_thresholds WHERE cockpit_threshold_id = NEW.cockpit_snapshot_threshold_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la soglia della fotografia è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF v_altro_ind IS DISTINCT FROM v_indicatore THEN
        RAISE EXCEPTION 'cockpit: la soglia della fotografia è di un altro strumento' USING ERRCODE = 'check_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'sys_cockpit_thresholds' THEN
    v_tenant := NEW.cockpit_threshold_tenant_id;
    IF NEW.cockpit_threshold_approved_by IS NOT NULL THEN
      SELECT user_tenant_id INTO v_altro FROM sys.sys_users WHERE user_id = NEW.cockpit_threshold_approved_by;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la persona che approva la soglia è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.cockpit_threshold_status <> 'PROPOSTA' OR NEW.cockpit_threshold_approved_by IS NOT NULL
         OR NEW.cockpit_threshold_approved_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: una soglia nasce proposta; si approva dopo, da una persona' USING ERRCODE = 'check_violation';
      END IF;
    ELSIF OLD.cockpit_threshold_status = 'PROPOSTA' THEN
      IF NEW.cockpit_threshold_status = 'APPROVATA' THEN
        IF NEW.cockpit_threshold_approved_by IS NULL THEN
          RAISE EXCEPTION 'cockpit: una soglia si approva solo con la persona che la approva' USING ERRCODE = 'check_violation';
        END IF;
        IF NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_threshold_approved_by) THEN
          RAISE EXCEPTION 'cockpit: una soglia la approva una persona in forza, non un''utenza di servizio' USING ERRCODE = 'check_violation';
        END IF;
        NEW.cockpit_threshold_approved_at := now();
      ELSIF NEW.cockpit_threshold_approved_by IS NOT NULL OR NEW.cockpit_threshold_approved_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: una soglia non approvata non ha chi l''ha approvata' USING ERRCODE = 'check_violation';
      END IF;
      -- la decisione vale per ciò che la persona ha visto: nel passaggio cambiano solo stato,
      -- chi decide, quando e la fine della validità
      IF NEW.cockpit_threshold_status <> 'PROPOSTA' THEN
        v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
          ARRAY['cockpit_threshold_status', 'cockpit_threshold_approved_by', 'cockpit_threshold_approved_at',
                'cockpit_threshold_valid_to'], ARRAY[]::text[]);
        IF cardinality(v_campi) > 0 THEN
          RAISE EXCEPTION 'cockpit: la decisione su una soglia non ne cambia il contenuto (%)', array_to_string(v_campi, ', ')
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    ELSE
      IF OLD.cockpit_threshold_status = 'RITIRATA' AND NEW.cockpit_threshold_status <> 'RITIRATA' THEN
        RAISE EXCEPTION 'cockpit: una soglia ritirata non torna in vigore' USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.cockpit_threshold_status = 'PROPOSTA' THEN
        RAISE EXCEPTION 'cockpit: una soglia decisa non torna proposta' USING ERRCODE = 'check_violation';
      END IF;
      v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
        CASE WHEN OLD.cockpit_threshold_status = 'APPROVATA'
             THEN ARRAY['cockpit_threshold_status', 'cockpit_threshold_valid_to'] ELSE ARRAY[]::text[] END,
        ARRAY['cockpit_threshold_approved_by=sys_users.user_id']);
      IF cardinality(v_campi) > 0 THEN
        RAISE EXCEPTION 'cockpit: una soglia % non si riscrive (%)', lower(OLD.cockpit_threshold_status),
          array_to_string(v_campi, ', ') USING ERRCODE = 'check_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'sys_cockpit_alert_acks' THEN
    v_tenant := NEW.cockpit_alert_ack_tenant_id;
    IF NEW.cockpit_alert_ack_user_id IS NOT NULL THEN
      SELECT user_tenant_id INTO v_altro FROM sys.sys_users WHERE user_id = NEW.cockpit_alert_ack_user_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la persona che riconosce l''allarme è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF TG_OP = 'INSERT' AND NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_alert_ack_user_id) THEN
        RAISE EXCEPTION 'cockpit: un allarme lo riconosce una persona in forza, non un''utenza di servizio' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.cockpit_alert_ack_snapshot_id IS NOT NULL THEN
      SELECT cockpit_snapshot_tenant_id, cockpit_snapshot_indicator_id INTO v_altro, v_altro_ind
        FROM sys.sys_cockpit_indicator_snapshots WHERE cockpit_snapshot_id = NEW.cockpit_alert_ack_snapshot_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la fotografia dell''allarme è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF v_altro_ind IS DISTINCT FROM NEW.cockpit_alert_ack_indicator_id THEN
        RAISE EXCEPTION 'cockpit: la fotografia dell''allarme è di un altro strumento' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- ── 4. La guardia dei giudizi sulle uscite e delle stime (000529) ───────────────────────────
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

-- ── 5. La guardia dei piani dell'organico e degli interventi (000530) ───────────────────────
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

-- I trigger delle 000528-000530 puntano già a queste funzioni con lo stesso argomento: non si
-- ricreano, e la post-condizione controlla che ci siano.

-- ── 6. Chi ha deciso resta: le tre colonne passano da SET NULL a RESTRICT ─────────────────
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

-- ── 7. La copertura dei ruoli critici dal vivo: solo le posizioni attive ────────────────────
-- Stessa regola di listCriticalCoverage dopo la PR #614: posizioni critiche la cui posizione è
-- attiva, candidati distinti dei pool, solo persone in forza.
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
                                          AND ue.user_employment_termination_date <= current_date))
 WHERE EXISTS (SELECT 1 FROM sys.sys_positions attiva
                WHERE attiva.position_id = cp.critical_position_position_id AND attiva.position_is_active)
 GROUP BY cp.critical_position_tenant_id, cp.critical_position_id, cp.critical_position_position_id;

COMMENT ON VIEW sys.v_critical_role_coverage_live IS
  'ADR-0063 D2, mig 000529 e 000534: copertura dei ruoli critici dal vivo, una riga per posizione critica attiva; non maschera, la maschera dei piccoli numeri resta all''API.';

-- ── 8. Gli agenti preparano, non decidono ───────────────────────────────────────────────────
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

-- ── 9. Le post-condizioni ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; n_critiche int; v_t text;
BEGIN
  -- ciò che doveva cambiare
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
                  WHERE c.relname = 'sys_cockpit_alert_acks' AND t.tgname = 'sys_cockpit_alert_acks_solo_aggiunta'
                    AND (t.tgtype & 8) <> 0 AND NOT t.tgisinternal) THEN
    RAISE EXCEPTION '000534: il registro dei riconoscimenti non ha la guardia sulla cancellazione';
  END IF;
  SELECT count(*) INTO n FROM pg_trigger
   WHERE tgname IN ('sys_cockpit_snapshots_guardia_tenant', 'sys_cockpit_thresholds_guardia_tenant',
                    'sys_cockpit_alert_acks_guardia_tenant', 'sys_exit_assessments_guardia_tenant',
                    'sys_attrition_forecasts_guardia_tenant', 'sys_headcount_plans_guardia',
                    'sys_cockpit_interventions_guardia') AND NOT tgisinternal;
  IF n <> 7 THEN
    RAISE EXCEPTION '000534: attese 7 guardie del cockpit, trovate %', n;
  END IF;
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
  SELECT count(*) INTO n FROM sys.v_critical_role_coverage_live;
  SELECT count(*) INTO n_critiche FROM sys.sys_critical_positions cp
   WHERE EXISTS (SELECT 1 FROM sys.sys_positions attiva
                  WHERE attiva.position_id = cp.critical_position_position_id AND attiva.position_is_active);
  IF n <> n_critiche THEN
    RAISE EXCEPTION '000534: la copertura dal vivo ha % righe per % posizioni critiche attive', n, n_critiche;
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
  RAISE NOTICE '000534: guardie del cockpit sostituite, 3 chiavi RESTRICT, copertura su % posizioni critiche attive.', n_critiche;
END $$;

COMMIT;

-- FINE 000534
