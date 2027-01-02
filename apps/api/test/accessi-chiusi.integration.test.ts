/**
 * apps/api/test/accessi-chiusi.integration.test.ts — chi non deve entrare non entra, da subito.
 *
 * Due difetti dello stesso genere: le persone di un'azienda sospesa continuavano a entrare e a
 * lavorare, e chi perdeva l'utenza lavorava fino alla scadenza del gettone (15 minuti). Qui si prova:
 *   - azienda sospesa o archiviata: le sessioni aperte si fermano alla richiesta dopo, accesso,
 *     rinnovo e scelta del profilo si rifiutano; riattivata l'azienda, si rientra;
 *   - la piattaforma resta dentro e può riattivarla;
 *   - «Togli subito gli accessi»: un gesto solo, con il motivo e la traccia, e il suo ritorno.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIES } from "../src/config/constants.js";
import { closePool, pool } from "../src/db/client.js";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw, totpFor } from "./helpers/login.js";
import { passwordFor } from "./helpers/personas.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";
import { tenantAdmin } from "./helpers/actors.js";
import { unCapoConSottoposti, unSottopostoOrganizzativo } from "./helpers/org-actors.js";

senzaCacheDiSessione();

const PIATTAFORMA = "platform-test-admin@collaudo.invalid";
const PERSONA = "tommaso.fiore@rtl-bank.org";

interface Sessione { cookies: Record<string, string>; csrf: string }

let t: TestApp;
let rtl = "";
let persona = "";

async function entra(email: string): Promise<Sessione> {
  const r = await loginRaw(t.app, email);
  return {
    cookies: Object.fromEntries(r.cookies.map((c) => [c.name, c.value])),
    csrf: (r.json() as { csrfToken: string }).csrfToken,
  };
}
const chiama = (s: Sessione, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: Record<string, unknown>) =>
  t.app.inject({ method, url, cookies: s.cookies, headers: { "x-csrf-token": s.csrf }, ...(payload ? { payload } : {}) });
const accesso = (email: string) =>
  t.app.inject({ method: "POST", url: "/v1/auth/login", payload: { email, password: passwordFor(email) } });
const codice = (r: { json(): unknown }) => (r.json() as { error?: { code: string } }).error?.code;
const statoUtenza = async () =>
  (await pool.query<{ s: string }>(`SELECT user_status AS s FROM sys.sys_users WHERE user_id = $1`, [persona])).rows[0]!.s;

beforeAll(async () => {
  t = await buildTestApp();
  const r = await pool.query<{ tenant: string; persona: string }>(
    `SELECT user_tenant_id AS tenant, user_id AS persona FROM sys.sys_users WHERE user_email = $1`, [PERSONA]);
  ({ tenant: rtl, persona } = r.rows[0]!);
});
afterAll(async () => {
  await t.app.close();
  await closePool();
});
beforeEach(async () => {
  await pool.query(`UPDATE sys.sys_tenancies SET tenant_status = 'ACTIVE' WHERE tenant_id = $1`, [rtl]);
  await pool.query(`UPDATE sys.sys_users SET user_status = 'ACTIVE' WHERE user_id = $1`, [persona]);
});

describe("un'azienda sospesa non fa entrare le sue persone", () => {
  for (const stato of ["SUSPENDED", "ARCHIVED"]) {
    it(`${stato}: la sessione aperta si ferma, il rinnovo e l'accesso si rifiutano, e riattivandola si rientra`, async () => {
      const piattaforma = await entra(PIATTAFORMA);
      const s = await entra(PERSONA);
      expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode).toBe(200);

      const chiusa = await chiama(piattaforma, "PATCH", `/v1/tenants/${rtl}`, { tenantStatus: stato });
      expect(chiusa.statusCode).toBe(200);

      expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode, "la pagina aperta").toBe(401);
      expect((await chiama(s, "POST", "/v1/auth/refresh")).statusCode, "il rinnovo").toBe(401);
      const rifiuto = await accesso(PERSONA);
      expect([rifiuto.statusCode, codice(rifiuto)], "l'accesso, con il motivo").toEqual([403, "TENANT_SUSPENDED"]);
      expect(rifiuto.cookies.find((c) => c.name === COOKIES.ACCESS)?.value ?? "").toBe("");

      // con la parola d'ordine sbagliata non si viene a sapere niente dell'azienda
      const sbagliata = await t.app.inject({ method: "POST", url: "/v1/auth/login", payload: { email: PERSONA, password: "non-e-questa-1" } });
      expect([sbagliata.statusCode, codice(sbagliata)]).toEqual([401, "LOGIN_INVALID"]);

      expect((await chiama(piattaforma, "GET", "/v1/tenants")).statusCode, "la piattaforma resta dentro").toBe(200);
      expect((await chiama(piattaforma, "PATCH", `/v1/tenants/${rtl}`, { tenantStatus: "ACTIVE" })).statusCode).toBe(200);

      const dopo = await entra(PERSONA);
      expect((await chiama(dopo, "GET", "/v1/me/permissions")).statusCode, "riattivata, si rientra").toBe(200);
      expect((await chiama(s, "POST", "/v1/auth/refresh")).statusCode, "le sessioni di prima restano chiuse").toBe(401);
      expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode, "anche per il gettone non ancora scaduto").toBe(401);
    });
  }

  it("la cancellazione (archivio) chiude le sessioni come la sospensione", async () => {
    const piattaforma = await entra(PIATTAFORMA);
    await entra(PERSONA);
    expect((await chiama(piattaforma, "DELETE", `/v1/tenants/${rtl}`)).statusCode).toBe(204);
    const vive = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_auth_refresh_tokens
        WHERE auth_refresh_token_user_id = $1 AND auth_refresh_token_revoked_at IS NULL`, [persona]);
    expect(vive.rows[0]!.n).toBe(0);
  });

  it("chi è della piattaforma e ha casa nell'azienda sospesa entra lo stesso, per riattivarla", async () => {
    const casa = (await pool.query<{ id: string }>(`SELECT user_tenant_id AS id FROM sys.sys_users WHERE user_email = $1`, [PIATTAFORMA])).rows[0]!.id;
    const prima = await entra(PIATTAFORMA);
    expect((await chiama(prima, "PATCH", `/v1/tenants/${casa}`, { tenantStatus: "SUSPENDED" })).statusCode).toBe(200);
    expect((await chiama(prima, "GET", "/v1/tenants")).statusCode, "la sessione aperta").toBe(200);
    expect((await chiama(prima, "POST", "/v1/auth/refresh")).statusCode, "il rinnovo").toBe(200);
    const nuova = await entra(PIATTAFORMA);
    expect((await chiama(nuova, "PATCH", `/v1/tenants/${casa}`, { tenantStatus: "ACTIVE" })).statusCode).toBe(200);
  });

  it("chi stava scegliendo il profilo quando l'azienda è stata sospesa non entra", async () => {
    const multi = (await pool.query<{ email: string }>(
      `SELECT u.user_email AS email FROM sys.sys_users u
         JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
         JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id AND r.auth_role_code <> 'USER'
        WHERE u.user_tenant_id = $1 AND u.user_status = 'ACTIVE' AND u.user_email LIKE '%@rtl-bank.org'
        GROUP BY 1 HAVING count(DISTINCT r.auth_role_code) > 1 ORDER BY 1 LIMIT 1`, [rtl])).rows[0]!.email;
    const primo = await accesso(multi);
    const b1 = primo.json() as { status: string; challengeToken?: string };
    const scelta = b1.status !== "mfa_required" ? primo : await t.app.inject({
      method: "POST", url: "/v1/auth/login",
      payload: { email: multi, password: passwordFor(multi), challengeToken: b1.challengeToken, mfaCode: totpFor(multi) },
    });
    const b = scelta.json() as { status: string; csrfToken: string; profiles: string[] };
    expect(b.status).toBe("role_selection_required");
    await pool.query(`UPDATE sys.sys_tenancies SET tenant_status = 'SUSPENDED' WHERE tenant_id = $1`, [rtl]);
    const s = { cookies: Object.fromEntries(scelta.cookies.map((c) => [c.name, c.value])), csrf: b.csrfToken };
    expect(codice(await chiama(s, "POST", "/v1/auth/active-role", { roleCode: b.profiles[0] }))).toBe("TENANT_SUSPENDED");
  });

  it("un'azienda in attesa di attivazione non è chiusa", async () => {
    await pool.query(`UPDATE sys.sys_tenancies SET tenant_status = 'PENDING_ACTIVATION' WHERE tenant_id = $1`, [rtl]);
    const s = await entra(PERSONA);
    expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode).toBe(200);
  });
});

describe("togliere subito gli accessi a una persona", () => {
  const togli = (s: Sessione, id: string, reason = "Telefono smarrito") => chiama(s, "POST", `/v1/users/${id}/access/remove`, { reason });
  const ridai = (s: Sessione, id: string, reason = "Telefono ritrovato") => chiama(s, "POST", `/v1/users/${id}/access/restore`, { reason });

  it("un gesto solo: la pagina aperta si ferma, non si rientra, e resta scritto chi e perché", async () => {
    const admin = await entra((await tenantAdmin({ tenantId: rtl })).email);
    const s = await entra(PERSONA);
    const r = await togli(admin, persona);
    expect(r.statusCode, r.body).toBe(200);
    expect(await statoUtenza()).toBe("SUSPENDED");

    expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode, "la pagina aperta").toBe(401);
    expect((await chiama(s, "POST", "/v1/auth/refresh")).statusCode).toBe(401);
    expect((await accesso(PERSONA)).statusCode).toBe(401);

    const storia = r.json() as { status: string; items: Array<Record<string, unknown>> };
    expect(storia.status).toBe("SUSPENDED");
    expect(storia.items[0]).toMatchObject({ action: "REMOVED", reason: "Telefono smarrito" });
    expect(storia.items[0]!["byName"]).toMatch(/, /);

    const ritorno = await ridai(admin, persona);
    expect(ritorno.statusCode, ritorno.body).toBe(200);
    expect((ritorno.json() as { items: unknown[] }).items.slice(0, 2)).toMatchObject([
      { action: "RESTORED", reason: "Telefono ritrovato" }, { action: "REMOVED" }]);
    expect(await statoUtenza()).toBe("ACTIVE");
    const dopo = await entra(PERSONA);
    expect((await chiama(dopo, "GET", "/v1/me/permissions")).statusCode).toBe(200);
    expect((await chiama(s, "POST", "/v1/auth/refresh")).statusCode, "la sessione di prima resta chiusa").toBe(401);
    expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode, "anche per il gettone non ancora scaduto").toBe(401);
  });

  it("salvare l'anagrafica da un modulo aperto prima non ridà gli accessi", async () => {
    const admin = await entra((await tenantAdmin({ tenantId: rtl })).email);
    await togli(admin, persona);
    const r = await chiama(admin, "PATCH", `/v1/users/${persona}`, { lastName: "Cambiato", status: "ACTIVE" });
    expect([r.statusCode, codice(r)]).toEqual([409, "ACCESS_REMOVED"]);
    expect(await statoUtenza()).toBe("SUSPENDED");
    expect((await chiama(admin, "PATCH", `/v1/users/${persona}`, { timezone: "Europe/Rome" })).statusCode, "gli altri dati sì").toBe(200);
    expect(await statoUtenza()).toBe("SUSPENDED");
  });

  it("senza motivo non si fa", async () => {
    const admin = await entra((await tenantAdmin({ tenantId: rtl })).email);
    expect((await togli(admin, persona, "  ")).statusCode).toBe(400);
    expect(await statoUtenza()).toBe("ACTIVE");
  });

  it("non lo fa un capo senza mandato, nessuno lo fa su di sé, e non si tocca chi ha un grado pari o superiore", async () => {
    const capo = await unCapoConSottoposti(pool);
    const suoRiporto = await unSottopostoOrganizzativo(pool, capo.userId);
    expect(codice(await togli(await entra(capo.email), suoRiporto.userId))).toBe("PERMISSION_DENIED");
    const visto = (await chiama(await entra(capo.email), "GET", `/v1/users/${suoRiporto.userId}/access`)).json();
    expect(visto, "a chi non può il comando non si offre").toMatchObject({ canChange: false, items: [] });
    const chi = await tenantAdmin({ tenantId: rtl });
    const admin = await entra(chi.email);
    const suo = (await pool.query<{ id: string }>(`SELECT user_id AS id FROM sys.sys_users WHERE user_email = $1`, [chi.email])).rows[0]!.id;
    expect(codice(await togli(admin, suo))).toBe("SELF_ACCESS_CHANGE");
    const mandato = (await pool.query<{ id: string }>(
      `SELECT u.user_id AS id FROM sys.sys_users u
         JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
         JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id AND r.auth_role_code = 'HRMS_MANAGER'
        WHERE u.user_tenant_id = $1 AND u.user_status = 'ACTIVE' LIMIT 1`, [rtl])).rows[0]!.id;
    expect(codice(await togli(admin, mandato))).toBe("TARGET_RANK_FORBIDDEN");
    for (const [id, si] of [[mandato, false], [suo, false], [persona, true]] as const) {
      expect((await chiama(admin, "GET", `/v1/users/${id}/access`)).json()).toMatchObject({ canChange: si });
    }
    expect(await statoUtenza()).toBe("ACTIVE");
  });

  it("una persona di un'altra azienda non si trova", async () => {
    const admin = await entra((await tenantAdmin({ tenantId: rtl })).email);
    const altra = (await pool.query<{ id: string }>(
      `SELECT user_id AS id FROM sys.sys_users WHERE user_tenant_id <> $1 LIMIT 1`, [rtl])).rows[0]!.id;
    expect((await togli(admin, altra)).statusCode).toBe(404);
  });

  it("un'utenza disattivata non si riapre da qui, e una attiva non ha niente da riavere", async () => {
    const admin = await entra((await tenantAdmin({ tenantId: rtl })).email);
    expect(codice(await ridai(admin, persona))).toBe("ACCESS_NOT_REMOVED");
    await pool.query(`UPDATE sys.sys_users SET user_status = 'DEACTIVATED' WHERE user_id = $1`, [persona]);
    expect(codice(await ridai(admin, persona))).toBe("ACCESS_NOT_REMOVED");
    expect(codice(await togli(admin, persona))).toBe("ACCESS_NOT_ACTIVE");
    expect(await statoUtenza()).toBe("DEACTIVATED");
  });

  it("anche sospendere l'utenza dalla scheda ferma subito la pagina aperta", async () => {
    const admin = await entra((await tenantAdmin({ tenantId: rtl })).email);
    const s = await entra(PERSONA);
    expect((await chiama(admin, "PATCH", `/v1/users/${persona}`, { status: "SUSPENDED" })).statusCode).toBe(200);
    expect((await chiama(s, "GET", "/v1/me/permissions")).statusCode).toBe(401);
  });
});
