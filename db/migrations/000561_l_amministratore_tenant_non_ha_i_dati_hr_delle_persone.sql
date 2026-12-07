-- ============================================================================================
-- 000561 — L'amministratore tenant non ha i dati HR delle persone né i cataloghi HR: secondo ritiro con data.
--
-- DECISIONE DI ENZO. Dopo la 000560 (41 permessi sui contenuti HR, voce P1.3 del piano di
-- correzione del collaudo B) Enzo ha visto l'elenco dei permessi rimasti a TENANT_ADMIN
-- (/mnt/project-files/collaudo-frontend/ELENCO_permessi-amministratore-tenant_20261207.md, gruppo A
-- «dati HR delle persone») e il 2026-12-07 alle 17:46 ora di Roma ha scritto «ritira anche quelli»;
-- alle 18:18 ha scelto di ritirare anche il gruppo B, i cataloghi e gli strumenti HR («Gruppo A e
-- gruppo B»). Restano all'amministratore, perché servono al suo lavoro tecnico: user:read (la scheda
-- della persona serve alla gestione delle utenze), dashboard:view (il cruscotto generale, la sua
-- pagina d'ingresso) e dashboard_tenant:view (il cruscotto del tenant, condiviso con PLATFORM_ADMIN).
-- Regola: ADR-0067 (TENANT_ADMIN è il mandato tecnico della Divisione IT, senza ruolo sui contenuti
-- HR). L'elenco di produzione dei permessi attivi di TENANT_ADMIN (211, misurato il 2026-12-07)
-- coincide riga per riga con l'allowlist della 000210.
--
-- CHE COSA FA
--   1. RITIRA (ADR-0035: ritirare non è cancellare) i 51 legami (19 del gruppo A e 32 del gruppo B) di TENANT_ADMIN dell'elenco:
--      `revoked_at = now()`, `revoked_by_migration = '000561'`. La riga resta come storia; la cache
--      dei permessi (apps/api/src/modules/auth/cache-loader.ts) e la matrice dei ruoli la escludono.
--      Un legame già ritirato non si tocca: la data del primo ritiro resta.
--   2. Non tocca nient'altro: né i permessi tecnici di TENANT_ADMIN (utenze, organizzazione,
--      modello operativo, sessioni e secondo fattore), né i permessi personali `:self`, né i legami
--      degli altri ruoli. Gli stessi permessi restano a HRMS_MANAGER, PEOPLE_MANAGER e ai ruoli che
--      li hanno per mestiere (RECRUITER, HIRING_MANAGER, CEO, TAXONOMY_STEWARD).
--
-- PERCHÉ NON SI TOGLIE DALL'ELENCO DELLA 000210: come per la 000560, la 000210 riconcede con
-- `ON CONFLICT DO NOTHING` e una riga ritirata resta ritirata alla riapplicazione della catena.
--
-- I FILE EMENDATI (ADR-0035, la catena si riapplica): 000420 (le 51 righe di eccezione G-D2 in
-- sys_ritiri_ammessi e il loro conto), 000427 (job-requisition:read/:manage contano anche le 2
-- concessioni ritirate qui), 000426 (skill_alias:manage di TENANT_ADMIN accetta il ritiro di qui),
-- 000210 (commento).
--
-- ROLLBACK. Riaprire le sole righe di questo file:
--   UPDATE sys.sys_auth_role_permissions SET revoked_at = NULL, revoked_by_migration = NULL
--    WHERE revoked_by_migration = '000561';
-- e togliere le 51 righe da sys_ritiri_ammessi (e dalla 000420), poi riavviare l'API (la cache).
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE _ritiro_561 (codice text PRIMARY KEY, motivo text NOT NULL) ON COMMIT DROP;
INSERT INTO _ritiro_561 (codice, motivo) VALUES
    ('performance-review:read', 'Valutazioni delle persone, cicli e calibrazioni'),
    ('performance-review:write', 'Valutazioni delle persone: scrittura'),
    ('calibration:manage', 'Sessioni di calibrazione delle valutazioni'),
    ('talent:read', 'Revisione del talento: nine box e potenziale'),
    ('candidate:read', 'Selezione: candidati e candidature'),
    ('job-requisition:manage', 'Selezione: richieste di personale (permesso superato da 000427)'),
    ('job-requisition:read', 'Selezione: richieste di personale (permesso superato da 000427)'),
    ('requisition:read', 'Selezione: richieste di personale e annunci'),
    ('predictions:read', 'Previsioni sulle persone: rischio di uscita'),
    ('leave:read', 'Ferie, permessi e turni delle persone'),
    ('evidence:read', 'Evidenze delle competenze delle persone'),
    ('gap_analysis:create', 'Divari di competenze delle persone'),
    ('gap_analysis:read', 'Divari di competenze delle persone'),
    ('gap_analysis:update', 'Divari di competenze delle persone'),
    ('gap_analysis:delete', 'Divari di competenze delle persone'),
    ('timeline:read', 'Cronologia della persona'),
    ('surveys:read', 'Risultati dei sondaggi di clima'),
    ('insights:view', 'Punteggi e segnali sulle persone'),
    ('dashboard_hr:view', 'Cruscotto HR'),
    -- Gruppo B, cataloghi e strumenti HR (scelta di Enzo del 2026-12-07 alle 18:18 ora di Roma)
    ('learning:create', 'Formazione: catalogo, percorsi, formazione obbligatoria (gruppo B)'),
    ('learning:read', 'Formazione: catalogo, percorsi, formazione obbligatoria (gruppo B)'),
    ('learning:update', 'Formazione: catalogo, percorsi, formazione obbligatoria (gruppo B)'),
    ('learning:delete', 'Formazione: catalogo, percorsi, formazione obbligatoria (gruppo B)'),
    ('training_initiative:create', 'Iniziative di formazione (gruppo B)'),
    ('training_initiative:list', 'Iniziative di formazione (gruppo B)'),
    ('training_initiative:read', 'Iniziative di formazione (gruppo B)'),
    ('training_initiative:update', 'Iniziative di formazione (gruppo B)'),
    ('surveys:create', 'Costruzione dei sondaggi (gruppo B)'),
    ('surveys:update', 'Costruzione dei sondaggi (gruppo B)'),
    ('surveys:delete', 'Costruzione dei sondaggi (gruppo B)'),
    ('kpi:create', 'Definizioni degli indicatori (gruppo B)'),
    ('kpi:read', 'Definizioni degli indicatori (gruppo B)'),
    ('kpi:update', 'Definizioni degli indicatori (gruppo B)'),
    ('kpi:delete', 'Definizioni degli indicatori (gruppo B)'),
    ('skill:create', 'Catalogo delle competenze (gruppo B)'),
    ('skill:read', 'Catalogo delle competenze (gruppo B)'),
    ('skill:update', 'Catalogo delle competenze (gruppo B)'),
    ('skill:delete', 'Catalogo delle competenze (gruppo B)'),
    ('skill_alias:manage', 'Sinonimi delle competenze (gruppo B)'),
    ('job_role:create', 'Ruoli professionali (gruppo B)'),
    ('job_role:read', 'Ruoli professionali (gruppo B)'),
    ('job_role:update', 'Ruoli professionali (gruppo B)'),
    ('matching:admin', 'Ricerca semantica fra persone e posizioni (gruppo B)'),
    ('matching:read', 'Ricerca semantica fra persone e posizioni (gruppo B)'),
    ('analytics:view', 'Analisi HR (gruppo B)'),
    ('approval:create', 'Richieste di approvazione (gruppo B)'),
    ('approval:read', 'Richieste di approvazione (gruppo B)'),
    ('approval:decide', 'Richieste di approvazione (gruppo B)'),
    ('dashboard_company:view', 'Cruscotto aziendale (gruppo B)'),
    ('dashboard_org:view', 'Cruscotto organizzativo (gruppo B)'),
    ('dashboard_process:view', 'Cruscotto dei processi (gruppo B)');

-- Sanità: ogni codice esiste come permesso.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ritiro_561 x
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_auth_permissions p WHERE p.auth_permission_code = x.codice);
  IF n <> 0 THEN RAISE EXCEPTION '000561: % codici dell''elenco non esistono come permesso', n; END IF;
END $$;

-- Fotografia dei legami attivi degli altri ruoli: non devono cambiare.
CREATE TEMP TABLE _altri_prima_561 ON COMMIT DROP AS
SELECT r.auth_role_code AS ruolo, p.auth_permission_code AS permesso
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
  JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
 WHERE rp.revoked_at IS NULL AND r.auth_role_code <> 'TENANT_ADMIN';

-- I permessi di TENANT_ADMIN che NON sono nell'elenco: attivi prima, attivi dopo.
CREATE TEMP TABLE _ta_restano_561 ON COMMIT DROP AS
SELECT p.auth_permission_code AS permesso
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
  JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
 WHERE rp.revoked_at IS NULL AND r.auth_role_code = 'TENANT_ADMIN'
   AND p.auth_permission_code NOT IN (SELECT codice FROM _ritiro_561);

-- 1. Il ritiro.
UPDATE sys.sys_auth_role_permissions rp
   SET revoked_at = now(), revoked_by_migration = '000561'
  FROM sys.sys_auth_roles r, sys.sys_auth_permissions p
 WHERE rp.auth_role_id = r.auth_role_id
   AND rp.auth_permission_id = p.auth_permission_id
   AND r.auth_role_code = 'TENANT_ADMIN'
   AND p.auth_permission_code IN (SELECT codice FROM _ritiro_561)
   AND rp.revoked_at IS NULL;

-- Post-condizioni.
DO $$
DECLARE n int; n_attesi int;
BEGIN
  SELECT count(*) INTO n_attesi FROM _ritiro_561;

  -- (a) nessun permesso dell'elenco resta attivo a TENANT_ADMIN
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NULL
     AND p.auth_permission_code IN (SELECT codice FROM _ritiro_561);
  IF n <> 0 THEN RAISE EXCEPTION '000561: TENANT_ADMIN ha ancora attivi % permessi dell''elenco', n; END IF;

  -- (b) ogni permesso dell'elenco ha la sua riga ritirata (storia, non cancellazione)
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NOT NULL
     AND p.auth_permission_code IN (SELECT codice FROM _ritiro_561);
  IF n <> n_attesi THEN
    RAISE EXCEPTION '000561: righe ritirate di TENANT_ADMIN sull''elenco % invece di %', n, n_attesi;
  END IF;

  -- (c) questo file ha ritirato solo legami di TENANT_ADMIN
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
   WHERE rp.revoked_by_migration = '000561' AND r.auth_role_code <> 'TENANT_ADMIN';
  IF n <> 0 THEN RAISE EXCEPTION '000561: % legami di altri ruoli marcati da questo file', n; END IF;

  -- (d) i permessi tecnici di TENANT_ADMIN restano tutti
  SELECT count(*) INTO n FROM _ta_restano_561 t
   WHERE NOT EXISTS (
     SELECT 1 FROM sys.sys_auth_role_permissions rp
       JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NULL
        AND p.auth_permission_code = t.permesso);
  IF n <> 0 THEN RAISE EXCEPTION '000561: TENANT_ADMIN ha perso % permessi fuori dall''elenco', n; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
     WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_at IS NULL
       AND p.auth_permission_code = 'operating_model:read') THEN
    RAISE EXCEPTION '000561: operating_model:read deve restare al TENANT_ADMIN (onboarding, 000539)';
  END IF;

  -- (e) i legami attivi degli altri ruoli sono gli stessi
  SELECT count(*) INTO n FROM (
    SELECT ruolo, permesso FROM _altri_prima_561
    EXCEPT
    SELECT r.auth_role_code, p.auth_permission_code
      FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
     WHERE rp.revoked_at IS NULL AND r.auth_role_code <> 'TENANT_ADMIN') d;
  IF n <> 0 THEN RAISE EXCEPTION '000561: % legami attivi di altri ruoli sono cambiati', n; END IF;

  -- (f) G-D2: ogni ritiro di questo file è un'eccezione dichiarata (000420, voce P1.3b)
  SELECT count(*) INTO n FROM _ritiro_561 x
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ritiri_ammessi ra
                      WHERE ra.role_code = 'TENANT_ADMIN' AND ra.permission_code = x.codice);
  IF n <> 0 THEN RAISE EXCEPTION '000561: % ritiri senza la riga di eccezione in sys_ritiri_ammessi (000420)', n; END IF;
  SELECT count(*) INTO n FROM sys.v_permessi_ritirati_a_ruoli_preesistenti;
  IF n <> 0 THEN RAISE EXCEPTION '000561: la guardia G-D2 ha % righe, attese 0', n; END IF;

  RAISE NOTICE '000561: TENANT_ADMIN senza i % permessi sui dati HR delle persone e sui cataloghi HR (ritirati con data, righe conservate); permessi tecnici e altri ruoli intatti; G-D2 a zero', n_attesi;
END $$;

COMMIT;
