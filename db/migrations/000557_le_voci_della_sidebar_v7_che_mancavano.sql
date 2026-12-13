-- ============================================================================
-- 000557 — Le tredici voci della sidebar versione 7 che il registro non mostrava.
--
-- La barra laterale versione 7 (approvata da Enzo il 2026-12-02, struttura_enzo_v7.json della proposta)
-- cita pagine che il registro delle interfacce non aveva o teneva spente.
-- Misurato sulla VM il 2026-12-06 (anteprima e produzione identiche): tredici non comparivano.
--
--   SEI SENZA RIGA nel registro (le pagine nascono o esistono già nel codice):
--     · Divisioni           /dashboard/divisions   dashboard_org:view    pagina nuova sull'organigramma vivo
--     · Direzioni           /dashboard/directions  dashboard_org:view    pagina nuova sull'organigramma vivo
--     · Staff del vertice   /dashboard/staff       dashboard_org:view    pagina nuova sull'organigramma vivo
--     · Cockpit             /agents/cockpit        ghost_unit:read       pagina nuova: il cockpit del Backstage a tutta pagina
--     · Valutazioni         /assessments           assessment:read       pagina già nel codice (000306 la traduceva, la riga mancava)
--     · Mentoring           /mentorship            mentorship:read       idem
--   Le tre pagine di cruscotto NON sono famiglie nuove di sys_dashboards: leggono /v1/me/organigramma
--   (lo stesso dell'organigramma, già nel perimetro di chi guarda) e chiedono lo stesso permesso del
--   cruscotto Organizzazione, cioè la stessa platea (000316). Nessun permesso nuovo, nessuna concessione.
--
--   SETTE SPENTE dalla 000163 (le assorbiva come schede di altre pagine): si riaccendono, con gruppo,
--   ordine, etichetta italiana e icona della barra per funzione (000484), perché la v7 le vuole voci:
--     /analytics/org-network, /analytics/overtime, /analytics/skills-by-category,
--     /analytics/skills-group-share, /compensation-intelligence, /insights/skill-gap,
--     /insights/succession-readiness. Le schede restano dove sono.
--   La 000163 NON le rispegne alla riapplicazione della catena: il suo UPDATE (emendato dalla 000484) tocca
--   solo le voci dei vecchi gruppi, e qui le sette passano ai gruppi per funzione. Lo stato finale è quello
--   di questo file (ADR-0035); il file della 000163 non si tocca.
--
-- CLASSI DI DATO (cancello domains-f7): ogni voce dichiara la classe della sua resource
-- (apps/api/src/lib/scope/data-classes.ts): dashboard_org PERSONAL; assessment EVALUATION; mentorship PERSONAL;
-- analytics multiclasse (rete PERSONAL; straordinari COMPENSATION, perché restituiscono importi in euro e
-- la voce si offre se ALMENO UNA classe è aperta (me/service.ts, almenoUnaCellaAperta): con PERSONAL in più
-- arriverebbe anche al capo-squadra, a cui M1 chiude le retribuzioni; competenze SKILL); compensation_intelligence
-- COMPENSATION; insights EVALUATION; ghost_unit senza dati di persona (nessuna classe). Dodici dichiarazioni.
-- Il totale ESATTO delle dichiarazioni lo verifica l'ultima migrazione che ne aggiunge (protocollo di
-- 000315/000317/000545/000554/000555): oggi la 000558. Qui solo la soglia minima, 61 + 12 = 73.
--
-- IDEMPOTENTE: INSERT ... WHERE NOT EXISTS / ON CONFLICT, UPDATE per rotta. NESSUNA CANCELLAZIONE.
-- ROLLBACK DICHIARATO (come la 000467): ritirare questo file dalla catena e, sulle righe esistenti,
--   1) togliere le sei voci nuove per codice, con le loro traduzioni e classi;
--   2) togliere le tredici dichiarazioni di classe di questo file;
--   3) rispegnere le sette con un UPDATE per rotta ai valori d'origine (000163:68-76; icone 000050:80,
--      000070:20, 000071:23, 000074:24, 000093:19-21, 000125:25), tutte nel gruppo 'workforce':
--        /analytics/org-network          ord 21  'Rete organizzativa'           icona Network
--        /analytics/overtime             ord 22  'Richieste di straordinario'   icona Clock
--        /analytics/skills-by-category   ord 23  'Competenze per categoria'     icona Layers
--        /analytics/skills-group-share   ord 23  'Quote competenze per gruppo'  icona PieChart
--        /insights/skill-gap             ord 23  'Skill gap'                    icona Gauge
--        /compensation-intelligence      ord 24  'Compensation'                 icona Coins
--        /insights/succession-readiness  ord 28  'Succession readiness'         icona TrendingUp
--      con ui_interface_is_active = false. La 000163 da sola non lo fa (vedi sopra).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_557 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_route NOT IN ('/dashboard/divisions', '/dashboard/directions', '/dashboard/staff',
                                  '/agents/cockpit', '/assessments', '/mentorship',
                                  '/analytics/org-network', '/analytics/overtime', '/analytics/skills-by-category',
                                  '/analytics/skills-group-share', '/compensation-intelligence',
                                  '/insights/skill-gap', '/insights/succession-readiness');

-- ── 1. Le sei voci nuove ───────────────────────────────────────────────────────
INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, v.prospettiva,
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('dashboard-divisions',  'Divisioni',                 '/dashboard/divisions',  'Boxes',        'dashboards',    'OVERVIEW',  'dashboard_org', 'view', 152),
    ('dashboard-directions', 'Direzioni',                 '/dashboard/directions', 'Columns3',     'dashboards',    'OVERVIEW',  'dashboard_org', 'view', 153),
    ('dashboard-staff',      'Staff del vertice',         '/dashboard/staff',      'LifeBuoy',     'dashboards',    'OVERVIEW',  'dashboard_org', 'view', 154),
    ('agents-cockpit',       'Cockpit',                   '/agents/cockpit',       'Joystick',     'configuration', 'GOVERNANCE','ghost_unit',    'read', 970),
    ('assessments',          'Valutazioni delle persone', '/assessments',          'ClipboardPen', 'talent',        'WORKFORCE', 'assessment',    'read', 545),
    ('mentorship',           'Mentoring',                 '/mentorship',           'GraduationCap','talent',        'WORKFORCE', 'mentorship',    'read', 555)
  ) AS v(codice, etichetta, rotta, icona, gruppo, prospettiva, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = v.codice OR i.ui_interface_route = v.rotta)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- ── 2. Le sette voci spente si riaccendono, al loro posto nella barra per funzione ──
UPDATE sys.sys_ui_interfaces i
   SET ui_interface_is_active      = true,
       ui_interface_sidebar_group  = v.gruppo,
       ui_interface_order          = v.ord,
       ui_interface_label          = v.etichetta,
       ui_interface_icon           = v.icona,
       updated_at                  = now()
  FROM (VALUES
    ('/analytics/org-network',         'organization', 265, 'Rete organizzativa',                 'Orbit'),
    ('/analytics/overtime',            'people',       425, 'Richieste di straordinario',         'AlarmClock'),
    ('/compensation-intelligence',     'people',       435, 'Retribuzioni e premi',               'BadgeEuro'),
    ('/insights/succession-readiness', 'talent',       556, 'Prontezza alla successione',         'Hourglass'),
    ('/analytics/skills-by-category',  'skills',       625, 'Competenze per categoria',           'LayoutList'),
    ('/analytics/skills-group-share',  'skills',       626, 'Quote delle competenze per gruppo',  'ChartBarStacked'),
    ('/insights/skill-gap',            'skills',       627, 'Divario di competenze',              'Scale')
  ) AS v(rotta, gruppo, ord, etichetta, icona)
 WHERE i.ui_interface_route = v.rotta
   AND (i.ui_interface_is_active, i.ui_interface_sidebar_group, i.ui_interface_order, i.ui_interface_label, i.ui_interface_icon)
       IS DISTINCT FROM (true, v.gruppo, v.ord, v.etichetta, v.icona);

-- ── 3. Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione ──────
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('/dashboard/divisions',           'Divisions'),
    ('/dashboard/directions',          'Directions'),
    ('/dashboard/staff',               'CEO staff'),
    ('/agents/cockpit',                'Cockpit'),
    ('/assessments',                   'People assessments'),
    ('/mentorship',                    'Mentoring'),
    ('/analytics/org-network',         'Organization network'),
    ('/analytics/overtime',            'Overtime requests'),
    ('/compensation-intelligence',     'Pay and rewards'),
    ('/insights/succession-readiness', 'Succession readiness'),
    ('/analytics/skills-by-category',  'Skills by category'),
    ('/analytics/skills-group-share',  'Skills share by group'),
    ('/insights/skill-gap',            'Skill gap')
  ) AS v(rotta, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_route = v.rotta
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- ── 4. Le classi di dato ─────────────────────────────────────────────────────────
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, v.classe
  FROM (VALUES
    ('/dashboard/divisions',           'PERSONAL'),
    ('/dashboard/directions',          'PERSONAL'),
    ('/dashboard/staff',               'PERSONAL'),
    ('/assessments',                   'EVALUATION'),
    ('/mentorship',                    'PERSONAL'),
    ('/analytics/org-network',         'PERSONAL'),
    ('/analytics/overtime',            'COMPENSATION'),
    ('/compensation-intelligence',     'COMPENSATION'),
    ('/insights/succession-readiness', 'EVALUATION'),
    ('/analytics/skills-by-category',  'SKILL'),
    ('/analytics/skills-group-share',  'SKILL'),
    ('/insights/skill-gap',            'EVALUATION')
  ) AS v(rotta, classe)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_route = v.rotta
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; v_dettaglio text;
BEGIN
  -- 1. I permessi dichiarati esistono: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('dashboard_org:view', 'ghost_unit:read', 'assessment:read', 'mentorship:read');
  IF n <> 4 THEN RAISE EXCEPTION '000557: attesi 4 permessi, trovati %', n; END IF;

  -- 2. Le tredici rotte hanno una voce attiva sola, nel gruppo e con l'icona dichiarati.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_is_active AND ui_interface_route IN (
     '/dashboard/divisions', '/dashboard/directions', '/dashboard/staff', '/agents/cockpit', '/assessments',
     '/mentorship', '/analytics/org-network', '/analytics/overtime', '/analytics/skills-by-category',
     '/analytics/skills-group-share', '/compensation-intelligence', '/insights/skill-gap',
     '/insights/succession-readiness');
  IF n <> 13 THEN RAISE EXCEPTION '000557: attese 13 voci attive per le tredici rotte, trovate %', n; END IF;
  SELECT string_agg(ui_interface_route, ', ') INTO v_dettaglio FROM (
    SELECT ui_interface_route FROM sys.sys_ui_interfaces
     WHERE ui_interface_route IN (
       '/dashboard/divisions', '/dashboard/directions', '/dashboard/staff', '/agents/cockpit', '/assessments',
       '/mentorship', '/analytics/org-network', '/analytics/overtime', '/analytics/skills-by-category',
       '/analytics/skills-group-share', '/compensation-intelligence', '/insights/skill-gap',
       '/insights/succession-readiness')
     GROUP BY 1 HAVING count(*) > 1) d;
  IF v_dettaglio IS NOT NULL THEN RAISE EXCEPTION '000557: rotte con più di una voce: %', v_dettaglio; END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessun'altra voce si è mossa o accesa/spenta.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_557 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group IS DISTINCT FROM p.gruppo OR i.ui_interface_order IS DISTINCT FROM p.ord
      OR i.ui_interface_is_active IS DISTINCT FROM p.attiva;
  IF v_cambiate <> 0 THEN RAISE EXCEPTION '000557: % voci di menu esistenti sono cambiate', v_cambiate; END IF;

  -- 4. La traduzione EN di ciascuna delle tredici.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_route IN (
       '/dashboard/divisions', '/dashboard/directions', '/dashboard/staff', '/agents/cockpit', '/assessments',
       '/mentorship', '/analytics/org-network', '/analytics/overtime', '/analytics/skills-by-category',
       '/analytics/skills-group-share', '/compensation-intelligence', '/insights/skill-gap',
       '/insights/succession-readiness');
  IF n <> 13 THEN RAISE EXCEPTION '000557: attese 13 traduzioni EN, trovate %', n; END IF;

  -- 5. Le dodici dichiarazioni di classe di questo file (il cockpit non ne ha: ghost_unit non mostra persone).
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE (i.ui_interface_route, dc.data_class) IN (
     ('/dashboard/divisions', 'PERSONAL'), ('/dashboard/directions', 'PERSONAL'), ('/dashboard/staff', 'PERSONAL'),
     ('/assessments', 'EVALUATION'), ('/mentorship', 'PERSONAL'), ('/analytics/org-network', 'PERSONAL'),
     ('/analytics/overtime', 'COMPENSATION'),
     ('/compensation-intelligence', 'COMPENSATION'),
     ('/insights/succession-readiness', 'EVALUATION'), ('/analytics/skills-by-category', 'SKILL'),
     ('/analytics/skills-group-share', 'SKILL'), ('/insights/skill-gap', 'EVALUATION'));
  IF n <> 12 THEN RAISE EXCEPTION '000557: attese 12 dichiarazioni di classe, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_route = '/agents/cockpit';
  IF n <> 0 THEN RAISE EXCEPTION '000557: il cockpit non deve dichiarare classi di persona, trovate %', n; END IF;

  -- 6. Soglia minima: le 61 della 000556 più le 12 di qui. Il totale esatto lo verifica la 000558.
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes;
  IF n < 73 THEN RAISE EXCEPTION '000557: le dichiarazioni di classe totali sono % (meno di 73)', n; END IF;

  RAISE NOTICE '000557: 6 voci nuove, 7 riaccese, 12 dichiarazioni di classe, 0 altre voci cambiate';
END $$;

COMMIT;
