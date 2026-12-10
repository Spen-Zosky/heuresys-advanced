/**
 * apps/api/test/auth-profilo.integration.test.ts — ADR-0066, un profilo alla volta.
 *
 * Chi ha più ruoli, dopo password e secondo fattore, riceve una sessione di sola scelta e lavora
 * solo con il profilo che sceglie (più USER). Qui si prova sul database vero:
 *   - la persona con più profili non entra con l'unione dei ruoli, entra nella scelta;
 *   - la sessione di sola scelta non raggiunge niente fuori dalla scelta;
 *   - un profilo che la persona non ha si rifiuta;
 *   - scelto un profilo, /me e i permessi sono quelli del solo profilo;
 *   - il rinnovo porta avanti il profilo;
 *   - il cambio di profilo chiude la sessione di prima e scrive il registro;
 *   - la sessione di scelta si usa una volta, e da una sessione chiusa non si cambia profilo;
 *   - chi ha un solo profilo entra come prima.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { totpFor } from "./helpers/login.js";
import { passwordFor } from "./helpers/personas.js";
import { FIXTURE_TOTP_SECRETS } from "./helpers/mfa-fixture-secrets.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";
import { COOKIES } from "../src/config/constants.js";
import { closePool, pool } from "../src/db/client.js";
import { userHasPermission } from "../src/middleware/rbac.js";

// Questo file esercita il flusso di autenticazione: i login sono veri, sempre.
senzaCacheDiSessione();

interface Risposta {
  statusCode: number;
  body: string;
  cookies: Array<{ name: string; value: string }>;
  json(): unknown;
}

let t: TestApp;
let multi: { email: string; profili: string[] };
let singolo: string;

function biscotti(r: Risposta, base: Record<string, string> = {}): Record<string, string> {
  const out = { ...base };
  for (const c of r.cookies) out[c.name] = c.value;
  return out;
}

/** Password e, se serve, secondo fattore: la risposta che viene DOPO. */
async function entra(email: string): Promise<Risposta> {
  const r1 = (await t.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    payload: { email, password: passwordFor(email) },
  })) as unknown as Risposta;
  expect(r1.statusCode).toBe(200);
  const b1 = r1.json() as { status: string; challengeToken?: string };
  if (b1.status !== "mfa_required") return r1;
  return (await t.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    payload: { email, password: passwordFor(email), challengeToken: b1.challengeToken, mfaCode: totpFor(email) },
  })) as unknown as Risposta;
}

async function scegli(r: Risposta, ruolo: string, base: Record<string, string> = {}): Promise<Risposta> {
  const jar = biscotti(r, base);
  return (await t.app.inject({
    method: "POST",
    url: "/v1/auth/active-role",
    payload: { roleCode: ruolo },
    cookies: jar,
    headers: { "x-csrf-token": jar[COOKIES.CSRF] ?? "" },
  })) as unknown as Risposta;
}

describe("ADR-0066 — un profilo alla volta", () => {
  beforeAll(async () => {
    t = await buildTestApp();
    // Le persone si misurano, non si scrivono: chi ha più ruoli oltre USER, con un secondo
    // fattore di prova (o senza bisogno di uno), e chi ne ha uno solo.
    const { rows } = await pool.query<{ email: string; profili: string[] }>(
      `SELECT u.user_email AS email,
              array_agg(DISTINCT r.auth_role_code ORDER BY r.auth_role_code) AS profili
         FROM sys.sys_user_auth_roles uar
         JOIN sys.sys_auth_roles r ON r.auth_role_id = uar.user_auth_role_role_id
         JOIN sys.sys_users u ON u.user_id = uar.user_auth_role_user_id
        WHERE uar.user_auth_role_revoked_at IS NULL AND r.auth_role_code <> 'USER'
          AND u.user_status = 'ACTIVE'
        GROUP BY u.user_email
        ORDER BY u.user_email`,
    );
    // Il fattore si misura davvero: il Proxy di FIXTURE_TOTP_SECRETS risponde «sì» a ogni
    // indirizzo, e così la scelta cadeva su chi non ha un fattore (alberto.rossetti, che
    // ruoli-dei-test lascia senza secondo fattore per la spec E2E della prima attivazione).
    const conFattore = (e: string) => {
      try {
        return FIXTURE_TOTP_SECRETS[e] !== undefined;
      } catch {
        return false;
      }
    };
    const m = rows.find((r) => r.profili.length > 1 && conFattore(r.email));
    const s = rows.find((r) => r.profili.length === 1 && conFattore(r.email));
    if (!m || !s) throw new Error("servono una persona con più profili e una con un solo profilo, entrambe con il fattore di prova");
    multi = m;
    singolo = s.email;
  });

  afterAll(async () => {
    await t.app.close();
    await closePool();
  });

  it("chi ha più profili entra nella scelta, non con l'unione dei ruoli", async () => {
    const r = await entra(multi.email);
    expect(r.statusCode).toBe(200);
    const b = r.json() as { status: string; profiles: string[] };
    expect(b.status).toBe("role_selection_required");
    expect([...b.profiles].sort()).toEqual([...multi.profili].sort());
    expect(r.cookies.some((c) => c.name === COOKIES.REFRESH && c.value)).toBe(false);
  });

  it("la sessione di sola scelta non raggiunge niente fuori dalla scelta", async () => {
    const r = await entra(multi.email);
    const fuori = await t.app.inject({ method: "GET", url: "/v1/me/permissions", cookies: biscotti(r) });
    expect(fuori.statusCode).toBe(401);
    expect((fuori.json() as { error: { code: string } }).error.code).toBe("ROLE_SELECTION_REQUIRED");
    const me = await t.app.inject({ method: "GET", url: "/v1/auth/me", cookies: biscotti(r) });
    expect(me.statusCode).toBe(200);
    const mb = me.json() as { roles: string[]; roleSelectionPending: boolean; activeRole: string | null };
    expect(mb.roles).toEqual([]);
    expect(mb.roleSelectionPending).toBe(true);
    expect(mb.activeRole).toBeNull();
  });

  it("un profilo che la persona non ha si rifiuta", async () => {
    const r = await entra(multi.email);
    const estraneo = multi.profili.includes("PLATFORM_ADMIN") ? "DPO" : "PLATFORM_ADMIN";
    const s = await scegli(r, estraneo);
    expect(s.statusCode).toBe(403);
    expect((s.json() as { error: { code: string } }).error.code).toBe("ROLE_NOT_GRANTED");
  });

  it("scelto un profilo, la sessione porta solo quello e USER, anche dopo il rinnovo", async () => {
    const profilo = multi.profili[0]!;
    const altro = multi.profili[1]!;
    const s = await scegli(await entra(multi.email), profilo);
    expect(s.statusCode).toBe(200);
    const sb = s.json() as { roles: string[]; permissions: string[] };
    expect([...sb.roles].sort()).toEqual([profilo, "USER"].sort());
    // Nessun permesso che venga solo dall'altro profilo.
    const soloAltro = sb.permissions.filter(
      (p) => !userHasPermission({ roles: [profilo, "USER"] as never }, p),
    );
    expect(soloAltro).toEqual([]);
    void altro;

    const me = await t.app.inject({ method: "GET", url: "/v1/auth/me", cookies: biscotti(s) });
    const mb = me.json() as { roles: string[]; activeRole: string; profiles: string[]; roleSelectionPending: boolean };
    expect(mb.activeRole).toBe(profilo);
    expect([...mb.roles].sort()).toEqual([profilo, "USER"].sort());
    expect(mb.roleSelectionPending).toBe(false);

    const jar = biscotti(s);
    const rin = (await t.app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      cookies: jar,
      headers: { "x-csrf-token": jar[COOKIES.CSRF] ?? "" },
    })) as unknown as Risposta;
    expect(rin.statusCode).toBe(200);
    expect([...(rin.json() as { roles: string[] }).roles].sort()).toEqual([profilo, "USER"].sort());
  });

  it("il cambio di profilo chiude la sessione di prima e scrive il registro", async () => {
    const [primo, secondo] = [multi.profili[0]!, multi.profili[1]!];
    const s1 = await scegli(await entra(multi.email), primo);
    const jar1 = biscotti(s1);
    const s2 = await scegli(s1, secondo, jar1);
    expect(s2.statusCode).toBe(200);
    expect([...(s2.json() as { roles: string[] }).roles].sort()).toEqual([secondo, "USER"].sort());

    // Il token di rinnovo della sessione di prima non vale più.
    const vecchio = await t.app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      cookies: jar1,
      headers: { "x-csrf-token": jar1[COOKIES.CSRF] ?? "" },
    });
    expect(vecchio.statusCode).toBe(401);

    const { rows } = await pool.query<{ from: string | null; to: string }>(
      `SELECT e.auth_login_event_details->>'from' AS from, e.auth_login_event_details->>'to' AS to
         FROM sys.sys_auth_login_events e
         JOIN sys.sys_users u ON u.user_id = e.auth_login_event_user_id
        WHERE u.user_email = $1 AND e.auth_login_event_type = 'ROLE_SWITCHED'
        ORDER BY e.created_at DESC LIMIT 1`,
      [multi.email],
    );
    expect(rows[0]).toEqual({ from: primo, to: secondo });
  });

  it("la sessione di sola scelta si usa una volta", async () => {
    const r = await entra(multi.email);
    const primo = await scegli(r, multi.profili[0]!);
    expect(primo.statusCode).toBe(200);
    const secondo = await scegli(r, multi.profili[1]!);
    expect(secondo.statusCode).toBe(401);
    expect((secondo.json() as { error: { code: string } }).error.code).toBe("SESSION_REVOKED");
  });

  it("da una sessione già chiusa non si cambia profilo", async () => {
    const s1 = await scegli(await entra(multi.email), multi.profili[0]!);
    const jar1 = biscotti(s1);
    const esci = await t.app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      cookies: jar1,
      headers: { "x-csrf-token": jar1[COOKIES.CSRF] ?? "" },
    });
    expect(esci.statusCode).toBeLessThan(300);
    // Il gettone di accesso è ancora nel biscotto: non deve diventare una sessione nuova.
    const s2 = await scegli(s1, multi.profili[1]!, jar1);
    expect(s2.statusCode).toBe(401);
    expect((s2.json() as { error: { code: string } }).error.code).toBe("SESSION_REVOKED");
  });

  it("chi ha un solo profilo entra come prima, senza scelta", async () => {
    const r = await entra(singolo);
    const b = r.json() as { status: string; roles: string[] };
    expect(b.status).toBe("success");
    expect(b.roles.length).toBeLessThanOrEqual(2);
  });
});
