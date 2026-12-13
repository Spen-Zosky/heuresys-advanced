-- ============================================================================================
-- 000564 — I modelli dei cockpit delle unità: le squadre di ogni modello, gli strumenti che
--          ogni modello usa, gli obiettivi del tenant agganciati alle squadre, i quattordici
--          modelli dei ruoli ghost di una banca, i quattordici cockpit di RTL e i tre di
--          Heuresys in prototipo.
--          (ADR-0063 D2-D3; prototipi dei cockpit del Backstage approvati da Enzo il
--          2026-12-08 alle 04:31 Roma, «cockpit: vanno bene»; piano
--          docs/piani/cockpit-backstage_20261208/COSTRUZIONE.md, voce C3)
--
-- IL FATTO. Fino a qui c'era un solo modello di cockpit, quello delle risorse umane (000548), e un
-- solo cockpit, quello di DIV-HRO. Le altre quattordici unità ghost di RTL non avevano cockpit.
-- Il cockpit di un'unità non è il cockpit HR ristretto: ha le squadre del suo mestiere (vendite,
-- istruttoria, tesoreria…), le persone dell'unità, i processi e i progetti, e gli obiettivi di
-- business che il tenant ha assegnato alle posizioni dell'unità.
--
-- CHE COSA CREA. Solo aggiunte, più un emendamento della post-condizione di 000548.
--   · `sys_cockpit_models`: tre colonne. `cockpit_model_scope` (TENANT: guarda tutto il tenant,
--     è il cockpit HR; UNITA: guarda il sottoalbero dell'unità ghost), `cockpit_model_kpi_mode`
--     (PERIMETRO: tutti gli obiettivi del perimetro, quelli non agganciati nella squadra «Obiettivi
--     dell'unità»; AGGANCIATI: solo gli obiettivi agganciati, per il vertice e la direzione
--     generale, il cui perimetro contiene gli obiettivi di tutte le divisioni),
--     `cockpit_model_display_order`.
--   · `sys.sys_cockpit_squads`: le squadre di un modello, con il genere (MESTIERE, OBIETTIVI,
--     PERSONE, PROCESSI) e l'inglese nelle traduzioni. Il modello HR riceve le sue sette squadre.
--   · `sys.sys_cockpit_model_indicators`: lo strumento nel modello (squadra, ordine, parametro di
--     volo). Uno strumento delle persone è lo stesso in tutti i modelli: niente copie. Il modello
--     HR riceve i suoi 39 strumenti con la squadra della colonna `cockpit_indicator_squad`.
--   · `sys.sys_cockpit_deployment_kpis`: l'aggancio di un obiettivo del tenant (una definizione di
--     KPI) a una squadra del cockpit di quel tenant, con il parametro di volo. Il modello dice le
--     squadre, il tenant dice dove va il suo obiettivo: così il modello resta riusabile in un'altra
--     banca. La guardia vuole il tenant del cockpit e una squadra del suo modello.
--   · Due strumenti nuovi, misurati sul perimetro: UNIT.PRO.PROCESSES_OWNED (processi di cui
--     l'unità è responsabile) e UNIT.AMM.OVERTIME_90D_PER_HEAD (straordinari a 90 giorni pro
--     capite, soglia proposta 12 e 24 ore per ogni tenant). Appartengono a più modelli: la colonna
--     `cockpit_indicator_model_id` resta vuota e l'appartenenza sta in
--     `sys_cockpit_model_indicators` (000548 è emendata per accettarlo).
--   · Quattordici modelli, uno per ruolo ghost di una banca: Retail banking, Capo filiale, Crediti,
--     Finanza e amministrazione, Operations, IT e digitale, Marketing e comunicazione, Gestione dei
--     rischi, Compliance e protezione dei dati, Antiriciclaggio, Internal audit, Affari legali e
--     societari, Direzione generale, Vertice. Chi li tiene: MANAGER per le unità, BRANCH_MANAGER per
--     le filiali, CEO per direzione generale e vertice (la stessa regola di 000495).
--   · I quattordici cockpit di RTL in PROTOTIPO, uno per unità ghost, e gli obiettivi 2026 di RTL
--     agganciati alle squadre come nel prototipo approvato. Il rischio di uscita non entra in
--     nessun modello di unità: Enzo, 8/12 03:28 UTC, lo ha spento per tutti finché non supera una
--     prova sui dati. Se RTL o un'unità ghost non ci sono (database di collaudo), quel cockpit non
--     nasce e lo si dice.
--
-- I DATI. Modelli, squadre e strumenti della piattaforma, scritti dalla catena e allineati a ogni
-- passata; cockpit e agganci di RTL nascono una volta e poi li decide la persona (ADR-0063 D3):
-- la seconda passata non li tocca.
-- CLASSIFICAZIONE E REGISTRO: tre tabelle classificate in 000429 e registrate in 000062;
-- `sys_cockpit_model_indicators` nell'allowlist PIATTAFORMA di db/scripts/verify-storia36-dossier.sql.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli DROP/ADD, funzioni CREATE OR REPLACE, trigger DROP IF EXISTS
--   e CREATE, semi con ON CONFLICT o NOT EXISTS; la seconda passata non scrive niente.
-- ROLLBACK DICHIARATO (tabelle nuove; gli agganci decisi dal tenant si perdono e lo si dichiara):
--   (EMENDATO 2026-12-12, revisione di #785 nota N3: l'ordine conta)
--   1. i 14 cockpit di RTL e i 3 di Heuresys (HS-CORP, HS-MGMT, HS-PROD) si ritirano dalla
--      pagina (non si cancellano: 000548);
--   2. DELETE FROM sys.sys_cockpit_indicators per i due UNIT.* (UNIT.PRO.PROCESSES_OWNED,
--      UNIT.AMM.OVERTIME_90D_PER_HEAD): hanno la colonna del modello vuota e senza la tabella dei
--      legami la post-condizione di 000548 li conterebbe come strumenti senza modello e sarebbe rossa;
--   3. DROP TABLE sys.sys_cockpit_deployment_kpis, sys.sys_cockpit_model_indicators, sys.sys_cockpit_squads;
--      DROP FUNCTION sys.sys_cockpit_deployment_kpis_guardia();
--   UPDATE sys_cockpit_models SET cockpit_model_is_active = false per i 14 modelli;
--   ALTER TABLE sys.sys_cockpit_models DROP COLUMN cockpit_model_scope, cockpit_model_kpi_mode,
--     cockpit_model_display_order;
--   e le righe in 000429, 000062, ruolo-agenti.sql, verify-storia36-dossier.sql.
--   Le soglie girate in 7c (EMENDATO 2026-12-13): rigirare minimo e traguardo delle righe di
--   sys_kpi_targets con kpi_target_metadata ? 'soglie_girate' e togliere il segno.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE _prima_000564 ON COMMIT DROP AS
SELECT (SELECT count(*) FROM sys.sys_tenancies) AS tenant,
       (SELECT count(*) FROM sys.sys_users) AS persone,
       (SELECT count(*) FROM sys.sys_organization_units) AS unita,
       (SELECT count(*) FROM sys.sys_kpi_definitions) AS kpi,
       (SELECT count(*) FROM sys.sys_kpi_targets) AS obiettivi;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_models WHERE cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE') THEN
    RAISE EXCEPTION '000564: manca il modello RISORSE_UMANE_ORGANIZZAZIONE (000548)';
  END IF;
  IF (SELECT count(*) FROM sys.sys_auth_roles WHERE auth_role_code IN ('MANAGER', 'BRANCH_MANAGER', 'CEO')) <> 3 THEN
    RAISE EXCEPTION '000564: mancano i ruoli MANAGER, BRANCH_MANAGER o CEO, che tengono i modelli delle unità';
  END IF;
END $$;

-- ── 1. Il modello dice che cosa guarda ─────────────────────────────────────────────────────
ALTER TABLE sys.sys_cockpit_models ADD COLUMN IF NOT EXISTS cockpit_model_scope varchar(8) NOT NULL DEFAULT 'UNITA';
ALTER TABLE sys.sys_cockpit_models ADD COLUMN IF NOT EXISTS cockpit_model_kpi_mode varchar(12) NOT NULL DEFAULT 'PERIMETRO';
ALTER TABLE sys.sys_cockpit_models ADD COLUMN IF NOT EXISTS cockpit_model_display_order smallint NOT NULL DEFAULT 0;

ALTER TABLE sys.sys_cockpit_models DROP CONSTRAINT IF EXISTS sys_cockpit_models_scope_check;
ALTER TABLE sys.sys_cockpit_models ADD CONSTRAINT sys_cockpit_models_scope_check
  CHECK (cockpit_model_scope IN ('TENANT', 'UNITA'));
ALTER TABLE sys.sys_cockpit_models DROP CONSTRAINT IF EXISTS sys_cockpit_models_kpi_mode_check;
ALTER TABLE sys.sys_cockpit_models ADD CONSTRAINT sys_cockpit_models_kpi_mode_check
  CHECK (cockpit_model_kpi_mode IN ('PERIMETRO', 'AGGANCIATI'));

UPDATE sys.sys_cockpit_models
   SET cockpit_model_scope = 'TENANT', cockpit_model_kpi_mode = 'AGGANCIATI', cockpit_model_display_order = 0
 WHERE cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE'
   AND (cockpit_model_scope, cockpit_model_kpi_mode, cockpit_model_display_order)
       IS DISTINCT FROM ('TENANT'::varchar, 'AGGANCIATI'::varchar, 0::smallint);

-- ── 2. I quattordici modelli delle unità ───────────────────────────────────────────────────
CREATE TEMP TABLE _modelli_000564 (
  code varchar(64), ord smallint, holder varchar(64), kpi_mode varchar(12),
  name_it text, name_en text, desc_it text, desc_en text
) ON COMMIT DROP;

INSERT INTO _modelli_000564 VALUES
  ('RETAIL_BANKING', 1, 'MANAGER', 'PERIMETRO', 'Retail banking', 'Retail banking',
   'Il cockpit di chi guida la rete commerciale retail: vendite e clientela, servizio e reclami, rischi di vendita e conformità, governo della rete, con le persone, i processi e i progetti della divisione.',
   'The cockpit of whoever leads the retail commercial network: sales and customers, service and complaints, sales risk and compliance, network management, with the division''s people, processes and projects.'),
  ('CAPO_FILIALE', 2, 'BRANCH_MANAGER', 'PERIMETRO', 'Capo filiale', 'Branch head',
   'Il cockpit di chi guida una filiale: vendite e relazione, cassa e sportello, sicurezza e confronto fra le filiali servite, con le persone della filiale.',
   'The cockpit of whoever leads a branch: sales and relationship, cash and counter, security and comparison among the branches served, with the branch''s people.'),
  ('CREDITI', 3, 'MANAGER', 'PERIMETRO', 'Crediti', 'Lending',
   'Il cockpit di chi guida i crediti: istruttoria ed erogazione, monitoraggio e deteriorati, rating e poteri di delibera, con le persone, i processi e i progetti della divisione.',
   'The cockpit of whoever leads lending: underwriting and disbursement, monitoring and non-performing loans, rating and lending authorities, with the division''s people, processes and projects.'),
  ('FINANZA_AMMINISTRAZIONE', 4, 'MANAGER', 'PERIMETRO', 'Finanza e amministrazione', 'Finance and administration',
   'Il cockpit di chi guida la finanza: tesoreria e liquidità, bilancio e segnalazioni, pianificazione e controllo, con le persone, i processi e i progetti della divisione.',
   'The cockpit of whoever leads finance: treasury and liquidity, accounts and reporting, planning and control, with the division''s people, processes and projects.'),
  ('OPERATIONS', 5, 'MANAGER', 'PERIMETRO', 'Operations', 'Operations',
   'Il cockpit di chi guida le operations: pagamenti, back office dei conti, qualità e reclami operativi, con le persone, i processi e i progetti della divisione.',
   'The cockpit of whoever leads operations: payments, account back office, quality and operational complaints, with the division''s people, processes and projects.'),
  ('IT_DIGITALE', 6, 'MANAGER', 'PERIMETRO', 'IT e digitale', 'IT and digital',
   'Il cockpit di chi guida i sistemi informativi: esercizio e continuità operativa, sicurezza informatica, sviluppo, rilasci e progetti, con le persone e i processi della divisione.',
   'The cockpit of whoever leads information systems: operations and resilience, cyber security, development, releases and projects, with the division''s people and processes.'),
  ('MARKETING_COMUNICAZIONE', 7, 'MANAGER', 'PERIMETRO', 'Marketing e comunicazione', 'Marketing and communication',
   'Il cockpit di chi guida il marketing: campagne e conversione, clientela e marca, con le persone, i processi e i progetti della direzione.',
   'The cockpit of whoever leads marketing: campaigns and conversion, customers and brand, with the department''s people, processes and projects.'),
  ('GESTIONE_RISCHI', 8, 'MANAGER', 'PERIMETRO', 'Gestione dei rischi', 'Risk management',
   'Il cockpit della funzione di gestione dei rischi: propensione al rischio e limiti, modelli e prove di stress, con le persone e i processi della funzione.',
   'The cockpit of the risk management function: risk appetite and limits, models and stress tests, with the function''s people and processes.'),
  ('COMPLIANCE', 9, 'MANAGER', 'PERIMETRO', 'Compliance e protezione dei dati', 'Compliance and data protection',
   'Il cockpit della funzione di conformità: conformità normativa, protezione dei dati e obblighi formativi della banca, con le persone e i processi della funzione.',
   'The cockpit of the compliance function: regulatory compliance, data protection and the bank''s training obligations, with the function''s people and processes.'),
  ('ANTIRICICLAGGIO', 10, 'MANAGER', 'PERIMETRO', 'Antiriciclaggio', 'Anti-money laundering',
   'Il cockpit della funzione antiriciclaggio: segnalazioni e alert, adeguata verifica, formazione antiriciclaggio, con le persone e i processi della funzione.',
   'The cockpit of the anti-money laundering function: reports and alerts, customer due diligence, AML training, with the function''s people and processes.'),
  ('INTERNAL_AUDIT', 11, 'MANAGER', 'PERIMETRO', 'Internal audit', 'Internal audit',
   'Il cockpit della funzione di revisione interna: piano di audit, rilievi e azioni, con le persone e i processi della funzione. Le segnalazioni di illeciti non entrano (ADR-0036 §5).',
   'The cockpit of the internal audit function: audit plan, findings and actions, with the function''s people and processes. Whistleblowing reports are excluded (ADR-0036 §5).'),
  ('AFFARI_LEGALI', 12, 'MANAGER', 'PERIMETRO', 'Affari legali e societari', 'Legal and corporate affairs',
   'Il cockpit di chi guida gli affari legali: contenzioso e affari societari, con le persone e i processi della direzione.',
   'The cockpit of whoever leads legal affairs: litigation and corporate affairs, with the department''s people and processes.'),
  ('DIREZIONE_GENERALE', 13, 'CEO', 'AGGANCIATI', 'Direzione generale', 'General management',
   'Il cockpit della direzione generale: piano ed esecuzione, divisioni a confronto e progetti, con le persone e i processi di tutto ciò che la direzione governa.',
   'The cockpit of general management: plan and execution, divisions compared and projects, with the people and processes of everything management governs.'),
  ('VERTICE', 14, 'CEO', 'AGGANCIATI', 'Vertice', 'Top management',
   'Il cockpit del vertice della banca: redditività e crescita, capitale, liquidità e rischi, controlli, con le persone e i processi di tutta la banca.',
   'The cockpit of the bank''s top management: profitability and growth, capital, liquidity and risk, controls, with the people and processes of the whole bank.');

INSERT INTO sys.sys_cockpit_models
  (cockpit_model_code, cockpit_model_name, cockpit_model_description, cockpit_model_holder_role_id,
   cockpit_model_scope, cockpit_model_kpi_mode, cockpit_model_display_order)
SELECT m.code, m.name_it, m.desc_it, r.auth_role_id, 'UNITA', m.kpi_mode, m.ord
  FROM _modelli_000564 m
  JOIN sys.sys_auth_roles r ON r.auth_role_code = m.holder
ON CONFLICT (cockpit_model_code) DO UPDATE
   SET cockpit_model_name           = EXCLUDED.cockpit_model_name,
       cockpit_model_description    = EXCLUDED.cockpit_model_description,
       cockpit_model_holder_role_id = EXCLUDED.cockpit_model_holder_role_id,
       cockpit_model_scope          = EXCLUDED.cockpit_model_scope,
       cockpit_model_kpi_mode       = EXCLUDED.cockpit_model_kpi_mode,
       cockpit_model_display_order  = EXCLUDED.cockpit_model_display_order,
       cockpit_model_is_active      = true,
       updated_at                   = now()
 WHERE (sys_cockpit_models.cockpit_model_name, sys_cockpit_models.cockpit_model_description,
        sys_cockpit_models.cockpit_model_holder_role_id, sys_cockpit_models.cockpit_model_scope,
        sys_cockpit_models.cockpit_model_kpi_mode, sys_cockpit_models.cockpit_model_display_order,
        sys_cockpit_models.cockpit_model_is_active)
       IS DISTINCT FROM
       (EXCLUDED.cockpit_model_name, EXCLUDED.cockpit_model_description,
        EXCLUDED.cockpit_model_holder_role_id, EXCLUDED.cockpit_model_scope,
        EXCLUDED.cockpit_model_kpi_mode, EXCLUDED.cockpit_model_display_order, true);

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_cockpit_models', cm.cockpit_model_id, f.field, 'en', f.text, 'MANUAL'
  FROM _modelli_000564 m
  JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = m.code
 CROSS JOIN LATERAL (VALUES ('name', m.name_en), ('description', m.desc_en)) AS f(field, text)
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
   SET text = EXCLUDED.text
 WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- ── 3. Le squadre di un modello ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_squads (
  cockpit_squad_id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_squad_model_id       uuid NOT NULL REFERENCES sys.sys_cockpit_models(cockpit_model_id) ON DELETE RESTRICT,
  cockpit_squad_code           varchar(24) NOT NULL,
  cockpit_squad_kind           varchar(12) NOT NULL,
  cockpit_squad_name           varchar(160) NOT NULL,
  cockpit_squad_display_order  smallint NOT NULL,
  created_at                   timestamptz NOT NULL DEFAULT now(),
  updated_at                   timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_squads_model_code_uq
  ON sys.sys_cockpit_squads (cockpit_squad_model_id, cockpit_squad_code);
-- la coppia (modello, squadra) è la chiave a cui puntano strumenti e agganci: così una squadra di
-- un altro modello non si può scegliere nemmeno per sbaglio
CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_squads_model_id_uq
  ON sys.sys_cockpit_squads (cockpit_squad_model_id, cockpit_squad_id);

ALTER TABLE sys.sys_cockpit_squads DROP CONSTRAINT IF EXISTS sys_cockpit_squads_code_check;
ALTER TABLE sys.sys_cockpit_squads ADD CONSTRAINT sys_cockpit_squads_code_check
  CHECK (cockpit_squad_code ~ '^[A-Z][A-Z0-9_]{1,23}$');
ALTER TABLE sys.sys_cockpit_squads DROP CONSTRAINT IF EXISTS sys_cockpit_squads_kind_check;
ALTER TABLE sys.sys_cockpit_squads ADD CONSTRAINT sys_cockpit_squads_kind_check
  CHECK (cockpit_squad_kind IN ('MESTIERE', 'OBIETTIVI', 'PERSONE', 'PROCESSI'));
ALTER TABLE sys.sys_cockpit_squads DROP CONSTRAINT IF EXISTS sys_cockpit_squads_name_check;
ALTER TABLE sys.sys_cockpit_squads ADD CONSTRAINT sys_cockpit_squads_name_check
  CHECK (length(btrim(cockpit_squad_name)) > 0);

DROP TRIGGER IF EXISTS sys_cockpit_squads_set_updated_at ON sys.sys_cockpit_squads;
CREATE TRIGGER sys_cockpit_squads_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_squads
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_cockpit_squads IS
  'ADR-0063 D2, mig 000564: le squadre di un modello di cockpit (mestiere, obiettivi dell''unità, persone, processi e progetti); nome in italiano, inglese in sys_reference_translations.';

CREATE TEMP TABLE _squadre_000564 (
  model varchar(64), code varchar(24), kind varchar(12), ord smallint, name_it text, name_en text
) ON COMMIT DROP;

-- le sette squadre del cockpit HR, con i nomi della pagina di oggi
INSERT INTO _squadre_000564 VALUES
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'TALENTI', 'MESTIERE', 1, 'Talenti e rimpiazzo', 'Talent and succession'),
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'COMPETENZE', 'MESTIERE', 2, 'Competenze e formazione', 'Skills and learning'),
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'OBIETTIVI', 'MESTIERE', 3, 'Obiettivi e valutazioni', 'Goals and reviews'),
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'SELEZIONE', 'MESTIERE', 4, 'Selezione', 'Recruiting'),
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'ORGANIZZAZIONE', 'MESTIERE', 5, 'Organizzazione, cambiamento e clima', 'Organization, change and climate'),
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'PROCESSI', 'PROCESSI', 6, 'Processi e progetti', 'Processes and projects'),
  ('RISORSE_UMANE_ORGANIZZAZIONE', 'AMMINISTRAZIONE', 'MESTIERE', 7, 'Amministrazione e retribuzioni', 'Administration and pay');

-- le squadre del mestiere di ogni modello di unità, come nel prototipo approvato
INSERT INTO _squadre_000564 VALUES
  ('RETAIL_BANKING', 'VENDITE', 'MESTIERE', 1, 'Vendite e clientela', 'Sales and customers'),
  ('RETAIL_BANKING', 'SERVIZIO', 'MESTIERE', 2, 'Servizio e reclami', 'Service and complaints'),
  ('RETAIL_BANKING', 'RISCHI_VENDITA', 'MESTIERE', 3, 'Rischi di vendita e conformità', 'Sales risk and compliance'),
  ('RETAIL_BANKING', 'GOVERNO_RETE', 'MESTIERE', 4, 'Governo della rete', 'Network management'),
  ('CAPO_FILIALE', 'VENDITE', 'MESTIERE', 1, 'Vendite e relazione', 'Sales and relationship'),
  ('CAPO_FILIALE', 'CASSA', 'MESTIERE', 2, 'Cassa e sportello', 'Cash and counter'),
  ('CAPO_FILIALE', 'SICUREZZA', 'MESTIERE', 3, 'Sicurezza', 'Security'),
  ('CAPO_FILIALE', 'CONFRONTO', 'MESTIERE', 4, 'Confronto fra filiali', 'Branch comparison'),
  ('CREDITI', 'ISTRUTTORIA', 'MESTIERE', 1, 'Istruttoria ed erogazione', 'Underwriting and disbursement'),
  ('CREDITI', 'MONITORAGGIO', 'MESTIERE', 2, 'Monitoraggio e deteriorati', 'Monitoring and non-performing loans'),
  ('CREDITI', 'RATING', 'MESTIERE', 3, 'Rating e poteri di delibera', 'Rating and lending authorities'),
  ('FINANZA_AMMINISTRAZIONE', 'TESORERIA', 'MESTIERE', 1, 'Tesoreria e liquidità', 'Treasury and liquidity'),
  ('FINANZA_AMMINISTRAZIONE', 'BILANCIO', 'MESTIERE', 2, 'Bilancio e segnalazioni', 'Accounts and reporting'),
  ('FINANZA_AMMINISTRAZIONE', 'PIANIFICAZIONE', 'MESTIERE', 3, 'Pianificazione e controllo', 'Planning and control'),
  ('OPERATIONS', 'PAGAMENTI', 'MESTIERE', 1, 'Pagamenti', 'Payments'),
  ('OPERATIONS', 'BACK_OFFICE', 'MESTIERE', 2, 'Back office dei conti', 'Account back office'),
  ('OPERATIONS', 'QUALITA', 'MESTIERE', 3, 'Qualità e reclami operativi', 'Quality and operational complaints'),
  ('IT_DIGITALE', 'ESERCIZIO', 'MESTIERE', 1, 'Esercizio e continuità operativa', 'Operations and resilience'),
  ('IT_DIGITALE', 'SICUREZZA', 'MESTIERE', 2, 'Sicurezza informatica', 'Cyber security'),
  ('IT_DIGITALE', 'SVILUPPO', 'MESTIERE', 3, 'Sviluppo, rilasci e progetti', 'Development, releases and projects'),
  ('MARKETING_COMUNICAZIONE', 'CAMPAGNE', 'MESTIERE', 1, 'Campagne e conversione', 'Campaigns and conversion'),
  ('MARKETING_COMUNICAZIONE', 'CLIENTELA', 'MESTIERE', 2, 'Clientela e marca', 'Customers and brand'),
  ('GESTIONE_RISCHI', 'PROPENSIONE', 'MESTIERE', 1, 'Propensione al rischio e limiti', 'Risk appetite and limits'),
  ('GESTIONE_RISCHI', 'MODELLI', 'MESTIERE', 2, 'Modelli e prove di stress', 'Models and stress tests'),
  ('COMPLIANCE', 'NORMATIVA', 'MESTIERE', 1, 'Conformità normativa', 'Regulatory compliance'),
  ('COMPLIANCE', 'PROTEZIONE_DATI', 'MESTIERE', 2, 'Protezione dei dati', 'Data protection'),
  ('COMPLIANCE', 'OBBLIGHI_FORMATIVI', 'MESTIERE', 3, 'Obblighi formativi della banca', 'Bank training obligations'),
  ('ANTIRICICLAGGIO', 'SEGNALAZIONI', 'MESTIERE', 1, 'Segnalazioni e alert', 'Reports and alerts'),
  ('ANTIRICICLAGGIO', 'ADEGUATA_VERIFICA', 'MESTIERE', 2, 'Adeguata verifica', 'Customer due diligence'),
  ('ANTIRICICLAGGIO', 'FORMAZIONE', 'MESTIERE', 3, 'Formazione antiriciclaggio', 'AML training'),
  ('INTERNAL_AUDIT', 'PIANO_AUDIT', 'MESTIERE', 1, 'Piano di audit', 'Audit plan'),
  ('INTERNAL_AUDIT', 'RILIEVI', 'MESTIERE', 2, 'Rilievi e azioni', 'Findings and actions'),
  ('AFFARI_LEGALI', 'CONTENZIOSO', 'MESTIERE', 1, 'Contenzioso', 'Litigation'),
  ('AFFARI_LEGALI', 'AFFARI_SOCIETARI', 'MESTIERE', 2, 'Affari societari', 'Corporate affairs'),
  ('DIREZIONE_GENERALE', 'PIANO', 'MESTIERE', 1, 'Piano ed esecuzione', 'Plan and execution'),
  ('DIREZIONE_GENERALE', 'DIVISIONI', 'MESTIERE', 2, 'Divisioni a confronto', 'Divisions compared'),
  ('VERTICE', 'REDDITIVITA', 'MESTIERE', 1, 'Redditività e crescita', 'Profitability and growth'),
  ('VERTICE', 'CAPITALE_RISCHI', 'MESTIERE', 2, 'Capitale, liquidità e rischi', 'Capital, liquidity and risk'),
  ('VERTICE', 'CONTROLLI', 'MESTIERE', 3, 'Controlli', 'Controls');

-- ogni modello di unità ha anche gli obiettivi dell'unità, le persone, i processi e i progetti
INSERT INTO _squadre_000564
SELECT m.code, s.code, s.kind, s.ord, s.name_it, s.name_en
  FROM _modelli_000564 m
 CROSS JOIN (VALUES
   ('OBIETTIVI_UNITA', 'OBIETTIVI', 50::smallint, 'Obiettivi dell''unità', 'Unit targets'),
   ('PERSONE', 'PERSONE', 60::smallint, 'Persone dell''unità', 'People of the unit'),
   ('PROCESSI_PROGETTI', 'PROCESSI', 70::smallint, 'Processi e progetti', 'Processes and projects')
 ) AS s(code, kind, ord, name_it, name_en);

INSERT INTO sys.sys_cockpit_squads
  (cockpit_squad_model_id, cockpit_squad_code, cockpit_squad_kind, cockpit_squad_name, cockpit_squad_display_order)
SELECT cm.cockpit_model_id, s.code, s.kind, s.name_it, s.ord
  FROM _squadre_000564 s
  JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = s.model
ON CONFLICT (cockpit_squad_model_id, cockpit_squad_code) DO UPDATE
   SET cockpit_squad_kind          = EXCLUDED.cockpit_squad_kind,
       cockpit_squad_name          = EXCLUDED.cockpit_squad_name,
       cockpit_squad_display_order = EXCLUDED.cockpit_squad_display_order
 WHERE (sys_cockpit_squads.cockpit_squad_kind, sys_cockpit_squads.cockpit_squad_name,
        sys_cockpit_squads.cockpit_squad_display_order)
       IS DISTINCT FROM
       (EXCLUDED.cockpit_squad_kind, EXCLUDED.cockpit_squad_name, EXCLUDED.cockpit_squad_display_order);

INSERT INTO sys.sys_translatable_field (entity_table, entity_pk_column, field, entity_field_column, note)
VALUES ('sys_cockpit_squads', 'cockpit_squad_id', 'name', 'cockpit_squad_name', 'squadre dei modelli di cockpit')
ON CONFLICT (entity_table, field) DO UPDATE
  SET entity_pk_column = EXCLUDED.entity_pk_column,
      entity_field_column = EXCLUDED.entity_field_column,
      note = EXCLUDED.note
WHERE (sys_translatable_field.entity_pk_column, sys_translatable_field.entity_field_column, sys_translatable_field.note)
      IS DISTINCT FROM (EXCLUDED.entity_pk_column, EXCLUDED.entity_field_column, EXCLUDED.note);

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_cockpit_squads', q.cockpit_squad_id, 'name', 'en', s.name_en, 'MANUAL'
  FROM _squadre_000564 s
  JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = s.model
  JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_model_id = cm.cockpit_model_id AND q.cockpit_squad_code = s.code
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
   SET text = EXCLUDED.text
 WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- ── 4. Due strumenti nuovi, misurati sul perimetro dell'unità ──────────────────────────────
-- Appartengono a tutti i modelli di unità e a nessuno in esclusiva: `cockpit_indicator_model_id`
-- resta vuoto, l'appartenenza sta in sys_cockpit_model_indicators (§5). Il ruolo è MANAGER, chi
-- tiene un'unità; la colonna `squad` (vincolata alle squadre HR da 000528) dice la famiglia.
CREATE TEMP TABLE _strumenti_000564 (
  code varchar(64), squad varchar(24), ord smallint, unit varchar(16), polarity varchar(24),
  cadence varchar(16), sources text, name_it text, def_it text, name_en text, def_en text
) ON COMMIT DROP;

INSERT INTO _strumenti_000564 VALUES
  ('UNIT.PRO.PROCESSES_OWNED', 'PROCESSI', 40, 'CONTEGGIO', 'TARGET_RANGE', 'MENSILE', 'tenant_processes',
   'Processi di cui l''unità è responsabile',
   'Processi attivi del tenant con la posizione responsabile in un''unità del perimetro.',
   'Processes owned by the unit',
   'Active tenant processes whose owner position is in a unit of the scope.'),
  ('UNIT.AMM.OVERTIME_90D_PER_HEAD', 'AMMINISTRAZIONE', 41, 'RAPPORTO', 'LOWER_IS_BETTER', 'MENSILE', 'overtime',
   'Straordinari a 90 giorni pro capite',
   'Ore di straordinario approvate, esportate o pagate negli ultimi 90 giorni, divise per le persone in forza del perimetro.',
   'Overtime over 90 days per head',
   'Overtime hours approved, exported or paid in the last 90 days, divided by the people in force in the scope.');

INSERT INTO sys.sys_cockpit_indicators (
  cockpit_indicator_code, cockpit_indicator_role_id, cockpit_indicator_squad,
  cockpit_indicator_display_order, cockpit_indicator_unit, cockpit_indicator_polarity,
  cockpit_indicator_cadence, cockpit_indicator_is_primary, cockpit_indicator_sources,
  cockpit_indicator_name, cockpit_indicator_definition)
SELECT s.code, r.auth_role_id, s.squad, s.ord, s.unit, s.polarity, s.cadence, false,
       s.sources, s.name_it, s.def_it
  FROM _strumenti_000564 s
  JOIN sys.sys_auth_roles r ON r.auth_role_code = 'MANAGER'
ON CONFLICT (cockpit_indicator_code) DO UPDATE SET
  cockpit_indicator_role_id       = EXCLUDED.cockpit_indicator_role_id,
  cockpit_indicator_squad         = EXCLUDED.cockpit_indicator_squad,
  cockpit_indicator_display_order = EXCLUDED.cockpit_indicator_display_order,
  cockpit_indicator_unit          = EXCLUDED.cockpit_indicator_unit,
  cockpit_indicator_polarity      = EXCLUDED.cockpit_indicator_polarity,
  cockpit_indicator_cadence       = EXCLUDED.cockpit_indicator_cadence,
  cockpit_indicator_sources       = EXCLUDED.cockpit_indicator_sources,
  cockpit_indicator_name          = EXCLUDED.cockpit_indicator_name,
  cockpit_indicator_definition    = EXCLUDED.cockpit_indicator_definition,
  cockpit_indicator_is_active     = true
WHERE (sys_cockpit_indicators.cockpit_indicator_role_id, sys_cockpit_indicators.cockpit_indicator_squad,
       sys_cockpit_indicators.cockpit_indicator_display_order, sys_cockpit_indicators.cockpit_indicator_unit,
       sys_cockpit_indicators.cockpit_indicator_polarity, sys_cockpit_indicators.cockpit_indicator_cadence,
       sys_cockpit_indicators.cockpit_indicator_sources, sys_cockpit_indicators.cockpit_indicator_name,
       sys_cockpit_indicators.cockpit_indicator_definition, sys_cockpit_indicators.cockpit_indicator_is_active)
  IS DISTINCT FROM
      (EXCLUDED.cockpit_indicator_role_id, EXCLUDED.cockpit_indicator_squad,
       EXCLUDED.cockpit_indicator_display_order, EXCLUDED.cockpit_indicator_unit,
       EXCLUDED.cockpit_indicator_polarity, EXCLUDED.cockpit_indicator_cadence,
       EXCLUDED.cockpit_indicator_sources, EXCLUDED.cockpit_indicator_name,
       EXCLUDED.cockpit_indicator_definition, true);

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_cockpit_indicators', i.cockpit_indicator_id, f.field, 'en', f.text, 'MANUAL'
  FROM _strumenti_000564 s
  JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
 CROSS JOIN LATERAL (VALUES ('name', s.name_en), ('definition', s.def_en)) AS f(field, text)
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
  SET text = EXCLUDED.text, source = EXCLUDED.source, updated_at = now()
WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- la soglia proposta dall'agente per gli straordinari, per ogni tenant, come nel prototipo
-- (verde fino a 12 ore, ambra fino a 24); i processi posseduti sono neutri e non ne hanno
INSERT INTO sys.sys_cockpit_thresholds (
  cockpit_threshold_tenant_id, cockpit_threshold_indicator_id,
  cockpit_threshold_amber_above, cockpit_threshold_red_above,
  cockpit_threshold_status, cockpit_threshold_origin, cockpit_threshold_rationale)
SELECT t.tenant_id, i.cockpit_indicator_id, 12, 24, 'PROPOSTA', 'PROPOSTA_AGENTE',
       'Soglia del prototipo dei cockpit delle unità (8/12/2026), da approvare dalla persona che tiene il ruolo.'
  FROM sys.sys_cockpit_indicators i
 CROSS JOIN sys.sys_tenancies t
 WHERE i.cockpit_indicator_code = 'UNIT.AMM.OVERTIME_90D_PER_HEAD'
   AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_thresholds x
                    WHERE x.cockpit_threshold_tenant_id = t.tenant_id
                      AND x.cockpit_threshold_indicator_id = i.cockpit_indicator_id);

-- ── 5. Lo strumento nel modello ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_model_indicators (
  cockpit_model_id                  uuid NOT NULL REFERENCES sys.sys_cockpit_models(cockpit_model_id) ON DELETE RESTRICT,
  cockpit_indicator_id              uuid NOT NULL REFERENCES sys.sys_cockpit_indicators(cockpit_indicator_id) ON DELETE RESTRICT,
  cockpit_model_indicator_squad_id  uuid NOT NULL,
  cockpit_model_indicator_order     smallint NOT NULL,
  cockpit_model_indicator_is_primary boolean NOT NULL DEFAULT false,
  created_at                        timestamptz NOT NULL DEFAULT now(),
  updated_at                        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cockpit_model_id, cockpit_indicator_id),
  -- la squadra è del modello stesso
  FOREIGN KEY (cockpit_model_id, cockpit_model_indicator_squad_id)
    REFERENCES sys.sys_cockpit_squads (cockpit_squad_model_id, cockpit_squad_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS sys_cockpit_model_indicators_indicator_idx
  ON sys.sys_cockpit_model_indicators (cockpit_indicator_id);

DROP TRIGGER IF EXISTS sys_cockpit_model_indicators_set_updated_at ON sys.sys_cockpit_model_indicators;
CREATE TRIGGER sys_cockpit_model_indicators_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_model_indicators
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_cockpit_model_indicators IS
  'ADR-0063 D2, mig 000564: gli strumenti di un modello di cockpit, con la squadra del modello, l''ordine e il parametro di volo; uno strumento delle persone è lo stesso in tutti i modelli.';

CREATE TEMP TABLE _legami_000564 (
  model varchar(64), code varchar(64), squad varchar(24), ord smallint, is_primary boolean
) ON COMMIT DROP;

-- il modello HR: i suoi 39 strumenti, con la squadra, l'ordine e il parametro di volo di oggi
INSERT INTO _legami_000564
SELECT 'RISORSE_UMANE_ORGANIZZAZIONE', i.cockpit_indicator_code, i.cockpit_indicator_squad,
       i.cockpit_indicator_display_order, i.cockpit_indicator_is_primary
  FROM sys.sys_cockpit_indicators i
  JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = i.cockpit_indicator_model_id
 WHERE m.cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE';

-- i modelli di unità: le persone dell'unità e i processi e progetti. Il rischio di uscita
-- (HR.TAL.FLIGHT_RISK_HIGH) non entra: spento per tutti da Enzo l'8/12 finché non supera una
-- prova sui dati.
INSERT INTO _legami_000564
SELECT m.code, s.code, s.squad, s.ord, false
  FROM _modelli_000564 m
 CROSS JOIN (VALUES
   ('HR.ORG.POSITIONS_FILLED', 'PERSONE', 1::smallint),
   ('HR.TAL.CRITICAL_READY_NOW', 'PERSONE', 2::smallint),
   ('HR.TAL.CRITICAL_NO_SUCCESSOR', 'PERSONE', 3::smallint),
   ('HR.COM.CRITICAL_GAP_POSITIONS', 'PERSONE', 4::smallint),
   ('HR.COM.POSITIONS_WITHOUT_REQUIREMENTS', 'PERSONE', 5::smallint),
   ('HR.COM.MANDATORY_OVERDUE', 'PERSONE', 6::smallint),
   ('HR.COM.CERT_EXPIRING_90D', 'PERSONE', 7::smallint),
   ('HR.COM.TRAINING_COMPLETION', 'PERSONE', 8::smallint),
   ('HR.OBV.GOALS_OVERDUE', 'PERSONE', 9::smallint),
   ('HR.OBV.KPI_MEASURED', 'PERSONE', 10::smallint),
   ('HR.TAL.EXIT_RATE_12M', 'PERSONE', 11::smallint),
   ('HR.SEL.VACANT_OVER_90D', 'PERSONE', 12::smallint),
   ('HR.AMM.ABSENCE_RATE_30D', 'PERSONE', 13::smallint),
   ('UNIT.AMM.OVERTIME_90D_PER_HEAD', 'PERSONE', 14::smallint),
   ('UNIT.PRO.PROCESSES_OWNED', 'PROCESSI_PROGETTI', 1::smallint),
   ('HR.PRO.PROJECTS_PLANNED', 'PROCESSI_PROGETTI', 2::smallint)
 ) AS s(code, squad, ord);

-- i parametri di volo delle persone, dal prototipo approvato (gli altri sono gli obiettivi
-- agganciati, §7)
UPDATE _legami_000564 l SET is_primary = true
  FROM (VALUES
    ('RETAIL_BANKING', 'HR.ORG.POSITIONS_FILLED'),
    ('CAPO_FILIALE', 'HR.OBV.GOALS_OVERDUE'),
    ('CREDITI', 'HR.COM.CRITICAL_GAP_POSITIONS'),
    ('FINANZA_AMMINISTRAZIONE', 'HR.COM.CRITICAL_GAP_POSITIONS'),
    ('GESTIONE_RISCHI', 'HR.TAL.CRITICAL_READY_NOW'),
    ('COMPLIANCE', 'HR.COM.MANDATORY_OVERDUE'),
    ('COMPLIANCE', 'HR.TAL.CRITICAL_READY_NOW'),
    ('ANTIRICICLAGGIO', 'HR.TAL.CRITICAL_READY_NOW'),
    ('INTERNAL_AUDIT', 'HR.TAL.CRITICAL_READY_NOW'),
    ('AFFARI_LEGALI', 'HR.OBV.GOALS_OVERDUE'),
    ('DIREZIONE_GENERALE', 'HR.TAL.CRITICAL_READY_NOW'),
    ('DIREZIONE_GENERALE', 'HR.OBV.GOALS_OVERDUE'),
    ('DIREZIONE_GENERALE', 'HR.ORG.POSITIONS_FILLED'),
    ('DIREZIONE_GENERALE', 'HR.COM.CRITICAL_GAP_POSITIONS'),
    ('VERTICE', 'HR.TAL.CRITICAL_READY_NOW')
  ) AS p(model, code)
 WHERE l.model = p.model AND l.code = p.code;

INSERT INTO sys.sys_cockpit_model_indicators
  (cockpit_model_id, cockpit_indicator_id, cockpit_model_indicator_squad_id,
   cockpit_model_indicator_order, cockpit_model_indicator_is_primary)
SELECT cm.cockpit_model_id, i.cockpit_indicator_id, q.cockpit_squad_id, l.ord, l.is_primary
  FROM _legami_000564 l
  JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = l.model
  JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = l.code
  JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_model_id = cm.cockpit_model_id AND q.cockpit_squad_code = l.squad
ON CONFLICT (cockpit_model_id, cockpit_indicator_id) DO UPDATE
   SET cockpit_model_indicator_squad_id   = EXCLUDED.cockpit_model_indicator_squad_id,
       cockpit_model_indicator_order      = EXCLUDED.cockpit_model_indicator_order,
       cockpit_model_indicator_is_primary = EXCLUDED.cockpit_model_indicator_is_primary
 WHERE (sys_cockpit_model_indicators.cockpit_model_indicator_squad_id,
        sys_cockpit_model_indicators.cockpit_model_indicator_order,
        sys_cockpit_model_indicators.cockpit_model_indicator_is_primary)
       IS DISTINCT FROM
       (EXCLUDED.cockpit_model_indicator_squad_id, EXCLUDED.cockpit_model_indicator_order,
        EXCLUDED.cockpit_model_indicator_is_primary);

-- lo stato dichiarato: un legame che il file non dichiara più esce dal modello (catalogo della
-- piattaforma, nessun dato di tenant)
DELETE FROM sys.sys_cockpit_model_indicators x
 USING sys.sys_cockpit_models cm, sys.sys_cockpit_indicators i
 WHERE cm.cockpit_model_id = x.cockpit_model_id
   AND i.cockpit_indicator_id = x.cockpit_indicator_id
   AND cm.cockpit_model_code IN (SELECT DISTINCT model FROM _legami_000564)
   AND NOT EXISTS (SELECT 1 FROM _legami_000564 l WHERE l.model = cm.cockpit_model_code AND l.code = i.cockpit_indicator_code);

-- ── 6. Gli obiettivi del tenant agganciati alle squadre del suo cockpit ────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_deployment_kpis (
  cockpit_deployment_kpi_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_deployment_kpi_tenant_id   uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_deployment_id              uuid NOT NULL REFERENCES sys.sys_cockpit_deployments(cockpit_deployment_id) ON DELETE CASCADE,
  cockpit_deployment_kpi_definition_id uuid NOT NULL REFERENCES sys.sys_kpi_definitions(kpi_definition_id) ON DELETE CASCADE,
  cockpit_deployment_kpi_squad_id    uuid NOT NULL REFERENCES sys.sys_cockpit_squads(cockpit_squad_id) ON DELETE RESTRICT,
  cockpit_deployment_kpi_is_primary  boolean NOT NULL DEFAULT false,
  cockpit_deployment_kpi_order       smallint NOT NULL DEFAULT 0,
  created_at                         timestamptz NOT NULL DEFAULT now(),
  updated_at                         timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_deployment_kpis_uq
  ON sys.sys_cockpit_deployment_kpis (cockpit_deployment_id, cockpit_deployment_kpi_definition_id);
CREATE INDEX IF NOT EXISTS sys_cockpit_deployment_kpis_tenant_idx
  ON sys.sys_cockpit_deployment_kpis (cockpit_deployment_kpi_tenant_id);
CREATE INDEX IF NOT EXISTS sys_cockpit_deployment_kpis_kpi_idx
  ON sys.sys_cockpit_deployment_kpis (cockpit_deployment_kpi_definition_id);

DROP TRIGGER IF EXISTS sys_cockpit_deployment_kpis_set_updated_at ON sys.sys_cockpit_deployment_kpis;
CREATE TRIGGER sys_cockpit_deployment_kpis_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_deployment_kpis
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_cockpit_deployment_kpis IS
  'ADR-0063 D2-D3, mig 000564: un obiettivo del tenant (definizione di KPI) agganciato a una squadra del suo cockpit, con il parametro di volo; il modello dice le squadre, il tenant dove va il suo obiettivo.';

CREATE OR REPLACE FUNCTION sys.sys_cockpit_deployment_kpis_guardia() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_tenant uuid; v_model uuid; v_kpi_tenant uuid; v_squad_model uuid;
BEGIN
  SELECT d.cockpit_deployment_tenant_id, d.cockpit_deployment_model_id INTO v_tenant, v_model
    FROM sys.sys_cockpit_deployments d WHERE d.cockpit_deployment_id = NEW.cockpit_deployment_id;
  IF NEW.cockpit_deployment_kpi_tenant_id IS DISTINCT FROM v_tenant THEN
    RAISE EXCEPTION 'COCKPIT_KPI_ALTRO_TENANT: l''aggancio è del tenant del cockpit'
      USING ERRCODE = 'check_violation';
  END IF;
  SELECT k.kpi_definition_tenant_id INTO v_kpi_tenant
    FROM sys.sys_kpi_definitions k WHERE k.kpi_definition_id = NEW.cockpit_deployment_kpi_definition_id;
  IF v_kpi_tenant IS NOT NULL AND v_kpi_tenant <> v_tenant THEN
    RAISE EXCEPTION 'COCKPIT_KPI_ALTRO_TENANT: la definizione del KPI è di un altro tenant'
      USING ERRCODE = 'check_violation';
  END IF;
  SELECT q.cockpit_squad_model_id INTO v_squad_model
    FROM sys.sys_cockpit_squads q WHERE q.cockpit_squad_id = NEW.cockpit_deployment_kpi_squad_id;
  IF v_squad_model IS DISTINCT FROM v_model THEN
    RAISE EXCEPTION 'COCKPIT_KPI_SQUADRA_ALTRO_MODELLO: la squadra è del modello del cockpit'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_deployment_kpis_guardia ON sys.sys_cockpit_deployment_kpis;
CREATE TRIGGER sys_cockpit_deployment_kpis_guardia
  BEFORE INSERT OR UPDATE ON sys.sys_cockpit_deployment_kpis
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_deployment_kpis_guardia();

-- ── 7. I quattordici cockpit di RTL in prototipo, con i loro obiettivi ─────────────────────
-- Nascono una volta: un cockpit che c'è già, anche ritirato, non si ricrea; un aggancio che c'è
-- già non si riscrive (da qui in poi li decide la persona, ADR-0063 D3).
CREATE TEMP TABLE _cockpit_rtl_000564 (ghost varchar(128), model varchar(64)) ON COMMIT DROP;
INSERT INTO _cockpit_rtl_000564 VALUES
  ('DIV-RETAIL', 'RETAIL_BANKING'), ('CAPO-FILIALE-DIV-RETAIL', 'CAPO_FILIALE'),
  ('DIV-CRED', 'CREDITI'), ('DIV-CFO', 'FINANZA_AMMINISTRAZIONE'), ('DIV-OPS', 'OPERATIONS'),
  ('DIV-IT', 'IT_DIGITALE'), ('DIV-MKT', 'MARKETING_COMUNICAZIONE'), ('DIR-RISKM', 'GESTIONE_RISCHI'),
  ('DIR-COMPL', 'COMPLIANCE'), ('DIR-AML', 'ANTIRICICLAGGIO'), ('DIR-AUDIT', 'INTERNAL_AUDIT'),
  ('DIR-LEGAL', 'AFFARI_LEGALI'), ('DG', 'DIREZIONE_GENERALE'), ('RTL', 'VERTICE');

-- obiettivo 2026 di RTL (codice del modello di banca) → squadra, parametro di volo, ordine
CREATE TEMP TABLE _agganci_rtl_000564 (
  ghost varchar(128), kpi varchar(64), squad varchar(24), is_primary boolean, ord smallint
) ON COMMIT DROP;
INSERT INTO _agganci_rtl_000564 VALUES
  ('DIV-RETAIL', 'TJB-M110', 'VENDITE', true, 1), ('DIV-RETAIL', 'TJB-M094', 'VENDITE', true, 2),
  ('DIV-RETAIL', 'TJB-M114', 'SERVIZIO', true, 1), ('DIV-RETAIL', 'TJB-M207', 'SERVIZIO', true, 2),
  ('DIV-RETAIL', 'TJB-M197', 'SERVIZIO', false, 3), ('DIV-RETAIL', 'TJB-M209', 'SERVIZIO', false, 4),
  ('DIV-RETAIL', 'TJB-M206', 'SERVIZIO', false, 5), ('DIV-RETAIL', 'TJB-M115', 'SERVIZIO', false, 6),
  ('DIV-RETAIL', 'TJB-M195', 'SERVIZIO', false, 7),
  ('DIV-RETAIL', 'TJB-M311', 'RISCHI_VENDITA', false, 1), ('DIV-RETAIL', 'TJB-M315', 'RISCHI_VENDITA', false, 2),
  ('DIV-RETAIL', 'TJB-M310', 'RISCHI_VENDITA', false, 3), ('DIV-RETAIL', 'TJB-M314', 'RISCHI_VENDITA', false, 4),
  ('DIV-RETAIL', 'TJB-M318', 'RISCHI_VENDITA', false, 5),
  ('DIV-RETAIL', 'TJB-M111', 'GOVERNO_RETE', false, 1), ('DIV-RETAIL', 'TJB-M095', 'GOVERNO_RETE', false, 2),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M110', 'VENDITE', true, 1), ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M114', 'VENDITE', true, 2),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M209', 'VENDITE', false, 3), ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M206', 'VENDITE', false, 4),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M207', 'VENDITE', false, 5), ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M111', 'VENDITE', false, 6),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M197', 'CASSA', false, 1), ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M115', 'CASSA', false, 2),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M311', 'SICUREZZA', true, 1), ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M315', 'SICUREZZA', true, 2),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M310', 'SICUREZZA', false, 3), ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M314', 'SICUREZZA', false, 4),
  ('CAPO-FILIALE-DIV-RETAIL', 'TJB-M318', 'SICUREZZA', false, 5),
  ('DIV-CRED', 'TJB-M212', 'MONITORAGGIO', true, 1), ('DIV-CRED', 'TJB-M107', 'MONITORAGGIO', true, 2),
  ('DIV-CRED', 'TJB-M221', 'MONITORAGGIO', true, 3), ('DIV-CRED', 'TJB-M171', 'MONITORAGGIO', false, 4),
  ('DIV-CRED', 'TJB-M214', 'ISTRUTTORIA', true, 1), ('DIV-CRED', 'TJB-M213', 'ISTRUTTORIA', true, 2),
  ('DIV-CRED', 'TJB-M106', 'ISTRUTTORIA', false, 3), ('DIV-CRED', 'TJB-M172', 'ISTRUTTORIA', false, 4),
  ('DIV-CRED', 'TJB-M216', 'RATING', false, 1),
  ('DIV-CFO', 'TJB-M222', 'TESORERIA', true, 1), ('DIV-CFO', 'TJB-M226', 'TESORERIA', false, 2),
  ('DIV-CFO', 'TJB-M283', 'BILANCIO', true, 1),
  ('DIV-OPS', 'TJB-M185', 'PAGAMENTI', true, 1), ('DIV-OPS', 'TJB-M187', 'PAGAMENTI', true, 2),
  ('DIV-OPS', 'TJB-M134', 'BACK_OFFICE', true, 1), ('DIV-OPS', 'TJB-M145', 'BACK_OFFICE', true, 2),
  ('DIV-OPS', 'TJB-M131', 'BACK_OFFICE', true, 3), ('DIV-OPS', 'TJB-M188', 'QUALITA', true, 1),
  ('DIV-IT', 'TJB-M273', 'SICUREZZA', true, 1), ('DIV-IT', 'TJB-M274', 'SICUREZZA', true, 2),
  ('DIV-IT', 'TJB-M262', 'SVILUPPO', true, 1), ('DIV-IT', 'TJB-M271', 'SVILUPPO', true, 2),
  ('DIV-IT', 'TJB-M265', 'SVILUPPO', false, 3),
  ('DIV-MKT', 'TJB-M081', 'CAMPAGNE', true, 1), ('DIV-MKT', 'TJB-M082', 'CAMPAGNE', false, 2),
  ('DIV-MKT', 'TJB-M088', 'CAMPAGNE', true, 3), ('DIV-MKT', 'TJB-M079', 'CLIENTELA', true, 1),
  ('DIR-RISKM', 'TJB-M058', 'MODELLI', true, 1),
  ('DIR-AUDIT', 'TJB-M073', 'PIANO_AUDIT', true, 1), ('DIR-AUDIT', 'TJB-M076', 'PIANO_AUDIT', true, 2),
  ('RTL', 'TJB-M003', 'REDDITIVITA', true, 1), ('RTL', 'TJB-M004', 'REDDITIVITA', true, 2),
  ('RTL', 'TJB-M002', 'REDDITIVITA', false, 3), ('RTL', 'TJB-M212', 'CAPITALE_RISCHI', true, 1),
  ('RTL', 'TJB-M222', 'CAPITALE_RISCHI', false, 2), ('RTL', 'TJB-M013', 'OBIETTIVI_UNITA', false, 1);

DO $$
DECLARE
  v_tenant uuid; v_mancano text; n_nuovi int; n_agganci int;
BEGIN
  SELECT tenant_id INTO v_tenant FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK';
  IF v_tenant IS NULL THEN
    RAISE NOTICE '000564: RTL non c''è: i suoi cockpit di unità non nascono qui';
    RETURN;
  END IF;
  SELECT string_agg(c.ghost, ', ' ORDER BY c.ghost) INTO v_mancano
    FROM _cockpit_rtl_000564 c
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ghost_units g
                      WHERE g.ghost_unit_tenant_id = v_tenant AND g.ghost_unit_code = c.ghost
                        AND g.ghost_unit_valid_to IS NULL);
  IF v_mancano IS NOT NULL THEN
    RAISE NOTICE '000564: unità ghost di RTL che non ci sono, il loro cockpit non nasce: %', v_mancano;
  END IF;

  INSERT INTO sys.sys_cockpit_deployments
    (cockpit_deployment_tenant_id, cockpit_deployment_ghost_code, cockpit_deployment_model_id,
     cockpit_deployment_status, cockpit_deployment_note)
  SELECT v_tenant, c.ghost, m.cockpit_model_id, 'PROTOTIPO',
         'Nasce prototipo (000564): prototipi approvati da Enzo l''8/12/2026; approvare resta al mandato di piattaforma.'
    FROM _cockpit_rtl_000564 c
    JOIN sys.sys_cockpit_models m ON m.cockpit_model_code = c.model
   WHERE EXISTS (SELECT 1 FROM sys.sys_ghost_units g
                  WHERE g.ghost_unit_tenant_id = v_tenant AND g.ghost_unit_code = c.ghost
                    AND g.ghost_unit_valid_to IS NULL)
     AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
                      WHERE d.cockpit_deployment_tenant_id = v_tenant AND d.cockpit_deployment_ghost_code = c.ghost);
  GET DIAGNOSTICS n_nuovi = ROW_COUNT;

  -- gli agganci nascono solo con il cockpit, nella stessa transazione: su un cockpit che c'era
  -- già non si aggiunge e non si riscrive niente
  INSERT INTO sys.sys_cockpit_deployment_kpis
    (cockpit_deployment_kpi_tenant_id, cockpit_deployment_id, cockpit_deployment_kpi_definition_id,
     cockpit_deployment_kpi_squad_id, cockpit_deployment_kpi_is_primary, cockpit_deployment_kpi_order)
  SELECT v_tenant, d.cockpit_deployment_id, k.kpi_definition_id, q.cockpit_squad_id, a.is_primary, a.ord
    FROM _agganci_rtl_000564 a
    JOIN sys.sys_cockpit_deployments d
      ON d.cockpit_deployment_tenant_id = v_tenant AND d.cockpit_deployment_ghost_code = a.ghost
     AND d.cockpit_deployment_status <> 'RITIRATO'
    JOIN sys.sys_cockpit_squads q
      ON q.cockpit_squad_model_id = d.cockpit_deployment_model_id AND q.cockpit_squad_code = a.squad
    JOIN LATERAL (
      SELECT kd.kpi_definition_id FROM sys.sys_kpi_definitions kd
       WHERE kd.kpi_definition_code = a.kpi
         AND (kd.kpi_definition_tenant_id = v_tenant OR kd.kpi_definition_tenant_id IS NULL)
       ORDER BY (kd.kpi_definition_tenant_id IS NULL) LIMIT 1) k ON true
   -- nato in questa transazione: created_at vale now(), l'inizio della transazione
   WHERE d.created_at = now();
  GET DIAGNOSTICS n_agganci = ROW_COUNT;
  RAISE NOTICE '000564: % cockpit di RTL nati in prototipo, % obiettivi agganciati', n_nuovi, n_agganci;
  -- un codice che non si trova non si salta in silenzio (revisione di #785, nota N4): l'avviso
  -- resta nel registro del rilascio. Non è rosso: i database di prova hanno solo una parte degli
  -- obiettivi di RTL (misurato sul banco locale: 7 su 50), e la produzione li ha tutti (65 agganci).
  SELECT string_agg(DISTINCT a.kpi, ', ') INTO v_mancano
    FROM _agganci_rtl_000564 a
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_kpi_definitions kd
                      WHERE kd.kpi_definition_code = a.kpi
                        AND (kd.kpi_definition_tenant_id = v_tenant OR kd.kpi_definition_tenant_id IS NULL));
  IF v_mancano IS NOT NULL THEN
    RAISE WARNING '000564: obiettivi del file che RTL non ha, il loro aggancio non nasce: %', v_mancano;
  END IF;
END $$;

-- ── 7b. I tre cockpit di Heuresys in prototipo (voce C6) ──────────────────────────────────
-- Gli stessi modelli, scelti fra quelli il cui mestiere vale anche per un'azienda di software:
-- il vertice, finanza e amministrazione per Operations & Administration, IT e digitale per
-- Product & Development. Heuresys non ha obiettivi di business: nessun aggancio. Nascono una
-- volta, come quelli di RTL, e approvarli resta al mandato di piattaforma.
CREATE TEMP TABLE _cockpit_heuresys_000564 (ghost varchar(128), model varchar(64)) ON COMMIT DROP;
INSERT INTO _cockpit_heuresys_000564 VALUES
  ('HS-CORP', 'VERTICE'), ('HS-MGMT', 'FINANZA_AMMINISTRAZIONE'), ('HS-PROD', 'IT_DIGITALE');

DO $$
DECLARE
  v_tenant uuid; n_nuovi int;
BEGIN
  SELECT tenant_id INTO v_tenant FROM sys.sys_tenancies WHERE tenant_code = 'HEURESYS';
  IF v_tenant IS NULL THEN
    RAISE NOTICE '000564: Heuresys non c''è: i suoi cockpit di unità non nascono qui';
    RETURN;
  END IF;
  INSERT INTO sys.sys_cockpit_deployments
    (cockpit_deployment_tenant_id, cockpit_deployment_ghost_code, cockpit_deployment_model_id,
     cockpit_deployment_status, cockpit_deployment_note)
  SELECT v_tenant, c.ghost, m.cockpit_model_id, 'PROTOTIPO',
         'Nasce prototipo (000564, voce C6): stessi modelli delle unità di RTL; approvare resta al mandato di piattaforma.'
    FROM _cockpit_heuresys_000564 c
    JOIN sys.sys_cockpit_models m ON m.cockpit_model_code = c.model
   WHERE EXISTS (SELECT 1 FROM sys.sys_ghost_units g
                  WHERE g.ghost_unit_tenant_id = v_tenant AND g.ghost_unit_code = c.ghost
                    AND g.ghost_unit_valid_to IS NULL)
     AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
                      WHERE d.cockpit_deployment_tenant_id = v_tenant AND d.cockpit_deployment_ghost_code = c.ghost);
  GET DIAGNOSTICS n_nuovi = ROW_COUNT;
  RAISE NOTICE '000564: % cockpit di Heuresys nati in prototipo', n_nuovi;
END $$;

-- ── 7c. Le soglie degli obiettivi «più basso è meglio» (EMENDATO 2026-12-13) ──────────────
-- Collaudo dal vivo del 13/12/2026: in 11 obiettivi di RTL su 10 indicatori «più basso è meglio»
-- il cockpit diceva «minimo 3, eccellente 7» con obiettivo 5 giorni. La corsa del datastore dà
-- un intervallo (il valore più basso e il più alto, «minimo» e «massimo»); genera_R_corsa.py lo
-- ha scritto così com'era in minimo accettabile e traguardo d'eccellenza, che per chi deve
-- scendere sono al contrario: il limite accettabile è il valore alto, l'eccellenza quello basso.
-- Si girano le due soglie dei soli obiettivi nati da quella corsa (metadata allinea = R), e solo
-- dove stanno ancora dalla parte sbagliata: la seconda passata non trova niente da girare.
-- Ogni riga girata porta il segno `soglie_girate` nei metadati. ROLLBACK: rigirare minimo e
-- traguardo delle righe con quel segno e togliere il segno. Il conteggio degli obiettivi non
-- cambia (post-condizione qui sotto).
DO $$
DECLARE n_girati int;
BEGIN
  UPDATE sys.sys_kpi_targets t
     SET kpi_target_minimum_value = t.kpi_target_stretch_value,
         kpi_target_stretch_value = t.kpi_target_minimum_value,
         kpi_target_metadata = coalesce(t.kpi_target_metadata, '{}'::jsonb)
                               || jsonb_build_object('soglie_girate', '000564')
    FROM sys.sys_kpi_definitions k
   WHERE k.kpi_definition_id = t.kpi_target_kpi_id
     AND k.kpi_definition_polarity = 'LOWER_IS_BETTER'
     AND t.kpi_target_metadata->>'allinea' = 'R'
     AND (t.kpi_target_minimum_value IS NOT NULL OR t.kpi_target_stretch_value IS NOT NULL)
     AND coalesce(t.kpi_target_minimum_value, t.kpi_target_target_value) <= t.kpi_target_target_value
     AND coalesce(t.kpi_target_stretch_value, t.kpi_target_target_value) >= t.kpi_target_target_value
     AND (t.kpi_target_minimum_value < t.kpi_target_target_value
          OR t.kpi_target_stretch_value > t.kpi_target_target_value);
  GET DIAGNOSTICS n_girati = ROW_COUNT;
  RAISE NOTICE '000564: % obiettivi «più basso è meglio» con le soglie girate', n_girati;
  IF EXISTS (SELECT 1 FROM sys.sys_kpi_targets t JOIN sys.sys_kpi_definitions k ON k.kpi_definition_id = t.kpi_target_kpi_id
              WHERE k.kpi_definition_polarity = 'LOWER_IS_BETTER' AND t.kpi_target_metadata->>'allinea' = 'R'
                AND (t.kpi_target_minimum_value < t.kpi_target_target_value
                     OR t.kpi_target_stretch_value > t.kpi_target_target_value)) THEN
    RAISE WARNING '000564: restano obiettivi «più basso è meglio» con soglie non ordinate, da guardare a mano';
  END IF;
END $$;

-- ── 8. Gli agenti non decidono ─────────────────────────────────────────────────────────────
-- Come in 000548: il ruolo degli agenti prepara e non decide. Squadre e strumenti dei modelli li
-- scrive la catena; gli agganci del tenant li decide la persona dall'API.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'heuresys_agenti') THEN
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_squads FROM heuresys_agenti;
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_model_indicators FROM heuresys_agenti;
    REVOKE INSERT, UPDATE, DELETE ON sys.sys_cockpit_deployment_kpis FROM heuresys_agenti;
  END IF;
END $$;

-- ── 9. Post-condizioni ─────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n int; n_attesi int; v_tenant uuid; v_testo text;
BEGIN
  -- i modelli coincidono con il file, più quello HR
  SELECT count(*) INTO n FROM _modelli_000564 m
    JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = m.code
   WHERE cm.cockpit_model_is_active AND cm.cockpit_model_scope = 'UNITA' AND cm.cockpit_model_kpi_mode = m.kpi_mode;
  IF n <> 14 THEN
    RAISE EXCEPTION '000564: attesi 14 modelli di unità come nel file, trovati %', n;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_models
                  WHERE cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE' AND cockpit_model_scope = 'TENANT') THEN
    RAISE EXCEPTION '000564: il modello HR non guarda tutto il tenant';
  END IF;

  -- le squadre coincidono con il file, ognuna con l'inglese
  SELECT count(*) INTO n_attesi FROM _squadre_000564;
  SELECT count(*) INTO n FROM _squadre_000564 s
    JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = s.model
    JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_model_id = cm.cockpit_model_id AND q.cockpit_squad_code = s.code
    JOIN sys.sys_reference_translations t ON t.entity_table = 'sys_cockpit_squads' AND t.entity_id = q.cockpit_squad_id
                                         AND t.field = 'name' AND t.locale = 'en' AND t.text = s.name_en
   WHERE q.cockpit_squad_name = s.name_it AND q.cockpit_squad_kind = s.kind;
  IF n <> n_attesi THEN
    RAISE EXCEPTION '000564: attese % squadre come nel file con l''inglese, trovate %', n_attesi, n;
  END IF;

  -- ogni modello ha nome e descrizione in inglese
  SELECT count(*) INTO n FROM sys.sys_cockpit_models m
   WHERE (SELECT count(*) FROM sys.sys_reference_translations t
           WHERE t.entity_table = 'sys_cockpit_models' AND t.entity_id = m.cockpit_model_id AND t.locale = 'en') < 2;
  IF n > 0 THEN
    RAISE EXCEPTION '000564: % modelli senza nome o descrizione in inglese', n;
  END IF;

  -- gli strumenti dei modelli coincidono con il file: 39 HR e 16 per ognuno dei 14 modelli
  SELECT count(*) INTO n_attesi FROM _legami_000564;
  SELECT count(*) INTO n FROM _legami_000564 l
    JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = l.model
    JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = l.code AND i.cockpit_indicator_is_active
    JOIN sys.sys_cockpit_model_indicators x ON x.cockpit_model_id = cm.cockpit_model_id AND x.cockpit_indicator_id = i.cockpit_indicator_id
    JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_id = x.cockpit_model_indicator_squad_id AND q.cockpit_squad_code = l.squad
   WHERE x.cockpit_model_indicator_order = l.ord AND x.cockpit_model_indicator_is_primary = l.is_primary;
  IF n <> n_attesi OR n <> 39 + 14 * 16 THEN
    RAISE EXCEPTION '000564: attesi % strumenti nei modelli (39 HR + 14 x 16), trovati % (file %)', 39 + 14 * 16, n, n_attesi;
  END IF;
  IF EXISTS (SELECT 1 FROM sys.sys_cockpit_model_indicators x
               JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_id = x.cockpit_indicator_id
               JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = x.cockpit_model_id
              WHERE i.cockpit_indicator_code = 'HR.TAL.FLIGHT_RISK_HIGH' AND m.cockpit_model_scope = 'UNITA') THEN
    RAISE EXCEPTION '000564: il rischio di uscita è in un modello di unità, ed è spento per tutti';
  END IF;

  -- ogni strumento appartiene a un modello: per colonna o per legame
  SELECT count(*) INTO n FROM sys.sys_cockpit_indicators i
   WHERE i.cockpit_indicator_model_id IS NULL
     AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_model_indicators x WHERE x.cockpit_indicator_id = i.cockpit_indicator_id);
  IF n > 0 THEN
    RAISE EXCEPTION '000564: % strumenti senza modello', n;
  END IF;

  -- i due strumenti nuovi hanno l'inglese
  SELECT count(*) INTO n FROM _strumenti_000564 s
    JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
    JOIN sys.sys_reference_translations t ON t.entity_table = 'sys_cockpit_indicators' AND t.entity_id = i.cockpit_indicator_id
                                         AND t.locale = 'en'
                                         AND t.text = CASE t.field WHEN 'name' THEN s.name_en WHEN 'definition' THEN s.def_en END;
  IF n <> 4 THEN
    RAISE EXCEPTION '000564: attese 4 traduzioni inglesi dei due strumenti nuovi, trovate %', n;
  END IF;

  -- ogni cockpit di tenant ha la sua storia; ogni aggancio rispetta tenant e modello
  IF EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
              WHERE NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployment_events e
                                 WHERE e.cockpit_deployment_id = d.cockpit_deployment_id)) THEN
    RAISE EXCEPTION '000564: un cockpit di tenant senza storia';
  END IF;
  IF EXISTS (SELECT 1 FROM sys.sys_cockpit_deployment_kpis k
               JOIN sys.sys_cockpit_deployments d ON d.cockpit_deployment_id = k.cockpit_deployment_id
               JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_id = k.cockpit_deployment_kpi_squad_id
              WHERE k.cockpit_deployment_kpi_tenant_id <> d.cockpit_deployment_tenant_id
                 OR q.cockpit_squad_model_id <> d.cockpit_deployment_model_id) THEN
    RAISE EXCEPTION '000564: un aggancio di obiettivo fuori dal tenant o dal modello del suo cockpit';
  END IF;

  -- RTL, se c'è: un cockpit non ritirato per ogni unità ghost aperta del file
  SELECT tenant_id INTO v_tenant FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK';
  IF v_tenant IS NOT NULL THEN
    SELECT string_agg(c.ghost, ', ') INTO v_testo
      FROM _cockpit_rtl_000564 c
     WHERE EXISTS (SELECT 1 FROM sys.sys_ghost_units g
                    WHERE g.ghost_unit_tenant_id = v_tenant AND g.ghost_unit_code = c.ghost AND g.ghost_unit_valid_to IS NULL)
       AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
                        WHERE d.cockpit_deployment_tenant_id = v_tenant AND d.cockpit_deployment_ghost_code = c.ghost);
    IF v_testo IS NOT NULL THEN
      RAISE EXCEPTION '000564: unità ghost di RTL senza cockpit: %', v_testo;
    END IF;
  END IF;

  -- Heuresys, se c'è: lo stesso
  SELECT tenant_id INTO v_tenant FROM sys.sys_tenancies WHERE tenant_code = 'HEURESYS';
  IF v_tenant IS NOT NULL THEN
    SELECT string_agg(c.ghost, ', ') INTO v_testo
      FROM _cockpit_heuresys_000564 c
     WHERE EXISTS (SELECT 1 FROM sys.sys_ghost_units g
                    WHERE g.ghost_unit_tenant_id = v_tenant AND g.ghost_unit_code = c.ghost AND g.ghost_unit_valid_to IS NULL)
       AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments d
                        WHERE d.cockpit_deployment_tenant_id = v_tenant AND d.cockpit_deployment_ghost_code = c.ghost);
    IF v_testo IS NOT NULL THEN
      RAISE EXCEPTION '000564: unità ghost di Heuresys senza cockpit: %', v_testo;
    END IF;
  END IF;

  -- ciò che NON doveva cambiare
  IF (SELECT count(*) FROM sys.sys_tenancies) <> (SELECT tenant FROM _prima_000564)
  OR (SELECT count(*) FROM sys.sys_users) <> (SELECT persone FROM _prima_000564)
  OR (SELECT count(*) FROM sys.sys_organization_units) <> (SELECT unita FROM _prima_000564)
  OR (SELECT count(*) FROM sys.sys_kpi_definitions) <> (SELECT kpi FROM _prima_000564)
  OR (SELECT count(*) FROM sys.sys_kpi_targets) <> (SELECT obiettivi FROM _prima_000564) THEN
    RAISE EXCEPTION '000564: tenant, persone, unità, KPI o obiettivi del business sono cambiati, e non dovevano';
  END IF;
END $$;

-- Le tabelle nuove sono classificate (000429, I23) e registrate (000062) prima che questo file
-- le crei: si controlla qui, dove la tabella nasce, come in 000548.
DO $$
DECLARE attese text[] := ARRAY['sys_cockpit_squads', 'sys_cockpit_model_indicators', 'sys_cockpit_deployment_kpis']; n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_classificazione_direzione_dato WHERE tabella = ANY (attese);
  IF n <> 3 THEN
    RAISE EXCEPTION '000564: le tre tabelle nuove non sono tutte classificate in 000429 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_reconciliation_registry WHERE reconciliation_registry_table_name = ANY (attese);
  IF n <> 3 THEN
    RAISE EXCEPTION '000564: le tre tabelle nuove non sono tutte registrate in 000062 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.v_tabelle_non_classificate WHERE tabella = ANY (attese);
  IF n <> 0 THEN
    RAISE EXCEPTION '000564: % tabelle nuove in v_tabelle_non_classificate', n;
  END IF;
END $$;

COMMIT;
