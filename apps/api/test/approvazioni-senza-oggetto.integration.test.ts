/**
 * apps/api/test/approvazioni-senza-oggetto.integration.test.ts — una richiesta su un fascicolo che non c'è più si
 * chiude da sola, con il perché; le altre restano dove sono.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import { messaggioDellAvviso } from "../src/lib/notifications/messaggi.js";
import { decisioneSenzaEffetto } from "../src/modules/approvals/effects/position-assignment.js";
import { chiudiRichiesteSenzaOggetto } from "../src/modules/approvals/senza-oggetto.js";

let tenantId = "";
let approvatore = "";

async function richiesta(tipo: string, oggetto: string | null): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO sys.sys_approval_requests (approval_request_tenant_id, approval_request_title, approval_request_status,
       approval_request_resource_type, approval_request_resource_id, created_by)
     VALUES ($1, 'prova senza oggetto', 'PENDING', $2, $3, $4) RETURNING approval_request_id AS id`, [tenantId, tipo, oggetto, approvatore]);
  await pool.query(
    `INSERT INTO sys.sys_approval_steps (approval_step_request_id, approval_step_tenant_id, approval_step_approver_user_id, approval_step_status)
     VALUES ($1, $2, $3, 'PENDING')`, [r.rows[0]!.id, tenantId, approvatore]);
  return r.rows[0]!.id;
}
const stato = async (id: string) => (await pool.query<{ richiesta: string; passo: string; deciso: string | null; m: Record<string, unknown> }>(
  `SELECT q.approval_request_status AS richiesta, s.approval_step_status AS passo, s.approval_step_decided_by AS deciso, q.approval_request_metadata AS m
     FROM sys.sys_approval_requests q JOIN sys.sys_approval_steps s ON s.approval_step_request_id = q.approval_request_id
    WHERE q.approval_request_id = $1`, [id])).rows[0]!;

beforeAll(async () => {
  const u = await pool.query<{ u: string; t: string }>(
    `SELECT user_id AS u, user_tenant_id AS t FROM sys.sys_users WHERE user_status = 'ACTIVE' AND user_tenant_id IS NOT NULL ORDER BY 1 LIMIT 1`);
  approvatore = u.rows[0]!.u;
  tenantId = u.rows[0]!.t;
  await chiudiRichiesteSenzaOggetto(); // quelle che il database ha già non c'entrano con i conteggi
});

afterAll(async () => {
  await closePool();
});

describe("le richieste su un fascicolo che non c'è più", () => {
  it("si chiudono una volta sola, con il motivo e senza un decisore inventato", async () => {
    const orfane = [await richiesta("TENANT_BLUEPRINT_APPROVAL", randomUUID()), await richiesta("TENANT_BLUEPRINT_APPLICATION", randomUUID())];
    // approvata e mai applicata: applicarla finirebbe in un errore, per sempre
    await pool.query(`UPDATE sys.sys_approval_requests SET approval_request_status = 'APPROVED' WHERE approval_request_id = $1`, [orfane[1]]);
    expect(await chiudiRichiesteSenzaOggetto()).toBe(2);
    for (const id of orfane) {
      const s = await stato(id);
      expect(s).toMatchObject({ richiesta: "REJECTED", passo: "SKIPPED", deciso: null });
      const perche = decisioneSenzaEffetto(s.m)!;
      expect(messaggioDellAvviso("SYSTEM", perche.oggetto, perche.motivo)).toEqual({ code: "REQUEST_SUBJECT_GONE", params: {} });
    }
    expect(await chiudiRichiesteSenzaOggetto(), "rilanciato non fa niente").toBe(0);
  });

  it("le altre restano in attesa: il fascicolo c'è, o il tipo non è un fascicolo", async () => {
    const v = await pool.query<{ id: string }>(`SELECT tenant_blueprint_version_id AS id FROM sys.sys_tenant_blueprint_versions LIMIT 1`);
    expect(v.rows[0], "almeno una versione di fascicolo").toBeDefined();
    const vive = [await richiesta("TENANT_BLUEPRINT_APPROVAL", v.rows[0]!.id), await richiesta("TENANT_BLUEPRINT_APPROVAL", null),
      await richiesta("TRAINING_INITIATIVE", randomUUID())];
    expect(await chiudiRichiesteSenzaOggetto()).toBe(0);
    for (const id of vive) expect(await stato(id)).toMatchObject({ richiesta: "PENDING", passo: "PENDING" });
  });
});
