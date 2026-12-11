/**
 * apps/api/test/me-requests.integration.test.ts — /v1/me/requests (piano pagine mancanti, gruppo 4b).
 *
 * Le richieste della persona nascono come richieste di approvazione, senza una tabella propria. Le prove,
 * su persone vere di RTL e dentro la transazione del file (D-52, rollback alla fine): la nota spese va a
 * chi può vedere la persona (G1-13), che la vede fra le approvazioni; il certificato va ai responsabili della Direzione
 * HR; l'elenco mostra le proprie richieste e solo quelle; un corpo sbagliato e la mancanza del CSRF si
 * rifiutano.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { isRealPerson } from "../scripts/derive-access.mjs";
import { findPersonApproverUserId } from "../src/modules/time-off/repository.js";
import type { MeRequestListResponse, MeRequestSubmitted } from "@heuresys/shared";

interface S { cookies: string; csrfToken: string; userId: string }

let suite: TestApp;
let richiedente: S;
let capo: S;
let tenantId = "";

async function login(email: string): Promise<S> {
  const r = await loginRaw(suite.app, email, TEST_PERSONA_PASSWORD);
  const body = r.json() as { csrfToken: string; user: { userId: string } };
  return { cookies: r.cookies.map((c) => `${c.name}=${c.value}`).join("; "), csrfToken: body.csrfToken, userId: body.user.userId };
}

const post = (s: S, payload: Record<string, unknown>, csrf = true) =>
  suite.app.inject({
    method: "POST", url: "/v1/me/requests", payload,
    headers: csrf ? { cookie: s.cookies, "x-csrf-token": s.csrfToken } : { cookie: s.cookies },
  });
const lista = async (s: S) =>
  (await suite.app.inject({ method: "GET", url: "/v1/me/requests", headers: { cookie: s.cookies } })).json() as MeRequestListResponse;

beforeAll(async () => {
  suite = await buildTestApp();
  // Una persona e chi ne approva le richieste, entrambi con le credenziali di prova (fattore MFA
  // registrato). Giro 1 (G1-13, 8/12/2026): chi approva è chi può vedere la persona
  // (`findPersonApproverUserId`), non più il solo titolare della posizione a cui riporta. La coppia
  // si sceglie con la stessa funzione del servizio.
  const persone = await pool.query<{ id: string; email: string; tenant: string }>(
    `SELECT ru.user_id AS id, ru.user_email AS email, ru.user_tenant_id AS tenant
       FROM sys.sys_user_position_assignments upa
       JOIN sys.sys_users ru ON ru.user_id = upa.user_position_assignment_user_id
      WHERE upa.user_position_assignment_status = 'ACTIVE'
        AND upa.user_position_assignment_kind = 'PRIMARY'
        AND EXISTS (SELECT 1 FROM sys.sys_auth_mfa_factors f WHERE f.auth_mfa_factor_user_id = ru.user_id)
      ORDER BY ru.user_email`,
  );
  let scelta: { richiedente: string; capo: string; tenant: string } | undefined;
  for (const p of persone.rows) {
    if (isRealPerson(p.email)) continue;
    const approvatore = await findPersonApproverUserId(pool, p.id);
    if (!approvatore) continue;
    const m = await pool.query<{ email: string }>(
      `SELECT mu.user_email AS email FROM sys.sys_users mu
        WHERE mu.user_id = $1
          AND EXISTS (SELECT 1 FROM sys.sys_auth_mfa_factors f WHERE f.auth_mfa_factor_user_id = mu.user_id)`,
      [approvatore]);
    const em = m.rows[0]?.email;
    if (em && !isRealPerson(em)) { scelta = { richiedente: p.email, capo: em, tenant: p.tenant }; break; }
  }
  if (!scelta) throw new Error("nessuna coppia persona/approvatore con le credenziali di prova: indagare il dato, non adeguare la prova");
  tenantId = scelta.tenant;
  richiedente = await login(scelta.richiedente);
  capo = await login(scelta.capo);
}, 60_000);

afterAll(async () => {
  await suite?.app.close();
  await closePool();
});

describe("/v1/me/requests — le richieste della persona", () => {
  it("rifiuta un corpo sbagliato e la richiesta senza CSRF", async () => {
    const bad = await post(richiedente, { kind: "NOTA_SPESE", expenseDate: "2026-11-30", category: "VITTO", amountEur: -5, description: "pranzo" });
    expect(bad.statusCode).toBe(400);
    const futura = await post(richiedente, { kind: "NOTA_SPESE", expenseDate: "2099-01-01", category: "VITTO", amountEur: 5, description: "pranzo" });
    expect(futura.statusCode).toBe(400);
    const noCsrf = await post(richiedente, { kind: "RICHIESTA_GENERICA", subject: "Badge", description: "Il badge non funziona" }, false);
    expect(noCsrf.statusCode).toBe(403);
  });

  it("la nota spese va al responsabile diretto, che la vede fra le approvazioni", async () => {
    const r = await post(richiedente, { kind: "NOTA_SPESE", expenseDate: "2026-11-30", category: "TRASFERTA", amountEur: 42.5, description: "Treno per la filiale di Milano" });
    expect(r.statusCode).toBe(200);
    const b = r.json() as MeRequestSubmitted;
    expect(b.status).toBe("PENDING");
    expect(b.approverNames).toHaveLength(1);
    const mia = (await lista(richiedente)).items.find((i) => i.approvalRequestId === b.approvalRequestId);
    expect(mia?.kind).toBe("NOTA_SPESE");
    expect(mia?.amountEur).toBe(42.5);
    expect(mia?.pendingApprovers).toEqual(b.approverNames);
    const vista = await suite.app.inject({ method: "GET", url: `/v1/approvals/${b.approvalRequestId}`, headers: { cookie: capo.cookies } });
    expect(vista.statusCode).toBe(200);
    // G1-13: il passo è di chi può vedere la persona, cioè dell'approvatore risolto.
    const passi = await pool.query<{ u: string }>(
      `SELECT approval_step_approver_user_id AS u FROM sys.sys_approval_steps WHERE approval_step_request_id = $1`,
      [b.approvalRequestId]);
    expect(passi.rows.map((x) => x.u)).toEqual([capo.userId]);
  });

  it("il certificato va ai responsabili della Direzione HR, e basta uno di loro", async () => {
    const hr = await pool.query<{ n: string }>(
      `SELECT count(DISTINCT u.user_id)::text AS n
         FROM sys.sys_user_auth_roles uar
         JOIN sys.sys_auth_roles ro ON ro.auth_role_id = uar.user_auth_role_role_id AND ro.auth_role_code = 'HRMS_MANAGER'
         JOIN sys.sys_users u ON u.user_id = uar.user_auth_role_user_id
        WHERE uar.user_auth_role_revoked_at IS NULL AND u.user_tenant_id = $1 AND u.user_status = 'ACTIVE'
          AND u.user_type <> 'SERVICE' AND u.user_id <> $2`,
      [tenantId, richiedente.userId],
    );
    const r = await post(richiedente, { kind: "CERTIFICATO", certificate: "SERVIZIO" });
    if (Number(hr.rows[0]?.n) === 0) {
      // Nessun altro responsabile HR nel tenant: allora, e solo allora, la richiesta non ha destinatari.
      expect(r.statusCode).toBe(409);
      expect((r.json() as { error: { code: string } }).error.code).toBe("NO_APPROVER_RESOLVABLE");
      return;
    }
    expect(r.statusCode).toBe(200);
    const b = r.json() as MeRequestSubmitted;
    expect(b.approverNames.length).toBe(Number(hr.rows[0]?.n));
    const pol = await pool.query<{ p: string }>(
      `SELECT DISTINCT approval_step_level_policy AS p FROM sys.sys_approval_steps WHERE approval_step_request_id = $1`,
      [b.approvalRequestId],
    );
    expect(pol.rows.map((x) => x.p)).toEqual(["ANY_OF"]);
  });

  it("l'elenco mostra le proprie richieste e solo quelle", async () => {
    const mie = await lista(richiedente);
    expect(mie.totals.all).toBe(mie.items.length);
    expect(mie.items.length).toBeGreaterThan(0);
    const db = await pool.query<{ id: string }>(
      `SELECT approval_request_id AS id FROM sys.sys_approval_requests WHERE created_by = $1
          AND approval_request_resource_type IN ('EMPLOYEE_REQUEST', 'TIME_OFF_REQUEST')`,
      [richiedente.userId],
    );
    expect(new Set(mie.items.map((i) => i.approvalRequestId))).toEqual(new Set(db.rows.map((x) => x.id)));
    const delCapo = await lista(capo);
    const mieId = new Set(mie.items.map((i) => i.approvalRequestId));
    expect(delCapo.items.some((i) => mieId.has(i.approvalRequestId))).toBe(false);
  });
});
