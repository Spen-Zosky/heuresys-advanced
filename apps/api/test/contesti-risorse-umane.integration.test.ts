/**
 * apps/api/test/contesti-risorse-umane.integration.test.ts
 *
 * GET /v1/contesti/risorse-umane — la sezione «Risorse Umane» delle pagine di contesto (Enzo, 7/12/2026).
 *
 * Gli attesi si ricavano dal database con un conteggio indipendente, mai scritti a mano: la CI gira su un
 * clone congelato e un numero fisso sarebbe verde lì e rosso in produzione. Si prova anche ciò che NON si
 * vede: chi non ha nessun permesso dei contesti riceve 403, e chi vede le valutazioni mascherate non
 * riceve né il riquadro del merito né i nomi delle persone a rischio.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { unEstraneoOrganizzativo, unManagerConPosizioniAttive } from "./helpers/org-actors.js";
import { CONTESTO_RU_VALUES, type RisorseUmaneResponse } from "@heuresys/shared";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";

function ch(c: Map<string, string>) {
  return [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
}
async function login(t: TestApp, email: string): Promise<Map<string, string>> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return cookies;
}

const MANDATO_HR = "valentina.conti@rtl-bank.org";
const PIATTAFORMA = "platform-test-admin@collaudo.invalid";

let app: TestApp;
let hr: Map<string, string>;
let tenantId: string;

async function leggi(cookie: Map<string, string>, qs: string) {
  return app.app.inject({ method: "GET", url: `/v1/contesti/risorse-umane?${qs}`, headers: { cookie: ch(cookie) } });
}

beforeAll(async () => {
  app = await buildTestApp();
  hr = await login(app, MANDATO_HR);
  const u = await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_email = $1`, [MANDATO_HR]);
  tenantId = u.rows[0]!.t;
});

afterAll(async () => {
  await app.app.close();
  await closePool();
});

describe("GET /v1/contesti/risorse-umane", () => {
  it("Contesto Generale: le persone sono quelle in forza del tenant, contate qui in modo indipendente", async () => {
    const r = await leggi(hr, "contesto=generale");
    expect(r.statusCode).toBe(200);
    const b = r.json() as RisorseUmaneResponse;
    const atteso = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_users u
        WHERE u.user_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e WHERE e.user_employment_user_id = u.user_id
                           AND e.user_employment_termination_date <= ${OGGI_A_ROMA_SQL})`, [tenantId]);
    expect(b.tenantId).toBe(tenantId);
    expect(b.limitatoAllaCatena).toBe(false);
    expect(b.organico.persone).toBe(Number(atteso.rows[0]!.n));
    expect(b.azienda.persone).toBe(b.organico.persone);
    const posizioni = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_positions WHERE position_tenant_id = $1 AND position_is_active`, [tenantId]);
    expect(b.organico.posizioni).toBe(Number(posizioni.rows[0]!.n));
  });

  it("ogni contesto risponde, e nessuno conta più persone dell'azienda", async () => {
    for (const contesto of CONTESTO_RU_VALUES.filter((c) => c !== "unita")) {
      const r = await leggi(hr, `contesto=${contesto}`);
      expect(r.statusCode, contesto).toBe(200);
      const b = r.json() as RisorseUmaneResponse;
      expect(b.organico.persone, contesto).toBeLessThanOrEqual(b.azienda.persone);
      const ordine = { ALTA: 0, MEDIA: 1, INFO: 2 } as const;
      const gravita = b.scoperte.map((s) => ordine[s.gravita]);
      expect(gravita, contesto).toEqual([...gravita].sort((x, y) => x - y));
    }
  });

  it("Sede Centrale e Filiali si dividono le persone con un incarico in un'unità", async () => {
    const sede = (await leggi(hr, "contesto=sede")).json() as RisorseUmaneResponse;
    const filiali = (await leggi(hr, "contesto=filiali")).json() as RisorseUmaneResponse;
    const conUnita = await pool.query<{ n: string }>(
      `SELECT count(DISTINCT u.user_id) AS n FROM sys.sys_users u
         JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = u.user_id
              AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
              AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
         JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id AND p.position_organization_unit_id IS NOT NULL
         JOIN sys.sys_organization_units o ON o.organization_unit_id = p.position_organization_unit_id AND o.organization_unit_is_active
        WHERE u.user_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e WHERE e.user_employment_user_id = u.user_id
                           AND e.user_employment_termination_date <= ${OGGI_A_ROMA_SQL})`, [tenantId]);
    expect(sede.organico.persone + filiali.organico.persone).toBe(Number(conUnita.rows[0]!.n));
  });

  it("la scheda di un'unità conta l'unità e quelle sotto; un'unità che non esiste è 404", async () => {
    const u = await pool.query<{ id: string }>(
      `SELECT organization_unit_id AS id FROM sys.sys_organization_units
        WHERE organization_unit_tenant_id = $1 AND organization_unit_is_active AND organization_unit_type = 'DIVISION'
        ORDER BY organization_unit_name LIMIT 1`, [tenantId]);
    const id = u.rows[0]?.id;
    expect(id).toBeDefined();
    const r = await leggi(hr, `contesto=unita&unitaId=${id}`);
    expect(r.statusCode).toBe(200);
    expect((r.json() as RisorseUmaneResponse).nome).not.toBeNull();
    const assente = await leggi(hr, "contesto=unita&unitaId=00000000-0000-4000-8000-000000000000");
    expect(assente.statusCode).toBe(404);
  });

  it("chi non ha nessun permesso dei contesti riceve 403 FORBIDDEN", async () => {
    const manager = await unManagerConPosizioniAttive(pool);
    const fuori = await unEstraneoOrganizzativo(pool, manager.userId);
    const r = await leggi(await login(app, fuori.email), "contesto=generale");
    expect(r.statusCode).toBe(403);
    expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
  });

  it("il mandato di piattaforma vede le valutazioni mascherate: niente merito, niente nomi a rischio", async () => {
    const r = await leggi(await login(app, PIATTAFORMA), `contesto=generale&tenantId=${tenantId}`);
    expect(r.statusCode).toBe(200);
    const b = r.json() as RisorseUmaneResponse;
    if (b.mascherati.valutazioni) {
      expect(b.merito).toBeNull();
      expect(b.uscite.aRischio).toBeNull();
      expect(b.persone.aRischio).toBeUndefined();
      expect(b.persone.talentiARischio).toBeUndefined();
    }
    if (b.mascherati.retribuzioni) expect(b.persone.altoSottoMediana).toBeUndefined();
    expect(b.mascherati.retribuzioni || b.mascherati.valutazioni).toBe(true);
  });

  it("la scheda di un'unità senza cliente dichiarato legge il cliente dell'unità", async () => {
    const u = await pool.query<{ id: string }>(
      `SELECT organization_unit_id AS id FROM sys.sys_organization_units
        WHERE organization_unit_tenant_id = $1 AND organization_unit_is_active
        ORDER BY organization_unit_name LIMIT 1`, [tenantId]);
    const r = await leggi(await login(app, PIATTAFORMA), `contesto=unita&unitaId=${u.rows[0]!.id}`);
    expect(r.statusCode).toBe(200);
    expect((r.json() as RisorseUmaneResponse).tenantId).toBe(tenantId);
  });
});
