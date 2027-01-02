-- ============================================================================================
-- 000567 — I capi di ufficio e di filiale leggono obiettivi e valutazioni delle proprie persone.
--
-- DECISIONE DI ENZO, 2027-01-02 12:53 ora di Roma («sì» alla proposta sulla PR 838, ADR-0069 D3):
-- «I capi di ufficio e di filiale vedrebbero obiettivi e valutazioni delle proprie persone».
-- La regola c'è da ADR-0036 (matrice M1: `line_management` su EVALUATION); mancava il permesso ai
-- ruoli TEAM_LEADER (responsabile di un'unità senza unità sotto) e BRANCH_MANAGER (filiale).
--
-- CHE COSA FA: concede `goal:read` e `performance-review:read` ai due ruoli. Nient'altro: le altre
-- famiglie elencate in ADR-0069 §1 (lacune, prove, nove caselle, carriera e successione, storia) NON
-- sono nella frase approvata e restano chiuse; i nomi dei successori restano come prima.
-- SU CHI: lo decide l'API, non il permesso. `resolveOrgReadScope` dà a chi guida un'unità le persone
-- del suo sotto-albero (I18, I19), e a chi ha il ruolo senza guidare un'unità solo se stesso.
--
-- IDEMPOTENTE: ON CONFLICT DO NOTHING; un legame ritirato in futuro resta ritirato. La 000495
-- (BRANCH_MANAGER e CEO contengono TEAM_LEADER) alla riapplicazione non trova niente da aggiungere.
-- ROLLBACK (poi riavvio dell'API, che carica i permessi all'avvio):
--   UPDATE sys.sys_auth_role_permissions rp SET revoked_at = now(), revoked_by_migration = '000567-rollback'
--     FROM sys.sys_auth_roles r, sys.sys_auth_permissions p
--    WHERE r.auth_role_id = rp.auth_role_id AND p.auth_permission_id = rp.auth_permission_id
--      AND r.auth_role_code IN ('TEAM_LEADER', 'BRANCH_MANAGER')
--      AND p.auth_permission_code IN ('goal:read', 'performance-review:read') AND rp.revoked_at IS NULL;
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE _prima_567 ON COMMIT DROP AS
SELECT rp.auth_role_id, rp.auth_permission_id, rp.revoked_at
  FROM sys.sys_auth_role_permissions rp;

INSERT INTO sys.sys_auth_role_permissions (auth_role_id, auth_permission_id)
SELECT r.auth_role_id, p.auth_permission_id
  FROM sys.sys_auth_roles r
  JOIN sys.sys_auth_permissions p ON p.auth_permission_code IN ('goal:read', 'performance-review:read')
 WHERE r.auth_role_code IN ('TEAM_LEADER', 'BRANCH_MANAGER')
ON CONFLICT (auth_role_id, auth_permission_id) DO NOTHING;

DO $$
DECLARE v_legami int; v_estranei int; v_persi int;
BEGIN
  -- doveva cambiare: i quattro legami esistono (attivi, o ritirati dopo con una decisione)
  SELECT count(*) INTO v_legami
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code IN ('TEAM_LEADER', 'BRANCH_MANAGER')
     AND p.auth_permission_code IN ('goal:read', 'performance-review:read');
  IF v_legami <> 4 THEN
    RAISE EXCEPTION '000567: attesi 4 legami (2 ruoli x 2 permessi), trovati %', v_legami;
  END IF;

  -- NON doveva cambiare: nessun altro legame nuovo, nessuno tolto
  SELECT count(*) INTO v_estranei
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE NOT EXISTS (SELECT 1 FROM _prima_567 x
                      WHERE x.auth_role_id = rp.auth_role_id AND x.auth_permission_id = rp.auth_permission_id)
     AND NOT (r.auth_role_code IN ('TEAM_LEADER', 'BRANCH_MANAGER')
              AND p.auth_permission_code IN ('goal:read', 'performance-review:read'));
  SELECT count(*) INTO v_persi
    FROM _prima_567 x
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_auth_role_permissions rp
                      WHERE rp.auth_role_id = x.auth_role_id AND rp.auth_permission_id = x.auth_permission_id
                        AND rp.revoked_at IS NOT DISTINCT FROM x.revoked_at);
  IF v_estranei > 0 OR v_persi > 0 THEN
    RAISE EXCEPTION '000567: % legami estranei e % legami cambiati: la concessione ha sconfinato', v_estranei, v_persi;
  END IF;

  RAISE NOTICE '000567: capi di ufficio e di filiale leggono obiettivi e valutazioni della propria catena';
END $$;

COMMIT;
