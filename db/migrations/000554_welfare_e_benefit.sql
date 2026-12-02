-- ============================================================================
-- 000554 — Welfare e benefit: il catalogo dei piani del tenant, le adesioni delle persone, la voce di menu.
--
-- Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4c: la pagina /compensation/benefits
-- della barra laterale approvata da Enzo (2026-11-28). Fino a oggi il database non aveva nessuna tabella di
-- welfare e benefit (misurato sul repository: nessuna migrazione nomina benefit o welfare), quindi la pagina
-- nasce con le sue due tabelle.
--
-- LE TABELLE (nuove, native: le scrive la catena per RTL e, in futuro, l'API; nessuna sorgente nel legacy,
-- ADR-0038):
--   · sys.sys_benefit_plans: il catalogo dei piani di un tenant. Natura (sanità, previdenza, pasti,
--     assicurazione, mobilità, benessere, famiglia), ente erogatore, regola di adesione (AUTOMATICA per chi
--     ha un contratto attivo, SU_ADESIONE per scelta della persona), quote annue a carico dell'azienda (fissa
--     o in percentuale della retribuzione del contratto) e della persona, validità, stato. Nome e
--     descrizione in italiano; l'inglese in sys_reference_translations (ADR-0029).
--   · sys.sys_user_benefit_enrollments: le adesioni, una per persona, piano e contratto, con inizio, fine e
--     stato (ATTIVA, CESSATA, RINUNCIATA). Il legame con il contratto (sys_user_contracts) tiene il dato
--     dentro la catena relazionale: un'adesione nasce da un contratto e finisce con lui.
--
-- I DATI DI RTL BANK (tenant dimostrativo con dati generati, regola di Enzo: si cambia tutto aggiornando la
-- catena relazionale). Il catalogo è quello di una banca italiana sotto il CCNL del credito: assistenza
-- sanitaria integrativa, polizza infortuni e copertura per la non autosufficienza per tutti, buoni pasto per
-- tutti, previdenza complementare, abbonamento al trasporto, conto welfare e contributo per i servizi
-- all'infanzia su adesione, e un rimborso per l'attività sportiva ritirato a fine 2024. Le adesioni si
-- ricavano dai contratti iniziati entro il 30/11/2026 (DATA_CATALOGO): i piani AUTOMATICA dall'inizio del
-- contratto (o dalla validità del piano, se più tarda) alla sua cessazione; i piani SU_ADESIONE per una
-- parte delle persone scelta in modo deterministico dall'impronta della persona e del piano (stessa scelta a
-- ogni passata), con un'adesione qualche settimana dopo che il piano diventa disponibile. Le persone assunte
-- dopo quella data NON ricevono adesioni da questo file: la pagina le mostra come segnalazione dell'agente
-- («contratto attivo senza il piano che spetta»), ed è il lavoro della Direzione HR chiuderle.
--
-- LA VOCE DI MENU: «Welfare e benefit», /compensation/benefits, gruppo people dopo i cicli di revisione
-- salariale (451), con il permesso che la rotta esige (compensation_intelligence:read, come le altre pagine
-- della retribuzione) e la classe COMPENSATION. Il conteggio totale delle dichiarazioni di classe si sposta
-- qui da 000550: 58 + 1 = 59.
--
-- IDEMPOTENTE: IF NOT EXISTS, vincoli DROP/ADD, ON CONFLICT DO NOTHING con identificativi deterministici
-- (uuid_generate_v5), quindi una passata successiva non riscrive un'adesione che nel frattempo è cambiata.
-- NESSUNA CANCELLAZIONE. Le popolazioni (persone, contratti) non cambiano: post-condizione sotto.
-- ROLLBACK DICHIARATO (le tabelle sono nuove e nessun'altra le legge):
--   DELETE FROM sys.sys_ui_interface_data_classes WHERE ui_interface_id IN
--     (SELECT ui_interface_id FROM sys.sys_ui_interfaces WHERE ui_interface_code = 'compensation-benefits');
--   DELETE FROM sys.sys_reference_translations WHERE entity_table IN ('sys_benefit_plans', 'sys_ui_interfaces')
--     AND entity_id IN (SELECT benefit_plan_id FROM sys.sys_benefit_plans
--                       UNION ALL SELECT ui_interface_id FROM sys.sys_ui_interfaces WHERE ui_interface_code = 'compensation-benefits');
--   DELETE FROM sys.sys_ui_interfaces WHERE ui_interface_code = 'compensation-benefits';
--   DELETE FROM sys.sys_gdpr_data_map WHERE gdpr_map_table_name = 'sys_user_benefit_enrollments';
--   DELETE FROM sys.sys_translatable_field WHERE entity_table = 'sys_benefit_plans';
--   DROP TABLE sys.sys_user_benefit_enrollments, sys.sys_benefit_plans;
--   e le righe delle due tabelle in 000429 e 000062, emendando quei file (ADR-0035).
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------- le tabelle
CREATE TABLE IF NOT EXISTS sys.sys_benefit_plans (
  benefit_plan_id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  benefit_plan_tenant_id           uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE RESTRICT,
  benefit_plan_code                varchar(64) NOT NULL,
  benefit_plan_name                varchar(255) NOT NULL,
  benefit_plan_description         text,
  benefit_plan_category            varchar(16) NOT NULL,
  benefit_plan_provider            varchar(255),
  benefit_plan_enrollment_rule     varchar(16) NOT NULL,
  benefit_plan_employer_annual_eur numeric(12,2),
  benefit_plan_employer_salary_pct numeric(5,2),
  benefit_plan_employee_annual_eur numeric(12,2),
  benefit_plan_valid_from          date NOT NULL,
  benefit_plan_valid_to            date,
  benefit_plan_status              varchar(16) NOT NULL DEFAULT 'ATTIVO',
  created_at                       timestamptz NOT NULL DEFAULT now(),
  updated_at                       timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sys_benefit_plans_tenant_code_uq
  ON sys.sys_benefit_plans (benefit_plan_tenant_id, benefit_plan_code);

ALTER TABLE sys.sys_benefit_plans DROP CONSTRAINT IF EXISTS sys_benefit_plans_category_check;
ALTER TABLE sys.sys_benefit_plans ADD CONSTRAINT sys_benefit_plans_category_check
  CHECK (benefit_plan_category IN ('SANITA', 'PREVIDENZA', 'PASTI', 'ASSICURAZIONE', 'MOBILITA', 'BENESSERE', 'FAMIGLIA'));
ALTER TABLE sys.sys_benefit_plans DROP CONSTRAINT IF EXISTS sys_benefit_plans_rule_check;
ALTER TABLE sys.sys_benefit_plans ADD CONSTRAINT sys_benefit_plans_rule_check
  CHECK (benefit_plan_enrollment_rule IN ('AUTOMATICA', 'SU_ADESIONE'));
ALTER TABLE sys.sys_benefit_plans DROP CONSTRAINT IF EXISTS sys_benefit_plans_status_check;
ALTER TABLE sys.sys_benefit_plans ADD CONSTRAINT sys_benefit_plans_status_check
  CHECK (benefit_plan_status IN ('ATTIVO', 'RITIRATO'));
ALTER TABLE sys.sys_benefit_plans DROP CONSTRAINT IF EXISTS sys_benefit_plans_code_check;
ALTER TABLE sys.sys_benefit_plans ADD CONSTRAINT sys_benefit_plans_code_check
  CHECK (benefit_plan_code ~ '^[A-Z][A-Z0-9_]{1,63}$');
ALTER TABLE sys.sys_benefit_plans DROP CONSTRAINT IF EXISTS sys_benefit_plans_amounts_check;
ALTER TABLE sys.sys_benefit_plans ADD CONSTRAINT sys_benefit_plans_amounts_check
  CHECK (coalesce(benefit_plan_employer_annual_eur, 0) >= 0
     AND coalesce(benefit_plan_employee_annual_eur, 0) >= 0
     AND coalesce(benefit_plan_employer_salary_pct, 0) BETWEEN 0 AND 100);
ALTER TABLE sys.sys_benefit_plans DROP CONSTRAINT IF EXISTS sys_benefit_plans_validity_check;
ALTER TABLE sys.sys_benefit_plans ADD CONSTRAINT sys_benefit_plans_validity_check
  CHECK (benefit_plan_valid_to IS NULL OR benefit_plan_valid_to >= benefit_plan_valid_from);

DROP TRIGGER IF EXISTS sys_benefit_plans_set_updated_at ON sys.sys_benefit_plans;
CREATE TRIGGER sys_benefit_plans_set_updated_at BEFORE UPDATE ON sys.sys_benefit_plans
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_benefit_plans IS
  'Piano pagine mancanti 4c, mig 000554: il catalogo dei piani di welfare e benefit di un tenant; nome e descrizione in italiano, inglese in sys_reference_translations.';

CREATE TABLE IF NOT EXISTS sys.sys_user_benefit_enrollments (
  user_benefit_enrollment_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_benefit_enrollment_tenant_id   uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE RESTRICT,
  user_benefit_enrollment_user_id     uuid NOT NULL
    CONSTRAINT sys_user_benefit_enrollments_user_fk REFERENCES sys.sys_users(user_id) ON DELETE CASCADE,
  user_benefit_enrollment_plan_id     uuid NOT NULL REFERENCES sys.sys_benefit_plans(benefit_plan_id) ON DELETE RESTRICT,
  user_benefit_enrollment_contract_id uuid REFERENCES sys.sys_user_contracts(user_contract_id) ON DELETE SET NULL,
  user_benefit_enrollment_start_date  date NOT NULL,
  user_benefit_enrollment_end_date    date,
  user_benefit_enrollment_status      varchar(16) NOT NULL DEFAULT 'ATTIVA',
  created_at                          timestamptz NOT NULL DEFAULT now(),
  updated_at                          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sys_user_benefit_enrollments_tenant_user_idx
  ON sys.sys_user_benefit_enrollments (user_benefit_enrollment_tenant_id, user_benefit_enrollment_user_id);
CREATE INDEX IF NOT EXISTS sys_user_benefit_enrollments_plan_idx
  ON sys.sys_user_benefit_enrollments (user_benefit_enrollment_plan_id);

ALTER TABLE sys.sys_user_benefit_enrollments DROP CONSTRAINT IF EXISTS sys_user_benefit_enrollments_status_check;
ALTER TABLE sys.sys_user_benefit_enrollments ADD CONSTRAINT sys_user_benefit_enrollments_status_check
  CHECK (user_benefit_enrollment_status IN ('ATTIVA', 'CESSATA', 'RINUNCIATA'));
ALTER TABLE sys.sys_user_benefit_enrollments DROP CONSTRAINT IF EXISTS sys_user_benefit_enrollments_dates_check;
ALTER TABLE sys.sys_user_benefit_enrollments ADD CONSTRAINT sys_user_benefit_enrollments_dates_check
  CHECK (user_benefit_enrollment_end_date IS NULL OR user_benefit_enrollment_end_date >= user_benefit_enrollment_start_date);

DROP TRIGGER IF EXISTS sys_user_benefit_enrollments_set_updated_at ON sys.sys_user_benefit_enrollments;
CREATE TRIGGER sys_user_benefit_enrollments_set_updated_at BEFORE UPDATE ON sys.sys_user_benefit_enrollments
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_user_benefit_enrollments IS
  'Piano pagine mancanti 4c, mig 000554: le adesioni delle persone ai piani di welfare e benefit, una per persona, piano e contratto.';

-- ---------------------------------------------------------------------------- l'inglese dei nomi dei piani
INSERT INTO sys.sys_translatable_field (entity_table, entity_pk_column, field, entity_field_column, note)
VALUES
  ('sys_benefit_plans', 'benefit_plan_id', 'name',        'benefit_plan_name',        'piani di welfare e benefit'),
  ('sys_benefit_plans', 'benefit_plan_id', 'description', 'benefit_plan_description', 'piani di welfare e benefit'),
  ('sys_benefit_plans', 'benefit_plan_id', 'provider',    'benefit_plan_provider',    'piani di welfare e benefit')
ON CONFLICT (entity_table, field) DO UPDATE
  SET entity_pk_column = EXCLUDED.entity_pk_column,
      entity_field_column = EXCLUDED.entity_field_column,
      note = EXCLUDED.note
WHERE (sys_translatable_field.entity_pk_column, sys_translatable_field.entity_field_column, sys_translatable_field.note)
      IS DISTINCT FROM (EXCLUDED.entity_pk_column, EXCLUDED.entity_field_column, EXCLUDED.note);

-- ---------------------------------------------------------------------------- la misura prima
CREATE TEMP TABLE _pop_prima_554 ON COMMIT DROP AS
SELECT (SELECT count(*) FROM sys.sys_users) AS persone,
       (SELECT count(*) FROM sys.sys_user_contracts) AS contratti,
       (SELECT count(*) FROM sys.sys_user_pay_slips) AS buste;

-- ---------------------------------------------------------------------------- il catalogo di RTL Bank
CREATE TEMP TABLE _piani_554 (
  codice text PRIMARY KEY, nome text NOT NULL, nome_en text NOT NULL, descr text NOT NULL, descr_en text NOT NULL,
  categoria text NOT NULL, ente text NOT NULL, ente_en text NOT NULL, regola text NOT NULL,
  quota_azienda numeric, pct_azienda numeric, quota_persona numeric,
  dal date NOT NULL, al date, stato text NOT NULL,
  -- per i piani SU_ADESIONE: la quota di persone che aderisce (in centesimi) e il ritardo massimo in giorni
  quota_adesione int, ritardo int
) ON COMMIT DROP;
INSERT INTO _piani_554 VALUES
  ('ASSISTENZA_SANITARIA', 'Assistenza sanitaria integrativa', 'Supplementary health care',
   'Rimborso delle spese mediche e prevenzione per la persona, attraverso la cassa sanitaria di categoria del credito.',
   'Reimbursement of medical expenses and prevention for the employee, through the credit sector health fund.',
   'SANITA', 'Cassa sanitaria di categoria del credito', 'Credit sector health fund', 'AUTOMATICA', 1150, NULL, 120, DATE '1987-01-01', NULL, 'ATTIVO', NULL, NULL),
  ('POLIZZA_INFORTUNI', 'Polizza infortuni professionali ed extraprofessionali', 'Occupational and non-occupational accident insurance',
   'Copertura degli infortuni sul lavoro e nella vita privata, prevista dal contratto collettivo.',
   'Cover for accidents at work and in private life, required by the collective agreement.',
   'ASSICURAZIONE', 'Compagnia assicurativa convenzionata', 'Partner insurance company', 'AUTOMATICA', 310, NULL, NULL, DATE '1987-01-01', NULL, 'ATTIVO', NULL, NULL),
  ('NON_AUTOSUFFICIENZA', 'Copertura per la non autosufficienza', 'Long-term care cover',
   'Rendita in caso di perdita dell''autosufficienza, prevista dal contratto collettivo del credito.',
   'Annuity in case of loss of self-sufficiency, required by the credit sector collective agreement.',
   'ASSICURAZIONE', 'Fondo nazionale di categoria', 'National sector fund', 'AUTOMATICA', 100, NULL, NULL, DATE '1987-01-01', NULL, 'ATTIVO', NULL, NULL),
  ('BUONI_PASTO', 'Buoni pasto elettronici', 'Electronic meal vouchers',
   'Un buono pasto per ogni giorno lavorato, caricato ogni mese sulla carta elettronica.',
   'One meal voucher for each day worked, loaded every month on the electronic card.',
   'PASTI', 'Società emittente convenzionata', 'Partner voucher issuer', 'AUTOMATICA', 1760, NULL, NULL, DATE '1987-01-01', NULL, 'ATTIVO', NULL, NULL),
  ('PREVIDENZA_COMPLEMENTARE', 'Previdenza complementare', 'Supplementary pension',
   'Fondo pensione aziendale: l''azienda versa una quota della retribuzione annua lorda a chi aderisce.',
   'Company pension fund: the company pays a share of the gross annual salary for those who join.',
   'PREVIDENZA', 'Fondo pensione aziendale', 'Company pension fund', 'SU_ADESIONE', NULL, 4.00, NULL, DATE '1987-01-01', NULL, 'ATTIVO', 72, 90),
  ('ABBONAMENTO_TRASPORTO', 'Abbonamento al trasporto pubblico', 'Public transport pass',
   'Abbonamento annuale ai mezzi pubblici, in parte pagato dall''azienda.',
   'Annual public transport pass, partly paid by the company.',
   'MOBILITA', 'Aziende di trasporto locale convenzionate', 'Partner local transport companies', 'SU_ADESIONE', 360, NULL, 120, DATE '2019-01-01', NULL, 'ATTIVO', 34, 400),
  ('CONTO_WELFARE', 'Conto welfare', 'Welfare account',
   'Il premio aziendale convertito in servizi di welfare: istruzione, salute, previdenza, tempo libero.',
   'The company bonus converted into welfare services: education, health, pension, leisure.',
   'BENESSERE', 'Piattaforma welfare convenzionata', 'Partner welfare platform', 'SU_ADESIONE', 900, NULL, NULL, DATE '2018-04-01', NULL, 'ATTIVO', 58, 365),
  ('SERVIZI_INFANZIA', 'Contributo per i servizi all''infanzia', 'Childcare allowance',
   'Contributo per asili nido, scuole dell''infanzia e centri estivi dei figli.',
   'Contribution for children''s nurseries, preschools and summer camps.',
   'FAMIGLIA', 'Direzione Risorse Umane', 'Human Resources Department', 'SU_ADESIONE', 500, NULL, NULL, DATE '2020-09-01', NULL, 'ATTIVO', 22, 365),
  ('RIMBORSO_SPORT', 'Rimborso dell''attività sportiva', 'Sports activity reimbursement',
   'Rimborso parziale dell''iscrizione a palestre e attività sportive, ritirato a fine 2024 e confluito nel conto welfare.',
   'Partial reimbursement of gym and sports fees, withdrawn at the end of 2024 and merged into the welfare account.',
   'BENESSERE', 'Direzione Risorse Umane', 'Human Resources Department', 'SU_ADESIONE', 250, NULL, 50, DATE '2016-03-01', DATE '2024-12-31', 'RITIRATO', 30, 300);

INSERT INTO sys.sys_benefit_plans
  (benefit_plan_id, benefit_plan_tenant_id, benefit_plan_code, benefit_plan_name, benefit_plan_description,
   benefit_plan_category, benefit_plan_provider, benefit_plan_enrollment_rule,
   benefit_plan_employer_annual_eur, benefit_plan_employer_salary_pct, benefit_plan_employee_annual_eur,
   benefit_plan_valid_from, benefit_plan_valid_to, benefit_plan_status)
SELECT uuid_generate_v5('7c1e5a20-0553-4b7e-9f2a-be0e1f170553'::uuid, t.tenant_id::text || '|' || p.codice),
       t.tenant_id, p.codice, p.nome, p.descr, p.categoria, p.ente, p.regola,
       p.quota_azienda, p.pct_azienda, p.quota_persona, p.dal, p.al, p.stato
  FROM _piani_554 p
  JOIN sys.sys_tenancies t ON t.tenant_code = 'RTL_BANK'
ON CONFLICT (benefit_plan_id) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_benefit_plans', bp.benefit_plan_id, f.field, 'en', f.text, 'MANUAL'
  FROM _piani_554 p
  JOIN sys.sys_tenancies t ON t.tenant_code = 'RTL_BANK'
  JOIN sys.sys_benefit_plans bp ON bp.benefit_plan_tenant_id = t.tenant_id AND bp.benefit_plan_code = p.codice
  CROSS JOIN LATERAL (VALUES ('name', p.nome_en), ('description', p.descr_en), ('provider', p.ente_en)) AS f(field, text)
-- DO NOTHING: una traduzione corretta dopo, a mano o dall'API, non torna indietro al deploy successivo.
ON CONFLICT (entity_table, entity_id, field, locale) DO NOTHING;

-- ---------------------------------------------------------------------------- le adesioni di RTL Bank
-- Un contratto, un piano: dall'inizio del contratto (o dalla validità del piano, più il ritardo di adesione
-- per i piani SU_ADESIONE) alla prima fra cessazione del contratto e fine del piano. L'impronta della persona
-- e del piano decide, sempre allo stesso modo, chi aderisce a un piano SU_ADESIONE e con quale ritardo.
WITH data_catalogo AS (SELECT DATE '2026-11-30' AS d),
contratti AS (
  SELECT c.user_contract_id, c.user_contract_user_id AS user_id, c.user_contract_tenant_id AS tenant_id,
         c.user_contract_start_date AS inizio,
         CASE WHEN c.user_contract_status = 'ACTIVE' THEN NULL
              ELSE coalesce(c.user_contract_termination_date, c.user_contract_end_date) END AS fine
    FROM sys.sys_user_contracts c
    JOIN sys.sys_tenancies t ON t.tenant_id = c.user_contract_tenant_id AND t.tenant_code = 'RTL_BANK'
    JOIN sys.sys_users u ON u.user_id = c.user_contract_user_id AND u.user_tenant_id = c.user_contract_tenant_id
   WHERE c.user_contract_start_date IS NOT NULL
     AND u.user_type <> 'SERVICE'
     AND c.user_contract_start_date <= (SELECT d FROM data_catalogo)
     AND (c.user_contract_status = 'ACTIVE'
          OR coalesce(c.user_contract_termination_date, c.user_contract_end_date) IS NOT NULL)
     -- una persona con due contratti ACTIVE riceve le adesioni dal più recente soltanto: due adesioni attive
     -- allo stesso piano conterebbero due volte il costo
     AND NOT EXISTS (SELECT 1 FROM sys.sys_user_contracts c2
                      WHERE c.user_contract_status = 'ACTIVE' AND c2.user_contract_status = 'ACTIVE'
                        AND c2.user_contract_user_id = c.user_contract_user_id
                        AND c2.user_contract_id <> c.user_contract_id
                        AND (c2.user_contract_start_date, c2.user_contract_id::text)
                            > (c.user_contract_start_date, c.user_contract_id::text))
),
candidati AS (
  SELECT k.*, bp.benefit_plan_id, p.regola, p.dal, p.al, p.quota_adesione, p.ritardo,
         ('x' || substr(md5(k.user_id::text || '|' || p.codice), 1, 8))::bit(32)::bigint AS impronta
    FROM contratti k
    JOIN sys.sys_benefit_plans bp ON bp.benefit_plan_tenant_id = k.tenant_id
    JOIN _piani_554 p ON p.codice = bp.benefit_plan_code
),
adesioni AS (
  SELECT c.*,
         CASE WHEN c.regola = 'AUTOMATICA' THEN greatest(c.inizio, c.dal)
              ELSE greatest(c.inizio, c.dal) + (c.impronta / 100 % c.ritardo)::int END AS dal_giorno,
         CASE WHEN c.fine IS NULL THEN c.al
              WHEN c.al IS NULL THEN c.fine
              ELSE least(c.fine, c.al) END AS al_giorno
    FROM candidati c
   WHERE c.regola = 'AUTOMATICA' OR (c.impronta % 100) < c.quota_adesione
)
INSERT INTO sys.sys_user_benefit_enrollments
  (user_benefit_enrollment_id, user_benefit_enrollment_tenant_id, user_benefit_enrollment_user_id,
   user_benefit_enrollment_plan_id, user_benefit_enrollment_contract_id,
   user_benefit_enrollment_start_date, user_benefit_enrollment_end_date, user_benefit_enrollment_status)
SELECT uuid_generate_v5('7c1e5a20-0553-4b7e-9f2a-be0e1f170553'::uuid, a.user_contract_id::text || '|' || a.benefit_plan_id::text),
       a.tenant_id, a.user_id, a.benefit_plan_id, a.user_contract_id,
       a.dal_giorno, a.al_giorno,
       CASE WHEN a.al_giorno IS NOT NULL AND a.al_giorno <= (SELECT d FROM data_catalogo) THEN 'CESSATA' ELSE 'ATTIVA' END
  FROM adesioni a
 WHERE a.dal_giorno <= (SELECT d FROM data_catalogo)
   AND (a.al_giorno IS NULL OR a.al_giorno >= a.dal_giorno)
   -- mai una seconda adesione attiva allo stesso piano, nemmeno a una passata successiva
   AND ((a.al_giorno IS NOT NULL AND a.al_giorno <= (SELECT d FROM data_catalogo))
        OR NOT EXISTS (SELECT 1 FROM sys.sys_user_benefit_enrollments x
                        WHERE x.user_benefit_enrollment_user_id = a.user_id
                          AND x.user_benefit_enrollment_plan_id = a.benefit_plan_id
                          AND x.user_benefit_enrollment_status = 'ATTIVA'
                          AND x.user_benefit_enrollment_contract_id IS DISTINCT FROM a.user_contract_id))
ON CONFLICT (user_benefit_enrollment_id) DO NOTHING;

-- ---------------------------------------------------------------------------- la voce di menu
CREATE TEMP TABLE _menu_prima_554 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code <> 'compensation-benefits';

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT 'compensation-benefits', 'Welfare e benefit', '/compensation/benefits', 'HeartHandshake',
       'people', 'WORKFORCE', 'compensation_intelligence', 'read', false, 451, true
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_route = '/compensation/benefits' AND i.ui_interface_code <> 'compensation-benefits')
ON CONFLICT (ui_interface_code) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', 'Welfare and benefits', 'MANUAL'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_code = 'compensation-benefits'
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, 'COMPENSATION'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_code = 'compensation-benefits'
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

-- ---------------------------------------------------------------------------- GDPR
-- L'adesione parla della persona: è un dato economico del rapporto di lavoro, conservato come i contratti
-- e le buste paga (000186, FINANCIAL_LEGAL, RETAIN). Il catalogo dei piani non nomina nessuno.
INSERT INTO sys.sys_gdpr_data_map (
  gdpr_map_table_schema, gdpr_map_table_name, gdpr_map_subject_fk,
  gdpr_map_data_class, gdpr_map_erasure_strategy, gdpr_map_reference_kind,
  gdpr_map_retention_days, gdpr_map_age_column, gdpr_map_legal_basis
) VALUES
  ('sys', 'sys_user_benefit_enrollments', 'user_benefit_enrollment_user_id',
   'FINANCIAL_LEGAL', 'RETAIN', 'SUBJECT', NULL, NULL,
   'Adesione della persona a un piano di welfare (piano pagine mancanti 4c, mig 000554): trattamento economico del rapporto di lavoro, conservato come i contratti (000186).')
ON CONFLICT (gdpr_map_table_schema, gdpr_map_table_name, gdpr_map_subject_fk) DO NOTHING;

-- ---------------------------------------------------------------------------- guardie e post-condizioni
DO $$
DECLARE n int; v_cambiate int; n_totale int; v_rtl uuid;
BEGIN
  -- 1. Le due tabelle sono classificate (000429) e registrate (000062), come ogni tabella nuova.
  SELECT count(*) INTO n FROM sys.sys_classificazione_direzione_dato
   WHERE tabella IN ('sys_benefit_plans', 'sys_user_benefit_enrollments');
  IF n <> 2 THEN RAISE EXCEPTION '000554: le due tabelle nuove non sono classificate in 000429 (%)', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_reconciliation_registry
   WHERE reconciliation_registry_table_name IN ('sys_benefit_plans', 'sys_user_benefit_enrollments');
  IF n <> 2 THEN RAISE EXCEPTION '000554: le due tabelle nuove non sono registrate in 000062 (%)', n; END IF;
  -- La FK verso la persona è CASCADE come il contratto, e sta nell'allowlist della sentinella di 000303
  -- (emendata): una seconda passata della catena la riconosce. Il nome è fissato qui perché quello
  -- generato supererebbe i 63 caratteri.
  IF EXISTS (SELECT 1 FROM sys.v_history_cascade_to_users) THEN
    RAISE EXCEPTION '000554: la sentinella di 000303 vede FK CASCADE fuori allowlist: %',
      (SELECT string_agg(constraint_name, ', ') FROM sys.v_history_cascade_to_users);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sys.sys_gdpr_data_map
                  WHERE gdpr_map_table_name = 'sys_user_benefit_enrollments'
                    AND gdpr_map_subject_fk = 'user_benefit_enrollment_user_id') THEN
    RAISE EXCEPTION '000554: le adesioni non sono nel registro GDPR';
  END IF;

  -- 2. Il catalogo e le adesioni di RTL, se RTL c'è: nove piani, ognuno dei nove con il nome inglese; adesioni coerenti
  --    nel tenant (persona, piano e contratto dello stesso tenant e della stessa persona). Le date non si
  --    controllano qui: un contratto corretto dopo non deve fermare il deploy.
  SELECT tenant_id INTO v_rtl FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK';
  IF v_rtl IS NOT NULL THEN
    SELECT count(*) INTO n FROM sys.sys_benefit_plans WHERE benefit_plan_tenant_id = v_rtl;
    IF n < 9 THEN RAISE EXCEPTION '000554: il catalogo di RTL ha % piani, attesi almeno 9', n; END IF;
    SELECT count(*) INTO n FROM sys.sys_benefit_plans bp
     WHERE bp.benefit_plan_tenant_id = v_rtl
       AND bp.benefit_plan_code IN (SELECT codice FROM _piani_554)
       AND NOT EXISTS (SELECT 1 FROM sys.sys_reference_translations t
                        WHERE t.entity_table = 'sys_benefit_plans' AND t.entity_id = bp.benefit_plan_id
                          AND t.field = 'name' AND t.locale = 'en');
    IF n <> 0 THEN RAISE EXCEPTION '000554: % piani di RTL senza il nome inglese', n; END IF;
  END IF;
  SELECT count(*) INTO n
    FROM sys.sys_user_benefit_enrollments e
    JOIN sys.sys_users u ON u.user_id = e.user_benefit_enrollment_user_id
    JOIN sys.sys_benefit_plans bp ON bp.benefit_plan_id = e.user_benefit_enrollment_plan_id
    LEFT JOIN sys.sys_user_contracts c ON c.user_contract_id = e.user_benefit_enrollment_contract_id
   WHERE u.user_tenant_id <> e.user_benefit_enrollment_tenant_id
      OR bp.benefit_plan_tenant_id <> e.user_benefit_enrollment_tenant_id
      OR (c.user_contract_id IS NOT NULL AND (c.user_contract_tenant_id <> e.user_benefit_enrollment_tenant_id
                                              OR c.user_contract_user_id <> e.user_benefit_enrollment_user_id));
  IF n <> 0 THEN RAISE EXCEPTION '000554: % adesioni incoerenti con persona, piano o contratto', n; END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: persone, contratti e buste paga sono quelli di prima.
  SELECT count(*) INTO n FROM _pop_prima_554 p
   WHERE p.persone <> (SELECT count(*) FROM sys.sys_users)
      OR p.contratti <> (SELECT count(*) FROM sys.sys_user_contracts)
      OR p.buste <> (SELECT count(*) FROM sys.sys_user_pay_slips);
  IF n <> 0 THEN RAISE EXCEPTION '000554: le popolazioni di persone, contratti o buste paga sono cambiate'; END IF;

  -- 4. La voce di menu: il permesso esiste, una rotta una voce, attiva, con l'inglese e la sua classe.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions WHERE auth_permission_code = 'compensation_intelligence:read';
  IF n <> 1 THEN RAISE EXCEPTION '000554: il permesso compensation_intelligence:read non c''è'; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route = '/compensation/benefits' AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 1 THEN RAISE EXCEPTION '000554: attesa 1 voce attiva per /compensation/benefits, trovate %', n; END IF;
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_code = 'compensation-benefits';
  IF n <> 1 THEN RAISE EXCEPTION '000554: manca la traduzione EN della voce'; END IF;

  -- 5. POST-CONDIZIONE: nessuna voce preesistente si è mossa.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_554 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN RAISE EXCEPTION '000554: % voci di menu esistenti sono cambiate', v_cambiate; END IF;

  -- 6. Le dichiarazioni di classe: quella di questo file e il totale (spostato qui da 000550).
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code = 'compensation-benefits' AND dc.data_class = 'COMPENSATION';
  IF n <> 1 THEN RAISE EXCEPTION '000554: attesa 1 dichiarazione di classe COMPENSATION, trovate %', n; END IF;
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale <> 59 THEN
    RAISE EXCEPTION '000554: le dichiarazioni di classe totali sono % invece di 59 — chi ne aggiunge '
                    'sposta questo conteggio nel proprio file', n_totale;
  END IF;

  SELECT count(*) INTO n FROM sys.sys_user_benefit_enrollments;
  RAISE NOTICE '000554: piani %, adesioni %, 1 voce di menu, 0 voci cambiate',
    (SELECT count(*) FROM sys.sys_benefit_plans), n;
END $$;

COMMIT;
