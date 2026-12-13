-- ============================================================================================
-- 000560 — L'amministratore tenant non ha i permessi sui contenuti HR: ritiro con data.
--
-- DECISIONE DI ENZO. ADR-0067 (accettato il 2026-12-01): TENANT_ADMIN è un mandato tecnico della
-- Divisione IT, «senza ruolo sui contenuti HR»; ADR-0067 §3 lascia come seguito i permessi RBAC di
-- contenuto ancora concessi. Il 2026-12-07 alle 16:55 ora di Roma Enzo ha avviato il piano di
-- correzione del collaudo B (docs/piani/collaudo-frontend_20261207/PIANO.md, voce P1.3: «TENANT_ADMIN
-- perde i permessi sui contenuti HR»). L'elenco è quello delle righe della classe
-- `mandato-tecnico-vede-contenuti-hr` del registro del collaudo (REGISTRO.tsv, causa M10): ogni
-- permesso qui sotto porta le righe da cui viene.
--
-- CHE COSA FA
--   1. RITIRA (ADR-0035: ritirare non è cancellare) i 41 legami di TENANT_ADMIN dell'elenco:
--      `revoked_at = now()`, `revoked_by_migration = '000560'`. La riga resta come storia; la cache
--      dei permessi (apps/api/src/modules/auth/cache-loader.ts) e la matrice dei ruoli la escludono.
--      Un legame già ritirato non si tocca: la data del primo ritiro resta.
--   2. Non tocca nient'altro: né i permessi tecnici di TENANT_ADMIN (utenze, configurazione del
--      tenant, connettori, onboarding, `operating_model:read`, sessioni e secondo fattore), né i
--      permessi personali `:self`, né i legami degli altri ruoli.
--
-- PERCHÉ NON SI TOGLIE DALL'ELENCO DELLA 000210. La 000210 riconcede a ogni giro i codici del suo
-- elenco con `ON CONFLICT DO NOTHING`: una riga già presente e ritirata resta ritirata, e il passo
-- di revoca della 000210 non la tocca perché il codice è in elenco. Così il ritiro regge alla
-- riapplicazione della catena a ogni rilascio, e la riga resta come storia invece di sparire.
--
-- I FILE EMENDATI (ADR-0035, la catena si riapplica): 000420 (le 41 righe di eccezione G-D2 in
-- sys_ritiri_ammessi, voce P1.3, e il loro conto), 000423 (TENANT_ADMIN conserva gdpr:erase solo
-- fino a questo ritiro), 000427 (le 18 concessioni del recruiting contano anche le 4 ritirate qui e le 2 della 000563).
--
-- ROLLBACK (vale per 000560 e 000563 insieme, in quest'ordine; revisione Opus del 13/12):
--   1. riaprire i legami ritirati dai due file:
--        UPDATE sys.sys_auth_role_permissions SET revoked_at = NULL, revoked_by_migration = NULL
--         WHERE revoked_by_migration IN ('000560', '000563');
--   2. togliere le 92 eccezioni G-D2 (elencate una per una nella 000420, voci P1.3 e P1.3b),
--      misurando prima che siano 92:
--        DELETE FROM sys.sys_ritiri_ammessi
--         WHERE role_code = 'TENANT_ADMIN' AND voce IN ('P1.3', 'P1.3b');
--   3. revert della PR (toglie i due file e riporta 000210, 000420, 000423, 000426, 000427);
--   4. G5, deploy e riavvio dell'API (la cache dei permessi si ricarica al riavvio).
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE _ritiro_560 (codice text PRIMARY KEY, motivo text NOT NULL) ON COMMIT DROP;
INSERT INTO _ritiro_560 (codice, motivo) VALUES
    ('gdpr:export', 'Dati personali: esportazione dei dati di una persona (B19627)'),
    ('gdpr:erase', 'Dati personali: cancellazione dei dati di una persona (B19627)'),
    ('offer:manage', 'Selezione: offerte ai candidati, importi lordi compresi (B08526, B08656, B08662)'),
    ('requisition:manage', 'Selezione: richieste di personale e annunci (B08206, B08814)'),
    ('candidate:write', 'Selezione: candidati (B08358)'),
    ('interview:feedback', 'Selezione: giudizi dei colloqui (B08510)'),
    ('compensation_intelligence:read', 'Retribuzioni: fondi, pesi economici, fasce (B07461, B07592, B07598)'),
    ('compensation_intelligence:update', 'Retribuzioni: proposte di aumento (B07546, B07595)'),
    ('scenario:read', 'Scenari di uscita e di successione (B02881, B02745)'),
    ('scenario:create', 'Scenari di uscita e di successione (B02881, B02745)'),
    ('assessment:create', 'Valutazioni: apertura (B05619)'),
    ('assessment:read', 'Valutazioni: lettura (B05619)'),
    ('assessment:update', 'Valutazioni: punteggi e commenti (B05619)'),
    ('career_succession:create', 'Successione: bacini e candidati (B06683, B07139)'),
    ('career_succession:read', 'Successione: lettura (B06683, B07139)'),
    ('career_succession:update', 'Successione: prontezza (B06683, B07139)'),
    ('career_succession:delete', 'Successione: rimozione (B06683, B07139)'),
    ('org_director:read', 'Salute organizzativa e rischio di uscita per unità, consigli (B15979, B00294)'),
    ('goal:create', 'Obiettivi delle persone (B05771)'),
    ('goal:read', 'Obiettivi delle persone (B05771)'),
    ('goal:update', 'Obiettivi delle persone (B05771)'),
    ('goal:delete', 'Obiettivi delle persone (B05771)'),
    ('okr:create', 'OKR (B05923)'),
    ('okr:read', 'OKR (B05923)'),
    ('okr:update', 'OKR (B05923)'),
    ('okr:delete', 'OKR (B05923)'),
    ('review-cycle:manage', 'Cicli di valutazione (B06075, B06379)'),
    ('mentorship:create', 'Mentoring (B06987)'),
    ('mentorship:read', 'Mentoring (B06987)'),
    ('mentorship:update', 'Mentoring (B06987)'),
    ('mentorship:delete', 'Mentoring (B06987)'),
    ('engagement_feedback:create', 'Riscontri e piani di clima (B02577)'),
    ('engagement_feedback:read', 'Riscontri e piani di clima (B02577)'),
    ('engagement_feedback:update', 'Riscontri e piani di clima (B02577)'),
    ('engagement_feedback:delete', 'Riscontri e piani di clima (B02577)'),
    ('insights:admin', 'Ricalcolo dei punteggi sulle persone (B02729, B04555)'),
    ('content:create', 'Documenti HR: scrittura (B15219)'),
    ('content:update', 'Documenti HR: scrittura (B15219)'),
    ('content:publish', 'Documenti HR: pubblicazione (B15219)'),
    ('content:delete', 'Documenti HR: rimozione (B15219)'),
    ('agent_capability:read', 'Voci degli agenti: riepilogo settimanale e accessi (B00614, B00750, B00918, B01054)');

-- Sanità: ogni codice esiste come permesso.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ritiro_560 x
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_auth_permissions p WHERE p.auth_permission_code = x.codice);
  IF n <> 0 THEN RAISE EXCEPTION '000560: % codici dell''elenco non esistono come permesso', n; END IF;
END $$;

-- Fotografia dei legami attivi degli altri ruoli: non devono cambiare.
CREATE TEMP TABLE _altri_prima_560 ON COMMIT DROP AS
SELECT r.auth_role_code AS ruolo, p.auth_permission_code AS permesso
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
  JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
 WHERE rp.revoked_at IS NULL AND r.auth_role_code <> 'TENANT_ADMIN';

-- I permessi di TENANT_ADMIN che NON sono nell'elenco: attivi prima, attivi dopo.
CREATE TEMP TABLE _ta_restano_560 ON COMMIT DROP AS
SELECT p.auth_permission_code AS permesso
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
  JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
 WHERE rp.revoked_at IS NULL AND r.auth_role_code = 'TENANT_ADMIN'
   AND p.auth_permission_code NOT IN (SELECT codice FROM _ritiro_560);

-- 1. Il ritiro.
UPDATE sys.sys_auth_role_permissions rp
   SET revoked_at = now(), revoked_by_migration = '000560'
  FROM sys.sys_auth_roles r, sys.sys_auth_permissions p
 WHERE rp.auth_role_id = r.auth_role_id
   AND rp.auth_permission_id = p.auth_permission_id
   AND r.auth_role_code = 'TENANT_ADMIN'
   AND p.auth_permission_code IN (SELECT codice FROM _ritiro_560)
   AND rp.revoked_at IS NULL;

-- Post-condizioni.
DO $$
DECLARE n int; n_attesi int;
BEGIN
  SELECT count(*) INTO n_attesi FROM _ritiro_560;

  -- (a) nessun permesso dell'elenco resta attivo a TENANT_ADMIN
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NULL
     AND p.auth_permission_code IN (SELECT codice FROM _ritiro_560);
  IF n <> 0 THEN RAISE EXCEPTION '000560: TENANT_ADMIN ha ancora attivi % permessi dell''elenco', n; END IF;

  -- (b) ogni permesso dell'elenco ha la sua riga ritirata (storia, non cancellazione)
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NOT NULL
     AND p.auth_permission_code IN (SELECT codice FROM _ritiro_560);
  IF n <> n_attesi THEN
    RAISE EXCEPTION '000560: righe ritirate di TENANT_ADMIN sull''elenco % invece di %', n, n_attesi;
  END IF;

  -- (c) questo file ha ritirato solo legami di TENANT_ADMIN
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
   WHERE rp.revoked_by_migration = '000560' AND r.auth_role_code <> 'TENANT_ADMIN';
  IF n <> 0 THEN RAISE EXCEPTION '000560: % legami di altri ruoli marcati da questo file', n; END IF;

  -- (d) i permessi tecnici di TENANT_ADMIN restano tutti
  SELECT count(*) INTO n FROM _ta_restano_560 t
   WHERE NOT EXISTS (
     SELECT 1 FROM sys.sys_auth_role_permissions rp
       JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NULL
        AND p.auth_permission_code = t.permesso);
  IF n <> 0 THEN RAISE EXCEPTION '000560: TENANT_ADMIN ha perso % permessi fuori dall''elenco', n; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
     WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NULL
       AND p.auth_permission_code = 'operating_model:read') THEN
    RAISE EXCEPTION '000560: operating_model:read deve restare al TENANT_ADMIN (onboarding, 000539)';
  END IF;

  -- (e) i legami attivi degli altri ruoli sono gli stessi
  SELECT count(*) INTO n FROM (
    SELECT ruolo, permesso FROM _altri_prima_560
    EXCEPT
    SELECT r.auth_role_code, p.auth_permission_code
      FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
     WHERE rp.revoked_at IS NULL AND r.auth_role_code <> 'TENANT_ADMIN') d;
  IF n <> 0 THEN RAISE EXCEPTION '000560: % legami attivi di altri ruoli sono cambiati', n; END IF;

  -- (f) G-D2: ogni ritiro di questo file è un'eccezione dichiarata (000420, voce P1.3)
  SELECT count(*) INTO n FROM _ritiro_560 x
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ritiri_ammessi ra
                      WHERE ra.role_code = 'TENANT_ADMIN' AND ra.permission_code = x.codice);
  IF n <> 0 THEN RAISE EXCEPTION '000560: % ritiri senza la riga di eccezione in sys_ritiri_ammessi (000420)', n; END IF;
  SELECT count(*) INTO n FROM sys.v_permessi_ritirati_a_ruoli_preesistenti;
  IF n <> 0 THEN RAISE EXCEPTION '000560: la guardia G-D2 ha % righe, attese 0', n; END IF;

  RAISE NOTICE '000560: TENANT_ADMIN senza i % permessi sui contenuti HR (ritirati con data, righe conservate); permessi tecnici e altri ruoli intatti; G-D2 a zero', n_attesi;
END $$;

COMMIT;
