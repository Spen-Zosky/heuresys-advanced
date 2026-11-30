-- ============================================================================
-- 000544 — Le voci di menu di Filiali e sedi, Team, Scenari what-if, Percorsi formativi,
--          Abbinamento interno, Segnalazioni e Conversazioni degli agenti, Notifiche.
--
-- Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2: otto pagine che la barra
-- laterale approvata da Enzo (2026-11-28) nomina e che fino a oggi non esistevano. Le pagine
-- nascono nella stessa PR; senza una voce nel registro la guardia di pagina non saprebbe chi può
-- aprirle e la barra non le mostrerebbe.
--
-- I PERMESSI SONO QUELLI CHE LE ROTTE GIÀ ESIGONO (nessuno nuovo, nessuna concessione cambia):
--   · Filiali e sedi        /organization/branches   → branch:list            (modules/branches)
--   · Team                  /organization/teams      → team:list              (modules/teams)
--   · Scenari what-if       /scenarios               → scenario:read          (modules/scenari)
--   · Percorsi formativi    /learning/paths          → learning:read          (modules/learning-paths)
--   · Abbinamento interno   /recruiting/matching     → matching:read          (modules/semantic-matching)
--   · Segnalazioni          /agents/signals          → notification:read:self (modules/agent-signals)
--   · Conversazioni         /agents/conversations    → agent_conversation:use:self (modules/agent-conversations)
--   · Notifiche             /me/notifications        → notification:read:self (modules/me)
--
-- LE CLASSI DI DATO (cancello di domains-f7.integration.test.ts, RESOURCE_DATA_CLASS):
--   · team → ACTIVITY, scenario → EVALUATION, learning → SKILL, matching → SKILL: le voci le
--     dichiarano, come le altre voci delle stesse resource.
--   · branch, notification e agent_conversation stanno in RESOURCE_SENZA_DATI_DI_PERSONA con la
--     ragione scritta (apps/api/src/lib/scope/data-classes.ts): niente classi.
--   · /me/notifications è area personale (I17): prospettiva PERSONAL e nessuna classe.
--
-- IL CONTEGGIO TOTALE DELLE DICHIARAZIONI si sposta qui da 000543 (la regola che quel file
-- lascia scritta): 45 + 4 = 49. 000543 tiene la guardia delle proprie righe. Le esenzioni (classi
-- aperte al tenant) non cambiano: il loro totale resta in 000543.
--
-- I GRUPPI E GLI ORDINI stanno dentro gli intervalli dei gruppi della 000484 (la barra per
-- funzione pretende gruppi contigui per ordine); i rami e l'ordine nel ramo li decide il frontend
-- (apps/web/src/lib/menu-albero.ts, PERCORSO), con le stesse icone di ICONA_VOCE.
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Rollback: togliere le otto righe per codice (con le loro
-- traduzioni e dichiarazioni) emendando questo file (ADR-0035).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_544 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('organization-branches', 'organization-teams', 'scenarios', 'learning-paths',
                                 'recruiting-matching', 'agent-signals', 'agent-conversations', 'me-notifications');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, v.prospettiva,
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('organization-branches', 'Filiali e sedi',               '/organization/branches', 'Store',             'organization',  'GOVERNANCE',   'branch',             'list',     206),
    ('organization-teams',    'Team',                         '/organization/teams',    'UsersRound',        'organization',  'WORKFORCE',    'team',               'list',     207),
    ('scenarios',             'Scenari what-if',              '/scenarios',             'Split',             'organization',  'INTELLIGENCE', 'scenario',           'read',     208),
    ('recruiting-matching',   'Abbinamento interno',          '/recruiting/matching',   'Combine',           'people',        'WORKFORCE',    'matching',           'read',     443),
    ('learning-paths',        'Percorsi formativi',           '/learning/paths',        'Route',             'skills',        'WORKFORCE',    'learning',           'read',     641),
    ('agent-signals',         'Segnalazioni degli agenti',    '/agents/signals',        'Siren',             'configuration', 'GOVERNANCE',   'notification',       'read:self', 974),
    ('agent-conversations',   'Conversazioni con gli agenti', '/agents/conversations',  'MessageSquareText', 'configuration', 'GOVERNANCE',   'agent_conversation', 'use:self',  975),
    ('me-notifications',      'Notifiche',                    '/me/notifications',      'BellRing',          'me',            'PERSONAL',     'notification',       'read:self', 1061)
  ) AS v(codice, etichetta, rotta, icona, gruppo, prospettiva, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_route = v.rotta AND i.ui_interface_code <> v.codice)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione.
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('organization-branches', 'Branches and sites'),
    ('organization-teams',    'Teams'),
    ('scenarios',             'What-if scenarios'),
    ('recruiting-matching',   'Internal matching'),
    ('learning-paths',        'Learning paths'),
    ('agent-signals',         'Agent signals'),
    ('agent-conversations',   'Agent conversations'),
    ('me-notifications',      'Notifications')
  ) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- Le classi di dato delle quattro voci con una resource person-level.
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, v.classe
  FROM (VALUES
    ('organization-teams',  'ACTIVITY'),
    ('scenarios',           'EVALUATION'),
    ('learning-paths',      'SKILL'),
    ('recruiting-matching', 'SKILL')
  ) AS v(codice, classe)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; n_totale int;
BEGIN
  -- 1. I permessi dichiarati esistono: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('branch:list', 'team:list', 'scenario:read', 'learning:read', 'matching:read',
                                  'notification:read:self', 'agent_conversation:use:self');
  IF n <> 7 THEN
    RAISE EXCEPTION '000544: attesi 7 permessi, trovati %', n;
  END IF;

  -- 2. Le otto voci ci sono, attive, ognuna con la sua rotta: una rotta, una voce.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route IN ('/organization/branches', '/organization/teams', '/scenarios', '/learning/paths',
                                '/recruiting/matching', '/agents/signals', '/agents/conversations', '/me/notifications');
  IF n <> 8 THEN
    RAISE EXCEPTION '000544: attese 8 voci per le otto rotte, trovate %', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('organization-branches', 'organization-teams', 'scenarios', 'learning-paths',
                               'recruiting-matching', 'agent-signals', 'agent-conversations', 'me-notifications')
     AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 8 THEN
    RAISE EXCEPTION '000544: attese 8 voci attive senza requires_admin, trovate %', n;
  END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessuna voce preesistente si è mossa.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_544 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN
    RAISE EXCEPTION '000544: % voci di menu esistenti sono cambiate', v_cambiate;
  END IF;

  -- 4. La traduzione EN di ciascuna.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_code IN ('organization-branches', 'organization-teams', 'scenarios', 'learning-paths',
                                 'recruiting-matching', 'agent-signals', 'agent-conversations', 'me-notifications');
  IF n <> 8 THEN
    RAISE EXCEPTION '000544: attese 8 traduzioni EN, trovate %', n;
  END IF;

  -- 5. Le dichiarazioni di classe: le quattro di questo file, nessuna sulle voci senza dati di
  --    persona né sull'area personale (I17), e il totale (spostato qui da 000543).
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE (i.ui_interface_code, dc.data_class) IN (('organization-teams', 'ACTIVITY'), ('scenarios', 'EVALUATION'),
                                                  ('learning-paths', 'SKILL'), ('recruiting-matching', 'SKILL'));
  IF n <> 4 THEN
    RAISE EXCEPTION '000544: attese 4 dichiarazioni di classe, trovate %', n;
  END IF;
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code IN ('organization-branches', 'agent-signals', 'agent-conversations', 'me-notifications');
  IF n <> 0 THEN
    RAISE EXCEPTION '000544: % classi su voci che non ne devono dichiarare', n;
  END IF;
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale <> 49 THEN
    RAISE EXCEPTION '000544: le dichiarazioni di classe totali sono % invece di 49 — chi ne aggiunge '
                    'sposta questo conteggio nel proprio file', n_totale;
  END IF;

  RAISE NOTICE '000544: 8 voci (filiali, team, scenari, percorsi, abbinamento, segnalazioni, conversazioni, notifiche), 4 dichiarazioni di classe, 0 voci cambiate';
END $$;

COMMIT;
