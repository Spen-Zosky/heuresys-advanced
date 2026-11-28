-- ============================================================================================
-- 000531 — Il ruolo HRMS_MANAGER ha i permessi pieni su organizzazione e persone del tenant.
--
-- LA REGOLA (Enzo, 2026-11-28). Il Direttore Risorse Umane (ruolo HRMS_MANAGER) ha i permessi pieni
-- su tutto ciò che fa funzionare organizzazione e risorse umane del tenant: struttura, posizioni,
-- processi, progetti, persone e così via. Può delegare ad altri alcune attività, ma la responsabilità
-- resta sua. I permessi stanno nel RUOLO, mai nella persona che lo occupa (Enzo, stesso giorno).
--
-- LA MISURA (produzione, 2026-11-28 17:54 UTC, sola lettura). HRMS_MANAGER ha 176 permessi su 256.
-- Degli 80 mancanti, tre servono al governo di organizzazione e persone del tenant e li hanno già
-- TENANT_ADMIN e PLATFORM_ADMIN; gli altri sono di piattaforma (cataloghi comuni senza tenant,
-- avviamento, osservabilità), di sicurezza (MFA, sessioni, revoca delle utenze), le eccezioni di
-- ADR-0036 §5 (segnalazioni) o ritiri già decisi (gdpr:erase 000423, gdpr:retention 000471), e
-- restano fuori di proposito.
--   · `process_owner:read`    la console del responsabile di processo (/process-owner);
--   · `dashboard_branch:view` il cruscotto delle filiali (/dashboard/branch);
--   · `role:assign`           concedere e revocare i ruoli alle persone del proprio tenant (Enzo,
--                             2026-11-28, «sì e confermo» sulla scheda del thread). Il codice lo
--                             accompagna: HRMS_MANAGER entra in CAN_GRANT_ROLES (lib/scope/mandati.ts),
--                             nel ramo tenant-scoped di TENANT_ADMIN; un mandato forte resta un atto
--                             deciso da un secondo titolare (ADR-0050 D4) e le incompatibilità D7
--                             (DPO, custode delle segnalazioni) restano.
-- I primi due sono senza rotta API (permessi-senza-rotta.allowlist.json): aprono la voce di menu, e i
-- dati della pagina passano dalle rotte che HRMS_MANAGER legge già con il mandato HR.
-- La parte di codice dello stesso lavoro: `haMandatoUtenze` (lib/scope/mandati.ts) porta a
-- HRMS_MANAGER la disattivazione delle utenze e i campi riservati, prima legati al nome TENANT_ADMIN.
--
-- GUARDIE CHE QUESTA MIGRAZIONE RISPETTA, lette prima di scrivere:
--   · 000316 vuole i cruscotti solo sui ruoli previsti, e HRMS_MANAGER lo è; il suo conteggio esatto
--     guarda solo le 16 coppie dichiarate lì, che non cambiano;
--   · 000418 (solo-plenipotenziari): process_owner:read lo ha anche PROCESS_OWNER, dashboard_branch:view
--     anche BRANCH_MANAGER e MANAGER, role:assign anche SECURITY_ADMIN: nessuno dei tre diventa
--     solo-plenipotenziario;
--   · 000425 conta i permessi di SECURITY_ADMIN, PLATFORM_ADMIN e TENANT_ADMIN, che non cambiano;
--   · 000210 riguarda il solo TENANT_ADMIN, che non cambia.
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Ritorno: si toglie la coppia dalla VALUES qui sotto e si
-- revoca l'esemplare (ADR-0035).
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

INSERT INTO sys.sys_auth_role_permissions (auth_role_id, auth_permission_id)
SELECT r.auth_role_id, p.auth_permission_id
  FROM (VALUES
    ('HRMS_MANAGER', 'process_owner:read'),
    ('HRMS_MANAGER', 'dashboard_branch:view'),
    ('HRMS_MANAGER', 'role:assign')
  ) AS g(ruolo, codice)
  JOIN sys.sys_auth_roles r ON r.auth_role_code = g.ruolo
  JOIN sys.sys_auth_permissions p ON p.auth_permission_code = g.codice
ON CONFLICT (auth_role_id, auth_permission_id) DO NOTHING;

COMMIT;

-- ============================================================================================
-- POST-CONDIZIONI
-- ============================================================================================
DO $$
DECLARE n_grant int;
BEGIN
  SELECT count(*) INTO n_grant
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
   WHERE r.auth_role_code = 'HRMS_MANAGER' AND rp.revoked_at IS NULL
     AND p.auth_permission_code IN ('process_owner:read', 'dashboard_branch:view', 'role:assign');
  IF n_grant <> 3 THEN RAISE EXCEPTION '000531: le concessioni a HRMS_MANAGER sono % invece di 3', n_grant; END IF;

  -- CIÒ CHE NON DOVEVA CAMBIARE: le eccezioni e i ritiri restano fuori dal ruolo.
  IF EXISTS (
    SELECT 1 FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
     WHERE r.auth_role_code = 'HRMS_MANAGER' AND rp.revoked_at IS NULL  -- un ritiro marca la riga (000420)
       AND p.auth_permission_code IN ('whistleblowing:read', 'whistleblowing:manage',
                                      'gdpr:erase', 'gdpr:retention')) THEN
    RAISE EXCEPTION '000531: HRMS_MANAGER porta un permesso che ADR-0036 §5 o un ritiro tengono fuori';
  END IF;

  RAISE NOTICE '000531 ok: 3 concessioni a HRMS_MANAGER';
END $$;
