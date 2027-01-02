/**
 * apps/api/test/tenant-import-assunzione-futura.integration.test.ts — chi è importato con una data di assunzione
 * che deve ancora venire prende posizione e accessi da quel giorno, non dal giorno della firma.
 *
 * Il difetto: l'importazione apriva subito l'incarico, ACTIVE, con una data d'inizio futura.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool, withTransaction } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import { oggiARoma } from "../src/lib/date-only.js";
import { messaggioDellAvviso } from "../src/lib/notifications/messaggi.js";
import { applyPositionAssignment } from "../src/modules/approvals/effects/position-assignment.js";
import { applyTenantImportRun, TENANT_IMPORT_RUN, type EsitoIniezione } from "../src/modules/approvals/effects/tenant-import-run.js";
import { applicaIncarichiProgrammati } from "../src/modules/approvals/incarichi-programmati.js";
import type { ApprovalRequestRow } from "../src/modules/approvals/repository.js";
import { posizioniScoperte } from "../src/modules/agent-signals/repository.js";
import { qualitaService } from "../src/modules/dashboard/qualita.js";
import { LENTI } from "../src/modules/quadro/lenti.js";
import { leggiRisoluzione } from "../src/modules/quadro/risoluzione.js";
import { tenantImportRunsService } from "../src/modules/tenant-import-runs/service.js";
import { decisioniInAttesa } from "../src/modules/user-position-assignments/repository.js";
import { platformAdmin } from "./helpers/actors.js";
import { costruisciAziendaP4, righeDelCliente, type AziendaDiProvaP4 } from "./helpers/azienda-di-prova-p4.js";

const MARCA = `P4F-${Date.now()}`;
const GIORNO = oggiARoma(10);
let az: AziendaDiProvaP4;
let attore: ActorContext;
let esito: EsitoIniezione;
let corsa = "";
let prima = 0;

const senzaPosizione = async () =>
  Number((await pool.query<{ n: string }>(
    `SELECT violazioni AS n FROM sys.fn_organization_integrity_violations() WHERE regola = 'persone attive senza posizione'`)).rows[0]!.n);

const incarichi = async (positionId: string) =>
  (await pool.query<{ stato: string; dal: string; origine: string; corsa: string | null }>(
    `SELECT a.user_position_assignment_status AS stato, to_char(a.user_position_assignment_start_date, 'YYYY-MM-DD') AS dal,
            a.origine_dato AS origine, a.user_position_assignment_metadata ->> 'tenantImportRunId' AS corsa
       FROM sys.sys_user_position_assignments a JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
      WHERE a.user_position_assignment_position_id = $1 AND u.user_type = 'STANDARD'`,
    [positionId],
  )).rows;

/** Le mancanze che la piattaforma vede nell'azienda di prova. */
async function mancanze() {
  const hr: ActorContext = { userId: attore.userId, tenantId: az.tenantId, roles: ["HRMS_MANAGER"] };
  const qualita = (await qualitaService.panoramica(hr)).misure.find((m) => m.code === "persone-con-posizione")!.anomalie;
  const lente = LENTI.find((l) => l.chiave === "persone-senza-posizione")!;
  const quadro = (await pool.query<{ valore: number }>(lente.sql, [[az.tenantId], null])).rows[0]!.valore;
  const elenco = (await leggiRisoluzione(hr, lente.chiave, "it"))!.elementi.map((e) => e.etichetta);
  const mie = [az.posizioni.capo, az.posizioni.extra];
  const scoperte = (await posizioniScoperte(pool, -1)).map((p) => p.position_id).filter((id) => mie.includes(id));
  return { qualita, quadro, elenco, scoperte };
}

/** Una fonte nuova con queste righe, e la sua corsa aperta. */
async function apri(nome: string, rows: ReturnType<typeof righeDelCliente>) {
  const { source } = await tenantImportRunsService.registraFonte(attore, { name: `${nome} ${MARCA}`, rows, metadata: {} });
  return tenantImportRunsService.apriCorsa(attore, { sourceExportId: source.sourceExportId, tenantId: az.tenantId });
}

/** La corsa firmata dalla piattaforma, che sta in un'altra azienda: la richiesta è di ieri, la firma di adesso. */
async function firma(runId: string): Promise<EsitoIniezione> {
  const q = await pool.query<{ id: string; creata: Date }>(
    `INSERT INTO sys.sys_approval_requests (approval_request_tenant_id, approval_request_title, approval_request_status,
                                            approval_request_resource_type, approval_request_resource_id, created_by, created_at)
     VALUES ($1, 'prova importazione', 'APPLIED', $2, $3, $4, now() - interval '1 day') RETURNING approval_request_id AS id, created_at AS creata`,
    [attore.tenantId, TENANT_IMPORT_RUN, runId, attore.userId]);
  const { id, creata } = q.rows[0]!;
  await pool.query(
    `INSERT INTO sys.sys_approval_steps (approval_step_request_id, approval_step_tenant_id, approval_step_approver_user_id,
                                         approval_step_status, approval_step_decided_by, approval_step_decided_at, created_at)
     VALUES ($1, $2, $3, 'APPROVED', $3, now(), $4)`, [id, attore.tenantId, attore.userId, creata]);
  return withTransaction((client) => applyTenantImportRun(client, {
    approvalRequestId: id, resourceId: runId, resourceType: TENANT_IMPORT_RUN, createdBy: attore.userId, createdAt: creata.toISOString(),
  } as ApprovalRequestRow));
}

/** Le richieste nate per gli incarichi che aspettano, con il loro passo. */
const richieste = async () =>
  (await pool.query<{ id: string; inOrdine: boolean; firmatario: string; firma: string | null }>(
    `SELECT q.approval_request_id AS id, s.approval_step_decided_by AS firmatario, s.approval_step_decided_by_snapshot AS firma,
            q.approval_request_resolved_at > q.created_at AND s.approval_step_decided_at > s.created_at AS "inOrdine"
       FROM sys.sys_approval_requests q JOIN sys.sys_approval_steps s ON s.approval_step_request_id = q.approval_request_id
      WHERE q.approval_request_tenant_id = $1 AND q.approval_request_resource_type = 'USER_POSITION_ASSIGNMENT'
      ORDER BY q.approval_request_title`, [az.tenantId])).rows;

beforeAll(async () => {
  // i conteggi del rito sono esatti: le decisioni che il database ha già non c'entrano
  await pool.query(
    `UPDATE sys.sys_user_position_assignments SET user_position_assignment_metadata = user_position_assignment_metadata - 'programmato'
      WHERE user_position_assignment_metadata ? 'programmato'`,
  );
  await pool.query(
    `UPDATE sys.sys_approval_requests SET approval_request_metadata = approval_request_metadata - 'programmata'
      WHERE approval_request_metadata ? 'programmata'`,
  );
  az = await costruisciAziendaP4(pool, MARCA);
  const admin = await platformAdmin();
  attore = { userId: admin.userId, tenantId: admin.tenantId, roles: ["PLATFORM_ADMIN"] };
  prima = await senzaPosizione();
  const [anna, bruno, carla] = righeDelCliente(az, MARCA);
  corsa = (await apri("Assunzioni", [anna!, { ...bruno!, hire_date: GIORNO }, { ...carla!, hire_date: GIORNO }])).runId;
  esito = await firma(corsa);
}, 120_000);

afterAll(async () => {
  await closePool();
});

describe("importare chi sarà assunto più avanti", () => {
  it("la persona entra, l'incarico aspetta; chi è già assunto lo prende subito", async () => {
    expect(esito).toMatchObject({ iniettate: 3, programmate: 2, segnapostiSostituiti: 1 });
    expect(await incarichi(az.posizioni.dg)).toEqual([{ stato: "ACTIVE", dal: "2021-03-15", origine: "IMPORT", corsa }]);
    expect(await incarichi(az.posizioni.extra), "nessun incarico prima del giorno").toEqual([]);
  });

  it("chi aspetta non è una persona dimenticata, e la decisione viene dopo la domanda", async () => {
    expect(await senzaPosizione(), "persone attive senza posizione").toBe(prima);
    const nate = await richieste();
    expect(nate).toHaveLength(2);
    for (const r of nate) expect(r).toMatchObject({ inOrdine: true, firmatario: attore.userId, firma: expect.stringContaining("@") });
  });

  it("né la persona né il posto risultano mancanti: qualità dei dati, quadro e segnale di posizione scoperta", async () => {
    await pool.query(
      `INSERT INTO sys.sys_user_contracts (user_contract_user_id, user_contract_tenant_id)
       SELECT user_id, user_tenant_id FROM sys.sys_users WHERE user_tenant_id = $1 AND user_type = 'STANDARD'`, [az.tenantId]);
    expect(await mancanze()).toEqual({ qualita: 0, quadro: 0, elenco: [], scoperte: [] });
  });

  it("si vede sulla posizione e si può annullare, come ogni decisione in attesa", async () => {
    expect(await decisioniInAttesa(pool, az.tenantId, { positionId: az.posizioni.extra })).toMatchObject([
      { action: "ASSIGN", userDisplayName: "Bianchi, Carla", date: GIORNO, kind: "PRIMARY", canCancel: true },
    ]);
  });

  it("la posizione è presa: un'altra estrazione non ci mette nessuno", async () => {
    const elena = { ...righeDelCliente(az, MARCA)[4]!, position_code: az.codici.extra };
    const altra = await apri("Seconda estrazione", [elena]);
    expect(altra.referto).toMatchObject({ persone: 1, escluse: 1 });
    expect(altra.candidates?.[0]?.validations.find((v) => v.ruleCode === "POSITION_VACANT")).toMatchObject({
      status: "FAILED", message: expect.stringContaining(`dal ${GIORNO}`),
    });
  });

  it("annullata prima del giorno, non si fa: il posto del segnaposto resta libero e chi ha firmato lo sa", async () => {
    const [attesa] = await decisioniInAttesa(pool, az.tenantId, { positionId: az.posizioni.capo });
    await withTransaction((client) => applyPositionAssignment(client, {
      approvalRequestId: "00000000-0000-0000-0000-000000000000", tenantId: az.tenantId, createdAt: new Date().toISOString(),
      metadata: { action: "CANCEL", scheduledRequestId: attesa!.approvalRequestId },
    } as unknown as ApprovalRequestRow));
    expect(await decisioniInAttesa(pool, az.tenantId, { positionId: az.posizioni.capo })).toEqual([]);
    expect(await incarichi(az.posizioni.capo)).toEqual([]);
    expect(await mancanze(), "adesso manca davvero").toEqual({
      qualita: 1, quadro: 1, elenco: [expect.stringContaining("Neri")], scoperte: [az.posizioni.capo] });
    const avvisi = await pool.query<{ oggetto: string; corpo: string }>(
      `SELECT notification_subject AS oggetto, notification_body AS corpo FROM sys.sys_inbox_notifications
        WHERE notification_action_url = $1 AND notification_user_id = $2`, [`/approvals/${attesa!.approvalRequestId}`, attore.userId]);
    expect(avvisi.rows).toHaveLength(1);
    expect(messaggioDellAvviso("SYSTEM", avvisi.rows[0]!.oggetto, avvisi.rows[0]!.corpo)?.code).toBe("ASSIGNMENT_CANCELLED_ANNULLATA");
  });

  it("quel giorno l'incarico si apre, e resta scritto che viene dall'importazione", async () => {
    expect(await applicaIncarichiProgrammati(oggiARoma(9))).toEqual({ trovati: 0, applicati: 0, falliti: 0 });
    expect(await applicaIncarichiProgrammati(GIORNO)).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect(await incarichi(az.posizioni.extra)).toEqual([{ stato: "ACTIVE", dal: GIORNO, origine: "IMPORT", corsa }]);
    expect(await applicaIncarichiProgrammati(GIORNO), "rilanciato non fa niente").toEqual({ trovati: 0, applicati: 0, falliti: 0 });
  });
});
