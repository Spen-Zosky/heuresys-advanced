-- ============================================================================
-- 000545 — Le voci di menu di Inserimento, Cambi di ruolo, Uscite, Candidature interne,
--          Mobilità interna, Pianificazione dell'organico e Accessi degli agenti.
--
-- Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3: sette pagine che la barra
-- laterale approvata da Enzo (2026-11-28) nomina e che fino a oggi non esistevano. Le pagine e le
-- letture che le alimentano (/v1/lifecycle/*) nascono nella stessa PR.
--
-- I PERMESSI SONO QUELLI CHE LE ROTTE GIÀ ESIGONO (nessuno nuovo, nessuna concessione cambia):
--   · Inserimento                 /lifecycle/onboarding           → user:list              (modules/lifecycle)
--   · Cambi di ruolo              /lifecycle/changes              → user:list              (modules/lifecycle)
--   · Uscite                      /lifecycle/offboarding          → user:list              (modules/lifecycle)
--   · Mobilità interna            /recruiting/internal-mobility   → user:list              (modules/lifecycle)
--   · Pianificazione dell'organico /analytics/workforce-planning  → user:list              (modules/lifecycle)
--   · Candidature interne         /recruiting/internal-candidates → career_succession:read (modules/user-target-positions;
--                                 la scheda delle candidature agli annunci chiede in più candidate:read)
--   · Accessi degli agenti        /agents/tokens                  → agent_capability:activate, come le altre voci della
--                                 configurazione degli agenti (000538); la rotta /v1/agent-access legge con agent_capability:read
--
-- LE CLASSI DI DATO (cancello di domains-f7.integration.test.ts, RESOURCE_DATA_CLASS): user →
-- PERSONAL, career_succession → EVALUATION, come le altre voci delle stesse resource (l'elenco
-- delle persone, la carriera e successione). agent_capability sta fra le resource senza dati di persona
-- (data-classes.ts), come il riepilogo settimanale degli agenti: la voce degli accessi non dichiara classi. Nessuna esenzione: le esenzioni aperte restano 3, in 000543.
--
-- IL CONTEGGIO TOTALE DELLE DICHIARAZIONI si sposta qui da 000544: 49 + 6 = 55. Chi ne aggiunge
-- dopo lo sposta nel proprio file e lascia qui la guardia delle sole righe di questo.
--
-- I GRUPPI E GLI ORDINI stanno dentro gli intervalli dei gruppi della 000484 (people dopo 443,
-- analytics dopo 705); i rami e l'ordine nel ramo li decide il frontend
-- (apps/web/src/lib/menu-albero.ts, PERCORSO), con le stesse icone di ICONA_VOCE.
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Rollback: togliere le sette righe per codice (con le loro
-- traduzioni e dichiarazioni) emendando questo file (ADR-0035).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_545 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('lifecycle-onboarding', 'lifecycle-changes', 'lifecycle-offboarding',
                                 'recruiting-internal-candidates', 'recruiting-internal-mobility', 'workforce-planning', 'agent-access');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, v.prospettiva,
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('recruiting-internal-candidates', 'Candidature interne',          '/recruiting/internal-candidates', 'UserSearch',     'people',    'WORKFORCE',    'career_succession', 'read', 444),
    ('recruiting-internal-mobility',   'Mobilità interna',             '/recruiting/internal-mobility',   'ArrowLeftRight', 'people',    'WORKFORCE',    'user',              'list', 445),
    ('lifecycle-onboarding',           'Inserimento',                  '/lifecycle/onboarding',           'DoorOpen',       'people',    'WORKFORCE',    'user',              'list', 446),
    ('lifecycle-changes',              'Cambi di ruolo',               '/lifecycle/changes',              'Shuffle',        'people',    'WORKFORCE',    'user',              'list', 447),
    ('lifecycle-offboarding',          'Uscite',                       '/lifecycle/offboarding',          'DoorClosed',     'people',    'WORKFORCE',    'user',              'list', 448),
    ('workforce-planning',             'Pianificazione dell''organico', '/analytics/workforce-planning',  'ClipboardList',  'analytics', 'INTELLIGENCE', 'user',              'list', 706),
    ('agent-access',                   'Accessi degli agenti',         '/agents/tokens',                  'KeySquare',      'configuration', 'GOVERNANCE', 'agent_capability', 'activate', 979)
  ) AS v(codice, etichetta, rotta, icona, gruppo, prospettiva, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_route = v.rotta AND i.ui_interface_code <> v.codice)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione.
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('recruiting-internal-candidates', 'Internal applications'),
    ('recruiting-internal-mobility',   'Internal mobility'),
    ('lifecycle-onboarding',           'Onboarding'),
    ('lifecycle-changes',              'Role changes'),
    ('lifecycle-offboarding',          'Offboarding'),
    ('workforce-planning',             'Workforce planning'),
    ('agent-access',                   'Agent access')
  ) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- Le classi di dato delle sei voci con una resource person-level (Accessi degli agenti non ne dichiara: agent_capability non porta dati di persona).
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, v.classe
  FROM (VALUES
    ('recruiting-internal-candidates', 'EVALUATION'),
    ('recruiting-internal-mobility',   'PERSONAL'),
    ('lifecycle-onboarding',           'PERSONAL'),
    ('lifecycle-changes',              'PERSONAL'),
    ('lifecycle-offboarding',          'PERSONAL'),
    ('workforce-planning',             'PERSONAL')
  ) AS v(codice, classe)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; n_totale int;
BEGIN
  -- 1. I permessi dichiarati esistono: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('user:list', 'career_succession:read', 'agent_capability:activate');
  IF n <> 3 THEN
    RAISE EXCEPTION '000545: attesi 3 permessi, trovati %', n;
  END IF;

  -- 2. Le sette voci ci sono, attive, ognuna con la sua rotta: una rotta, una voce.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route IN ('/lifecycle/onboarding', '/lifecycle/changes', '/lifecycle/offboarding',
                                '/recruiting/internal-candidates', '/recruiting/internal-mobility',
                                '/analytics/workforce-planning', '/agents/tokens');
  IF n <> 7 THEN
    RAISE EXCEPTION '000545: attese 7 voci per le sette rotte, trovate %', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('lifecycle-onboarding', 'lifecycle-changes', 'lifecycle-offboarding',
                               'recruiting-internal-candidates', 'recruiting-internal-mobility', 'workforce-planning', 'agent-access')
     AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 7 THEN
    RAISE EXCEPTION '000545: attese 7 voci attive senza requires_admin, trovate %', n;
  END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessuna voce preesistente si è mossa.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_545 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN
    RAISE EXCEPTION '000545: % voci di menu esistenti sono cambiate', v_cambiate;
  END IF;

  -- 4. La traduzione EN di ciascuna.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_code IN ('lifecycle-onboarding', 'lifecycle-changes', 'lifecycle-offboarding',
                                 'recruiting-internal-candidates', 'recruiting-internal-mobility', 'workforce-planning', 'agent-access');
  IF n <> 7 THEN
    RAISE EXCEPTION '000545: attese 7 traduzioni EN, trovate %', n;
  END IF;

  -- 5. Le dichiarazioni di classe: le sei di questo file, una per voce, e il totale.
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code IN ('lifecycle-onboarding', 'lifecycle-changes', 'lifecycle-offboarding',
                                 'recruiting-internal-candidates', 'recruiting-internal-mobility', 'workforce-planning');
  IF n <> 6 THEN
    RAISE EXCEPTION '000545: attese 6 dichiarazioni di classe, trovate %', n;
  END IF;
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code = 'agent-access';
  IF n <> 0 THEN
    RAISE EXCEPTION '000545: % classi sulla voce degli accessi degli agenti, che non ne dichiara', n;
  END IF;
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale <> 55 THEN
    RAISE EXCEPTION '000545: le dichiarazioni di classe totali sono % invece di 55 — chi ne aggiunge '
                    'sposta questo conteggio nel proprio file', n_totale;
  END IF;

  RAISE NOTICE '000545: 7 voci (inserimento, cambi di ruolo, uscite, candidature interne, mobilità interna, organico, accessi degli agenti), 6 dichiarazioni di classe, 0 voci cambiate';
END $$;

COMMIT;
