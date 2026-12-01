/**
 * ADR-0050 D9 (mig. 000553): l'interruttore del secondo fattore per tenant.
 *
 * Con `tenant_second_factor_required = false` il login del tenant entra con la sola password
 * (nemmeno l'iscrizione obbligatoria scatta) e D5 non chiede la conferma recente; con `true`
 * (il valore di tutti gli altri tenant) il cancello resta com'era. Il file gira in una
 * transazione rollbackata: il valore di RTL nel database non cambia.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { pool } from "../src/db/client.js";
import { passwordFor } from "./helpers/personas.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";
import { svuotaCacheInterruttoreTenant } from "../src/lib/secondo-fattore-tenant.js";
import { serveConferma } from "../src/lib/scope/conferma.js";

senzaCacheDiSessione();

const READONLY = "alberto.rossetti@rtl-bank.org";
const PASSWORD = passwordFor(READONLY);

describe("interruttore del secondo fattore per tenant (ADR-0050 D9)", () => {
  let app: TestApp;
  let tenantId: string;

  async function login() {
    const r = await app.app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: READONLY, password: PASSWORD },
    });
    const b = r.json() as { status?: string; csrfToken?: string };
    if (b.status !== "role_selection_required") return r;
    const cookies: Record<string, string> = {};
    for (const c of r.cookies) cookies[c.name] = c.value;
    return app.app.inject({
      method: "POST",
      url: "/v1/auth/active-role",
      payload: { roleCode: "READ_ONLY" },
      cookies,
      headers: { "x-csrf-token": b.csrfToken ?? "" },
    });
  }
  async function imposta(valore: boolean) {
    await pool.query(`UPDATE sys.sys_tenancies SET tenant_second_factor_required = $2 WHERE tenant_id = $1`, [
      tenantId,
      valore,
    ]);
    svuotaCacheInterruttoreTenant();
  }

  beforeAll(async () => {
    app = await buildTestApp({ interruttoreTenant: true });
    const u = await pool.query<{ user_id: string; user_tenant_id: string }>(
      `SELECT user_id, user_tenant_id FROM sys.sys_users WHERE lower(user_email) = lower($1)`,
      [READONLY],
    );
    const row = u.rows[0];
    if (!row) throw new Error(`persona non presente: ${READONLY}`);
    tenantId = row.user_tenant_id;
    await pool.query(`DELETE FROM sys.sys_auth_mfa_factors WHERE auth_mfa_factor_user_id = $1`, [row.user_id]);
    await pool.query(
      `INSERT INTO sys.sys_auth_mfa_policies (auth_mfa_policy_tenant_id, auth_mfa_policy_enabled, auth_mfa_policy_role_codes)
       VALUES ($1, true, ARRAY['READ_ONLY'])
       ON CONFLICT (auth_mfa_policy_tenant_id) DO UPDATE SET
         auth_mfa_policy_enabled = true, auth_mfa_policy_role_codes = ARRAY['READ_ONLY']`,
      [tenantId],
    );
  });

  afterAll(async () => {
    await app.app.close();
  });

  it("tenant che richiede il secondo fattore (predefinito): l'iscrizione obbligatoria scatta", async () => {
    await imposta(true);
    const r = await login();
    expect((r.json() as { status: string }).status).toBe("mfa_enrollment_required");
  });

  it("tenant con l'interruttore spento: entra con la sola password", async () => {
    await imposta(false);
    const r = await login();
    expect(r.statusCode).toBe(200);
    expect((r.json() as { status: string }).status).toBe("success");
  });

  it("D5 non chiede la conferma recente al tenant con l'interruttore spento", async () => {
    const attore = {
      userId: "00000000-0000-0000-0000-000000000001",
      tenantId,
      roles: ["TENANT_ADMIN"],
      daRichiesta: true,
    } as never;
    await imposta(false);
    expect(await serveConferma(pool as never, attore, "COMPENSATION", null)).toBe(false);
  });

  it("riaccendere ripristina il cancello", async () => {
    await imposta(true);
    const r = await login();
    expect((r.json() as { status: string }).status).toBe("mfa_enrollment_required");
  });
});
