/**
 * apps/api/test/approvatore-persona.integration.test.ts — giro 1 del ragionamento, voce G1-13.
 *
 * Chi approva ferie e note spese di una persona deve poterla vedere. Prima l'approvatore era il
 * titolare della posizione a cui la persona riporta (albero delle posizioni), anche quando quel
 * capo non guidava nessuna unità sopra la persona e quindi, per l'albero delle unità che decide
 * la visibilità (ADR-0036), non la vedeva: misurato, 35 approvatori su 154 (RT-01).
 *
 * La regola nuova (`findPersonApproverUserId`): il capo per riporto resta l'approvatore se guida
 * un'unità della catena della persona; altrimenti approva il capo d'unità più vicino salendo.
 *
 * L'oracolo è scritto qui in SQL dall'albero delle unità, a partire dalla persona scelta: il caso
 * da provare è proprio quello in cui i due alberi non coincidono. Se il dato di oggi non ha
 * nessuna persona così, la prova si salta dicendolo, invece di passare in silenzio.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { isRealPerson } from "../scripts/derive-access.mjs";
import { findDirectManagerUserId, findPersonApproverUserId } from "../src/modules/time-off/repository.js";
import type { MeRequestSubmitted } from "@heuresys/shared";

/**
 * Le persone il cui capo per riporto NON guida nessuna unità attiva della loro catena, con il capo
 * d'unità più vicino salendo (attivo, diverso dalla persona). Una riga per persona.
 */
const DIVERGENTI = `
  WITH RECURSIVE base AS (
    SELECT upa.user_position_assignment_user_id AS uid, p.position_organization_unit_id AS ou0
      FROM sys.sys_user_position_assignments upa
      JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
     WHERE upa.user_position_assignment_status = 'ACTIVE'
       AND upa.user_position_assignment_kind = 'PRIMARY'
  ), catena AS (
    SELECT uid, ou0 AS ou, 0 AS depth FROM base
    UNION ALL
    SELECT c.uid, o.organization_unit_parent_id, c.depth + 1
      FROM catena c JOIN sys.sys_organization_units o ON o.organization_unit_id = c.ou
     WHERE o.organization_unit_parent_id IS NOT NULL AND c.depth < 64
  ), capi AS (
    SELECT c.uid, o.organization_unit_manager_user_id AS capo, c.depth
      FROM catena c
      JOIN sys.sys_organization_units o ON o.organization_unit_id = c.ou AND o.organization_unit_is_active
      JOIN sys.sys_users m ON m.user_id = o.organization_unit_manager_user_id AND m.user_status = 'ACTIVE'
     WHERE o.organization_unit_manager_user_id <> c.uid
  ), per_riporto AS (
    SELECT DISTINCT ON (upa.user_position_assignment_user_id)
           upa.user_position_assignment_user_id AS uid, mgr.user_position_assignment_user_id AS capo
      FROM sys.sys_user_position_assignments upa
      JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
      JOIN sys.sys_user_position_assignments mgr
        ON mgr.user_position_assignment_position_id = p.position_reports_to_position_id
       AND mgr.user_position_assignment_status = 'ACTIVE'
     WHERE upa.user_position_assignment_status = 'ACTIVE'
       AND upa.user_position_assignment_kind = 'PRIMARY'
       AND mgr.user_position_assignment_user_id <> upa.user_position_assignment_user_id
     ORDER BY upa.user_position_assignment_user_id, (mgr.user_position_assignment_kind = 'PRIMARY') DESC
  )
  SELECT r.uid, u.user_email AS email, r.capo AS per_riporto,
         (SELECT k.capo FROM capi k WHERE k.uid = r.uid ORDER BY k.depth LIMIT 1) AS atteso
    FROM per_riporto r
    JOIN sys.sys_users u ON u.user_id = r.uid AND u.user_status = 'ACTIVE'
   WHERE NOT EXISTS (SELECT 1 FROM capi k WHERE k.uid = r.uid AND k.capo = r.capo)
     AND EXISTS (SELECT 1 FROM capi k WHERE k.uid = r.uid)
   ORDER BY u.user_email`;

interface Divergente { uid: string; email: string; per_riporto: string; atteso: string }

let suite: TestApp;
let casi: Divergente[] = [];

beforeAll(async () => {
  suite = await buildTestApp();
  casi = (await pool.query<Divergente>(DIVERGENTI)).rows;
}, 60_000);

afterAll(async () => {
  await suite.app.close();
  await closePool();
});

describe("G1-13 — approva chi può vedere la persona", () => {
  it("quando il capo per riporto non guida la catena, approva il capo d'unità più vicino", async (ctx) => {
    if (casi.length === 0) {
      ctx.skip("nessuna persona il cui capo per riporto sia fuori dalla sua catena di unità: il caso divergente oggi non esiste nel dato");
      return;
    }
    for (const c of casi) {
      // Premessa: è davvero il caso divergente, il vecchio approvatore era un altro.
      expect(await findDirectManagerUserId(pool, c.uid), c.email).toBe(c.per_riporto);
      expect(c.atteso, c.email).not.toBe(c.per_riporto);
      expect(await findPersonApproverUserId(pool, c.uid), c.email).toBe(c.atteso);
    }
  });

  it("la stessa regola arriva al passo di approvazione di una nota spese vera", async (ctx) => {
    // Serve un caso divergente in cui la persona e il suo approvatore possano autenticarsi.
    let scelto: Divergente | undefined;
    for (const c of casi) {
      if (isRealPerson(c.email)) continue;
      const ok = await pool.query<{ email: string }>(
        `SELECT u.user_email AS email FROM sys.sys_users u
          WHERE u.user_id = ANY($1::uuid[])
            AND EXISTS (SELECT 1 FROM sys.sys_auth_mfa_factors f WHERE f.auth_mfa_factor_user_id = u.user_id)`,
        [[c.uid, c.atteso]]);
      if (ok.rows.length === 2 && ok.rows.every((r) => !isRealPerson(r.email))) { scelto = c; break; }
    }
    if (!scelto) {
      ctx.skip("nessun caso divergente con persona e approvatore autenticabili: la prova dal vivo non si può fare oggi");
      return;
    }
    const login = await loginRaw(suite.app, scelto.email, TEST_PERSONA_PASSWORD);
    const cookie = login.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    const csrf = (login.json() as { csrfToken: string }).csrfToken;
    const r = await suite.app.inject({
      method: "POST", url: "/v1/me/requests",
      headers: { cookie, "x-csrf-token": csrf },
      payload: { kind: "NOTA_SPESE", expenseDate: "2026-11-30", category: "TRASFERTA", amountEur: 12.5, description: "Treno, prova G1-13" },
    });
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    const b = r.json() as MeRequestSubmitted;
    const passi = await pool.query<{ u: string }>(
      `SELECT approval_step_approver_user_id AS u FROM sys.sys_approval_steps WHERE approval_step_request_id = $1`,
      [b.approvalRequestId]);
    expect(passi.rows.map((x) => x.u)).toEqual([scelto.atteso]);
  });
});
