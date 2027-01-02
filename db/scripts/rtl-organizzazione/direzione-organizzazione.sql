-- ============================================================================
-- RTL, la Direzione Organizzazione e Processi nella Divisione Risorse Umane e
-- Organizzazione. Decisione di Enzo del 2026-11-28 (thread «Distinguere capo
-- divisione e capo direzione»: «va messa la direzione all'interno della divisione
-- di valentina»). Proposta: PROPOSTA_capo-divisione-e-capo-direzione_20261128.md,
-- sezione 7. FUORI CATENA: si lancia a mano, una volta.
--
--   psql -v ON_ERROR_STOP=1 [-v applica=1] -f db/scripts/rtl-organizzazione/direzione-organizzazione.sql
--
-- Senza -v applica=1 è una PROVA A SECCO: fa tutto, stampa le misure e chiude con ROLLBACK.
--
-- COSA FA (nessuna persona cambia posizione: nessuna assegnazione si chiude o si apre)
--   1. Unità nuova DIR-ORG «Direzione Organizzazione e Processi», tipo DEPARTMENT, legame
--      LINEA, figlia di DIV-HR, dal 2026-11-28; responsabile Barbieri, Paolo.
--   2. La posizione di Barbieri (POS-CMD-UFF-ORG) passa nella nuova direzione e si chiama
--      «Responsabile Direzione Organizzazione e Processi»; riporta ancora al Direttore Risorse
--      Umane (POS-00000403). Il codice resta: è un identificatore stabile.
--   3. UFF-ORG diventa «Ufficio Sviluppo e Formazione», resta sotto DIV-HR; responsabile
--      Russo, Beatrice, la cui posizione (POS-UFF-ORG-SPFO-1) si chiama «Responsabile Ufficio
--      Sviluppo e Formazione» e riporta al Direttore Risorse Umane.
--   4. Due sottoprocessi di «00 Strategia e governance aziendale», di proprietà della
--      posizione del responsabile della nuova direzione: ORG01 «Progettazione organizzativa e
--      normativa interna» (APQC 1.2.5, 1.1.5) e ORG02 «Gestione dei processi, dei progetti e
--      del cambiamento» (APQC 13.1, 13.2, 13.4). Origine NATIVO.
--   5. L'inglese dei testi nuovi in sys_reference_translations (source LLM, come la 000517).
--   Non tocca: mansioni (i loro testi hanno i vettori, 000342), livelli e contratti, ruoli di
--   accesso (thread dei permessi), Backstage (DIR-ORG è al livello 3, fuori dalla 000523).
--
-- GUARDIE (si ferma senza scrivere): DIR-ORG, ORG01 e ORG02 non esistono; UFF-ORG è attiva,
--   con il nome atteso, figlia di DIV-HR, guidata da Barbieri; Barbieri e Russo sono ACTIVE e
--   titolari PRIMARY ACTIVE delle due posizioni; il processo 00 è attivo di primo livello.
-- GIORNALE: staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave, riga prima).
--   Per la storia «alla data» di storia36 (staging.storia36_riporto_at) il riporto di prima della
--   posizione di Russo va anche in staging.rtl_allinea_org_undo, solo se lì non c'è già.
-- INVERSA: db/scripts/rtl-organizzazione/direzione-organizzazione-inversa.sql -v run_id=<uuid>.
-- POST-CONDIZIONI: nessuna regola di fn_organization_integrity_violations peggiora; zero difetti
--   in v_tenant_processes_parent_defects; assegnazioni, persone e ogni altra unità, posizione e
--   processo identici a prima (impronta).
-- IDEMPOTENTE: una seconda corsa dice «GIÀ APPLICATO» ed esce. NIENTE CANCELLAZIONI.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif

SELECT EXISTS (SELECT 1 FROM sys.sys_organization_units
                WHERE organization_unit_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
                  AND organization_unit_code = 'DIR-ORG') AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: l''unità DIR-ORG esiste. Niente da fare.'
  \quit
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.rtl_direzione_organizzazione_undo (
  undo_id      bigserial   PRIMARY KEY,
  run_id       uuid        NOT NULL,
  azione       varchar(8)  NOT NULL CHECK (azione IN ('INSERT', 'UPDATE')),
  tabella      text        NOT NULL,
  chiave       uuid        NOT NULL,
  riga_prima   jsonb,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);

LOCK TABLE sys.sys_organization_units, sys.sys_positions, sys.sys_tenant_processes IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id,
       DATE '2026-11-28' AS dal;

CREATE TEMP TABLE un ON COMMIT DROP AS
SELECT organization_unit_code AS c, organization_unit_id AS id, organization_unit_name AS nome,
       organization_unit_parent_id AS padre, organization_unit_manager_user_id AS capo, organization_unit_is_active AS att
  FROM sys.sys_organization_units WHERE organization_unit_tenant_id = (SELECT tenant FROM ctx);
CREATE TEMP TABLE po ON COMMIT DROP AS
SELECT position_code AS c, position_id AS id FROM sys.sys_positions WHERE position_tenant_id = (SELECT tenant FROM ctx);
CREATE TEMP TABLE tit ON COMMIT DROP AS
SELECT p.c AS posto, a.user_position_assignment_user_id AS persona, u.user_last_name || ', ' || u.user_first_name AS nome, u.user_status AS stato
  FROM po p
  JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id = p.id
   AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
  JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
 WHERE p.c IN ('POS-CMD-UFF-ORG', 'POS-UFF-ORG-SPFO-1', 'POS-00000403');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_tenant_processes
   WHERE tenant_process_tenant_id = (SELECT tenant FROM ctx) AND tenant_process_code IN ('ORG01', 'ORG02');
  IF n > 0 THEN RAISE EXCEPTION 'guardia: i codici ORG01/ORG02 esistono già, niente scritto'; END IF;
  IF NOT EXISTS (SELECT 1 FROM un o JOIN un d ON d.id = o.padre AND d.c = 'DIV-HR'
                  WHERE o.c = 'UFF-ORG' AND o.att AND o.nome = 'Ufficio Sviluppo, Formazione e Organizzazione') THEN
    RAISE EXCEPTION 'guardia: UFF-ORG non è attiva, col nome atteso, sotto DIV-HR; niente scritto';
  END IF;
  IF (SELECT count(*) FROM tit WHERE stato = 'ACTIVE'
        AND ((posto = 'POS-CMD-UFF-ORG' AND nome = 'Barbieri, Paolo')
          OR (posto = 'POS-UFF-ORG-SPFO-1' AND nome = 'Russo, Beatrice')
          OR (posto = 'POS-00000403' AND nome = 'Conti, Valentina'))) <> 3
     OR (SELECT count(*) FROM tit) <> 3 THEN
    RAISE EXCEPTION 'guardia: i titolari delle tre posizioni non sono Barbieri, Russo e Conti, unici e ACTIVE; niente scritto';
  END IF;
  IF (SELECT capo FROM un WHERE c = 'UFF-ORG') IS DISTINCT FROM (SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-ORG') THEN
    RAISE EXCEPTION 'guardia: UFF-ORG non è guidata da Barbieri; niente scritto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sys.sys_tenant_processes WHERE tenant_process_tenant_id = (SELECT tenant FROM ctx)
                   AND tenant_process_code = '00' AND tenant_process_level = 1 AND tenant_process_is_active) THEN
    RAISE EXCEPTION 'guardia: il processo 00 non è attivo di primo livello; niente scritto';
  END IF;
END $$;

-- Misure prima: le regole dell'organigramma e le impronte di ciò che NON deve cambiare.
CREATE TEMP TABLE regole_prima ON COMMIT DROP AS SELECT * FROM sys.fn_organization_integrity_violations();
CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS
SELECT
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
    WHERE t.organization_unit_id <> (SELECT id FROM un WHERE c = 'UFF-ORG')) AS unita,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
    WHERE t.position_id NOT IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-ORG', 'POS-UFF-ORG-SPFO-1'))) AS posizioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_id)) FROM sys.sys_tenant_processes t) AS processi;

-- Giornale: lo stato prima delle due posizioni e dell'ufficio.
INSERT INTO staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_positions', p.position_id, to_jsonb(p)
  FROM sys.sys_positions p WHERE p.position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-ORG', 'POS-UFF-ORG-SPFO-1'))
UNION ALL
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_organization_units', o.organization_unit_id, to_jsonb(o)
  FROM sys.sys_organization_units o WHERE o.organization_unit_id = (SELECT id FROM un WHERE c = 'UFF-ORG');

-- La storia «alla data» di storia36 legge il riporto di prima da qui: si aggiunge solo se manca.
DO $$
BEGIN
  IF to_regclass('staging.rtl_allinea_org_undo') IS NOT NULL THEN
    INSERT INTO staging.rtl_allinea_org_undo (tabella, chiave, riga)
    SELECT 'sys_positions', p.position_id, to_jsonb(p)
      FROM sys.sys_positions p WHERE p.position_id = (SELECT id FROM po WHERE c = 'POS-UFF-ORG-SPFO-1')
    ON CONFLICT (tabella, chiave) DO NOTHING;
  END IF;
END $$;

-- Le sentinelle che riguardano unità, posizioni, ruoli e traduzioni: nessuna deve crescere.
CREATE TEMP TABLE sentinelle_prima(vista text, n bigint) ON COMMIT DROP;
DO $$
DECLARE v text; n bigint;
BEGIN
  FOREACH v IN ARRAY ARRAY['v_ruoli_fuori_modello', 'v_direzione_del_dato_violata', 'v_reference_translation_orphans', 'v_reference_translations_senza_soggetto', 'v_tenant_processes_parent_defects', 'v_orphan_position_assignments', 'v_positions_without_job_role', 'v_tenant_boundary_violations'] LOOP
    IF to_regclass('sys.' || v) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM sys.%I', v) INTO n;
    INSERT INTO sentinelle_prima VALUES (v, n);
  END LOOP;
END $$;

-- 1. L'ufficio diventa Sviluppo e Formazione, guidato da Russo, che riporta al Direttore Risorse Umane.
--    Prima dell'unità nuova: un responsabile guida una sola unità (ux_organization_unit_manager_unico).
UPDATE sys.sys_organization_units
   SET organization_unit_name = 'Ufficio Sviluppo e Formazione',
       organization_unit_manager_user_id = (SELECT persona FROM tit WHERE posto = 'POS-UFF-ORG-SPFO-1')
 WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'UFF-ORG');
UPDATE sys.sys_positions
   SET position_title = 'Responsabile dell''Ufficio Sviluppo e Formazione',
       position_reports_to_position_id = (SELECT id FROM po WHERE c = 'POS-00000403')
 WHERE position_id = (SELECT id FROM po WHERE c = 'POS-UFF-ORG-SPFO-1');

-- 2. L'unità nuova.
CREATE TEMP TABLE nuova ON COMMIT DROP AS
WITH ins AS (
  INSERT INTO sys.sys_organization_units (
    organization_unit_tenant_id, organization_unit_code, organization_unit_name,
    organization_unit_type, organization_unit_type_id, organization_unit_parent_id,
    organization_unit_relation, organization_unit_manager_user_id,
    organization_unit_effective_from, organization_unit_is_active, organization_unit_metadata)
  SELECT x.tenant, 'DIR-ORG', 'Direzione Organizzazione e Processi',
         'DEPARTMENT', (SELECT organization_unit_type_id FROM sys.sys_organization_unit_types WHERE organization_unit_type_code = 'DEPARTMENT'),
         (SELECT id FROM un WHERE c = 'DIV-HR'), 'LINEA', (SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-ORG'),
         x.dal, true,
         jsonb_build_object('org_level', '3', 'decisione', '2026-11-28', 'apqc', jsonb_build_array('1.1.5', '1.2.5', '13.1', '13.2', '13.4'))
    FROM ctx x
  RETURNING organization_unit_id
) SELECT organization_unit_id AS id FROM ins;

INSERT INTO staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_organization_units', id FROM nuova;

-- 3. La posizione di Barbieri passa nella direzione.
UPDATE sys.sys_positions
   SET position_organization_unit_id = (SELECT id FROM nuova),
       position_title = 'Responsabile della Direzione Organizzazione e Processi',
       position_reports_to_position_id = (SELECT id FROM po WHERE c = 'POS-00000403')
 WHERE position_id = (SELECT id FROM po WHERE c = 'POS-CMD-UFF-ORG');

-- 3bis. Chi guida un ufficio ha il ruolo di comando TEAM_LEADER (sentinella v_ruoli_fuori_modello, che
-- lo ricava da v_ruoli_di_comando_attesi). Lo concede il responsabile della Divisione Risorse Umane.
WITH ins AS (
  INSERT INTO sys.sys_user_auth_roles (user_auth_role_user_id, user_auth_role_role_id, user_auth_role_tenant_id,
                                       user_auth_role_granted_by, user_auth_role_reason)
  SELECT t.persona, r.auth_role_id, x.tenant,
         (SELECT organization_unit_manager_user_id FROM sys.sys_organization_units WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'DIV-HR')),
         'Responsabile dell''Ufficio Sviluppo e Formazione dal 2026-11-28 (Direzione Organizzazione e Processi, decisione di Enzo): ruolo di comando atteso.'
    FROM ctx x JOIN tit t ON t.posto = 'POS-UFF-ORG-SPFO-1'
    JOIN sys.sys_auth_roles r ON r.auth_role_code = 'TEAM_LEADER'
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles g
                      WHERE g.user_auth_role_user_id = t.persona AND g.user_auth_role_role_id = r.auth_role_id
                        AND g.user_auth_role_revoked_at IS NULL)
  RETURNING user_auth_role_id
)
INSERT INTO staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_user_auth_roles', user_auth_role_id FROM ins;

-- 4. I due sottoprocessi.
CREATE TEMP TABLE processi_nuovi ON COMMIT DROP AS
WITH ins AS (
  INSERT INTO sys.sys_tenant_processes (
    tenant_process_tenant_id, tenant_process_code, tenant_process_name, tenant_process_description,
    tenant_process_owner_position_id, tenant_process_parent_id, tenant_process_level,
    tenant_process_is_active, origine_dato, tenant_process_metadata)
  SELECT x.tenant, v.codice, v.nome, v.descrizione,
         (SELECT id FROM po WHERE c = 'POS-CMD-UFF-ORG'),
         (SELECT tenant_process_id FROM sys.sys_tenant_processes WHERE tenant_process_tenant_id = x.tenant AND tenant_process_code = '00'),
         2, true, 'NATIVO', jsonb_build_object('decisione', '2026-11-28', 'apqc', v.apqc)
    FROM ctx x CROSS JOIN (VALUES
      ('ORG01', 'Progettazione organizzativa e normativa interna',
       'Disegna e mantiene la struttura della banca: organigramma e funzionigramma, relazioni fra le unità, ruoli e poteri delegati, regolamenti e procedure interne; prepara e accompagna le riorganizzazioni.',
       jsonb_build_array('1.2.5', '1.1.5')),
      ('ORG02', 'Gestione dei processi, dei progetti e del cambiamento',
       'Tiene la mappa dei processi della banca con i loro proprietari, ne misura le prestazioni e li migliora; governa il portafoglio dei progetti organizzativi e accompagna il cambiamento.',
       jsonb_build_array('13.1', '13.2', '13.4'))
    ) AS v(codice, nome, descrizione, apqc)
  RETURNING tenant_process_id, tenant_process_code
) SELECT * FROM ins;

INSERT INTO staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_tenant_processes', tenant_process_id FROM processi_nuovi;

-- 4bis. La storia dell'organigramma racconta i due cambiamenti (regola C6c della storia: l'ultimo esito
-- dichiarato è il nome di oggi). Righe della corsa: l'inversa le toglie.
WITH ins AS (
  INSERT INTO sys.sys_organization_unit_history (
    organization_unit_history_unit_id, organization_unit_history_tenant_id, organization_unit_history_change_type,
    organization_unit_history_old_value, organization_unit_history_new_value, organization_unit_history_effective_at,
    organization_unit_history_notes, organization_unit_history_actor_user_id)
  SELECT (SELECT id FROM nuova), x.tenant, 'CREATED', '{"exists": false}'::jsonb,
         jsonb_build_object('name', 'Direzione Organizzazione e Processi', 'parent_name', 'Divisione Risorse Umane e Organizzazione'),
         (x.dal::timestamp AT TIME ZONE 'Europe/Rome'),
         'Nasce il presidio dell''organizzazione della banca: progettazione organizzativa, normativa interna, processi, progetti e cambiamento.',
         (SELECT organization_unit_manager_user_id FROM sys.sys_organization_units WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'DIV-HR'))
    FROM ctx x
  UNION ALL
  SELECT (SELECT id FROM un WHERE c = 'UFF-ORG'), x.tenant, 'RENAMED',
         jsonb_build_object('name', 'Ufficio Sviluppo, Formazione e Organizzazione'),
         jsonb_build_object('name', 'Ufficio Sviluppo e Formazione'), (x.dal::timestamp AT TIME ZONE 'Europe/Rome'),
         'Cede l''organizzazione alla nuova Direzione Organizzazione e Processi e resta su sviluppo e formazione.',
         (SELECT organization_unit_manager_user_id FROM sys.sys_organization_units WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'DIV-HR'))
    FROM ctx x
  RETURNING organization_unit_history_id
)
INSERT INTO staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_organization_unit_history', organization_unit_history_id FROM ins;

-- 5. L'inglese dei testi nuovi. Le righe scritte qui sono del giornale (l'inversa le toglie).
CREATE TEMP TABLE en(entity_table text, entity_id uuid, field text, testo text) ON COMMIT DROP;
INSERT INTO en
SELECT 'sys_organization_units', (SELECT id FROM nuova), 'name', 'Organisation and Processes Department'
UNION ALL SELECT 'sys_organization_units', (SELECT id FROM un WHERE c = 'UFF-ORG'), 'name', 'Development and Training Office'
UNION ALL SELECT 'sys_positions', (SELECT id FROM po WHERE c = 'POS-CMD-UFF-ORG'), 'title', 'Head of Organisation and Processes Department'
UNION ALL SELECT 'sys_positions', (SELECT id FROM po WHERE c = 'POS-UFF-ORG-SPFO-1'), 'title', 'Head of Development and Training Office'
UNION ALL SELECT 'sys_tenant_processes', tenant_process_id, 'name',
       CASE tenant_process_code WHEN 'ORG01' THEN 'Organisational design and internal regulations'
                                ELSE 'Process, project and change management' END FROM processi_nuovi
UNION ALL SELECT 'sys_tenant_processes', tenant_process_id, 'description',
       CASE tenant_process_code
         WHEN 'ORG01' THEN 'Designs and maintains the bank''s structure: organisation chart and function chart, relationships between units, roles and delegated powers, internal regulations and procedures; prepares and supports reorganisations.'
         ELSE 'Maintains the map of the bank''s processes and their owners, measures their performance and improves them; governs the portfolio of organisational projects and supports change.' END
  FROM processi_nuovi;

INSERT INTO staging.rtl_direzione_organizzazione_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), CASE WHEN t.reference_translation_id IS NULL THEN 'INSERT' ELSE 'UPDATE' END,
       'sys_reference_translations', coalesce(t.reference_translation_id, gen_random_uuid()),
       CASE WHEN t.reference_translation_id IS NULL
            THEN jsonb_build_object('entity_table', e.entity_table, 'entity_id', e.entity_id, 'field', e.field, 'locale', 'en')
            ELSE to_jsonb(t) END
  FROM en e LEFT JOIN sys.sys_reference_translations t
    ON t.entity_table = e.entity_table AND t.entity_id = e.entity_id AND t.field = e.field AND t.locale = 'en';

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT entity_table, entity_id, field, 'en', testo, 'LLM' FROM en
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
  SET text = EXCLUDED.text, source = 'LLM', updated_at = now()
  WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- Post-condizioni.
DO $$
DECLARE s record; n bigint; cresciute text;
BEGIN
  FOR s IN SELECT * FROM sentinelle_prima LOOP
    EXECUTE format('SELECT count(*) FROM sys.%I', s.vista) INTO n;
    IF n > s.n THEN cresciute := coalesce(cresciute || ', ', '') || s.vista || ' ' || s.n || '→' || n; END IF;
  END LOOP;
  IF cresciute IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: sentinelle cresciute: %', cresciute; END IF;
END $$;

DO $$
DECLARE peggiori int; difetti int; p record; i record;
BEGIN
  SELECT count(*) INTO peggiori FROM sys.fn_organization_integrity_violations() d
    JOIN regole_prima r ON r.regola = d.regola WHERE d.violazioni > r.violazioni;
  IF peggiori > 0 THEN RAISE EXCEPTION 'post-condizione: % regole dell''organigramma peggiorano', peggiori; END IF;
  SELECT count(*) INTO difetti FROM sys.v_tenant_processes_parent_defects;
  IF difetti > 0 THEN RAISE EXCEPTION 'post-condizione: % difetti fra processi e genitori', difetti; END IF;
  SELECT * INTO p FROM impronta_prima;
  SELECT
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
      WHERE t.organization_unit_id <> (SELECT id FROM un WHERE c = 'UFF-ORG') AND t.organization_unit_id <> (SELECT id FROM nuova)) AS unita,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
      WHERE t.position_id NOT IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-ORG', 'POS-UFF-ORG-SPFO-1'))) AS posizioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_id)) FROM sys.sys_tenant_processes t
      WHERE t.tenant_process_id NOT IN (SELECT tenant_process_id FROM processi_nuovi)) AS processi
  INTO i;
  IF (p.assegnazioni, p.persone, p.unita, p.posizioni, p.processi) IS DISTINCT FROM (i.assegnazioni, i.persone, i.unita, i.posizioni, i.processi) THEN
    RAISE EXCEPTION 'post-condizione: è cambiato qualcosa fuori dal perimetro (assegnazioni %, persone %, unità %, posizioni %, processi %)',
      p.assegnazioni = i.assegnazioni, p.persone = i.persone, p.unita = i.unita, p.posizioni = i.posizioni, p.processi = i.processi;
  END IF;
END $$;

SELECT 'run_id' AS voce, run_id::text AS valore FROM ctx
UNION ALL SELECT 'righe nel giornale', count(*)::text FROM staging.rtl_direzione_organizzazione_undo WHERE run_id = (SELECT run_id FROM ctx);
SELECT d.regola, r.violazioni AS prima, d.violazioni AS dopo
  FROM sys.fn_organization_integrity_violations() d JOIN regole_prima r USING (regola) ORDER BY 1;
SELECT o.organization_unit_code AS unita, o.organization_unit_name AS nome, o.organization_unit_type AS tipo, pa.organization_unit_code AS padre,
       u.user_last_name || ', ' || u.user_first_name AS responsabile
  FROM sys.sys_organization_units o
  JOIN sys.sys_organization_units pa ON pa.organization_unit_id = o.organization_unit_parent_id
  LEFT JOIN sys.sys_users u ON u.user_id = o.organization_unit_manager_user_id
 WHERE pa.organization_unit_code = 'DIV-HR' AND o.organization_unit_is_active ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO. Conservare il run_id per l''inversa.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK). Per applicare: -v applica=1'
\endif
