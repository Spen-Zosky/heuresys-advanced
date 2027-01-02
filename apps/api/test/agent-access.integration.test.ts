/**
 * apps/api/test/agent-access.integration.test.ts — gli accessi degli agenti (voce «Accessi degli
 * agenti», piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md).
 *
 * Righe del diario del cancello scritte qui con l'ora di adesso, in una conversazione che nessun dato
 * vero usa; l'isolamento transazionale del file le annulla. Si prova: la famiglia della decisione
 * (lettura, scrittura, rifiuto) ricavata dalla ragione, la chiusura di conversazione fuori, il
 * perimetro (il Direttore HR non vede un altro tenant, la piattaforma sì), i conteggi per persona,
 * la finestra fuori elenco rifiutata.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import type { RoleCode } from "../src/config/constants.js";
import { agentAccessService as svc } from "../src/modules/agent-access/service.js";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";

const CONV = "00000000-0000-4000-8000-0000000acce5";
const ALTRO_TENANT = "TENANT_DI_PROVA_ACCESSI";
let suite: TestApp;
let piattaforma: ActorContext;
let direttore: ActorContext;
let tenantDirettore = "";

async function ruoliDi(userId: string): Promise<RoleCode[]> {
  const r = await pool.query<{ code: string }>(
    `SELECT ro.auth_role_code AS code FROM sys.sys_user_auth_roles ur
       JOIN sys.sys_auth_roles ro ON ro.auth_role_id = ur.user_auth_role_role_id
      WHERE ur.user_auth_role_user_id = $1 AND ur.user_auth_role_revoked_at IS NULL`,
    [userId],
  );
  return r.rows.map((x) => x.code) as RoleCode[];
}

async function personaCon(ruolo: string, diPiattaforma: boolean) {
  const r = await pool.query<{ user_id: string; user_tenant_id: string | null; tenant_code: string | null }>(
    `SELECT u.user_id, u.user_tenant_id, t.tenant_code
       FROM sys.sys_users u
       LEFT JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
       JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
      WHERE r.auth_role_code = $1 AND u.user_status = 'ACTIVE'
        AND ($2 OR (u.user_tenant_id IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM sys.sys_user_auth_roles ur2 JOIN sys.sys_auth_roles r2 ON r2.auth_role_id = ur2.user_auth_role_role_id
               WHERE ur2.user_auth_role_user_id = u.user_id AND ur2.user_auth_role_revoked_at IS NULL AND r2.auth_role_is_platform)))
      ORDER BY u.user_id LIMIT 1`,
    [ruolo, diPiattaforma],
  );
  return r.rows[0];
}

async function diario(tenant: string, subject: string, reason: string, decision: "allow" | "deny") {
  await pool.query(
    `INSERT INTO audit.agent_gateway_decisions
       (conversation_id, ts, principal_kind, principal_subject, tenant, tool, args_hash, concept, operation, decision, reason)
     VALUES ($1, now() - interval '1 hour', 'user', $3, $2, 'hrx_prova', 'h', 'organization-units', 'get', $5, $4)`,
    [CONV, tenant, subject, reason, decision],
  );
}

beforeAll(async () => {
  suite = await buildTestApp();
  const p = await personaCon("PLATFORM_ADMIN", true);
  if (!p) throw new Error("nessun PLATFORM_ADMIN attivo");
  piattaforma = { userId: p.user_id, tenantId: p.user_tenant_id, roles: await ruoliDi(p.user_id) };
  const d = await personaCon("HRMS_MANAGER", false);
  if (!d || !d.user_tenant_id || !d.tenant_code) throw new Error("nessun HRMS_MANAGER di tenant attivo");
  direttore = { userId: d.user_id, tenantId: d.user_tenant_id, roles: await ruoliDi(d.user_id) };
  tenantDirettore = d.tenant_code;

  await diario(tenantDirettore, d.user_id, "READ_AUTO_ALLOW", "allow");
  await diario(tenantDirettore, d.user_id, "WRITE_HUMAN_APPROVED LIBERA_SPENTA prova@1", "allow");
  await diario(tenantDirettore, d.user_id, "TOOL_NOT_ALLOWLISTED", "deny");
  await diario(tenantDirettore, d.user_id, "CONVERSAZIONE_CHIUSA", "allow");
  await diario(ALTRO_TENANT, d.user_id, "READ_AUTO_ALLOW", "allow");
});

afterAll(async () => {
  await suite?.app.close();
  await closePool();
});

describe("/v1/agent-access — gli accessi degli agenti", () => {
  it("le decisioni della conversazione hanno la loro famiglia, e la chiusura resta fuori", async () => {
    const r = await svc.list(direttore, { days: 7 });
    const mie = r.decisions.filter((x) => x.conversationId === CONV);
    expect(mie.map((x) => x.reason).sort()).toEqual(["READ_AUTO_ALLOW", "TOOL_NOT_ALLOWLISTED", "WRITE_HUMAN_APPROVED"]);
    expect(mie.find((x) => x.reason === "READ_AUTO_ALLOW")).toMatchObject({ kind: "READ", allowed: true });
    expect(mie.find((x) => x.reason === "WRITE_HUMAN_APPROVED")).toMatchObject({ kind: "WRITE", allowed: true });
    expect(mie.find((x) => x.reason === "TOOL_NOT_ALLOWLISTED")).toMatchObject({ kind: "REFUSED", allowed: false });
    expect(r.decisionsTotal).toBeGreaterThanOrEqual(3);
    expect(r.decisions.length).toBeLessThanOrEqual(500);
  });

  it("il Direttore HR non vede un altro tenant; la piattaforma sì", async () => {
    const d = await svc.list(direttore, { days: 7 });
    expect(d.decisions.some((x) => x.tenantName === ALTRO_TENANT)).toBe(false);
    const p = await svc.list(piattaforma, { days: 7 });
    expect(p.decisions.some((x) => x.tenantName === ALTRO_TENANT && x.conversationId === CONV)).toBe(true);
  });

  it("per persona: letture, scritture e rifiuti contano come le decisioni", async () => {
    const r = await svc.list(direttore, { days: 7 });
    const io = r.people.find((x) => x.userId === direttore.userId);
    expect(io).toBeDefined();
    expect(io!.reads).toBeGreaterThanOrEqual(1);
    expect(io!.writes).toBeGreaterThanOrEqual(1);
    expect(io!.refused).toBeGreaterThanOrEqual(1);
    expect(r.totals.allowed + r.totals.refused).toBe(r.totals.decisions);
  });

  it("via HTTP: senza sessione 401, una finestra fuori elenco 400, il mandato HR 200", async () => {
    expect((await suite.app.inject({ method: "GET", url: "/v1/agent-access" })).statusCode).toBe(401);
    const login = await loginRaw(suite.app, "maria.colombo@rtl-bank.org", TEST_PERSONA_PASSWORD);
    const cookie = login.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    expect((await suite.app.inject({ method: "GET", url: "/v1/agent-access?days=5", headers: { cookie } })).statusCode).toBe(400);
    const ok = await suite.app.inject({ method: "GET", url: "/v1/agent-access?days=30", headers: { cookie } });
    expect(ok.statusCode).toBe(200);
    expect((ok.json() as { days: number }).days).toBe(30);
  });
});
