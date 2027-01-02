/**
 * ADR-0065 R2 — la biblioteca dell'assistente: ricerca e apertura di una fonte, con il filtro di
 * pubblico fatto dal database (D3a). Due fonti di piattaforma scritte qui (una per TUTTI, una
 * TECNICO) e tolte alla fine per id: PLATFORM_ADMIN le trova entrambe, un TENANT_ADMIN (mandato HR
 * ma non tecnico) solo quella per tutti, e la TECNICO gli risponde 404 come se non esistesse.
 * Senza la chiave di Voyage la ricerca è solo per parole (`semantic: false`): è il ripiego voluto.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { passwordFor } from "./helpers/personas.js";
import { closePool, withTransaction } from "../src/db/client.js";
import { scriviFonte, togliFonti, togliTestiOrfani } from "../src/modules/assistant-knowledge/repository.js";

const PLATFORM_EMAIL = "platform-test-admin@collaudo.invalid";
const TENANT_ADMIN_EMAIL = "federica.marchetti@rtl-bank.org";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const segno = randomUUID().slice(0, 8);
const PAROLA = `quintessenzaprova${segno}`;

let t: TestApp;
let platform: string;
let tenantAdmin: string;
let idTutti = "";
let idTecnico = "";
let idConcettoSi = "";
let idConcettoNo = "";
const CONCETTO_SI = `prova-r3-${segno}-si`;
const CONCETTO_NO = `prova-r3-${segno}-no`;

async function login(email: string): Promise<string> {
  const r = await loginRaw(t.app, email, passwordFor(email));
  return r.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}
async function get(cookie: string | null, url: string) {
  const res = await t.app.inject({ method: "GET", url, headers: cookie ? { cookie } : {} });
  return { status: res.statusCode, body: res.statusCode === 200 ? res.json() : res.body };
}

beforeAll(async () => {
  t = await buildTestApp();
  platform = await login(PLATFORM_EMAIL);
  tenantAdmin = await login(TENANT_ADMIN_EMAIL);
  await withTransaction(async (c) => {
    const testo = (n: string) => `Come si avvia un ciclo di valutazione: ${PAROLA} ${n}.`;
    idTutti = await scriviFonte(c, {
      kind: "guida", ref: `prova-r2-${segno}-tutti`, title: `Guida di prova ${segno}`, link: null, date: null,
      hash: sha(testo("tutti")), audience: "TUTTI",
      pezzi: [{ ord: 1, locator: "Avvio del ciclo", text: testo("tutti"), hash: sha(testo("tutti")) }],
    });
    idTecnico = await scriviFonte(c, {
      kind: "adr", ref: `prova-r2-${segno}-tecnico`, title: `ADR di prova ${segno}`, link: null, date: "2026-11-30",
      hash: sha(testo("tecnico")), audience: "TECNICO",
      pezzi: [{ ord: 1, locator: "Decisione", text: testo("tecnico"), hash: sha(testo("tecnico")) }],
    });
    // R3: due concetti, uno solo con la parola della domanda nella descrizione.
    const concetto = (id: string, testoC: string) => scriviFonte(c, {
      kind: "concetto", ref: `concetto:${id}`, title: `Concetto: ${id}`, link: null, date: null,
      hash: sha(testoC), audience: "TECNICO", pezzi: [{ ord: 1, locator: null, text: testoC, hash: sha(testoC) }],
    });
    idConcettoSi = await concetto(CONCETTO_SI, `${CONCETTO_SI}: ferie e permessi ${PAROLA}.`);
    idConcettoNo = await concetto(CONCETTO_NO, `${CONCETTO_NO}: organigramma delle unità.`);
  });
});

afterAll(async () => {
  await withTransaction(async (c) => {
    await togliFonti(c, [idTutti, idTecnico, idConcettoSi, idConcettoNo].filter(Boolean));
    await togliTestiOrfani(c);
  });
  await t.app.close();
  await closePool();
});

describe("assistant-knowledge — la biblioteca dell'assistente (ADR-0065 R2)", () => {
  it("senza sessione la ricerca è 401", async () => {
    expect((await get(null, `/v1/assistant-knowledge/search?q=${PAROLA}`)).status).toBe(401);
  });

  it("una domanda troppo corta è 400", async () => {
    expect((await get(platform, "/v1/assistant-knowledge/search?q=a")).status).toBe(400);
  });

  it("PLATFORM_ADMIN trova i pezzi per tutti e quelli tecnici, con il percorso della pagina", async () => {
    const r = await get(platform, `/v1/assistant-knowledge/search?q=${PAROLA}`);
    expect(r.status).toBe(200);
    const b = r.body as { hits: { sourceId: string; path: string; matchedBy: string }[] };
    const ids = b.hits.map((h) => h.sourceId);
    expect(ids).toEqual(expect.arrayContaining([idTutti, idTecnico]));
    const h = b.hits.find((x) => x.sourceId === idTecnico)!;
    expect(h.path).toBe(`/assistente/biblioteca/${idTecnico}`);
    expect(["PAROLE", "ENTRAMBI"]).toContain(h.matchedBy);
  });

  it("TENANT_ADMIN non vede i documenti tecnici: ricerca senza la fonte, apertura 404", async () => {
    const r = await get(tenantAdmin, `/v1/assistant-knowledge/search?q=${PAROLA}`);
    expect(r.status).toBe(200);
    const ids = (r.body as { hits: { sourceId: string }[] }).hits.map((h) => h.sourceId);
    expect(ids).toContain(idTutti);
    expect(ids).not.toContain(idTecnico);
    expect((await get(tenantAdmin, `/v1/assistant-knowledge/sources/${idTecnico}`)).status).toBe(404);
  });

  it("chi può leggere una fonte la apre con i suoi pezzi in ordine", async () => {
    const r = await get(tenantAdmin, `/v1/assistant-knowledge/sources/${idTutti}`);
    expect(r.status).toBe(200);
    const b = r.body as { id: string; shelf: string; chunks: { ord: number; locator: string | null; text: string }[] };
    expect(b.id).toBe(idTutti);
    expect(b.shelf).toBe("PIATTAFORMA");
    expect(b.chunks).toHaveLength(1);
    expect(b.chunks[0]!.locator).toBe("Avvio del ciclo");
    expect(b.chunks[0]!.text).toContain(PAROLA);
  });

  it("un identificativo che non è un uuid è 400", async () => {
    expect((await get(platform, "/v1/assistant-knowledge/sources/non-un-id")).status).toBe(400);
  });
});

describe("assistant-knowledge — i concetti per parole e per significato (ADR-0065 R3)", () => {
  it("senza sessione la ricerca dei concetti è 401", async () => {
    expect((await get(null, `/v1/assistant-knowledge/concepts?q=${PAROLA}`)).status).toBe(401);
  });

  it("trova il concetto dalla sua descrizione e restituisce solo identificativi", async () => {
    const r = await get(platform, `/v1/assistant-knowledge/concepts?q=${PAROLA}`);
    expect(r.status).toBe(200);
    const b = r.body as { semantic: boolean; concepts: Record<string, unknown>[] };
    const ids = b.concepts.map((x) => x.conceptId);
    expect(ids[0]).toBe(CONCETTO_SI);
    expect(ids).not.toContain(CONCETTO_NO);
    for (const x of b.concepts) expect(Object.keys(x).sort()).toEqual(["conceptId", "matchedBy"]);
  });

  it("la ricerca dei concetti vale anche per chi non vede i testi tecnici", async () => {
    const r = await get(tenantAdmin, `/v1/assistant-knowledge/concepts?q=${PAROLA}`);
    expect(r.status).toBe(200);
    expect((r.body as { concepts: { conceptId: string }[] }).concepts.map((x) => x.conceptId)).toContain(CONCETTO_SI);
    // il testo del concetto resta TECNICO: dalla ricerca dei pezzi non esce
    const pezzi = await get(tenantAdmin, `/v1/assistant-knowledge/search?q=${PAROLA}`);
    expect((pezzi.body as { hits: { sourceId: string }[] }).hits.map((h) => h.sourceId)).not.toContain(idConcettoSi);
  });
});
