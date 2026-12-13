/**
 * apps/api/test/me-quadro.integration.test.ts — GET /v1/me/quadro (classe C15 del piano
 * docs/piani/PIANO_interfaccia-sistematica_20261111.md).
 *
 * Che cosa si prova:
 *  - ogni lente gira sullo schema vero: per un mandato HR nessuna lente resta non calcolata;
 *  - chi vede solo sé stesso riceve solo le lenti personali;
 *  - le sue assenze (ferie da godere, richieste in attesa) solo quando la pagina chiede
 *    «mie-assenze», non su ogni pagina personale né nel ripiego (K09, forense 23/11/2026);
 *  - gli insight arrivano in ordine di gravità;
 *  - chi non è autenticato riceve 401.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { AREE_QUADRO, type AreaQuadro } from "@heuresys/shared";
import { pool } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import { leggiQuadro } from "../src/modules/quadro/service.js";
import { resolveOrgReadScope } from "../src/lib/scope/resolver.js";

type Quadro = { insight: { chiave: string; area: string; tono: string; titolo: string }[]; nonCalcolate: string[]; verifiche: number };
const PESO: Record<string, number> = { rischio: 0, attenzione: 1, informazione: 2, positivo: 3 };

describe("GET /v1/me/quadro", () => {
  let t: TestApp;
  beforeAll(async () => { t = await buildTestApp(); });
  afterAll(async () => { await t.app.close(); });

  const chiedi = async (email: string, aree?: string) => {
    const login = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
    const cookie = login.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    const url = aree ? `/v1/me/quadro?aree=${aree}` : "/v1/me/quadro";
    return t.app.inject({ method: "GET", url, headers: { cookie } });
  };

  it("401 senza sessione", async () => {
    const r = await t.app.inject({ method: "GET", url: "/v1/me/quadro" });
    expect(r.statusCode).toBe(401);
  });

  it("per un mandato HR ogni lente si calcola, in ordine di gravità", async () => {
    const r = await chiedi("federica.marchetti@rtl-bank.org");
    expect(r.statusCode).toBe(200);
    const b = r.json() as Quadro;
    expect(b.nonCalcolate).toEqual([]);
    // tutte le lenti del mandato HR, comprese quelle di governo (accessi, processi, contenuti…)
    expect(b.verifiche).toBeGreaterThanOrEqual(20);
    const pesi = b.insight.map((i) => PESO[i.tono]!);
    expect(pesi).toEqual([...pesi].sort((a, c) => a - c));
    // Giro 1 (8/12/2026): il rischio di uscita calcolato è spento per tutti, e la sua lente non
    // arriva nemmeno al mandato HR.
    expect(b.insight.map((i) => i.chiave)).not.toContain("rischio-di-uscita");
  });

  it("chi vede solo sé stesso riceve solo le lenti personali, anche su una pagina senza lenti personali", async () => {
    // L'attore ha il solo ruolo USER e non guida unità: si sceglie fra le persone di RTL la
    // prima il cui perimetro risolve davvero a sé stesso (chi guida un'unità vede il suo ramo).
    const candidati = await pool.query<{ user_id: string; tenant_id: string }>(
      `SELECT u.user_id, u.user_tenant_id AS tenant_id FROM sys.sys_users u
        WHERE u.user_email LIKE '%@rtl-bank.org' ORDER BY u.user_email LIMIT 50`,
    );
    let actor: ActorContext | null = null;
    for (const c of candidati.rows) {
      const prova = { userId: c.user_id, tenantId: c.tenant_id, roles: ["USER"] } as ActorContext;
      if ((await resolveOrgReadScope(pool, prova)).kind === "self") { actor = prova; break; }
    }
    expect(actor).not.toBeNull();
    for (const aree of [[...AREE_QUADRO], ["selezione"]] as AreaQuadro[][]) {
      const b = await leggiQuadro(actor!, aree);
      expect(b.nonCalcolate).toEqual([]);
      expect(b.verifiche).toBeGreaterThan(0);
      for (const i of b.insight) expect(["personale", "mie-assenze"]).toContain(i.area);
    }
    // K09: l'avviso delle ferie non arriva su una pagina personale qualunque né nel ripiego,
    // e arriva quando la pagina chiede le assenze di chi guarda
    for (const aree of [["personale"], ["selezione"]] as AreaQuadro[][]) {
      const b = await leggiQuadro(actor!, aree);
      expect(b.insight.map((i) => i.chiave)).not.toContain("mie-ferie");
      expect(b.insight.map((i) => i.chiave)).not.toContain("mie-richieste");
    }
    const assenze = await leggiQuadro(actor!, ["personale", "mie-assenze"]);
    expect(assenze.nonCalcolate).toEqual([]);
    expect(assenze.insight.map((i) => i.chiave)).toContain("mie-ferie");
    // l'area «mie-assenze» fa girare le sue due lenti: le ferie e le richieste in attesa (che parla
    // solo se ce n'è almeno una, quindi si conta fra le verifiche e non fra gli insight)
    const soloAssenze = await leggiQuadro(actor!, ["mie-assenze"]);
    expect(soloAssenze.nonCalcolate).toEqual([]);
    expect(soloAssenze.verifiche).toBe(2);
    for (const i of soloAssenze.insight) expect(["mie-ferie", "mie-richieste"]).toContain(i.chiave);
  });

  it("le segnalazioni arrivano solo a chi le custodisce, come due conteggi", async () => {
    const t0 = await pool.query<{ tenant_id: string }>(
      `SELECT u.user_tenant_id AS tenant_id FROM sys.sys_users u WHERE u.user_email = 'federica.marchetti@rtl-bank.org'`,
    );
    const tenantId = t0.rows[0]!.tenant_id;
    const custode = { userId: "00000000-0000-0000-0000-000000000000", tenantId, roles: ["WHISTLEBLOWING_CUSTODIAN"] } as ActorContext;
    const altro = { ...custode, roles: ["TENANT_ADMIN"] } as ActorContext;
    const visto = await leggiQuadro(custode, ["segnalazioni"]);
    expect(visto.nonCalcolate).toEqual([]);
    expect(visto.insight.map((i) => i.chiave)).toContain("segnalazioni-aperte");
    const nonVisto = await leggiQuadro(altro, ["segnalazioni"]);
    expect(nonVisto.insight.map((i) => i.chiave)).not.toContain("segnalazioni-aperte");
  });

  it("«posizioni critiche» conta il registro; la criticità alta ha la sua voce, in due lingue", async () => {
    const t0 = await pool.query<{ tenant_id: string }>(
      `SELECT u.user_tenant_id AS tenant_id FROM sys.sys_users u WHERE u.user_email = 'federica.marchetti@rtl-bank.org'`,
    );
    const tenantId = t0.rows[0]!.tenant_id;
    const hr = { userId: "00000000-0000-0000-0000-000000000000", tenantId, roles: ["HRMS_MANAGER"] } as ActorContext;
    // l'atteso si ricava dal registro delle posizioni
    const attesi = await pool.query<{ c: string; scoperte: number; senza: number }>(
      `SELECT CASE WHEN EXISTS (SELECT 1 FROM sys.sys_critical_positions r WHERE r.critical_position_position_id = p.position_id)
                   THEN 'CRITICAL' ELSE p.position_criticality END AS c,
              count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                 WHERE a.user_position_assignment_position_id = p.position_id AND a.user_position_assignment_status = 'ACTIVE'))::int AS scoperte,
              count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM sys.sys_succession_pools sp
                 JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
                 WHERE sp.succession_pool_position_id = p.position_id))::int AS senza
         FROM sys.sys_positions p
        WHERE p.position_is_active AND p.position_tenant_id = $1 AND (p.position_criticality = 'HIGH'
           OR EXISTS (SELECT 1 FROM sys.sys_critical_positions r WHERE r.critical_position_position_id = p.position_id))
        GROUP BY 1`,
      [tenantId],
    );
    const di = (c: string) => attesi.rows.find((r) => r.c === c) ?? { scoperte: 0, senza: 0 };
    expect(di("HIGH").senza + di("CRITICAL").senza).toBeGreaterThan(0);
    for (const [lingua, alta] of [["it", "criticità alta"], ["en", "high-criticality"]] as const) {
      const b = await leggiQuadro(hr, ["posizioni"], () => {}, lingua);
      expect(b.nonCalcolate).toEqual([]);
      const voce = (k: string) => b.insight.find((i) => i.chiave === k);
      expect(voce("critiche-senza-successore")?.valore ?? 0).toBe(di("CRITICAL").senza);
      expect(voce("alta-criticita-senza-successore")?.valore ?? 0).toBe(di("HIGH").senza);
      expect(voce("posizioni-critiche-scoperte")?.valore ?? 0).toBe(di("CRITICAL").scoperte);
      expect(voce("alta-criticita-scoperte")?.valore ?? 0).toBe(di("HIGH").scoperte);
      const h = voce("alta-criticita-senza-successore");
      if (h) expect(h.titolo).toContain(alta);
    }
  });

  it("le aree filtrano le lenti", async () => {
    const r = await chiedi("federica.marchetti@rtl-bank.org", "assenze");
    const b = r.json() as Quadro;
    for (const i of b.insight) expect(["assenze"]).toContain(i.area);
  });
});
