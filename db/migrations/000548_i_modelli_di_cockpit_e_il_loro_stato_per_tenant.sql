-- ============================================================================================
-- 000548 — I modelli di cockpit e il loro stato in ogni tenant: Prototipo, In prova, Approvato,
--          Ritirato, con la storia di ogni passaggio.
--          (ADR-0063 D2-D3; documento «Cockpit dei ruoli ghost: come si preparano, si vedono, si
--          approvano e si portano nei tenant», scelte A e B approvate da Enzo il 2026-11-30)
--
-- IL FATTO. Ogni ruolo ghost avrà il suo cockpit. Enzo ha deciso (scelta A) che un cockpit nasce
-- come MODELLO di piattaforma, uno per tipo di ruolo (Risorse umane, Crediti, Retail, Capo filiale,
-- Vertice…), e arriva in un tenant agganciandosi a un'unità ghost di quel tenant; e (scelta B) che
-- l'approvazione è a due mani: il mandato di piattaforma approva il cockpit tenant per tenant, chi
-- tiene il ruolo approva le soglie (queste esistono già, 000528). Fino a qui il catalogo degli
-- strumenti era legato solo al ruolo HRMS_MANAGER e nessun oggetto diceva in che stato fosse il
-- cockpit di un'unità ghost.
--
-- CHE COSA CREA. Solo aggiunte.
--   · `sys.sys_cockpit_models`: i modelli, della piattaforma. Codice, nome, descrizione, ruolo di
--     chi lo tiene. Il primo è RISORSE_UMANE_ORGANIZZAZIONE, tenuto da HRMS_MANAGER.
--   · `sys_cockpit_indicators.cockpit_indicator_model_id`: lo strumento appartiene a un modello.
--     I 39 strumenti esistenti vanno al primo modello.
--   · `sys.sys_cockpit_deployments`: il cockpit di un tenant, cioè un modello agganciato a
--     un'unità ghost (per codice: la riga ghost si chiude e si riapre quando l'albero cambia, il
--     codice resta). Stato PROTOTIPO, IN_PROVA, APPROVATO, RITIRATO; un solo cockpit non ritirato
--     per unità ghost; approvare e ritirare vogliono chi e quando, e chi è una persona in forza.
--     Passaggi ammessi: PROTOTIPO → IN_PROVA → APPROVATO; APPROVATO → IN_PROVA (si riapre la
--     prova); qualunque stato non ritirato → RITIRATO. Un cockpit ritirato non torna.
--   · `sys.sys_cockpit_deployment_events`: la storia, scritta dal database a ogni nascita e a ogni
--     passaggio (chi, quando, da che stato a quale). Non si modifica e non si cancella.
--   · Il permesso `cockpit:approve`, al solo PLATFORM_ADMIN (allowlist dei permessi solo per i
--     plenipotenziari in 000418, come `ghost_unit:*`).
--   · Il cockpit HR di RTL: il modello agganciato alla Divisione Risorse Umane e Organizzazione
--     (`DIV-HRO`, l'unità di chi tiene HRMS_MANAGER), stato IN_PROVA. Le approvazioni date il
--     28/11 non valgono (Enzo, 30/11: «li avevo approvati inconsapevolmente»): nasce in prova.
--     Se il tenant o l'unità non ci sono (database di collaudo), non nasce e lo si dice.
--
-- I DATI. Modelli e storia della piattaforma; il cockpit di un tenant lo cambia solo il mandato di
-- piattaforma dalla pagina (ADR-0063 D3: niente passa senza la conferma della persona).
-- CLASSIFICAZIONE E REGISTRO: tre tabelle classificate in 000429 e registrate in 000062.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli DROP/ADD, funzioni CREATE OR REPLACE, trigger DROP IF EXISTS
--   e CREATE, semi con ON CONFLICT o NOT EXISTS; la seconda passata non scrive niente.
-- ROLLBACK DICHIARATO (le tabelle sono nuove; la storia dei passaggi si perde e lo si dichiara):
--   DROP TABLE sys.sys_cockpit_deployment_events, sys.sys_cockpit_deployments;
--   ALTER TABLE sys.sys_cockpit_indicators DROP COLUMN cockpit_indicator_model_id;
--   DROP TABLE sys.sys_cockpit_models;
--   DROP FUNCTION sys.sys_cockpit_deployment_guardia(), sys.sys_cockpit_deployment_storia(),
--                 sys.sys_cockpit_deployment_events_immutabili();
--   DELETE del permesso cockpit:approve (role_permissions, translations, permissions);
--   e le righe in 000418, 000429, 000062.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ── 1. I modelli ───────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_models (
  cockpit_model_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_model_code            varchar(64) NOT NULL,
  cockpit_model_name            varchar(255) NOT NULL,
  cockpit_model_description     text NOT NULL,
  cockpit_model_holder_role_id  uuid NOT NULL REFERENCES sys.sys_auth_roles(auth_role_id) ON DELETE RESTRICT,
  cockpit_model_is_active       boolean NOT NULL DEFAULT true,
  created_at                    timestamptz NOT NULL DEFAULT now(),
  updated_at                    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_models_code_uq ON sys.sys_cockpit_models (cockpit_model_code);

DROP TRIGGER IF EXISTS sys_cockpit_models_set_updated_at ON sys.sys_cockpit_models;
CREATE TRIGGER sys_cockpit_models_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_models
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

ALTER TABLE sys.sys_cockpit_models DROP CONSTRAINT IF EXISTS sys_cockpit_models_code_check;
ALTER TABLE sys.sys_cockpit_models ADD CONSTRAINT sys_cockpit_models_code_check
  CHECK (cockpit_model_code ~ '^[A-Z][A-Z0-9_]{1,63}$');

COMMENT ON TABLE sys.sys_cockpit_models IS
  'ADR-0063 D2, mig 000548: i modelli di cockpit della piattaforma, uno per tipo di ruolo ghost; nome e descrizione in italiano, inglese in sys_reference_translations.';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.sys_auth_roles WHERE auth_role_code = 'HRMS_MANAGER') THEN
    RAISE EXCEPTION '000548: manca il ruolo HRMS_MANAGER, che tiene il primo modello';
  END IF;
END $$;

INSERT INTO sys.sys_cockpit_models
  (cockpit_model_code, cockpit_model_name, cockpit_model_description, cockpit_model_holder_role_id)
SELECT 'RISORSE_UMANE_ORGANIZZAZIONE', 'Risorse umane e organizzazione',
       'Il cockpit di chi governa le persone e l''organizzazione del tenant: talenti e rimpiazzo, competenze e formazione, obiettivi e valutazioni, selezione, organizzazione e clima, processi e progetti, amministrazione e retribuzioni.',
       r.auth_role_id
  FROM sys.sys_auth_roles r WHERE r.auth_role_code = 'HRMS_MANAGER'
ON CONFLICT (cockpit_model_code) DO UPDATE
   SET cockpit_model_name          = EXCLUDED.cockpit_model_name,
       cockpit_model_description   = EXCLUDED.cockpit_model_description,
       cockpit_model_holder_role_id = EXCLUDED.cockpit_model_holder_role_id,
       updated_at                  = now()
 WHERE (sys_cockpit_models.cockpit_model_name, sys_cockpit_models.cockpit_model_description,
        sys_cockpit_models.cockpit_model_holder_role_id)
       IS DISTINCT FROM
       (EXCLUDED.cockpit_model_name, EXCLUDED.cockpit_model_description, EXCLUDED.cockpit_model_holder_role_id);

-- l'inglese, nel registro dei campi tradotti e nelle traduzioni (ADR-0029, ADR-0062), come 000528
INSERT INTO sys.sys_translatable_field (entity_table, entity_pk_column, field, entity_field_column, note)
VALUES
  ('sys_cockpit_models', 'cockpit_model_id', 'name',        'cockpit_model_name',        'modelli di cockpit'),
  ('sys_cockpit_models', 'cockpit_model_id', 'description', 'cockpit_model_description', 'modelli di cockpit')
ON CONFLICT (entity_table, field) DO UPDATE
  SET entity_pk_column = EXCLUDED.entity_pk_column,
      entity_field_column = EXCLUDED.entity_field_column,
      note = EXCLUDED.note
WHERE (sys_translatable_field.entity_pk_column, sys_translatable_field.entity_field_column, sys_translatable_field.note)
      IS DISTINCT FROM (EXCLUDED.entity_pk_column, EXCLUDED.entity_field_column, EXCLUDED.note);

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_cockpit_models', m.cockpit_model_id, t.field, 'en', t.text, 'MANUAL'
  FROM sys.sys_cockpit_models m
  CROSS JOIN (VALUES
    ('name', 'Human resources and organization'),
    ('description', 'The cockpit of whoever governs the tenant''s people and organization: talent and succession, skills and training, goals and reviews, recruiting, organization and climate, processes and projects, administration and pay.')
  ) AS t(field, text)
 WHERE m.cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE'
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
   SET text = EXCLUDED.text
 WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- ── 2. Lo strumento appartiene a un modello ────────────────────────────────────────────────
ALTER TABLE sys.sys_cockpit_indicators
  ADD COLUMN IF NOT EXISTS cockpit_indicator_model_id uuid
  REFERENCES sys.sys_cockpit_models(cockpit_model_id) ON DELETE RESTRICT;

UPDATE sys.sys_cockpit_indicators i
   SET cockpit_indicator_model_id = m.cockpit_model_id
  FROM sys.sys_cockpit_models m
  JOIN sys.sys_auth_roles r ON r.auth_role_code = 'HRMS_MANAGER'
 WHERE m.cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE'
   AND i.cockpit_indicator_role_id = r.auth_role_id
   AND i.cockpit_indicator_model_id IS DISTINCT FROM m.cockpit_model_id;

CREATE INDEX IF NOT EXISTS sys_cockpit_indicators_model_idx
  ON sys.sys_cockpit_indicators (cockpit_indicator_model_id, cockpit_indicator_display_order);

-- ── 3. Il cockpit di un tenant ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_deployments (
  cockpit_deployment_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_deployment_tenant_id   uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_deployment_ghost_code  varchar(128) NOT NULL,
  cockpit_deployment_model_id    uuid NOT NULL REFERENCES sys.sys_cockpit_models(cockpit_model_id) ON DELETE RESTRICT,
  cockpit_deployment_status      varchar(16) NOT NULL DEFAULT 'PROTOTIPO',
  cockpit_deployment_changed_by  uuid REFERENCES sys.sys_users(user_id) ON DELETE RESTRICT,
  cockpit_deployment_changed_at  timestamptz NOT NULL DEFAULT now(),
  cockpit_deployment_note        text,
  created_at                     timestamptz NOT NULL DEFAULT now(),
  updated_at                     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_cockpit_deployments DROP CONSTRAINT IF EXISTS sys_cockpit_deployments_status_check;
ALTER TABLE sys.sys_cockpit_deployments ADD CONSTRAINT sys_cockpit_deployments_status_check
  CHECK (cockpit_deployment_status IN ('PROTOTIPO', 'IN_PROVA', 'APPROVATO', 'RITIRATO'));
-- approvare e ritirare sono decisioni: vogliono chi
ALTER TABLE sys.sys_cockpit_deployments DROP CONSTRAINT IF EXISTS sys_cockpit_deployments_decided_check;
ALTER TABLE sys.sys_cockpit_deployments ADD CONSTRAINT sys_cockpit_deployments_decided_check
  CHECK (cockpit_deployment_status NOT IN ('APPROVATO', 'RITIRATO') OR cockpit_deployment_changed_by IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_deployments_one_live_uq
  ON sys.sys_cockpit_deployments (cockpit_deployment_tenant_id, cockpit_deployment_ghost_code)
  WHERE cockpit_deployment_status <> 'RITIRATO';
CREATE INDEX IF NOT EXISTS sys_cockpit_deployments_tenant_idx
  ON sys.sys_cockpit_deployments (cockpit_deployment_tenant_id, cockpit_deployment_status);

COMMENT ON TABLE sys.sys_cockpit_deployments IS
  'ADR-0063 D2-D3, mig 000548: il cockpit di un tenant, un modello agganciato a un''unità ghost per codice; stato PROTOTIPO, IN_PROVA, APPROVATO, RITIRATO deciso dal mandato di piattaforma.';

-- ── 4. La storia ───────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_deployment_events (
  cockpit_deployment_event_id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- CASCADE solo per la cancellazione del tenant, che porta via cockpit e storia insieme: a mano
  -- né il cockpit né la storia si cancellano (guardie del §5).
  cockpit_deployment_id           uuid NOT NULL REFERENCES sys.sys_cockpit_deployments(cockpit_deployment_id) ON DELETE CASCADE,
  cockpit_deployment_event_tenant_id uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_deployment_event_from   varchar(16),
  cockpit_deployment_event_to     varchar(16) NOT NULL,
  cockpit_deployment_event_by     uuid REFERENCES sys.sys_users(user_id) ON DELETE RESTRICT,
  cockpit_deployment_event_at     timestamptz NOT NULL DEFAULT now(),
  cockpit_deployment_event_note   text
);

CREATE INDEX IF NOT EXISTS sys_cockpit_deployment_events_dep_idx
  ON sys.sys_cockpit_deployment_events (cockpit_deployment_id, cockpit_deployment_event_at);

COMMENT ON TABLE sys.sys_cockpit_deployment_events IS
  'ADR-0063 D3, mig 000548: la storia degli stati del cockpit di un tenant, scritta dal database a ogni passaggio; non si modifica e non si cancella.';

-- ── 5. Le guardie ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sys.sys_cockpit_deployment_guardia() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_tenant uuid;
BEGIN
  -- a mano un cockpit non si cancella: si ritira. Passa solo la cancellazione del tenant, che
  -- arriva da un vincolo, cioè da dentro un altro trigger.
  IF TG_OP = 'DELETE' THEN
    IF pg_trigger_depth() <= 1 THEN
      RAISE EXCEPTION 'COCKPIT_SI_RITIRA: il cockpit di un tenant non si cancella, si ritira (riga %)', OLD.cockpit_deployment_id
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  -- un cockpit nasce prototipo o in prova: approvarlo o ritirarlo è un passaggio, con la sua storia
  IF TG_OP = 'INSERT' AND NEW.cockpit_deployment_status NOT IN ('PROTOTIPO', 'IN_PROVA') THEN
    RAISE EXCEPTION 'COCKPIT_NASCE_IN_PROVA: un cockpit nasce PROTOTIPO o IN_PROVA, non %', NEW.cockpit_deployment_status
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    -- a stato invariato chi ha deciso, quando e la nota non si riscrivono: la riga dice l'ultimo
    -- passaggio, ed è lo stesso della storia
    IF NEW.cockpit_deployment_status IS NOT DISTINCT FROM OLD.cockpit_deployment_status
       AND (NEW.cockpit_deployment_changed_by IS DISTINCT FROM OLD.cockpit_deployment_changed_by
         OR NEW.cockpit_deployment_changed_at IS DISTINCT FROM OLD.cockpit_deployment_changed_at
         OR NEW.cockpit_deployment_note IS DISTINCT FROM OLD.cockpit_deployment_note) THEN
      RAISE EXCEPTION 'COCKPIT_DECISIONE_IMMUTABILE: chi ha deciso, quando e la nota cambiano solo con un passaggio di stato'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.cockpit_deployment_tenant_id <> OLD.cockpit_deployment_tenant_id
       OR NEW.cockpit_deployment_ghost_code <> OLD.cockpit_deployment_ghost_code
       OR NEW.cockpit_deployment_model_id <> OLD.cockpit_deployment_model_id THEN
      RAISE EXCEPTION 'COCKPIT_DEPLOYMENT_IMMUTABILE: tenant, unità ghost e modello non cambiano; si ritira e se ne aggancia un altro';
    END IF;
    IF NEW.cockpit_deployment_status IS DISTINCT FROM OLD.cockpit_deployment_status AND NOT (
         (OLD.cockpit_deployment_status = 'PROTOTIPO' AND NEW.cockpit_deployment_status = 'IN_PROVA')
      OR (OLD.cockpit_deployment_status = 'IN_PROVA'  AND NEW.cockpit_deployment_status = 'APPROVATO')
      OR (OLD.cockpit_deployment_status = 'APPROVATO' AND NEW.cockpit_deployment_status = 'IN_PROVA')
      OR (OLD.cockpit_deployment_status <> 'RITIRATO' AND NEW.cockpit_deployment_status = 'RITIRATO')) THEN
      RAISE EXCEPTION 'COCKPIT_PASSAGGIO_NON_AMMESSO: da % a %', OLD.cockpit_deployment_status, NEW.cockpit_deployment_status;
    END IF;
    IF NEW.cockpit_deployment_status IS DISTINCT FROM OLD.cockpit_deployment_status
       AND NEW.cockpit_deployment_changed_by IS NULL THEN
      RAISE EXCEPTION 'COCKPIT_PASSAGGIO_SENZA_PERSONA: un passaggio di stato lo fa una persona';
    END IF;
  END IF;
  IF NEW.cockpit_deployment_changed_by IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.cockpit_deployment_status IS DISTINCT FROM OLD.cockpit_deployment_status) THEN
    IF NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_deployment_changed_by) THEN
      RAISE EXCEPTION 'COCKPIT_DECIDE_UNA_PERSONA: chi cambia lo stato è una persona in forza';
    END IF;
    SELECT u.user_tenant_id INTO v_tenant FROM sys.sys_users u WHERE u.user_id = NEW.cockpit_deployment_changed_by;
    -- il mandato di piattaforma decide per ogni tenant; altrimenti la persona è del tenant
    IF v_tenant IS DISTINCT FROM NEW.cockpit_deployment_tenant_id AND NOT EXISTS (
         SELECT 1 FROM sys.sys_user_auth_roles g
           JOIN sys.sys_auth_roles r ON r.auth_role_id = g.user_auth_role_role_id
          WHERE g.user_auth_role_user_id = NEW.cockpit_deployment_changed_by
            AND g.user_auth_role_revoked_at IS NULL AND r.auth_role_code = 'PLATFORM_ADMIN') THEN
      RAISE EXCEPTION 'COCKPIT_ALTRO_TENANT: chi decide è del tenant o ha il mandato di piattaforma';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' OR NEW.cockpit_deployment_status IS DISTINCT FROM OLD.cockpit_deployment_status THEN
    NEW.cockpit_deployment_changed_at := now();
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_deployments_guardia ON sys.sys_cockpit_deployments;
CREATE TRIGGER sys_cockpit_deployments_guardia
  BEFORE INSERT OR UPDATE OR DELETE ON sys.sys_cockpit_deployments
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_deployment_guardia();

CREATE OR REPLACE FUNCTION sys.sys_cockpit_deployment_storia() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.cockpit_deployment_status IS DISTINCT FROM OLD.cockpit_deployment_status THEN
    INSERT INTO sys.sys_cockpit_deployment_events
      (cockpit_deployment_id, cockpit_deployment_event_tenant_id, cockpit_deployment_event_from,
       cockpit_deployment_event_to, cockpit_deployment_event_by, cockpit_deployment_event_note)
    VALUES (NEW.cockpit_deployment_id, NEW.cockpit_deployment_tenant_id,
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.cockpit_deployment_status END,
            NEW.cockpit_deployment_status, NEW.cockpit_deployment_changed_by, NEW.cockpit_deployment_note);
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_deployments_storia ON sys.sys_cockpit_deployments;
CREATE TRIGGER sys_cockpit_deployments_storia
  AFTER INSERT OR UPDATE ON sys.sys_cockpit_deployments
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_deployment_storia();

CREATE OR REPLACE FUNCTION sys.sys_cockpit_deployment_events_immutabili() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- la storia la scrive solo il trigger del cockpit, e la porta via solo la cancellazione del
  -- tenant (da un vincolo): a mano non si aggiunge, non si modifica e non si cancella
  IF TG_OP IN ('INSERT', 'DELETE') AND pg_trigger_depth() > 1 THEN
    RETURN CASE WHEN TG_OP = 'INSERT' THEN NEW ELSE OLD END;
  END IF;
  RAISE EXCEPTION 'COCKPIT_STORIA_IMMUTABILE: la storia dei passaggi la scrive il database, non si aggiunge, non si modifica e non si cancella'
    USING ERRCODE = 'check_violation';
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_deployment_events_immutabili ON sys.sys_cockpit_deployment_events;
CREATE TRIGGER sys_cockpit_deployment_events_immutabili
  BEFORE INSERT OR UPDATE OR DELETE ON sys.sys_cockpit_deployment_events
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_deployment_events_immutabili();

-- ── 6. Il permesso di approvare, al solo mandato di piattaforma ────────────────────────────
INSERT INTO sys.sys_auth_permissions
  (auth_permission_code, auth_permission_name, auth_permission_resource, auth_permission_action)
SELECT 'cockpit:approve', 'Approvare o ritirare il cockpit di un ruolo ghost in un tenant', 'cockpit', 'approve'
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_auth_permissions p WHERE p.auth_permission_code = 'cockpit:approve');

INSERT INTO sys.sys_auth_role_permissions (auth_role_id, auth_permission_id)
SELECT r.auth_role_id, p.auth_permission_id
  FROM sys.sys_auth_roles r
  JOIN sys.sys_auth_permissions p ON p.auth_permission_code = 'cockpit:approve'
 WHERE r.auth_role_code = 'PLATFORM_ADMIN'
ON CONFLICT (auth_role_id, auth_permission_id) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_auth_permissions', p.auth_permission_id, 'name', 'en',
       'Approve or withdraw a ghost role''s cockpit in a tenant', 'MANUAL'
  FROM sys.sys_auth_permissions p
 WHERE p.auth_permission_code = 'cockpit:approve'
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
   SET text = EXCLUDED.text
 WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- ── 7. Il cockpit HR di RTL nasce in prova ─────────────────────────────────────────────────
DO $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK';
  IF v_tenant IS NULL OR NOT EXISTS (
       SELECT 1 FROM sys.sys_ghost_units g
        WHERE g.ghost_unit_tenant_id = v_tenant AND g.ghost_unit_code = 'DIV-HRO' AND g.ghost_unit_valid_to IS NULL) THEN
    RAISE NOTICE '000548: RTL o la sua unità ghost DIV-HRO non ci sono: il cockpit HR di RTL non nasce qui';
    RETURN;
  END IF;
  INSERT INTO sys.sys_cockpit_deployments
    (cockpit_deployment_tenant_id, cockpit_deployment_ghost_code, cockpit_deployment_model_id,
     cockpit_deployment_status, cockpit_deployment_note)
  SELECT v_tenant, 'DIV-HRO', m.cockpit_model_id, 'IN_PROVA',
         'Nasce in prova (000548): le approvazioni del 28/11 non valgono, Enzo 30/11.'
    FROM sys.sys_cockpit_models m
   WHERE m.cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE'
     AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
                      WHERE d.cockpit_deployment_tenant_id = v_tenant AND d.cockpit_deployment_ghost_code = 'DIV-HRO');
END $$;

-- ── 7b. Gli agenti non decidono ────────────────────────────────────────────────────────────
-- Come in 000534: il ruolo degli agenti (deploy/postgres/ruolo-agenti.sql) prepara e non decide.
-- Sui modelli, sul cockpit di un tenant e sulla sua storia non scrive niente: lo stato lo cambia
-- solo una persona dall'API. Il ruolo esiste solo dove è stato creato: altrove non c'è niente da
-- togliere.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'heuresys_agenti') THEN
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_models FROM heuresys_agenti;
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_deployments FROM heuresys_agenti;
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_deployment_events FROM heuresys_agenti;
  END IF;
END $$;

-- ── 8. Post-condizioni ─────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n_senza int;
  n_altri int;
  n_trad  int;
BEGIN
  SELECT count(*) INTO n_senza FROM sys.sys_cockpit_indicators WHERE cockpit_indicator_model_id IS NULL;
  -- EMENDATO per la mig 000564: uno strumento usato da più modelli (le persone e i processi
  -- delle unità) lascia la colonna vuota e appartiene ai modelli per legame. La tabella dei legami
  -- nasce dopo questo file: alla prima passata non c'è e vale la sola colonna.
  IF n_senza > 0 AND to_regclass('sys.sys_cockpit_model_indicators') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM sys.sys_cockpit_indicators i
              WHERE i.cockpit_indicator_model_id IS NULL
                AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_model_indicators x
                                 WHERE x.cockpit_indicator_id = i.cockpit_indicator_id)' INTO n_senza;
  END IF;
  IF n_senza > 0 THEN
    RAISE EXCEPTION '000548: % strumenti senza modello', n_senza;
  END IF;
  SELECT count(*) INTO n_altri
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
   WHERE p.auth_permission_code = 'cockpit:approve' AND r.auth_role_code <> 'PLATFORM_ADMIN';
  IF n_altri > 0 THEN
    RAISE EXCEPTION '000548: cockpit:approve concesso a un ruolo diverso da PLATFORM_ADMIN';
  END IF;
  SELECT count(*) INTO n_trad FROM sys.sys_reference_translations t
    JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = t.entity_id
   WHERE t.entity_table = 'sys_cockpit_models' AND t.locale = 'en';
  IF n_trad < 2 * (SELECT count(*) FROM sys.sys_cockpit_models) THEN
    RAISE EXCEPTION '000548: un modello senza nome o descrizione in inglese';
  END IF;
  IF EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
              WHERE NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployment_events e
                                 WHERE e.cockpit_deployment_id = d.cockpit_deployment_id)) THEN
    RAISE EXCEPTION '000548: un cockpit di tenant senza storia';
  END IF;
END $$;

-- Le tabelle nuove sono classificate (000429, I23) e registrate (000062) prima che questo file
-- le crei: si controlla qui, dove la tabella nasce, come in 000528.
DO $$
DECLARE attese text[] := ARRAY['sys_cockpit_models', 'sys_cockpit_deployments', 'sys_cockpit_deployment_events']; n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_classificazione_direzione_dato WHERE tabella = ANY (attese);
  IF n <> 3 THEN
    RAISE EXCEPTION '000548: le tre tabelle nuove non sono tutte classificate in 000429 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_reconciliation_registry WHERE reconciliation_registry_table_name = ANY (attese);
  IF n <> 3 THEN
    RAISE EXCEPTION '000548: le tre tabelle nuove non sono tutte registrate in 000062 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.v_tabelle_non_classificate WHERE tabella = ANY (attese);
  IF n <> 0 THEN
    RAISE EXCEPTION '000548: % tabelle nuove in v_tabelle_non_classificate', n;
  END IF;
END $$;

COMMIT;
