/**
 * apps/api/test/heuresys-ai-kpi-proposta.integration.test.ts — mandato HEURESYS-AI-20261212, corsia A, O1.
 *
 * La modifica di un indicatore proposta e decisa dalla persona, applicata da un effetto deterministico
 * (`approvals/effects/kpi-definition.ts`, `approvals/kpi-proposals.ts`). Gira sul banco isolato con i tenant
 * inventati BANCO_ALFA e BANCO_BETA (`db/scripts/banco-ai/`); dove il banco non c'è, la prova lo dice e si
 * ferma (non passa per caso). Tutto dentro la transazione del file (D-52): niente resta scritto.
 *
 * Profili: Alfieri (HRMS_MANAGER, ALFA) propone e decide; Bassi (USER, ALFA) non ha kpi:update; Bertoli
 * (HRMS_MANAGER, BETA) è dell'altro tenant; l'amministratore di ALFA (TENANT_ADMIN) decide al posto di chi chiede.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "../src/db/client.js";
import { loadRolePermissionCache } from "../src/modules/auth/cache-loader.js";
import { approvalService } from "../src/modules/approvals/service.js";
import { proponiModificaKpi } from "../src/modules/approvals/kpi-proposals.js";
import { findKpiById } from "../src/modules/kpi-definitions/repository.js";
import type { ActorContext } from "../src/lib/actor.js";
import type { RoleCode } from "../src/config/constants.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";

// Il caso del decisore revoca un ruolo (sys_user_auth_roles): fuori dalla cache di sessioni (Z-251 F2).
senzaCacheDiSessione();

const ALFA = "BANCO_ALFA";
const BETA = "BANCO_BETA";

async function attore(tenantCode: string, email: string): Promise<ActorContext> {
  const r = await pool.query<{ user_id: string; tenant_id: string; ruoli: RoleCode[] }>(
    `SELECT u.user_id, t.tenant_id, array_agg(DISTINCT r.auth_role_code) AS ruoli
       FROM sys.sys_users u JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
       JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
      WHERE t.tenant_code = $1 AND u.user_email = $2 GROUP BY 1, 2`,
    [tenantCode, email],
  );
  const riga = r.rows[0];
  if (!riga) throw new Error(`${email}: profilo del banco assente`);
  return { userId: riga.user_id, tenantId: riga.tenant_id, roles: riga.ruoli };
}

let alfieri: ActorContext;
let bassi: ActorContext;
let bertoli: ActorContext;
let adminAlfa: ActorContext;
let kpiId: string;

async function nuovoKpi(): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO sys.sys_kpi_definitions (kpi_definition_tenant_id, kpi_definition_code, kpi_definition_name,
        kpi_definition_description, kpi_definition_polarity, kpi_definition_is_global)
     VALUES ($1, $2, 'Tempo medio di risposta', 'Descrizione di partenza', 'LOWER_IS_BETTER', false)
     RETURNING kpi_definition_id AS id`,
    [alfieri.tenantId, `BANCO_KPI_${Date.now()}_${Math.floor(Math.random() * 1e6)}`],
  );
  return r.rows[0]!.id;
}
const leggiKpi = async (id: string) => (await pool.query<{ descrizione: string | null; nome: string }>(
  "SELECT kpi_definition_description AS descrizione, kpi_definition_name AS nome FROM sys.sys_kpi_definitions WHERE kpi_definition_id = $1", [id],
)).rows[0]!;
async function decidi(a: ActorContext, richiestaId: string, decisione: "APPROVE" | "REJECT" = "APPROVE") {
  const d = await approvalService.getRequest(a, richiestaId);
  const passo = d.steps[0]!;
  return approvalService.decideStep(a, richiestaId, passo.approvalStepId, { decision: decisione });
}
const codice = async (p: Promise<unknown>) => { try { await p; return "OK"; } catch (e) { return (e as { code?: string }).code ?? String(e); } };

beforeAll(async () => {
  const banco = (await pool.query<{ n: string }>(
    "SELECT count(*) AS n FROM sys.sys_tenancies WHERE tenant_code IN ($1, $2)", [ALFA, BETA])).rows[0];
  if (banco?.n !== "2") throw new Error("banco HEURESYS-AI assente: questa prova gira solo su heuresys_banco_ai_<N> seminato");
  await loadRolePermissionCache();
  alfieri = await attore(ALFA, "anna.alfieri@alfa-credito.example");
  bassi = await attore(ALFA, "bruno.bassi@alfa-credito.example");
  bertoli = await attore(BETA, "carla.bertoli@beta-distribuzione.example");
  adminAlfa = await attore(ALFA, "amministrazione@alfa-credito.example");
  kpiId = await nuovoKpi();
});

describe("O1: proposta di modifica di un indicatore, decisa dalla persona, applicata in modo deterministico", () => {
  it("VERDE: proporre non scrive; decidere e applicare scrive, rilegge e lascia la ricevuta; il secondo apply è 409", async () => {
    const r = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { description: "Descrizione nuova" }, motivo: "più chiara" });
    expect(r.status).toBe("PENDING");
    expect((await leggiKpi(kpiId)).descrizione).toBe("Descrizione di partenza");
    await decidi(alfieri, r.approvalRequestId);
    const applicata = await approvalService.applyRequest(alfieri, r.approvalRequestId);
    expect(applicata.status).toBe("APPLIED");
    expect((await leggiKpi(kpiId)).descrizione).toBe("Descrizione nuova");
    const ricevuta = (await approvalService.getRequest(alfieri, r.approvalRequestId)).metadata["ricevutaKpi"] as Record<string, unknown>;
    expect(ricevuta["decisaDa"]).toBe(alfieri.userId);
    // la versione è now() del trigger: dentro la transazione del file non cambia, l'impronta sì
    expect(typeof ricevuta["versioneDopo"]).toBe("string");
    expect(ricevuta["improntaDopo"]).not.toBe(ricevuta["improntaPrima"]);
    expect(await codice(approvalService.applyRequest(alfieri, r.approvalRequestId))).toBe("NOT_APPROVED");
  });

  it("ROSSO, obsoleta: l'indicatore cambia dopo la proposta; l'apply è 409 KPI_PROPOSAL_STALE e non sovrascrive", async () => {
    const r = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { name: "Nome proposto" }, motivo: "rinomina" });
    await pool.query("UPDATE sys.sys_kpi_definitions SET kpi_definition_name = 'Cambiato da altri' WHERE kpi_definition_id = $1", [kpiId]);
    await decidi(alfieri, r.approvalRequestId);
    expect(await codice(approvalService.applyRequest(alfieri, r.approvalRequestId))).toBe("KPI_PROPOSAL_STALE");
    expect((await leggiKpi(kpiId)).nome).toBe("Cambiato da altri");
    expect((await approvalService.getRequest(alfieri, r.approvalRequestId)).status).toBe("APPROVED");
  });

  it("ROSSO, scaduta: oltre la scadenza l'apply è 409 KPI_PROPOSAL_EXPIRED", async () => {
    const r = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { formula: "a / b" }, motivo: "formula", durataMinuti: 1 });
    await pool.query(
      `UPDATE sys.sys_approval_requests SET approval_request_metadata =
         jsonb_set(approval_request_metadata, '{propostaKpi,scadeIl}', to_jsonb((now() - interval '1 minute')::text))
        WHERE approval_request_id = $1`, [r.approvalRequestId]);
    await decidi(alfieri, r.approvalRequestId);
    expect(await codice(approvalService.applyRequest(alfieri, r.approvalRequestId))).toBe("KPI_PROPOSAL_EXPIRED");
  });

  it("ROSSO, profilo ristretto e altro tenant: Bassi non propone (403), Bertoli non vede l'indicatore di ALFA (404)", async () => {
    expect(await codice(proponiModificaKpi(bassi, { kpiDefinitionId: kpiId, modifiche: { unit: "giorni" }, motivo: "x" }))).toBe("FORBIDDEN");
    expect(await codice(proponiModificaKpi(bertoli, { kpiDefinitionId: kpiId, modifiche: { unit: "giorni" }, motivo: "x" }))).toBe("NOT_FOUND");
  });

  it("ROSSO, D-8: un gettone d'agente non crea la proposta, nemmeno con i ruoli pieni della persona; una versione vista vecchia è 409", async () => {
    const agente = { ...alfieri, roles: ["USER"], agente: { codice: "assistente-hr", compito: "kpi", ruoliPieni: alfieri.roles } } as unknown as ActorContext;
    expect(await codice(proponiModificaKpi(agente, { kpiDefinitionId: kpiId, modifiche: { unit: "giorni" }, motivo: "x" }))).toBe("KPI_PROPOSAL_PERSON_ONLY");
    expect(await codice(proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { unit: "giorni" }, motivo: "x", versioneVista: "2000-01-01T00:00:00.000000Z" }))).toBe("KPI_PROPOSAL_STALE");
  });

  it("VERDE, nota C: la versione presa da updatedAt dell'API (al millisecondo) passa senza 409 e si applica", async () => {
    const k = await findKpiById(pool, kpiId);
    expect(k?.updatedAt).toMatch(/\.\d{3}Z$/); // come la vede il gateway: ISO al millisecondo
    const r = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { formula: "risposte / richieste" }, motivo: "formula", versioneVista: k!.updatedAt });
    expect(r.status).toBe("PENDING");
    await decidi(alfieri, r.approvalRequestId);
    expect((await approvalService.applyRequest(alfieri, r.approvalRequestId)).status).toBe("APPLIED");
  });

  it("ROSSO, forma: valori fuori vincolo e chiavi ignote o ereditate non fanno nascere la proposta", async () => {
    expect(await codice(proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { polarity: "SBAGLIATA" } as never, motivo: "x" }))).toBe("VALIDATION_ERROR");
    expect(await codice(proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { name: null } as never, motivo: "x" }))).toBe("VALIDATION_ERROR");
    expect(await codice(proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: JSON.parse('{"toString":"x"}'), motivo: "x" }))).toBe("VALIDATION_ERROR");
  });

  it("ROSSO, decisore: deciso da un agente, o da qualcuno che non è chi ha chiesto, o con il permesso revocato, non si applica", async () => {
    // un agente della persona decide: la firma resta sul passo e l'effetto rifiuta
    const r1 = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { unit: "ore" }, motivo: "unità" });
    const agente = { ...alfieri, agente: { codice: "assistente-hr", compito: "kpi" } } as unknown as ActorContext;
    await decidi(agente, r1.approvalRequestId);
    expect(await codice(approvalService.applyRequest(alfieri, r1.approvalRequestId))).toBe("KPI_PROPOSAL_DECIDER");

    // la rotta generica non fabbrica una proposta: il tipo è riservato (revisione, rilievo 2)
    const r0 = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { unit: "minuti" }, motivo: "unità" });
    const meta = (await approvalService.getRequest(alfieri, r0.approvalRequestId)).metadata;
    expect(await codice(approvalService.createRequest(alfieri, {
      title: "falsa", approverUserIds: [adminAlfa.userId], resourceType: "kpi_definition", resourceId: kpiId, metadata: meta,
    } as Parameters<typeof approvalService.createRequest>[1]))).toBe("RESOURCE_TYPE_RESERVED");

    // difesa in profondità: se il passo finisse a un'altra persona (qui spostato a mano), l'effetto rifiuta lo stesso
    const r2 = await proponiModificaKpi(alfieri, { kpiDefinitionId: kpiId, modifiche: { unit: "secondi" }, motivo: "unità" });
    await pool.query("UPDATE sys.sys_approval_steps SET approval_step_approver_user_id = $2 WHERE approval_step_request_id = $1", [r2.approvalRequestId, adminAlfa.userId]);
    await decidi(adminAlfa, r2.approvalRequestId);
    expect(await codice(approvalService.applyRequest(alfieri, r2.approvalRequestId))).toBe("KPI_PROPOSAL_DECIDER");

    // la persona decide, poi perde il ruolo prima dell'apply
    await decidi(alfieri, r0.approvalRequestId);
    await pool.query(
      `UPDATE sys.sys_user_auth_roles SET user_auth_role_revoked_at = now()
        WHERE user_auth_role_user_id = $1 AND user_auth_role_role_id = (SELECT auth_role_id FROM sys.sys_auth_roles WHERE auth_role_code = 'HRMS_MANAGER')`,
      [alfieri.userId]);
    expect(await codice(approvalService.applyRequest(adminAlfa, r0.approvalRequestId))).toBe("KPI_PROPOSAL_DECIDER");
    expect((await leggiKpi(kpiId)).nome).toBe("Cambiato da altri");
  });
});
