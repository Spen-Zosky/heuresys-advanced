/**
 * apps/api/test/tenants.integration.test.ts
 * Integration tests for /v1/tenants/*. Uses Fastify app.inject() against a
 * live PG. Each test that creates a tenant uses a unique tenant_code based
 * on a per-suite UUID prefix so re-runs don't collide on the unique index.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { tenantsService } from "../src/modules/tenants/service.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { anIndustryCode } from "./helpers/industry.js";
import { tenantAdmin } from "./helpers/actors.js";

const ADMIN_EMAIL = "platform-test-admin@collaudo.invalid";
const ADMIN_PASSWORD = TEST_PERSONA_PASSWORD;

// Per-suite prefix so concurrent or repeated runs produce unique codes.
const SUITE_PREFIX = `IT_${randomUUID().slice(0, 8).toUpperCase()}`;

interface LoginResult {
  cookies: Map<string, string>;
  csrfToken: string;
}

function cookieHeader(cookies: Map<string, string>): string {
  return [...cookies.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
}

const loginAdmin = (t: TestApp) => entra(t, ADMIN_EMAIL, ADMIN_PASSWORD);

async function entra(t: TestApp, email: string, password?: string): Promise<LoginResult> {
  const r = await loginRaw(t.app, email, password);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  const body = r.json() as { csrfToken: string };
  return { cookies, csrfToken: body.csrfToken };
}

let suite: TestApp;
let auth: LoginResult;
// D-83: il settore e' obbligatorio (000305). Preso dal catalogo, non inventato.
let industryCode: string;
const createdTenantIds: string[] = [];

describe("/v1/tenants/* integration", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    auth = await loginAdmin(suite);
    industryCode = await anIndustryCode();
  });

  afterAll(async () => {
    // Best-effort cleanup: hard-delete every tenant the suite created so
    // re-runs stay quick and don't leave drift. Wrapped in try so test
    // teardown never masks a test failure.
    for (const id of createdTenantIds) {
      try {
        await pool.query(`DELETE FROM sys.sys_tenancies WHERE tenant_id = $1`, [id]);
      } catch {
        /* ignore */
      }
    }
    await suite.app.close();
    await closePool();
  });

  /* -------------------------------------------------- auth gates */

  it("GET /v1/tenants without auth → 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/tenants" });
    expect(r.statusCode).toBe(401);
  });

  it("POST /v1/tenants without CSRF → 403", async () => {
    const r = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: { cookie: cookieHeader(auth.cookies), "content-type": "application/json" },
      payload: { tenantCode: `${SUITE_PREFIX}_NOOP`, tenantName: "noop", tenantIndustryCode: industryCode },
    });
    expect(r.statusCode).toBe(403);
  });

  /* -------------------------------------------------- CRUD happy path */

  it("POST /v1/tenants → 201 with defaults; GET single + GET list reflect it", async () => {
    const code = `${SUITE_PREFIX}_HAPPY`;
    const created = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: {
        tenantCode: code,
        tenantName: "Happy Path Test",
        tenantIndustryCode: industryCode,
        tenantSizeBand: "M",
        tenantCountryCode: "IT",
      },
    });
    expect(created.statusCode).toBe(201);
    const body = created.json() as {
      tenantId: string;
      tenantCode: string;
      tenantStatus: string;
      tenantMetadata: Record<string, unknown>;
    };
    expect(body.tenantCode).toBe(code);
    expect(body.tenantStatus).toBe("PENDING_ACTIVATION");
    expect(body.tenantMetadata).toEqual({});
    createdTenantIds.push(body.tenantId);

    const single = await suite.app.inject({
      method: "GET",
      url: `/v1/tenants/${body.tenantId}`,
      headers: { cookie: cookieHeader(auth.cookies) },
    });
    expect(single.statusCode).toBe(200);
    expect((single.json() as { tenantCode: string }).tenantCode).toBe(code);

    const list = await suite.app.inject({
      method: "GET",
      url: `/v1/tenants?limit=200`,
      headers: { cookie: cookieHeader(auth.cookies) },
    });
    expect(list.statusCode).toBe(200);
    const listBody = list.json() as { items: Array<{ tenantCode: string }> };
    expect(listBody.items.some((t) => t.tenantCode === code)).toBe(true);
  });

  it("POST /v1/tenants with duplicate code → 409 TENANT_CODE_CONFLICT", async () => {
    const code = `${SUITE_PREFIX}_DUP`;
    const first = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: { tenantCode: code, tenantName: "Dup Original", tenantIndustryCode: industryCode },
    });
    expect(first.statusCode).toBe(201);
    createdTenantIds.push((first.json() as { tenantId: string }).tenantId);

    const second = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: { tenantCode: code, tenantName: "Dup Attempt", tenantIndustryCode: industryCode },
    });
    expect(second.statusCode).toBe(409);
    const errBody = second.json() as { error: { code: string } };
    expect(errBody.error.code).toBe("TENANT_CODE_CONFLICT");
  });

  it("PATCH /v1/tenants/:id → 200 with merged fields; non-supplied stay intact", async () => {
    const code = `${SUITE_PREFIX}_PATCH`;
    const created = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: { tenantCode: code, tenantName: "PatchTarget", tenantIndustryCode: industryCode },
    });
    const { tenantId } = created.json() as { tenantId: string };
    createdTenantIds.push(tenantId);

    const patched = await suite.app.inject({
      method: "PATCH",
      url: `/v1/tenants/${tenantId}`,
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: {
        tenantStatus: "ACTIVE",
        tenantLegalName: "PatchTarget SpA",
        tenantMetadata: { migrated: true, batch: 1 },
      },
    });
    expect(patched.statusCode).toBe(200);
    const body = patched.json() as {
      tenantStatus: string;
      tenantLegalName: string;
      tenantName: string;
      tenantMetadata: Record<string, unknown>;
    };
    expect(body.tenantStatus).toBe("ACTIVE");
    expect(body.tenantLegalName).toBe("PatchTarget SpA");
    expect(body.tenantName).toBe("PatchTarget"); // unchanged
    expect(body.tenantMetadata).toEqual({ migrated: true, batch: 1 });
  });

  it("DELETE /v1/tenants/:id → 204 + archived; second DELETE → 409 already archived", async () => {
    const code = `${SUITE_PREFIX}_ARCH`;
    const created = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: { tenantCode: code, tenantName: "Archive Me", tenantIndustryCode: industryCode },
    });
    const { tenantId } = created.json() as { tenantId: string };
    createdTenantIds.push(tenantId);

    const firstDel = await suite.app.inject({
      method: "DELETE",
      url: `/v1/tenants/${tenantId}`,
      headers: { cookie: cookieHeader(auth.cookies), "x-csrf-token": auth.csrfToken },
    });
    expect(firstDel.statusCode).toBe(204);

    const after = await suite.app.inject({
      method: "GET",
      url: `/v1/tenants/${tenantId}`,
      headers: { cookie: cookieHeader(auth.cookies) },
    });
    expect((after.json() as { tenantStatus: string }).tenantStatus).toBe("ARCHIVED");

    const secondDel = await suite.app.inject({
      method: "DELETE",
      url: `/v1/tenants/${tenantId}`,
      headers: { cookie: cookieHeader(auth.cookies), "x-csrf-token": auth.csrfToken },
    });
    expect(secondDel.statusCode).toBe(409);
    expect((secondDel.json() as { error: { code: string } }).error.code).toBe(
      "TENANT_ALREADY_ARCHIVED",
    );
  });

  /* -------------------------------------------------- validation */

  it("POST /v1/tenants with invalid body → 400 VALIDATION_ERROR", async () => {
    const r = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: { tenantCode: "", tenantName: "missing code", tenantCountryCode: "ITA" },
    });
    expect(r.statusCode).toBe(400);
    expect((r.json() as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
  });

  /* -------------------------------------------------- D-83: il settore */

  it("GET /v1/tenants/industry-codes → il catalogo vivo, non una lista scritta a mano", async () => {
    const r = await suite.app.inject({
      method: "GET",
      url: "/v1/tenants/industry-codes",
      headers: { cookie: cookieHeader(auth.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: Array<{ industryCode: string; industryAtecoCode: string }> };

    // L'atteso si deriva dalla fonte, non si scrive: se il catalogo cambia, cambia il test.
    const live = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_industry_codes WHERE industry_is_active = true`,
    );
    expect(body.items.length).toBe(Number(live.rows[0]!.n));
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.items.every((i) => i.industryCode.length > 0 && i.industryAtecoCode.length > 0)).toBe(true);
  });

  it("POST /v1/tenants senza settore → 400 di validazione, non 500 dal database", async () => {
    const r = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: { tenantCode: `${SUITE_PREFIX}_NOIND`, tenantName: "Senza settore" },
    });
    // È il caso che ha tenuto la CI rossa dal 13 agosto: passava la validazione e
    // schiantava sul vincolo NOT NULL della 000305.
    expect(r.statusCode).toBe(400);
    expect((r.json() as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
  });

  it("POST /v1/tenants con un settore fuori catalogo → 400, non una violazione di FK", async () => {
    const r = await suite.app.inject({
      method: "POST",
      url: "/v1/tenants",
      headers: {
        cookie: cookieHeader(auth.cookies),
        "x-csrf-token": auth.csrfToken,
        "content-type": "application/json",
      },
      payload: {
        tenantCode: `${SUITE_PREFIX}_BADIND`,
        tenantName: "Settore inventato",
        tenantIndustryCode: "NON_ESISTE_QUESTO",
      },
    });
    expect(r.statusCode).toBe(400);
    expect((r.json() as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
  });

  /* -------------------------------------------------- lo stato dell'azienda */

  /**
   * Lo stato lo decide la piattaforma, come gia' la nascita, l'attivazione e l'archiviazione. Chi
   * amministra l'azienda ne corregge i dati (`tenant:update`), ma non si riattiva da solo.
   */
  describe("lo stato dell'azienda lo cambia solo la piattaforma", () => {
    let cliente: LoginResult;
    let tenantId: string;
    const stato = async (s?: string) => {
      if (s) await pool.query(`UPDATE sys.sys_tenancies SET tenant_status = $2 WHERE tenant_id = $1`, [tenantId, s]);
      const r = await pool.query<{ s: string; n: string }>(
        `SELECT tenant_status AS s, tenant_legal_name AS n FROM sys.sys_tenancies WHERE tenant_id = $1`, [tenantId]);
      return r.rows[0]!;
    };
    const correggi = (chi: LoginResult, payload: Record<string, unknown>) =>
      suite.app.inject({
        method: "PATCH", url: `/v1/tenants/${tenantId}`, payload,
        headers: { cookie: cookieHeader(chi.cookies), "x-csrf-token": chi.csrfToken },
      });

    beforeAll(async () => {
      const rtl = await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK'`);
      tenantId = rtl.rows[0]!.id;
      cliente = await entra(suite, (await tenantAdmin({ tenantId })).email);
    });

    it("l'amministratore di un'azienda sospesa non la riattiva", async () => {
      await stato("SUSPENDED");
      const r = await correggi(cliente, { tenantStatus: "ACTIVE", tenantLegalName: "Non deve cambiare" });
      expect(r.statusCode).toBe(403);
      expect((r.json() as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
      const dopo = await stato();
      expect(dopo.s).toBe("SUSPENDED");
      expect(dopo.n).not.toBe("Non deve cambiare"); // il rifiuto vale per tutta la richiesta
    });

    it("nemmeno la archivia, la sospende o la riporta in attesa", async () => {
      await stato("ACTIVE");
      for (const s of ["ARCHIVED", "SUSPENDED", "PENDING_ACTIVATION"]) {
        expect(`${s} ${(await correggi(cliente, { tenantStatus: s })).statusCode}`).toBe(`${s} 403`);
      }
      expect((await stato()).s).toBe("ACTIVE");
    });

    it("corregge gli altri dati, anche se il modulo rimanda lo stato com'e'", async () => {
      await stato("ACTIVE");
      const r = await correggi(cliente, { tenantStatus: "ACTIVE", tenantLegalName: "Ragione corretta" });
      expect(r.statusCode).toBe(200);
      expect(await stato()).toEqual({ s: "ACTIVE", n: "Ragione corretta" });
    });

    it("la piattaforma la sospende e la riattiva", async () => {
      await stato("ACTIVE");
      expect((await correggi(auth, { tenantStatus: "SUSPENDED" })).statusCode).toBe(200);
      expect((await stato()).s).toBe("SUSPENDED");
      expect((await correggi(auth, { tenantStatus: "ACTIVE" })).statusCode).toBe(200);
      expect((await stato()).s).toBe("ACTIVE");
    });
  });

  /* -------------------------------------------------- scope filter (unit) */

  it("tenantsService unit: non-platform actor cannot read cross-tenant target", async () => {
    // Use any existing tenant as the target; actor is in a different tenant.
    const someTenant = await pool.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM sys.sys_tenancies WHERE tenant_status <> 'ARCHIVED' LIMIT 1`,
    );
    expect(someTenant.rows.length).toBe(1);
    const targetId = someTenant.rows[0]!.tenant_id;

    const otherTenantId = "00000000-0000-0000-0000-000000000001";
    expect(targetId).not.toBe(otherTenantId);

    await expect(
      tenantsService.getById(
        {
          userId: "00000000-0000-0000-0000-000000000099",
          tenantId: otherTenantId,
          roles: ["TENANT_ADMIN"],
        },
        targetId,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
