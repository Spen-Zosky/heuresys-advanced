/**
 * apps/api/test/tenant-admin-contenuti-hr.integration.test.ts — collaudo B, onda 1, voci P1.3 e P1.4.
 *
 * ADR-0067 (Enzo, 2026-12-01): l'amministratore del tenant è il mandato tecnico della Divisione IT e
 * non ha un ruolo sui contenuti HR. Il collaudo del 2026-12-07 ha trovato che il ruolo portava
 * ancora 41 permessi su quei contenuti (esportazione e cancellazione dei dati di una persona,
 * selezione, retribuzioni, scenari, valutazioni, successioni, obiettivi, clima, documenti HR, voci
 * degli agenti). La migrazione 000560 li ritira con data (ADR-0035), senza cancellare le righe.
 * Dopo aver visto l'elenco dei permessi rimasti, Enzo ha chiesto di ritirare anche i 19 sui dati HR
 * delle persone (valutazioni, talento, candidati, previsioni, assenze, divari, cronologia, risultati
 * dei sondaggi, punteggi, cruscotto HR) e poi anche i 32 sui cataloghi e gli strumenti HR (formazione,
 * sondaggi, indicatori, competenze, ruoli professionali, ricerca semantica, analisi, approvazioni,
 * cruscotti aziendale, organizzativo e dei processi): li ritira la 000561, nello stesso modo.
 *
 * E la matrice dei ruoli (/admin/roles) mostrava come concessi anche i permessi ritirati: la lettura
 * non guardava `revoked_at`. Qui si prova che la matrice coincide con le concessioni ATTIVE.
 *
 * Ogni atteso si legge dal database, non si scrive qui.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { loadRolePermissionCache } from "../src/modules/auth/cache-loader.js";
import { userHasPermission } from "../src/middleware/rbac.js";
import type { RoleCode } from "../src/config/constants.js";

const TA = "governo@collaudo.invalid"; // TENANT_ADMIN di RTL (collaudo-access.mjs)

/** I permessi che 000560 e 000561 ritirano: letti dalla migrazione applicata, non ricopiati. */
let ritirati: string[] = [];
let ritirati561: string[] = [];

let suite: TestApp;
let cookieTa = "";

beforeAll(async () => {
  await loadRolePermissionCache();
  const r = await pool.query<{ code: string }>(
    `SELECT p.auth_permission_code AS code
       FROM sys.sys_auth_role_permissions rp
       JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_by_migration = '000560'
      ORDER BY 1`,
  );
  ritirati = r.rows.map((x) => x.code);
  const r2 = await pool.query<{ code: string }>(
    `SELECT p.auth_permission_code AS code
       FROM sys.sys_auth_role_permissions rp
       JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_by_migration = '000561'
      ORDER BY 1`,
  );
  ritirati561 = r2.rows.map((x) => x.code);
  suite = await buildTestApp();
  const l = await loginRaw(suite.app, TA);
  cookieTa = l.cookies.map((c: { name: string; value: string }) => `${c.name}=${c.value}`).join("; ");
}, 60_000);

afterAll(async () => {
  await suite.app.close();
  await closePool();
});

describe("000560 — l'amministratore del tenant non ha i contenuti HR", () => {
  it("la migrazione ha ritirato con data i 41 permessi, e le righe restano", async () => {
    expect(ritirati).toHaveLength(41);
    expect(ritirati).toEqual(expect.arrayContaining(["gdpr:export", "gdpr:erase", "compensation_intelligence:read", "agent_capability:read"]));
    const vive = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_auth_role_permissions rp
         JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
        WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_by_migration = '000560' AND rp.revoked_at IS NULL`,
    );
    expect(Number(vive.rows[0]!.n)).toBe(0);
  });

  it("la cache dei permessi non li concede più, e il mandato tecnico resta", () => {
    const ta = { roles: ["TENANT_ADMIN"] as RoleCode[] };
    for (const code of ritirati) expect(userHasPermission(ta, code), code).toBe(false);
    for (const code of ["operating_model:read", "role:assign", "user:create", "gdpr:read", "role_matrix:read"]) {
      expect(userHasPermission(ta, code), code).toBe(true);
    }
  });

  it("dal servizio: l'amministratore del tenant riceve 403 sulle superfici HR", async () => {
    const rotte = [
      "/v1/goals?limit=1", "/v1/okrs?limit=1", "/v1/org-health", "/v1/engagement-feedback?limit=1",
      "/v1/succession-pools?limit=1", "/v1/assessments?limit=1", "/v1/agent-capabilities",
    ];
    for (const url of rotte) {
      const r = await suite.app.inject({ method: "GET", url, headers: { cookie: cookieTa } });
      expect(r.statusCode, `${url}: ${r.body.slice(0, 160)}`).toBe(403);
    }
  });
});

describe("000561 — l'amministratore del tenant non ha i dati HR delle persone né i cataloghi HR", () => {
  it("la migrazione ha ritirato con data i 51 permessi, e le righe restano", async () => {
    expect(ritirati561).toHaveLength(51);
    expect(ritirati561).toEqual(expect.arrayContaining([
      "performance-review:read", "talent:read", "leave:read", "timeline:read",
      "learning:read", "skill:create", "kpi:read", "approval:decide", "analytics:view",
    ]));
    const vive = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_auth_role_permissions rp
         JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
        WHERE r.auth_role_code = 'TENANT_ADMIN' AND rp.revoked_by_migration = '000561' AND rp.revoked_at IS NULL`,
    );
    expect(Number(vive.rows[0]!.n)).toBe(0);
  });

  it("la cache non li concede più all'amministratore, e restano le tre voci del suo lavoro tecnico", () => {
    const ta = { roles: ["TENANT_ADMIN"] as RoleCode[] };
    for (const code of ritirati561) expect(userHasPermission(ta, code), code).toBe(false);
    for (const code of ["user:read", "dashboard:view", "dashboard_tenant:view", "user:list", "role:assign"]) {
      expect(userHasPermission(ta, code), code).toBe(true);
    }
  });

  it("ogni permesso ritirato resta ad almeno un altro ruolo attivo: nessun permesso orfano", async () => {
    const orfani = await pool.query<{ code: string }>(
      `SELECT p.auth_permission_code AS code
         FROM sys.sys_auth_permissions p
        WHERE p.auth_permission_code = ANY($1::text[])
          AND NOT EXISTS (SELECT 1 FROM sys.sys_auth_role_permissions rp
                            JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
                           WHERE rp.auth_permission_id = p.auth_permission_id
                             AND rp.revoked_at IS NULL AND r.retired_at IS NULL
                             AND r.auth_role_code <> 'TENANT_ADMIN')`,
      [ritirati561],
    );
    expect(orfani.rows.map((r) => r.code)).toEqual([]);
  });

  it("dal servizio: l'amministratore del tenant riceve 403 sui dati HR delle persone e sui cataloghi HR", async () => {
    const rotte = [
      "/v1/performance-reviews?limit=1", "/v1/talent-review/nine-box?limit=1", "/v1/predictions/models?limit=1",
      "/v1/time-off/requests?limit=1", "/v1/learning-gaps?limit=1", "/v1/user-timeline?limit=1",
      "/v1/engagement/surveys", "/v1/skills?limit=1", "/v1/kpi-definitions?limit=1",
      "/v1/learning-modules?limit=1", "/v1/training-initiatives?limit=1",
    ];
    for (const url of rotte) {
      const r = await suite.app.inject({ method: "GET", url, headers: { cookie: cookieTa } });
      expect(r.statusCode, `${url}: ${r.body.slice(0, 160)}`).toBe(403);
    }
  });
});

describe("P1.4 — la matrice dei ruoli mostra solo le concessioni attive", () => {
  it("coincide con le concessioni non revocate di ruoli non ritirati, coppia per coppia", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/auth/role-permissions", headers: { cookie: cookieTa } });
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    const body = r.json() as { items: Array<{ roleCode: string; permissionCode: string }>; total: number };
    const atteso = await pool.query<{ k: string }>(
      `SELECT r.auth_role_code || '|' || p.auth_permission_code AS k
         FROM sys.sys_auth_role_permissions rp
         JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
         JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
        WHERE rp.revoked_at IS NULL AND r.retired_at IS NULL
        ORDER BY 1`,
    );
    const viste = body.items.map((i) => `${i.roleCode}|${i.permissionCode}`).sort();
    expect(viste).toEqual(atteso.rows.map((x) => x.k));
    // I due casi che il collaudo ha visto: un permesso ritirato da 000423 e uno da 000560.
    expect(viste).not.toContain("HRMS_MANAGER|gdpr:erase");
    expect(viste).not.toContain("TENANT_ADMIN|gdpr:export");
  });
});
