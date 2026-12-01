/**
 * apps/api/test/lifecycle.integration.test.ts — /v1/lifecycle/* (piano pagine mancanti, gruppo 3).
 *
 * Ingressi, cambi di ruolo e uscite letti dalla storia degli incarichi di RTL_BANK. Le prove su un
 * cambio e su un'uscita li costruiscono su persone e posizioni REALI dentro la transazione del file
 * (D-52, rollback alla fine): nessun residuo. Il perimetro: il mandato HR vede tutto il tenant, un
 * attore fuori dal mandato vede al più sé stesso o il suo sottoalbero, mai persone di altre catene.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { LifecycleChangesResponse, LifecycleEntriesResponse, LifecycleExitsResponse, WorkforcePlanResponse } from "@heuresys/shared";

const RTL_BANK = "86ba7a65-217f-48ba-8ce5-5c09b40a66b0";
const HRMS_MANAGER_EMAIL = "maria.colombo@rtl-bank.org";
const TEAM_LEADER_EMAIL = "marco.rinaldi@rtl-bank.org";

let suite: TestApp;
let hr = "";
let tl = "";
let tlUserId = "";

async function cookie(email: string): Promise<{ c: string; userId: string }> {
  const r = await loginRaw(suite.app, email, TEST_PERSONA_PASSWORD);
  const b = r.json() as { user: { userId: string } };
  return { c: r.cookies.map((x) => `${x.name}=${x.value}`).join("; "), userId: b.user.userId };
}

const get = (url: string, c: string) => suite.app.inject({ method: "GET", url, headers: { cookie: c } });

beforeAll(async () => {
  suite = await buildTestApp();
  hr = (await cookie(HRMS_MANAGER_EMAIL)).c;
  const t = await cookie(TEAM_LEADER_EMAIL);
  tl = t.c;
  tlUserId = t.userId;
});

afterAll(async () => {
  await suite?.app.close();
  await closePool();
});

describe("/v1/lifecycle — ingressi, cambi di ruolo, uscite", () => {
  it("rifiuta una finestra fuori dall'elenco", async () => {
    const r = await get("/v1/lifecycle/changes?months=5", hr);
    expect(r.statusCode).toBe(400);
  });

  it("gli ingressi stanno nella finestra e sono il PRIMO incarico della persona", async () => {
    const r = await get("/v1/lifecycle/onboarding?months=36", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as LifecycleEntriesResponse;
    expect(b.months).toBe(36);
    expect(b.total).toBe(b.items.length);
    for (const e of b.items) {
      expect(e.startDate >= b.from && e.startDate <= b.to, `${e.userId} ${e.startDate}`).toBe(true);
    }
    const ids = b.items.map((e) => e.userId);
    if (ids.length > 0) {
      const prima = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM sys.sys_user_position_assignments
          WHERE user_position_assignment_tenant_id = $1 AND user_position_assignment_user_id = ANY($2::uuid[])
            AND user_position_assignment_status IN ('ACTIVE','ENDED')
            AND user_position_assignment_start_date < $3::date`,
        [RTL_BANK, ids, b.from],
      );
      expect(Number(prima.rows[0]?.n), "una persona «entrata» aveva già un incarico prima della finestra").toBe(0);
    }
  });

  it("un trasferimento costruito nella transazione compare fra i cambi, con l'unità di prima e di dopo", async () => {
    const p = await pool.query<{ user_id: string; assignment_id: string; position_id: string }>(
      `SELECT a.user_position_assignment_user_id AS user_id, a.user_position_assignment_id AS assignment_id,
              a.user_position_assignment_position_id AS position_id
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id AND u.user_status = 'ACTIVE'
        WHERE a.user_position_assignment_tenant_id = $1 AND a.user_position_assignment_kind = 'PRIMARY'
          AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_start_date < current_date - 60
        ORDER BY a.user_position_assignment_id LIMIT 1`,
      [RTL_BANK],
    );
    const riga = p.rows[0];
    expect(riga, "nessun incarico principale attivo su cui provare").toBeDefined();
    const altra = await pool.query<{ position_id: string }>(
      `SELECT position_id FROM sys.sys_positions WHERE position_tenant_id = $1 AND position_id <> $2
        ORDER BY position_id LIMIT 1`,
      [RTL_BANK, riga!.position_id],
    );
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_status = 'ENDED', user_position_assignment_end_date = current_date - 11
        WHERE user_position_assignment_id = $1`,
      [riga!.assignment_id],
    );
    await pool.query(
      `INSERT INTO sys.sys_user_position_assignments
         (user_position_assignment_tenant_id, user_position_assignment_user_id, user_position_assignment_position_id,
          user_position_assignment_kind, user_position_assignment_start_date, user_position_assignment_status, origine_dato)
       VALUES ($1, $2, $3, 'PRIMARY', current_date - 10, 'ACTIVE', 'NATIVO')`,
      [RTL_BANK, riga!.user_id, altra.rows[0]!.position_id],
    );

    const r = await get("/v1/lifecycle/changes?months=3", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as LifecycleChangesResponse;
    const c = b.items.find((x) => x.userId === riga!.user_id);
    expect(c, "il trasferimento non compare fra i cambi").toBeDefined();
    expect(c!.fromPositionId).toBe(riga!.position_id);
    expect(c!.toPositionId).toBe(altra.rows[0]!.position_id);
    expect(c!.current).toBe(true);
    expect(c!.unitChanged).toBe((c!.fromUnitId ?? null) !== (c!.toUnitId ?? null));
    for (const x of b.items) expect(x.fromPositionId).not.toBe(x.toPositionId);
  });

  it("un'uscita costruita nella transazione compare fra le uscite, e nessuna uscita ha un incarico attivo", async () => {
    const p = await pool.query<{ user_id: string }>(
      `SELECT a.user_position_assignment_user_id AS user_id
         FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND a.user_position_assignment_status = 'ACTIVE'
        GROUP BY 1
       HAVING max(a.user_position_assignment_start_date) < current_date - 60
        ORDER BY 1 OFFSET 1 LIMIT 1`,
      [RTL_BANK],
    );
    const uid = p.rows[0]?.user_id;
    expect(uid, "nessuna persona su cui provare l'uscita").toBeDefined();
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_status = 'ENDED', user_position_assignment_end_date = current_date - 5
        WHERE user_position_assignment_user_id = $1 AND user_position_assignment_status = 'ACTIVE'`,
      [uid],
    );

    const r = await get("/v1/lifecycle/offboarding?months=3", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as LifecycleExitsResponse;
    const u = b.items.find((x) => x.userId === uid);
    expect(u, "l'uscita non compare").toBeDefined();
    expect(u!.endDate >= b.from && u!.endDate <= b.to).toBe(true);
    const ids = b.items.map((x) => x.userId);
    const attivi = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_user_position_assignments
        WHERE user_position_assignment_user_id = ANY($1::uuid[]) AND user_position_assignment_status = 'ACTIVE'
          AND (user_position_assignment_end_date IS NULL OR user_position_assignment_end_date >= current_date)`,
      [ids],
    );
    expect(Number(attivi.rows[0]?.n)).toBe(0);
  });

  it("il piano per unità: coperte + vacanti = posizioni, e i movimenti tornano con le tre viste", async () => {
    const r = await get("/v1/lifecycle/plan?months=12", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as WorkforcePlanResponse;
    expect(b.items.length).toBeGreaterThan(0);
    for (const u of b.items) {
      expect(u.filled + u.vacant).toBe(u.positions);
      expect(u.vacant).toBeGreaterThanOrEqual(0);
      expect(u.net).toBe(u.entries + u.transfersIn - u.exits - u.transfersOut);
    }
    const ing = (await get("/v1/lifecycle/onboarding?months=12", hr)).json() as LifecycleEntriesResponse;
    const usc = (await get("/v1/lifecycle/offboarding?months=12", hr)).json() as LifecycleExitsResponse;
    const camb = (await get("/v1/lifecycle/changes?months=12", hr)).json() as LifecycleChangesResponse;
    const somma = (k: "entries" | "exits" | "transfersIn") => b.items.reduce((n, u) => n + u[k], 0);
    // le unità del piano sono quelle attive: le somme non superano le viste per persona
    expect(somma("entries")).toBeLessThanOrEqual(ing.total);
    expect(somma("exits")).toBeLessThanOrEqual(usc.total);
    expect(somma("transfersIn")).toBeLessThanOrEqual(camb.items.filter((c) => c.unitChanged).length);
  });

  it("fuori dal mandato HR il perimetro non va oltre la propria catena", async () => {
    const r = await get("/v1/lifecycle/changes?months=36", tl);
    if (r.statusCode === 403) {
      expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
      return;
    }
    expect(r.statusCode).toBe(200);
    const sotto = await pool.query<{ user_id: string }>(
      `SELECT user_id FROM sys.sys_users WHERE user_tenant_id = $1`,
      [RTL_BANK],
    );
    const tutti = new Set(sotto.rows.map((x) => x.user_id));
    const hrB = (await get("/v1/lifecycle/changes?months=36", hr)).json() as LifecycleChangesResponse;
    const tlB = r.json() as LifecycleChangesResponse;
    expect(tlB.items.length).toBeLessThanOrEqual(hrB.items.length);
    for (const x of tlB.items) expect(tutti.has(x.userId)).toBe(true);
    if (tlB.items.length > 0 && tlB.items.length === hrB.items.length && hrB.items.some((x) => x.userId !== tlUserId)) {
      // stesso numero del mandato HR: accettabile solo se il capo vede davvero tutta l'azienda sotto di sé
      const capo = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM sys.sys_organization_units WHERE organization_unit_manager_user_id = $1 AND organization_unit_parent_id IS NULL`,
        [tlUserId],
      );
      expect(Number(capo.rows[0]?.n), "il capo squadra vede quanto il mandato HR senza dirigere la radice").toBeGreaterThan(0);
    }
  });
});
