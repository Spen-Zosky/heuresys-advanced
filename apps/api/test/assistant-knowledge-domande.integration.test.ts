/**
 * Piano del RAG, voce R3b (ADR-0065 D11 livello 4): il registro delle strade delle domande, la
 * copertura per settimana e le proposte settimanali.
 *
 * Si prova che: la strada la scrive solo il gettone dell'agente, nel tenant del gettone; la domanda
 * non coperta entra resa generica (senza i nomi delle persone del tenant, senza cifre); la pagina
 * entra come modello; la copertura è del mandato di conoscenza e le proposte del solo mandato di
 * piattaforma; una proposta si decide una volta sola. Le righe di prova portano una pagina e una
 * chiave proprie e si tolgono alla fine.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { passwordFor } from "./helpers/personas.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";
import { closePool, pool } from "../src/db/client.js";
import { COOKIES } from "../src/config/constants.js";
import { scriviProposta } from "../src/modules/assistant-knowledge/repository.js";
import { unCapoConSottoposti } from "./helpers/org-actors.js";

senzaCacheDiSessione();

const PLATFORM_EMAIL = "platform-test-admin@collaudo.invalid";
const TENANT_ADMIN_EMAIL = "federica.marchetti@rtl-bank.org";
/** Solo lettere: la pagina e la domanda generica non tengono cifre. */
const segno = randomUUID().replace(/[^a-f]/gu, "").slice(0, 8).padEnd(8, "x");
const PAGINA = `/prova-rtreb-${segno}`;
const CHIAVE = `prova-r3b-${segno}`;
const SETTIMANA_PROVA = "2001-01-01"; // un lunedì lontano: non tocca le proposte vere

interface Sessione { cookie: string; csrf: string }
let t: TestApp;
let platform: Sessione;
let tenantAdmin: Sessione;
let agente: Sessione;
let persona: Sessione;
let cognome = "";
let idProposta = "";

async function accedi(email: string, password?: string): Promise<Sessione & { cookies: Map<string, string> }> {
  const r = await loginRaw(t.app, email, password);
  if (r.statusCode !== 200) throw new Error(`login ${email} -> ${r.statusCode}: ${r.body}`);
  const cookies = new Map<string, string>();
  for (const c of r.cookies as { name: string; value: string }[]) cookies.set(c.name, c.value);
  const cookie = [...cookies.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
  return { cookies, cookie, csrf: (r.json() as { csrfToken: string }).csrfToken };
}
function chiama(s: Sessione, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  return t.app.inject({
    method, url,
    headers: { cookie: s.cookie, ...(method === "GET" ? {} : { "x-csrf-token": s.csrf, "content-type": "application/json" }) },
    ...(payload ? { payload } : {}),
  });
}

beforeAll(async () => {
  t = await buildTestApp();
  platform = await accedi(PLATFORM_EMAIL, passwordFor(PLATFORM_EMAIL));
  tenantAdmin = await accedi(TENANT_ADMIN_EMAIL, passwordFor(TENANT_ADMIN_EMAIL));
  const capo = await unCapoConSottoposti(pool);
  const p = await accedi(capo.email);
  persona = p;
  const g = await chiama(p, "POST", "/v1/auth/agent-tokens", { agentCode: "assistente-hr", task: "prova R3b: strada della domanda" });
  if (g.statusCode !== 201) throw new Error(`gettone -> ${g.statusCode}: ${g.body}`);
  const cookies = new Map(p.cookies);
  cookies.set(COOKIES.ACCESS, (g.json() as { token: string }).token);
  cookies.delete(COOKIES.REFRESH);
  agente = { cookie: [...cookies.entries()].map(([n, v]) => `${n}=${v}`).join("; "), csrf: p.csrf };
  // Un cognome vero del tenant della persona, senza cifre e di sole lettere: deve sparire dalla domanda.
  const c = await pool.query<{ n: string }>(
    `SELECT u2.user_last_name AS n FROM sys.sys_users u JOIN sys.sys_users u2 ON u2.user_tenant_id = u.user_tenant_id
      WHERE u.user_id = $1 AND u2.user_last_name ~ '^[A-Za-z]{4,}$' LIMIT 1`, [capo.userId]);
  cognome = c.rows[0]?.n ?? "";
  idProposta = "";
  await scriviProposta(pool, {
    week: SETTIMANA_PROVA, kind: "DOCUMENTO", conceptId: null, terms: "premio risultato calcolo",
    questions: ["come si calcola il premio di risultato"], occurrences: 2, tenants: 1, dedupeKey: CHIAVE,
  });
  const r = await pool.query<{ id: string }>(
    `SELECT knowledge_proposal_id AS id FROM sys.sys_assistant_knowledge_proposals WHERE knowledge_proposal_dedupe_key = $1`, [CHIAVE]);
  idProposta = r.rows[0]!.id;
}, 60_000);

afterAll(async () => {
  await pool.query(`DELETE FROM sys.sys_assistant_question_routes WHERE question_route_page = $1`, [PAGINA]);
  await pool.query(`DELETE FROM sys.sys_assistant_knowledge_proposals WHERE knowledge_proposal_dedupe_key = $1`, [CHIAVE]);
  await t.app.close();
  await closePool();
});

describe("assistant-knowledge — le strade delle domande (ADR-0065 R3b)", () => {
  it("la persona, senza gettone d'agente, non scrive la strada", async () => {
    const r = await chiama(persona, "POST", "/v1/assistant-knowledge/question-routes", { route: "CONCETTO", page: PAGINA });
    expect(r.statusCode, r.body).toBe(403);
    expect(r.json().error.code).toBe("QUESTION_ROUTE_AGENT_ONLY");
  });

  it("l'agente scrive una domanda non coperta, resa generica e con la pagina come modello", async () => {
    expect(cognome, "serve un cognome del tenant").not.toBe("");
    const r = await chiama(agente, "POST", "/v1/assistant-knowledge/question-routes", {
      route: "NON_COPERTA",
      page: `${PAGINA}/3f2a9c1e-0000-4000-8000-000000000001?anno=2026`,
      question: `quanti buoni pasto ha preso ${cognome} nel 2026 scrivendo a mario@esempio.it`,
    });
    expect(r.statusCode, r.body).toBe(201);
    const b = r.json() as { route: string; week: string; genericQuestion: string | null };
    expect(b.route).toBe("NON_COPERTA");
    expect(new Date(`${b.week}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(b.genericQuestion).toBe("quanti buoni pasto ha preso nel scrivendo a");
    const riga = await pool.query<{ page: string; q: string; roles: string[] }>(
      `SELECT question_route_page AS page, question_route_generic_question AS q, question_route_roles AS roles
         FROM sys.sys_assistant_question_routes WHERE question_route_page LIKE $1 || '%'`, [PAGINA]);
    expect(riga.rows).toHaveLength(1);
    expect(riga.rows[0]!.page).toBe(`${PAGINA}/:id`);
    expect(riga.rows[0]!.q.toLowerCase()).not.toContain(cognome.toLowerCase());
    expect(riga.rows[0]!.roles.length).toBeGreaterThan(0);
  });

  it("una strada coperta non conserva la domanda", async () => {
    const r = await chiama(agente, "POST", "/v1/assistant-knowledge/question-routes", { route: "BIBLIOTECA", page: PAGINA, question: "come si avvia un ciclo" });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().genericQuestion).toBeNull();
  });

  it("la copertura: la piattaforma la vede per tutti, TENANT_ADMIN no", async () => {
    const r = await chiama(platform, "GET", "/v1/assistant-knowledge/coverage?weeks=2");
    expect(r.statusCode, r.body).toBe(200);
    const b = r.json() as { scope: string; weeks: { totale: number; nonCoperta: number; coperta: number }[] };
    expect(b.scope).toBe("PIATTAFORMA");
    expect(b.weeks[0]!.totale).toBeGreaterThanOrEqual(2);
    expect(b.weeks[0]!.nonCoperta).toBeGreaterThanOrEqual(1);
    const n = await chiama(tenantAdmin, "GET", "/v1/assistant-knowledge/coverage");
    expect(n.statusCode, n.body).toBe(403);
  });
});

describe("assistant-knowledge — le proposte settimanali (ADR-0065 R3b)", () => {
  it("TENANT_ADMIN non vede le proposte", async () => {
    const r = await chiama(tenantAdmin, "GET", "/v1/assistant-knowledge/proposals");
    expect(r.statusCode, r.body).toBe(403);
  });

  it("la piattaforma le vede e decide una volta sola", async () => {
    const l = await chiama(platform, "GET", "/v1/assistant-knowledge/proposals?status=PROPOSTA");
    expect(l.statusCode, l.body).toBe(200);
    expect((l.json() as { items: { id: string }[] }).items.some((p) => p.id === idProposta)).toBe(true);
    const d = await chiama(platform, "POST", `/v1/assistant-knowledge/proposals/${idProposta}/decision`, { status: "RIFIUTATA" });
    expect(d.statusCode, d.body).toBe(200);
    expect(d.json().status).toBe("RIFIUTATA");
    const di = await chiama(platform, "POST", `/v1/assistant-knowledge/proposals/${idProposta}/decision`, { status: "APPROVATA" });
    expect(di.statusCode, di.body).toBe(409);
    expect(di.json().error.code).toBe("KNOWLEDGE_PROPOSAL_DECIDED");
  });

  it("una proposta che non c'è è 404", async () => {
    const r = await chiama(platform, "POST", `/v1/assistant-knowledge/proposals/${randomUUID()}/decision`, { status: "APPROVATA" });
    expect(r.statusCode, r.body).toBe(404);
  });
});
