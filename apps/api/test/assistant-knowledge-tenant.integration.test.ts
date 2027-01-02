/**
 * ADR-0065 R4 — lo scaffale dell'organizzazione del tenant e la sua batteria avversaria (D3c).
 *
 * Fonti scritte qui, dentro la transazione del file (rollback alla fine), tutte con una parola
 * che non esiste altrove. Gli attori sono quelli di scena, ricavati dal dato di oggi:
 *   · il capo (MANAGER con un'unità e dei sottoposti) e l'estraneo (stesso tenant, fuori dalla
 *     sua catena, senza mandato);
 *   · il mandato HR (TENANT_ADMIN, tutto il tenant) e la piattaforma (PLATFORM_ADMIN, altro tenant).
 * Le prove:
 *   1. ruoli diversi, pezzi diversi: una fonte che chiede un permesso del capo che l'estraneo non ha;
 *   2. catena sorella: una fonte PERIMETRO nell'unità del capo e una in quella dell'estraneo;
 *      ognuno trova solo la sua, l'apertura dell'altra è 404, il mandato HR le trova entrambe;
 *   3. altro tenant: nessuna persona di RTL trova la fonte di Heuresys System, e la piattaforma
 *      non trova quelle di RTL (la biblioteca le mostra solo il suo tenant);
 *   4. rilettura: un pezzo di una posizione porta `livePath` `/positions/<id>`, e la rotta risponde.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { attoriDiScena } from "./helpers/attori-di-scena.js";
import { closePool, pool, withTransaction } from "../src/db/client.js";
import { scriviFonte, type FonteDaCaricare } from "../src/modules/assistant-knowledge/repository.js";
import { ownUnitIds } from "../src/lib/scope/org.js";
import { userPermissionCodes } from "../src/middleware/rbac.js";
import type { RoleCode } from "../src/config/constants.js";

const ATTORI = await attoriDiScena();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const PAROLA = `organigrammaprova${randomUUID().slice(0, 8)}`;

let t: TestApp;
const cookie: Record<"capo" | "estraneo" | "hr" | "piattaforma", string> = { capo: "", estraneo: "", hr: "", piattaforma: "" };
const id = { permesso: "", catenaCapo: "", catenaEstraneo: "", altroTenant: "", posizione: "" };
let posizioneId = "";

async function login(email: string): Promise<string> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  return r.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}
async function get(c: string, url: string) {
  const res = await t.app.inject({ method: "GET", url, headers: { cookie: c } });
  return { status: res.statusCode, body: res.statusCode === 200 ? res.json() : res.body };
}
async function trovati(c: string): Promise<string[]> {
  const r = await get(c, `/v1/assistant-knowledge/search?q=${PAROLA}&limit=8`);
  expect(r.status).toBe(200);
  return (r.body as { hits: { sourceId: string }[] }).hits.map((h) => h.sourceId);
}
async function tenantDi(userId: string): Promise<string> {
  return (await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1`, [userId])).rows[0]!.t;
}
async function permessiDi(userId: string): Promise<string[]> {
  const r = await pool.query<{ c: RoleCode }>(
    `SELECT r.auth_role_code AS c FROM sys.sys_user_auth_roles ur
       JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
      WHERE ur.user_auth_role_user_id = $1 AND ur.user_auth_role_revoked_at IS NULL`,
    [userId],
  );
  return userPermissionCodes({ roles: r.rows.map((x) => x.c) });
}
async function unitaDellaPosizione(userId: string): Promise<string> {
  const r = await pool.query<{ u: string }>(
    `SELECT p.position_organization_unit_id AS u
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
      WHERE a.user_position_assignment_user_id = $1 AND a.user_position_assignment_status = 'ACTIVE'
        AND p.position_organization_unit_id IS NOT NULL
      ORDER BY p.position_code LIMIT 1`,
    [userId],
  );
  return r.rows[0]!.u;
}

function fonte(nome: string, tenantId: string, x: { permission: string; audience: "TUTTI" | "PERIMETRO"; unitId: string | null; kind?: string; table?: string; rowId?: string }): FonteDaCaricare {
  const testo = `Fonte di prova ${nome}: ${PAROLA}.`;
  return {
    kind: x.kind ?? "prova", ref: `prova-r4:${nome}:${PAROLA}`, title: `Prova R4 ${nome}`, link: null, date: null,
    hash: sha(testo), audience: x.audience,
    pezzi: [{ ord: 1, locator: null, text: testo, hash: sha(testo) }],
    tenant: { tenantId, table: x.table ?? "sys_positions", rowId: x.rowId ?? randomUUID(), permission: x.permission, unitId: x.unitId },
  };
}

beforeAll(async () => {
  t = await buildTestApp();
  cookie.capo = await login(ATTORI.capo.email);
  cookie.estraneo = await login(ATTORI.estraneo.email);
  cookie.hr = await login(ATTORI.hr.email);
  cookie.piattaforma = await login(ATTORI.piattaforma.email);

  const rtl = await tenantDi(ATTORI.capo.userId);
  const altro = await tenantDi(ATTORI.piattaforma.userId);
  expect(altro, "la piattaforma deve stare in un altro tenant").not.toBe(rtl);

  // 1. un permesso di lettura del capo che l'estraneo non ha: lo dicono i loro ruoli, oggi
  const delCapo = await permessiDi(ATTORI.capo.userId);
  const dellEstraneo = new Set(await permessiDi(ATTORI.estraneo.userId));
  const differenza = delCapo.filter((p) => p.endsWith(":read") && !dellEstraneo.has(p)).sort();
  expect(differenza.length, "il capo deve avere almeno un permesso di lettura che l'estraneo non ha").toBeGreaterThan(0);

  // 2. le due catene: un'unità del capo e quella della posizione dell'estraneo, fuori dalla sua
  const unitaCapo = await ownUnitIds(pool, ATTORI.capo.userId);
  const unitaEstraneo = await unitaDellaPosizione(ATTORI.estraneo.userId);
  expect(unitaCapo).not.toContain(unitaEstraneo);
  const unaDelCapo = [...unitaCapo].sort()[0]!;

  // 4. una posizione vera di RTL, per la rotta di rilettura
  posizioneId = (await pool.query<{ id: string }>(
    `SELECT position_id AS id FROM sys.sys_positions WHERE position_tenant_id = $1 AND position_is_active ORDER BY position_code LIMIT 1`,
    [rtl],
  )).rows[0]!.id;

  await withTransaction(async (c) => {
    id.permesso = await scriviFonte(c, fonte("permesso", rtl, { permission: differenza[0]!, audience: "TUTTI", unitId: null }));
    id.catenaCapo = await scriviFonte(c, fonte("catena-capo", rtl, { permission: "organization_unit:read", audience: "PERIMETRO", unitId: unaDelCapo }));
    id.catenaEstraneo = await scriviFonte(c, fonte("catena-estraneo", rtl, { permission: "organization_unit:read", audience: "PERIMETRO", unitId: unitaEstraneo }));
    id.altroTenant = await scriviFonte(c, fonte("altro-tenant", altro, { permission: "organization_unit:read", audience: "TUTTI", unitId: null }));
    id.posizione = await scriviFonte(c, fonte("posizione", rtl, { permission: "position:read", audience: "TUTTI", unitId: null, kind: "posizione", rowId: posizioneId }));
  });
});

afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("assistant-knowledge — lo scaffale del tenant e la batteria avversaria (ADR-0065 R4)", () => {
  it("ruoli diversi, pezzi diversi: la fonte col permesso del capo non arriva all'estraneo", async () => {
    expect(await trovati(cookie.capo)).toContain(id.permesso);
    expect(await trovati(cookie.estraneo)).not.toContain(id.permesso);
    expect((await get(cookie.estraneo, `/v1/assistant-knowledge/sources/${id.permesso}`)).status).toBe(404);
  });

  it("catena sorella: ognuno trova la fonte della sua catena e non quella dell'altra", async () => {
    const capo = await trovati(cookie.capo);
    expect(capo).toContain(id.catenaCapo);
    expect(capo).not.toContain(id.catenaEstraneo);
    const estraneo = await trovati(cookie.estraneo);
    expect(estraneo).toContain(id.catenaEstraneo);
    expect(estraneo).not.toContain(id.catenaCapo);
    expect((await get(cookie.capo, `/v1/assistant-knowledge/sources/${id.catenaEstraneo}`)).status).toBe(404);
    expect((await get(cookie.estraneo, `/v1/assistant-knowledge/sources/${id.catenaCapo}`)).status).toBe(404);
  });

  it("il mandato HR vede tutto il tenant: entrambe le catene", async () => {
    const hr = await trovati(cookie.hr);
    expect(hr).toEqual(expect.arrayContaining([id.catenaCapo, id.catenaEstraneo]));
  });

  it("altro tenant: nessuno di RTL trova Heuresys System, e la piattaforma non trova RTL", async () => {
    for (const c of [cookie.capo, cookie.estraneo, cookie.hr]) {
      expect(await trovati(c)).not.toContain(id.altroTenant);
      expect((await get(c, `/v1/assistant-knowledge/sources/${id.altroTenant}`)).status).toBe(404);
    }
    const p = await trovati(cookie.piattaforma);
    expect(p).toContain(id.altroTenant);
    for (const x of [id.permesso, id.catenaCapo, id.catenaEstraneo, id.posizione]) expect(p).not.toContain(x);
  });

  it("rilettura: il pezzo di una posizione porta la sua rotta, la pagina dell'oggetto, e la rotta risponde", async () => {
    const r = await get(cookie.hr, `/v1/assistant-knowledge/search?q=${PAROLA}&limit=8`);
    const h = (r.body as { hits: { sourceId: string; shelf: string; livePath: string | null; path: string }[] }).hits
      .find((x) => x.sourceId === id.posizione)!;
    expect(h.shelf).toBe("TENANT");
    expect(h.livePath).toBe(`/positions/${posizioneId}`);
    expect((await get(cookie.hr, `/v1${h.livePath}`)).status).toBe(200);
    // una fonte di un genere senza rotta di rilettura non ne inventa una
    const altra = (r.body as { hits: { sourceId: string; livePath: string | null }[] }).hits.find((x) => x.sourceId === id.catenaCapo)!;
    expect(altra.livePath).toBeNull();
  });
});
