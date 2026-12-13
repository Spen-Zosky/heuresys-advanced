--
-- 000420 — R-1 passo 0 (mandato K, F4): le colonne per ritirare un permesso o un ruolo.
--
-- PERCHE'. I-F ha misurato che nessuna colonna di ritiro esiste su sys_auth_role_permissions
-- ne' su sys_auth_roles: requirePermission non legge il database (carica una mappa in cache
-- all'avvio, apps/api/src/modules/auth/cache-loader.ts), quindi un ritiro senza filtro nel
-- caricatore e senza riavvio del server non avrebbe alcun effetto. Questa migrazione aggiunge
-- le due colonne, la guardia meccanica G-D2 (vista + allowlist) che difende l'unica eccezione
-- decisa da Enzo (D2=A: HRMS_MANAGER resta plenipotenziario; D3=A: tranne gdpr:erase, per R-2),
-- ed emenda 000418 (nota lasciata li' il 2026-09-15) perche' la sua vista ignori le righe ora
-- ritirabili.
--
-- Effetto per dove_siamo.py:
--   select 1 from information_schema.columns where table_schema='sys'
--     and table_name='sys_auth_role_permissions' and column_name='revoked_at'
--
BEGIN;

ALTER TABLE sys.sys_auth_role_permissions
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS revoked_by_migration text NULL;
COMMENT ON COLUMN sys.sys_auth_role_permissions.revoked_at IS
  '000420 (mandato K, R-1) — ritirare non e'' cancellare (ADR-0035): NULL = concesso, non-NULL = ritirato. Il file che ha ritirato va in revoked_by_migration. auth/cache-loader.ts filtra su questa colonna.';

ALTER TABLE sys.sys_auth_roles
  ADD COLUMN IF NOT EXISTS retired_at timestamptz NULL;
COMMENT ON COLUMN sys.sys_auth_roles.retired_at IS
  '000420 (mandato K, R-1) — un ruolo ritirato resta come riga (storia, ADR-0035); auth/cache-loader.ts lo esclude dalla cache dal momento del ritiro.';

-- G-D2: l'unica eccezione ammessa a D2 (HRMS_MANAGER resta plenipotenziario) e' quella
-- decisa da Enzo con D3 (gdpr:erase a HRMS_MANAGER, per R-2). Una sola riga oggi; ogni riga
-- in piu' sarebbe una seconda eccezione, che la CLI non decide da sola (mandato sezione 2).
CREATE TABLE IF NOT EXISTS sys.sys_ritiri_ammessi (
  role_code       varchar(60)  NOT NULL,
  permission_code varchar(120) NOT NULL,
  voce            varchar(20)  NOT NULL,
  PRIMARY KEY (role_code, permission_code)
);
COMMENT ON TABLE sys.sys_ritiri_ammessi IS
  '000420 (mandato K, R-1, guardia G-D2) — l''unica eccezione ammessa a D2 (HRMS_MANAGER resta plenipotenziario): un ritiro di permesso a uno dei 14 ruoli preesistenti al mandato K deve avere una riga qui, o la vista v_permessi_ritirati_a_ruoli_preesistenti si accende.';

INSERT INTO sys.sys_ritiri_ammessi (role_code, permission_code, voce)
VALUES ('HRMS_MANAGER', 'gdpr:erase', 'R-2'),
       -- S-18 (2026-11-04): seconda eccezione, decisa da Enzo sulla scheda «Chi puo' lanciare
       -- la pulizia dei dati scaduti?» -> «Solo la piattaforma». Il ritiro e' in 000471.
       ('HRMS_MANAGER', 'gdpr:retention', 'S-18'),
       -- P1.3 (2026-12-07): terza eccezione, decisa da Enzo con ADR-0067 (TENANT_ADMIN mandato
       -- tecnico, senza contenuti HR) e con il sì al piano di correzione del collaudo B (voce P1.3).
       -- I 41 ritiri sono in 000560; l'elenco e le righe del collaudo da cui viene sono lì.
       ('TENANT_ADMIN', 'gdpr:export', 'P1.3'),
       ('TENANT_ADMIN', 'gdpr:erase', 'P1.3'),
       ('TENANT_ADMIN', 'offer:manage', 'P1.3'),
       ('TENANT_ADMIN', 'requisition:manage', 'P1.3'),
       ('TENANT_ADMIN', 'candidate:write', 'P1.3'),
       ('TENANT_ADMIN', 'interview:feedback', 'P1.3'),
       ('TENANT_ADMIN', 'compensation_intelligence:read', 'P1.3'),
       ('TENANT_ADMIN', 'compensation_intelligence:update', 'P1.3'),
       ('TENANT_ADMIN', 'scenario:read', 'P1.3'),
       ('TENANT_ADMIN', 'scenario:create', 'P1.3'),
       ('TENANT_ADMIN', 'assessment:create', 'P1.3'),
       ('TENANT_ADMIN', 'assessment:read', 'P1.3'),
       ('TENANT_ADMIN', 'assessment:update', 'P1.3'),
       ('TENANT_ADMIN', 'career_succession:create', 'P1.3'),
       ('TENANT_ADMIN', 'career_succession:read', 'P1.3'),
       ('TENANT_ADMIN', 'career_succession:update', 'P1.3'),
       ('TENANT_ADMIN', 'career_succession:delete', 'P1.3'),
       ('TENANT_ADMIN', 'org_director:read', 'P1.3'),
       ('TENANT_ADMIN', 'goal:create', 'P1.3'),
       ('TENANT_ADMIN', 'goal:read', 'P1.3'),
       ('TENANT_ADMIN', 'goal:update', 'P1.3'),
       ('TENANT_ADMIN', 'goal:delete', 'P1.3'),
       ('TENANT_ADMIN', 'okr:create', 'P1.3'),
       ('TENANT_ADMIN', 'okr:read', 'P1.3'),
       ('TENANT_ADMIN', 'okr:update', 'P1.3'),
       ('TENANT_ADMIN', 'okr:delete', 'P1.3'),
       ('TENANT_ADMIN', 'review-cycle:manage', 'P1.3'),
       ('TENANT_ADMIN', 'mentorship:create', 'P1.3'),
       ('TENANT_ADMIN', 'mentorship:read', 'P1.3'),
       ('TENANT_ADMIN', 'mentorship:update', 'P1.3'),
       ('TENANT_ADMIN', 'mentorship:delete', 'P1.3'),
       ('TENANT_ADMIN', 'engagement_feedback:create', 'P1.3'),
       ('TENANT_ADMIN', 'engagement_feedback:read', 'P1.3'),
       ('TENANT_ADMIN', 'engagement_feedback:update', 'P1.3'),
       ('TENANT_ADMIN', 'engagement_feedback:delete', 'P1.3'),
       ('TENANT_ADMIN', 'insights:admin', 'P1.3'),
       ('TENANT_ADMIN', 'content:create', 'P1.3'),
       ('TENANT_ADMIN', 'content:update', 'P1.3'),
       ('TENANT_ADMIN', 'content:publish', 'P1.3'),
       ('TENANT_ADMIN', 'content:delete', 'P1.3'),
       ('TENANT_ADMIN', 'agent_capability:read', 'P1.3'),
       -- P1.3b (2026-12-07): quarta eccezione, decisa da Enzo sull'elenco dei permessi rimasti a
       -- TENANT_ADMIN («ritira anche quelli», gruppo A, dati HR delle persone). I 19 ritiri del gruppo A e i 32 del gruppo B sono in 000563.
       ('TENANT_ADMIN', 'performance-review:read', 'P1.3b'),
       ('TENANT_ADMIN', 'performance-review:write', 'P1.3b'),
       ('TENANT_ADMIN', 'calibration:manage', 'P1.3b'),
       ('TENANT_ADMIN', 'talent:read', 'P1.3b'),
       ('TENANT_ADMIN', 'candidate:read', 'P1.3b'),
       ('TENANT_ADMIN', 'job-requisition:manage', 'P1.3b'),
       ('TENANT_ADMIN', 'job-requisition:read', 'P1.3b'),
       ('TENANT_ADMIN', 'requisition:read', 'P1.3b'),
       ('TENANT_ADMIN', 'predictions:read', 'P1.3b'),
       ('TENANT_ADMIN', 'leave:read', 'P1.3b'),
       ('TENANT_ADMIN', 'evidence:read', 'P1.3b'),
       ('TENANT_ADMIN', 'gap_analysis:create', 'P1.3b'),
       ('TENANT_ADMIN', 'gap_analysis:read', 'P1.3b'),
       ('TENANT_ADMIN', 'gap_analysis:update', 'P1.3b'),
       ('TENANT_ADMIN', 'gap_analysis:delete', 'P1.3b'),
       ('TENANT_ADMIN', 'timeline:read', 'P1.3b'),
       ('TENANT_ADMIN', 'surveys:read', 'P1.3b'),
       ('TENANT_ADMIN', 'insights:view', 'P1.3b'),
       ('TENANT_ADMIN', 'dashboard_hr:view', 'P1.3b'),
       -- P1.3b, gruppo B (cataloghi e strumenti HR), scelta di Enzo del 2026-12-07 alle 18:18 ora di Roma.
       ('TENANT_ADMIN', 'learning:create', 'P1.3b'),
       ('TENANT_ADMIN', 'learning:read', 'P1.3b'),
       ('TENANT_ADMIN', 'learning:update', 'P1.3b'),
       ('TENANT_ADMIN', 'learning:delete', 'P1.3b'),
       ('TENANT_ADMIN', 'training_initiative:create', 'P1.3b'),
       ('TENANT_ADMIN', 'training_initiative:list', 'P1.3b'),
       ('TENANT_ADMIN', 'training_initiative:read', 'P1.3b'),
       ('TENANT_ADMIN', 'training_initiative:update', 'P1.3b'),
       ('TENANT_ADMIN', 'surveys:create', 'P1.3b'),
       ('TENANT_ADMIN', 'surveys:update', 'P1.3b'),
       ('TENANT_ADMIN', 'surveys:delete', 'P1.3b'),
       ('TENANT_ADMIN', 'kpi:create', 'P1.3b'),
       ('TENANT_ADMIN', 'kpi:read', 'P1.3b'),
       ('TENANT_ADMIN', 'kpi:update', 'P1.3b'),
       ('TENANT_ADMIN', 'kpi:delete', 'P1.3b'),
       ('TENANT_ADMIN', 'skill:create', 'P1.3b'),
       ('TENANT_ADMIN', 'skill:read', 'P1.3b'),
       ('TENANT_ADMIN', 'skill:update', 'P1.3b'),
       ('TENANT_ADMIN', 'skill:delete', 'P1.3b'),
       ('TENANT_ADMIN', 'skill_alias:manage', 'P1.3b'),
       ('TENANT_ADMIN', 'job_role:create', 'P1.3b'),
       ('TENANT_ADMIN', 'job_role:read', 'P1.3b'),
       ('TENANT_ADMIN', 'job_role:update', 'P1.3b'),
       ('TENANT_ADMIN', 'matching:admin', 'P1.3b'),
       ('TENANT_ADMIN', 'matching:read', 'P1.3b'),
       ('TENANT_ADMIN', 'analytics:view', 'P1.3b'),
       ('TENANT_ADMIN', 'approval:create', 'P1.3b'),
       ('TENANT_ADMIN', 'approval:read', 'P1.3b'),
       ('TENANT_ADMIN', 'approval:decide', 'P1.3b'),
       ('TENANT_ADMIN', 'dashboard_company:view', 'P1.3b'),
       ('TENANT_ADMIN', 'dashboard_org:view', 'P1.3b'),
       ('TENANT_ADMIN', 'dashboard_process:view', 'P1.3b')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- I 14 ruoli che esistevano ALLA CHIUSURA di F0.3 (baseline del mandato K, misurata
-- 2026-09-14): un elenco congelato, non "tutti i ruoli oggi" — i ruoli che F4 fara'
-- nascere non sono "preesistenti" e la guardia non li deve toccare.
CREATE OR REPLACE VIEW sys.v_permessi_ritirati_a_ruoli_preesistenti AS
SELECT r.auth_role_code AS role_code, p.auth_permission_code AS permission_code
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
  JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
 WHERE rp.revoked_at IS NOT NULL
   AND r.auth_role_code IN (
     'PLATFORM_ADMIN','TENANT_ADMIN','BLUEPRINT_MANAGER','HRMS_MANAGER','PROCESS_OWNER',
     'MANAGER','USER','READ_ONLY','CEO','TEAM_LEADER','TEAM_MEMBER','ORG_DIRECTOR',
     'WHISTLEBLOWING_CUSTODIAN','BRANCH_MANAGER'
   )
   AND NOT EXISTS (
     SELECT 1 FROM sys.sys_ritiri_ammessi ra
      WHERE ra.role_code = r.auth_role_code AND ra.permission_code = p.auth_permission_code
   );
COMMENT ON VIEW sys.v_permessi_ritirati_a_ruoli_preesistenti IS
  '000420 (mandato K, R-1, guardia G-D2) — ogni ritiro di permesso a un ruolo preesistente NON coperto da sys_ritiri_ammessi. Zero righe attese sempre; una riga qui e'' una seconda eccezione a D2, e la CLI si ferma invece di deciderla.';

-- Emenda 000418 (nota lasciata li' il 2026-09-15): la vista dei solo-plenipotenziari deve
-- ignorare le righe ritirate, altrimenti un permesso ritirato a HRMS_MANAGER (R-2) resterebbe
-- contato come suo per sempre.
CREATE OR REPLACE VIEW sys.v_permessi_solo_plenipotenziari AS
WITH titolari AS (
  SELECT p.auth_permission_code AS permission_code,
         array_agg(DISTINCT r.auth_role_code::text ORDER BY r.auth_role_code::text) AS ruoli
    FROM sys.sys_auth_permissions p
    JOIN sys.sys_auth_role_permissions rp ON rp.auth_permission_id = p.auth_permission_id AND rp.revoked_at IS NULL
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
   GROUP BY 1
)
SELECT t.permission_code, t.ruoli
  FROM titolari t
 WHERE t.ruoli <@ ARRAY['PLATFORM_ADMIN','HRMS_MANAGER','TENANT_ADMIN']::text[]
   AND NOT EXISTS (SELECT 1 FROM sys.sys_permessi_plenipotenziari_ammessi a
                    WHERE a.permission_code = t.permission_code AND a.data_ritiro IS NULL);
COMMENT ON VIEW sys.v_permessi_solo_plenipotenziari IS
  '000418 (mandato K, S-1), emendata da 000420 (R-1): ignora le righe ritirate (rp.revoked_at IS NULL). Nasce VERDE PER ALLOWLIST: misura il miglioramento di F4, non lo stato di oggi. Zero righe attese.';

-- Post-condizione
DO $$
DECLARE n_col int; n_ritiri int; n_guardia int;
BEGIN
  SELECT count(*) INTO n_col FROM information_schema.columns
   WHERE table_schema='sys' AND table_name='sys_auth_role_permissions' AND column_name='revoked_at';
  IF n_col <> 1 THEN RAISE EXCEPTION '000420: colonna revoked_at non trovata'; END IF;

  SELECT count(*) INTO n_ritiri FROM sys.sys_ritiri_ammessi;
  IF n_ritiri <> 94 THEN RAISE EXCEPTION '000420: sys_ritiri_ammessi ha % righe, attese 94 (R-2, S-18, 41 di P1.3, 51 di P1.3b)', n_ritiri; END IF;

  SELECT count(*) INTO n_guardia FROM sys.v_permessi_ritirati_a_ruoli_preesistenti;
  IF n_guardia <> 0 THEN RAISE EXCEPTION '000420: guardia G-D2 nasce con % righe, attese 0', n_guardia; END IF;
END $$;

COMMIT;
-- FINE 000420
