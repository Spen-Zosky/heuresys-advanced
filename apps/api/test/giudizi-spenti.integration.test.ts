/**
 * apps/api/test/giudizi-spenti.integration.test.ts — giro 1 del ragionamento.
 *
 * Decisione di Enzo dell'8/12/2026 (piano docs/piani/ragionamento-piattaforma_20261208/GIRO1.md):
 * rischio di uscita calcolato, prontezza calcolata, previsioni di prestazione, divario di
 * competenze e occupazioni ESCO come proposta di carriera sono SPENTI per tutti finché non
 * superano una prova sui dati (giro 5). La fonte è una sola, `GIUDIZI_SPENTI` di
 * `@heuresys/shared`, e le rotte passano dal meccanismo dei ritiri (`lib/rotte-ritirate.ts`).
 *
 * Che cosa si prova, su persone vere di RTL:
 *  - ogni rotta dell'elenco risponde 410 JUDGMENT_SWITCHED_OFF, con il motivo della fonte, a chi
 *    ha il permesso di chiamarla (la persona si sceglie dalla mappa RBAC viva, non per nome);
 *  - i permessi restano: chi non lo ha riceve ancora 403, chi non è autenticato 401;
 *  - le superfici che leggevano quei giudizi li dichiarano spenti: lo sviluppo personale
 *    (`flightRisk` null), «perché questo punteggio» (410 sui tre tipi), il cockpit
 *    (GIUDIZIO_SPENTO), il ricalcolo notturno (zero, nessuna scrittura);
 *  - chiamare le rotte, comprese quelle di ricalcolo, non toglie e non aggiunge righe ai
 *    punteggi (ADR-0035: si spegne il gesto, non la storia).
 *
 * I file che provavano i giudizi accesi stanno in test/_spenti/ e tornano quando il giudizio si
 * riaccende (vedi test/_spenti/LEGGIMI.md).
 */
import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { GIUDIZI_SPENTI, type GiudizioSpentoId } from "@heuresys/shared";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { RITIRI_APPLICATI } from "../src/lib/rotte-ritirate.js";
import { runInsightsRecomputeCli } from "../src/modules/insights/recompute-cli.js";

/**
 * Il permesso che ogni rotta spenta chiede, letto dai `routes.ts` dei moduli. Se una rotta entra
 * in `GIUDIZI_SPENTI` senza una riga qui, il primo caso lo dice: la prova non resta cieca su di essa.
 */
const PERMESSO: Readonly<Record<string, string>> = {
  "GET /v1/insights/flight-risk": "insights:view",
  "GET /v1/insights/users/:userId/flight-risk": "insights:view",
  "POST /v1/insights/recompute": "insights:admin",
  "GET /v1/me/risk": "career_succession:read:self",
  "GET /v1/insights/succession-readiness": "insights:view",
  "POST /v1/insights/succession-readiness/recompute": "insights:admin",
  "GET /v1/talent-review/readiness": "talent:read",
  "GET /v1/talent-review/succession": "talent:read",
  "GET /v1/predictions/models": "predictions:read",
  "GET /v1/predictions/models/:id": "predictions:read",
  "GET /v1/predictions": "predictions:read",
  "GET /v1/predictions/:id": "predictions:read",
  "GET /v1/me/predictions": "insight:read:self",
  "GET /v1/insights/skill-gap": "insights:view",
  "POST /v1/insights/skill-gap/recompute": "insights:admin",
  "GET /v1/me/skill-gap-scores": "gap_analysis:read:self",
  "GET /v1/matching/me/occupations": "matching:read",
  "GET /v1/matching/users/:userId/occupations": "matching:read",
  "GET /v1/matching/users/:userId/positions": "matching:read",
  "GET /v1/matching/users/:userId/job-roles": "matching:read",
};

/**
 * Le persone fra cui si sceglie chi chiama, in quest'ordine: per ogni rotta la PRIMA che ha il
 * permesso nella mappa RBAC viva. Prima la persona senza mandati (le rotte self), poi il mandato
 * HR (valentina.conti, HRMS_MANAGER, la stessa del cockpit), poi il mandato tecnico.
 */
const CANDIDATI = [
  "tommaso.fiore@rtl-bank.org",
  "valentina.conti@rtl-bank.org",
  "platform-test-admin@collaudo.invalid",
] as const;
const MANDATO_HR = "valentina.conti@rtl-bank.org";
const SENZA_PERMESSO = "tommaso.fiore@rtl-bank.org";

interface S { cookie: string; csrfToken: string; userId: string }
interface Rotta { metodo: "GET" | "POST"; percorso: string; giudizio: GiudizioSpentoId; motivo: string }
interface Errore { error: { code: string; message: string; details: { motivo: string; alternativa: string | null; spento: string } } }

const ROTTE: Rotta[] = GIUDIZI_SPENTI.flatMap((g) =>
  g.rotte.map((r) => ({ metodo: r.metodo, percorso: r.percorso, giudizio: g.id, motivo: g.motivo })));
const chiave = (r: { metodo: string; percorso: string }) => `${r.metodo} ${r.percorso}`;

let suite: TestApp;
const sessioni = new Map<string, S>();

async function sessione(email: string): Promise<S> {
  const nota = sessioni.get(email);
  if (nota) return nota;
  const r = await loginRaw(suite.app, email, TEST_PERSONA_PASSWORD);
  expect(r.statusCode, `login ${email}`).toBe(200);
  const b = r.json() as { csrfToken: string; user: { userId: string } };
  const s = { cookie: r.cookies.map((c) => `${c.name}=${c.value}`).join("; "), csrfToken: b.csrfToken, userId: b.user.userId };
  sessioni.set(email, s);
  return s;
}

async function haPermesso(email: string, permesso: string): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM sys.sys_users u
       JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_role_permissions rp ON rp.auth_role_id = ur.user_auth_role_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE lower(u.user_email) = lower($1) AND p.auth_permission_code = $2
      LIMIT 1`, [email, permesso]);
  return (r.rowCount ?? 0) > 0;
}

/** L'URL concreto: i segnaposto diventano identificativi validi (lo schema dei parametri gira prima). */
function url(percorso: string, s: S): string {
  return percorso.replace(":userId", s.userId).replace(":id", randomUUID());
}

function chiama(r: { metodo: "GET" | "POST"; percorso: string }, s: S | null) {
  if (!s) return suite.app.inject({ method: r.metodo, url: url(r.percorso, { cookie: "", csrfToken: "", userId: randomUUID() }) });
  const headers: Record<string, string> = { cookie: s.cookie };
  if (r.metodo === "POST") {
    headers["x-csrf-token"] = s.csrfToken;
    headers["content-type"] = "application/json";
  }
  return suite.app.inject({ method: r.metodo, url: url(r.percorso, s), headers, ...(r.metodo === "POST" ? { payload: {} } : {}) });
}

const CONTI = `
  SELECT (SELECT count(*) FROM sys.sys_flight_risk_scores)::int          AS rischio,
         (SELECT count(*) FROM sys.sys_succession_readiness_scores)::int AS prontezza,
         (SELECT count(*) FROM sys.sys_skill_gap_scores)::int            AS divario,
         (SELECT count(*) FROM sys.sys_model_predictions)::int           AS previsioni`;
async function conti() {
  return (await pool.query<{ rischio: number; prontezza: number; divario: number; previsioni: number }>(CONTI)).rows[0]!;
}

beforeAll(async () => {
  suite = await buildTestApp();
}, 60_000);

afterAll(async () => {
  await suite.app.close();
  await closePool();
});

describe("giro 1 — i giudizi spenti per tutti", () => {
  it("ogni rotta spenta esiste, è stata ritirata e ha il suo permesso dichiarato qui", () => {
    expect(ROTTE.length).toBeGreaterThan(0);
    const nonRitirate = ROTTE.map(chiave).filter((k) => !RITIRI_APPLICATI.has(k));
    expect(nonRitirate, "rotte spente che Fastify non ha registrato con quel percorso").toEqual([]);
    const senzaPermesso = ROTTE.map(chiave).filter((k) => !(k in PERMESSO));
    expect(senzaPermesso, "rotte spente senza permesso dichiarato in questa prova").toEqual([]);
  });

  it("a chi ha il permesso, ogni rotta risponde 410 JUDGMENT_SWITCHED_OFF con il motivo, e nessuna riga cambia", async () => {
    const prima = await conti();
    const esiti: string[] = [];
    for (const r of ROTTE) {
      const permesso = PERMESSO[chiave(r)]!;
      let chi: string | undefined;
      for (const c of CANDIDATI) if (await haPermesso(c, permesso)) { chi = c; break; }
      if (!chi) { esiti.push(`${chiave(r)}: nessuna persona di prova ha ${permesso}`); continue; }
      const res = await chiama(r, await sessione(chi));
      if (res.statusCode !== 410) { esiti.push(`${chiave(r)} (${chi}): ${res.statusCode} ${res.body.slice(0, 160)}`); continue; }
      const b = res.json() as Errore;
      if (b.error.code !== "JUDGMENT_SWITCHED_OFF") esiti.push(`${chiave(r)}: codice ${b.error.code}`);
      if (b.error.details.spento !== r.giudizio) esiti.push(`${chiave(r)}: spento ${b.error.details.spento}, atteso ${r.giudizio}`);
      if (b.error.details.motivo !== r.motivo) esiti.push(`${chiave(r)}: il motivo non è quello della fonte unica`);
      if (b.error.details.alternativa !== null) esiti.push(`${chiave(r)}: alternativa ${b.error.details.alternativa}`);
    }
    // Tutte le celle sbagliate insieme, non solo la prima.
    expect(esiti).toEqual([]);
    // Le rotte di ricalcolo sono state chiamate con il permesso: le righe restano dove sono.
    expect(await conti()).toEqual(prima);
  });

  it("i permessi restano: senza insights:view il 403 viene prima del 410", async () => {
    expect(await haPermesso(SENZA_PERMESSO, "insights:view"), `${SENZA_PERMESSO} ha insights:view: la prova non prova`).toBe(false);
    const s = await sessione(SENZA_PERMESSO);
    const r = await chiama({ metodo: "GET", percorso: "/v1/insights/flight-risk" }, s);
    expect(r.statusCode).toBe(403);
    expect((r.json() as Errore).error.code).toBe("FORBIDDEN");
  });

  it("e senza sessione il 401 viene prima del 410", async () => {
    for (const r of [{ metodo: "GET" as const, percorso: "/v1/me/risk" }, { metodo: "GET" as const, percorso: "/v1/insights/skill-gap" }]) {
      const res = await chiama(r, null);
      expect(res.statusCode, chiave(r)).toBe(401);
    }
    // Il modulo delle previsioni ha ormai solo rotte spente: questa chiamata diretta è anche la sua
    // copertura per check_module_test_coverage.py, dopo che le sue prove sono passate in _spenti/.
    const prev = await suite.app.inject({ method: "GET", url: "/v1/predictions" });
    expect(prev.statusCode).toBe(401);
  });

  it("lo sviluppo personale dice flightRisk null, anche a chi ha una riga di rischio", async () => {
    const s = await sessione(SENZA_PERMESSO);
    const righe = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_flight_risk_scores WHERE flight_risk_score_user_id = $1`, [s.userId]);
    const r = await suite.app.inject({ method: "GET", url: "/v1/me/development", headers: { cookie: s.cookie } });
    expect(r.statusCode).toBe(200);
    const b = r.json() as { flightRisk: unknown };
    expect(b).toHaveProperty("flightRisk");
    expect(b.flightRisk).toBeNull();
    if (righe.rows[0]!.n === 0) console.warn("giudizi-spenti: la persona non ha righe di rischio, «spento» e «vuoto» non si distinguono");
  });

  it("«perché questo punteggio» risponde 410 sui tre punteggi spenti, anche su una riga vera", async () => {
    const s = await sessione(MANDATO_HR);
    const vero = async (sql: string) => (await pool.query<{ id: string }>(sql)).rows[0]?.id ?? randomUUID();
    const casi: Array<[string, string, GiudizioSpentoId]> = [
      ["FLIGHT_RISK_SCORE", await vero(`SELECT flight_risk_score_id AS id FROM sys.sys_flight_risk_scores LIMIT 1`), "RISCHIO_USCITA"],
      ["SUCCESSION_READINESS_SCORE", await vero(`SELECT succession_readiness_score_id AS id FROM sys.sys_succession_readiness_scores LIMIT 1`), "PRONTEZZA_CALCOLATA"],
      ["SKILL_GAP_SCORE", await vero(`SELECT skill_gap_score_id AS id FROM sys.sys_skill_gap_scores LIMIT 1`), "DIVARIO_COMPETENZE"],
    ];
    for (const [tipo, id, spento] of casi) {
      const r = await suite.app.inject({
        method: "GET", url: `/v1/evidence/for-score?scoreType=${tipo}&scoreId=${id}`, headers: { cookie: s.cookie },
      });
      expect(r.statusCode, tipo).toBe(410);
      const b = r.json() as Errore;
      expect(b.error.code, tipo).toBe("JUDGMENT_SWITCHED_OFF");
      expect(b.error.details.spento, tipo).toBe(spento);
      expect(b.error.details.motivo, tipo).toBe(GIUDIZI_SPENTI.find((g) => g.id === spento)!.motivo);
    }
  });

  it("il cockpit dichiara spento il rischio di uscita alto, invece di contare zero", async () => {
    const s = await sessione(MANDATO_HR);
    const r = await suite.app.inject({ method: "GET", url: "/v1/cockpit/oggi", headers: { cookie: s.cookie } });
    expect(r.statusCode).toBe(200);
    const i = (r.json() as { items: Array<{ code: string; value: number | null; missingReason: string | null }> })
      .items.find((x) => x.code === "HR.TAL.FLIGHT_RISK_HIGH");
    expect(i, "lo strumento del rischio alto non è nel catalogo attivo").toBeDefined();
    expect(i!.value).toBeNull();
    expect(i!.missingReason).toBe("GIUDIZIO_SPENTO");
  });

  it("il ricalcolo notturno non ricalcola niente e lo dice con tre zeri; le righe restano", async () => {
    const prima = await conti();
    const esito = await runInsightsRecomputeCli();
    expect(esito).toEqual({ flightRisk: 0, successionReadiness: 0, skillGap: 0 });
    expect(await conti()).toEqual(prima);
  });
});
