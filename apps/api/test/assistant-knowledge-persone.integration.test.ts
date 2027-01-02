/**
 * ADR-0065 R4c — lo scaffale delle persone e la sua batteria avversaria rafforzata (D3c).
 *
 * Fonti scritte qui, dentro la transazione del file (rollback alla fine), con una parola che non
 * esiste altrove: un testo di valutazione su ognuna di quattro persone di scena (capo, sottoposto
 * dentro la sua catena, estraneo fuori, mandato HR). Le prove:
 *   1. il capo trova i testi della sua catena e i propri, non quelli dell'estraneo (I18, I19);
 *   2. il sottoposto e l'estraneo trovano solo i propri (I17);
 *   3. la risposta della ricerca non porta mai il testo di un pezzo sulla persona (D3b), ma la sua
 *      rotta di rilettura; l'apertura della fonte dalla biblioteca è 404;
 *   4. il mandato HR, fuori da una richiesta (nessuna sessione da confermare), trova tutto il tenant;
 *   5. le classi sugli altri: piattaforma e DPO non leggono EVALUATION di altri (maschera), il
 *      mandato HR senza conferma recente del secondo fattore nemmeno (ADR-0050 D5), con conferma sì;
 *   6. la piattaforma, in un altro tenant, non trova nessun testo di RTL.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { attoriDiScena } from "./helpers/attori-di-scena.js";
import { closePool, pool, withTransaction } from "../src/db/client.js";
import { scriviFonte, type FonteDaCaricare } from "../src/modules/assistant-knowledge/repository.js";
import { assistantKnowledgeService, classiSugliAltri, permessiSuSeStessi } from "../src/modules/assistant-knowledge/service.js";
import { fonteDellaPersona } from "../src/modules/assistant-knowledge/persone.js";
import type { ActorContext } from "../src/lib/actor.js";

const ATTORI = await attoriDiScena();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const PAROLA = `valutazioneprova${randomUUID().slice(0, 8)}`;

type Chi = "capo" | "sottoposto" | "estraneo" | "hr";
let t: TestApp;
const cookie: Record<Chi | "piattaforma", string> = { capo: "", sottoposto: "", estraneo: "", hr: "", piattaforma: "" };
const id: Record<Chi, string> = { capo: "", sottoposto: "", estraneo: "", hr: "" };
let rtl = "";

async function login(email: string): Promise<string> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  return r.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}
async function get(c: string, url: string) {
  const res = await t.app.inject({ method: "GET", url, headers: { cookie: c } });
  return { status: res.statusCode, body: res.statusCode === 200 ? res.json() : res.body };
}
type Hit = { sourceId: string; shelf: string; text: string; livePath: string | null };
async function cerca(c: string): Promise<Hit[]> {
  const r = await get(c, `/v1/assistant-knowledge/search?q=${PAROLA}&limit=8`);
  expect(r.status).toBe(200);
  return (r.body as { hits: Hit[] }).hits;
}
const ids = (h: Hit[]) => h.map((x) => x.sourceId);

function fonte(chi: Chi, subject: string): FonteDaCaricare {
  const testo = `Punti di forza ${chi}: ${PAROLA}.`;
  return {
    kind: "valutazione", ref: `prova-r4c:${chi}:${PAROLA}`, title: "Valutazione di prova", link: null, date: null,
    hash: sha(testo), audience: "PERIMETRO",
    pezzi: [{ ord: 1, locator: null, text: testo, hash: sha(testo) }],
    tenant: { tenantId: rtl, table: "sys_performance_reviews", rowId: randomUUID(), permission: "performance-review:read", unitId: null, subjectUserId: subject, dataClass: "EVALUATION" },
  };
}

beforeAll(async () => {
  t = await buildTestApp();
  for (const k of ["capo", "sottoposto", "estraneo", "hr", "piattaforma"] as const) cookie[k] = await login(ATTORI[k].email);
  rtl = (await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1`, [ATTORI.capo.userId])).rows[0]!.t;
  await withTransaction(async (c) => {
    for (const k of ["capo", "sottoposto", "estraneo", "hr"] as const) id[k] = await scriviFonte(c, fonte(k, ATTORI[k].userId));
  });
});

afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("assistant-knowledge — lo scaffale delle persone (ADR-0065 R4c)", () => {
  it("il capo trova la sua catena e sé stesso, non la catena sorella né il mandato HR fuori catena", async () => {
    const capo = ids(await cerca(cookie.capo));
    expect(capo).toEqual(expect.arrayContaining([id.capo, id.sottoposto]));
    expect(capo).not.toContain(id.estraneo);
  });

  it("il sottoposto e l'estraneo trovano solo i propri testi", async () => {
    expect(ids(await cerca(cookie.sottoposto)).filter((x) => Object.values(id).includes(x))).toEqual([id.sottoposto]);
    expect(ids(await cerca(cookie.estraneo)).filter((x) => Object.values(id).includes(x))).toEqual([id.estraneo]);
  });

  it("la ricerca non porta mai il testo di un pezzo sulla persona, ma la rotta della pagina; la fonte non si apre", async () => {
    const h = (await cerca(cookie.capo)).filter((x) => x.shelf === "PERSONE");
    expect(h.length).toBeGreaterThan(0);
    for (const x of h) {
      expect(x.text).toBe("");
      // I17: il proprio testo si rilegge dall'area personale, quello di un altro dalla sua pagina.
      expect(x.livePath).toMatch(x.sourceId === id.capo ? /^\/me\/performance$/ : /^\/performance-reviews\//);
    }
    expect((await get(cookie.capo, `/v1/assistant-knowledge/sources/${id.sottoposto}`)).status).toBe(404);
    expect((await get(cookie.sottoposto, `/v1/assistant-knowledge/sources/${id.sottoposto}`)).status).toBe(404);
  });

  it("il mandato HR, senza una sessione da confermare, trova tutto il tenant", async () => {
    const attore: ActorContext = { userId: ATTORI.hr.userId, tenantId: rtl, roles: ["HRMS_MANAGER"], activeRole: "HRMS_MANAGER" };
    const r = await assistantKnowledgeService.cerca(attore, { q: PAROLA, limit: 8 });
    expect(r.hits.map((x) => x.sourceId)).toEqual(expect.arrayContaining([id.capo, id.sottoposto, id.estraneo, id.hr]));
    expect(r.hits.filter((x) => x.shelf === "PERSONE").every((x) => x.text === "")).toBe(true);
  });

  it("le classi sugli altri: maschere di piattaforma e DPO, secondo fattore del mandato HR", async () => {
    const su = (roles: ActorContext["roles"]): ActorContext => ({ userId: randomUUID(), tenantId: rtl, roles });
    const nessunaConferma = async () => false;
    const serveConferma = async (_q: unknown, _a: ActorContext, c: string | undefined) => c === "EVALUATION" || c === "COMPENSATION";
    expect(await classiSugliAltri(su(["PLATFORM_ADMIN"]), nessunaConferma)).not.toContain("EVALUATION");
    expect(await classiSugliAltri(su(["DPO"]), nessunaConferma)).not.toContain("EVALUATION");
    expect(await classiSugliAltri(su(["HRMS_MANAGER"]), nessunaConferma)).toContain("EVALUATION");
    expect(await classiSugliAltri(su(["HRMS_MANAGER"]), serveConferma)).not.toContain("EVALUATION");
    expect(await classiSugliAltri(su(["HRMS_MANAGER"]), serveConferma)).toContain("PERSONAL");
  });

  it("i propri testi: bastano i permessi dell'area personale", () => {
    expect(permessiSuSeStessi(["assessment:read:self", "goal:read:self"]).sort()).toEqual(["goal:read", "performance-review:read"]);
    expect(permessiSuSeStessi(["goal:read"])).toEqual(["goal:read"]);
    expect(permessiSuSeStessi(["content:read"])).toEqual([]);
  });

  it("un altro tenant: la piattaforma non trova nessun testo sulle persone di RTL", async () => {
    const p = ids(await cerca(cookie.piattaforma));
    for (const x of Object.values(id)) expect(p).not.toContain(x);
  });

  it("il caricatore: un testo vuoto non entra, la fonte porta persona, classe e pubblico PERIMETRO", () => {
    const base = { kind: "valutazione", rowId: randomUUID(), ref: "x", subject: ATTORI.capo.userId, permission: "performance-review:read", title: "Valutazione", link: "/x", date: null };
    expect(fonteDellaPersona(rtl, { ...base, righe: [null, "  "] })).toBeNull();
    const f = fonteDellaPersona(rtl, { ...base, righe: ["Punti di forza: chiarezza"] })!;
    expect(f.audience).toBe("PERIMETRO");
    expect(f.tenant).toMatchObject({ subjectUserId: ATTORI.capo.userId, dataClass: "EVALUATION", table: "sys_performance_reviews" });
    expect(f.title).not.toContain("@");
  });
});
