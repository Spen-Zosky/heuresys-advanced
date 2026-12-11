/**
 * apps/api/test/dashboard-qualita.integration.test.ts
 *
 * La salute dei dati della Panoramica (6/12/2026): GET /v1/dashboard/qualita e il dettaglio.
 * Le prove confrontano la risposta con conteggi indipendenti fatti qui, mai con numeri scritti
 * (il database della CI è un clone congelato). Legge come HRMS_MANAGER, che ha
 * dashboard_company:view; un altro tenant è negato; un dettaglio sconosciuto è 404.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { DashboardQualitaDettaglioResponse, DashboardQualitaResponse } from "@heuresys/shared";

const MANDATO_HR = "valentina.conti@rtl-bank.org";

let suite: TestApp;
let cookie = "";
let tenantId = "";
let q: DashboardQualitaResponse;

describe("/v1/dashboard/qualita integration", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    const r = await loginRaw(suite.app, MANDATO_HR, TEST_PERSONA_PASSWORD);
    cookie = r.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    const u = await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_email = $1`, [MANDATO_HR]);
    tenantId = u.rows[0]!.t;
    const res = await suite.app.inject({ method: "GET", url: "/v1/dashboard/qualita", headers: { cookie } });
    expect(res.statusCode).toBe(200);
    q = res.json() as DashboardQualitaResponse;
  });
  afterAll(async () => {
    await suite.app.close();
    await closePool();
  });

  it("legge il tenant della persona, con i quattro assi", () => {
    expect(q.tenantId).toBe(tenantId);
    expect(q.assi.map((a) => a.asse)).toEqual(["COMPLETEZZA", "COERENZA", "FRESCHEZZA", "AGENTI"]);
  });

  it("le posizioni con titolare coincidono con un conteggio indipendente", async () => {
    const m = q.misure.find((x) => x.code === "posizioni-con-titolare")!;
    const r = await pool.query<{ tot: number; buone: number }>(
      `SELECT count(*)::int AS tot,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                 WHERE a.user_position_assignment_position_id = p.position_id
                   AND a.user_position_assignment_status = 'ACTIVE'
                   AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= current_date)))::int AS buone
         FROM sys.sys_positions p WHERE p.position_tenant_id = $1 AND p.position_is_active`, [tenantId],
    );
    expect(m.totale).toBe(r.rows[0]!.tot);
    expect(m.buone).toBe(r.rows[0]!.buone);
    expect(m.anomalie).toBe(m.totale - m.buone);
  });

  it("ogni percento è buone su totale, e null quando non c'è niente da misurare", () => {
    for (const m of q.misure) {
      if (m.totale === 0) expect(m.percento).toBeNull();
      else expect(m.percento).toBeCloseTo((m.buone / m.totale) * 100, 0);
    }
  });

  it("il dettaglio di una misura con anomalie ha tante righe quante ne dice la misura", async () => {
    const m = q.misure.find((x) => x.dettaglio !== null && x.asse === "COMPLETEZZA");
    if (!m) return; // un tenant completo non ha dettagli da aprire
    const res = await suite.app.inject({ method: "GET", url: `/v1/dashboard/qualita/dettaglio/${m.dettaglio}`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    const d = res.json() as DashboardQualitaDettaglioResponse;
    expect(d.totale).toBe(m.anomalie);
    expect(d.link.length).toBe(d.righe.length);
  });

  it("un altro tenant è negato, un dettaglio sconosciuto non esiste", async () => {
    const altro = await pool.query<{ t: string }>(`SELECT tenant_id AS t FROM sys.sys_tenancies WHERE tenant_id <> $1 LIMIT 1`, [tenantId]);
    if (altro.rows[0]) {
      const r = await suite.app.inject({ method: "GET", url: `/v1/dashboard/qualita?tenantId=${altro.rows[0].t}`, headers: { cookie } });
      expect(r.statusCode).toBe(403);
    }
    const r2 = await suite.app.inject({ method: "GET", url: "/v1/dashboard/qualita/dettaglio/non-esiste", headers: { cookie } });
    expect(r2.statusCode).toBe(404);
  });
});
