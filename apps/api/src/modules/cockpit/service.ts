/**
 * apps/api/src/modules/cockpit/service.ts
 *
 * Tenant-scoped, sola lettura. Il cockpit sta nel Backstage e ne segue l'accesso (ghost_unit:read,
 * per ora PLATFORM_ADMIN e HRMS_MANAGER, Enzo 28/11/2026): il ruolo che governa il perimetro legge
 * gli strumenti del suo tenant, chi ha il mandato di piattaforma nomina il tenant. Gli strumenti
 * di fase 1 sono aggregati: nessuno porta un dato di una persona singola.
 */

import { pool } from "../../db/client.js";
import { puoVedereCliente, type ActorContext } from "../../lib/actor.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../errors/index.js";
import { userHasPermission } from "../../middleware/rbac.js";
import type { CockpitDecisionBody, CockpitDeploymentStatus, CockpitRole, CockpitRolesResponse, CockpitHeadcount, CockpitIndicator, CockpitIntervention, CockpitLight, CockpitThreshold, CockpitTodayResponse } from "@heuresys/shared";
import * as repo from "./repository.js";

async function resolveTenant(actor: ActorContext, requested?: string): Promise<string> {
  const t = requested ?? actor.tenantId;
  if (!t) throw new ForbiddenError("A tenantId is required", "TENANT_ID_REQUIRED");
  if (!puoVedereCliente(actor, t)) {
    throw new ForbiddenError("The cockpit of another tenant is not visible", "PERMISSION_DENIED");
  }
  if (!(await repo.tenantExists(pool, t))) throw new NotFoundError("Tenant");
  return t;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

/**
 * La spia: AVVISO oltre il rosso, ATTENZIONE oltre l'ambra, NORMALE dentro; NON_MISURATO senza
 * valore o senza soglia. «Oltre» è stretto, come dice 000528: un valore uguale al limite è dentro.
 */
export function spia(value: number | null, s: CockpitThreshold | null): CockpitLight {
  if (value === null || s === null) return "NON_MISURATO";
  if ((s.redBelow !== null && value < s.redBelow) || (s.redAbove !== null && value > s.redAbove)) return "AVVISO";
  if ((s.amberBelow !== null && value < s.amberBelow) || (s.amberAbove !== null && value > s.amberAbove)) return "ATTENZIONE";
  return "NORMALE";
}

function soglia(r: repo.CatalogRow): CockpitThreshold | null {
  if (r.threshold_id === null || r.threshold_status === null) return null;
  return {
    thresholdId: r.threshold_id,
    status: r.threshold_status as CockpitThreshold["status"],
    amberBelow: num(r.amber_below),
    redBelow: num(r.red_below),
    amberAbove: num(r.amber_above),
    redAbove: num(r.red_above),
    rationale: r.rationale,
    approvedAt: r.approved_at ? r.approved_at.toISOString() : null,
  };
}

export const cockpitService = {
  async today(actor: ActorContext, tenantId?: string): Promise<CockpitTodayResponse> {
    const t = await resolveTenant(actor, tenantId);
    const catalog = await repo.loadCatalog(pool, t);
    const items: CockpitIndicator[] = await Promise.all(catalog.map(async (r) => {
      const calc = repo.CALCULATORS[r.code];
      const m: repo.Measure = calc
        ? await calc(pool, t)
        : { value: null, numerator: null, denominator: null, reference: null, dataAsOf: null,
            missingReason: "CALCOLO_NON_DISPONIBILE" as const };
      const s = soglia(r);
      return {
        indicatorId: r.indicator_id,
        code: r.code,
        squad: r.squad as CockpitIndicator["squad"],
        order: r.display_order,
        unit: r.unit as CockpitIndicator["unit"],
        polarity: r.polarity as CockpitIndicator["polarity"],
        cadence: r.cadence as CockpitIndicator["cadence"],
        isPrimary: r.is_primary,
        name: r.name,
        definition: r.definition,
        nameEn: r.name_en,
        definitionEn: r.definition_en,
        sources: r.sources,
        computed: calc !== undefined,
        ...m,
        threshold: s,
        light: spia(m.value, s),
      };
    }));
    const [h, aperti] = await Promise.all([repo.loadHeadcount(pool, t), repo.loadOpenInterventions(pool, t)]);
    const i = (v: string) => Number(v);
    const headcount: CockpitHeadcount = {
      activePeople: i(h.active_people), formerEmployees: i(h.former_employees),
      activePositions: i(h.active_positions), vacantPositions: i(h.vacant_positions),
      vacantOver90Days: i(h.vacant_over_90), activeUnits: i(h.active_units), unitLevels: i(h.unit_levels ?? "0"),
      managers: i(h.managers), reportsAvg: num(h.reports_avg), reportsMedian: num(h.reports_median),
      reportsMax: h.reports_max === null ? null : i(h.reports_max),
      ageAvg: num(h.age_avg), tenureAvg: num(h.tenure_avg),
      genderMale: i(h.gender_male), genderFemale: i(h.gender_female), genderOther: i(h.gender_other),
      fixedTerm: i(h.fixed_term), employments: i(h.employments),
    };
    const interventions: CockpitIntervention[] = aperti.map((x) => ({
      interventionId: x.id, indicatorId: x.indicator_id, title: x.title, plan: x.plan,
      expectedEffect: x.expected_effect, sources: x.sources, affectsPeople: x.affects_people,
      equityCheck: x.equity_check, alertLevel: x.alert_level,
      status: x.status as CockpitIntervention["status"],
      createdAt: x.created_at.toISOString(), queuedAt: x.queued_at ? x.queued_at.toISOString() : null,
    }));
    return {
      tenantId: t,
      computedAt: new Date().toISOString(),
      headcount,
      interventions,
      items,
      total: items.length,
      computedCount: items.filter((i) => i.computed).length,
    };
  },
  /** I ruoli ghost del tenant con il loro cockpit e lo stato (000548). */
  async roles(actor: ActorContext, tenantId?: string): Promise<CockpitRolesResponse> {
    const t = await resolveTenant(actor, tenantId);
    const rows = await repo.loadCockpitRoles(pool, t);
    const items: CockpitRole[] = rows.map((r) => ({
      ghostCode: r.ghost_code,
      ghostName: r.ghost_name,
      ghostKind: r.ghost_kind as CockpitRole["ghostKind"],
      ghostLevel: r.ghost_level,
      ghostOpen: r.ghost_open,
      deploymentId: r.deployment_id,
      modelCode: r.model_code,
      modelName: r.model_name,
      modelNameEn: r.model_name_en,
      status: (r.status ?? "DA_PREPARARE") as CockpitRole["status"],
      changedAt: r.changed_at ? r.changed_at.toISOString() : null,
      changedBy: r.changed_by,
    }));
    return { tenantId: t, items, total: items.length, canDecide: userHasPermission(actor, "cockpit:approve") };
  },

  /**
   * Approva, rimette in prova o ritira il cockpit di un ruolo nel tenant. Decide la persona
   * collegata (actor.userId), mai un agente per conto suo; la decisione passa solo se lo stato è
   * ancora quello che la persona ha visto.
   */
  async decide(actor: ActorContext, deploymentId: string, body: CockpitDecisionBody): Promise<CockpitRolesResponse> {
    if (actor.agente) throw new ForbiddenError("An agent cannot decide on a cockpit", "PERMISSION_DENIED");
    const d = await repo.findDeployment(pool, deploymentId);
    if (!d || !puoVedereCliente(actor, d.tenant_id)) throw new NotFoundError("Cockpit");
    const to = PASSAGGI[body.decision][body.expectedStatus];
    if (!to) {
      throw new ConflictError(`A cockpit in ${body.expectedStatus} cannot take ${body.decision}`, "COCKPIT_PASSAGGIO_NON_AMMESSO");
    }
    if (d.ghost_open === false && to !== "RITIRATO") {
      throw new ConflictError("The ghost unit of this cockpit is no longer open: it can only be withdrawn", "COCKPIT_UNITA_CHIUSA");
    }
    let ok: boolean;
    try {
      ok = await repo.changeDeploymentStatus(pool, deploymentId, body.expectedStatus, to, actor.userId, body.note ?? null);
    } catch (e) {
      // Le guardie di 000548 parlano con un codice in testa al messaggio: chi decide non è una
      // persona in forza o non è del tenant (403), il passaggio non è ammesso (409).
      const m = e instanceof Error ? e.message : "";
      if (m.startsWith("COCKPIT_DECIDE_UNA_PERSONA") || m.startsWith("COCKPIT_ALTRO_TENANT")) {
        throw new ForbiddenError("Only a person in force of the tenant, or with the platform mandate, decides on a cockpit", "PERMISSION_DENIED");
      }
      if (m.startsWith("COCKPIT_")) throw new ConflictError(m, "COCKPIT_PASSAGGIO_NON_AMMESSO");
      throw e;
    }
    if (!ok) throw new ConflictError("The cockpit changed state in the meantime", "COCKPIT_STATO_CAMBIATO");
    return this.roles(actor, d.tenant_id);
  },
};

/** I passaggi ammessi, gli stessi del trigger di 000548. */
const PASSAGGI: Record<CockpitDecisionBody["decision"], Partial<Record<CockpitDeploymentStatus, CockpitDeploymentStatus>>> = {
  APPROVA: { IN_PROVA: "APPROVATO" },
  RIPROVA: { PROTOTIPO: "IN_PROVA", APPROVATO: "IN_PROVA" },
  RITIRA: { PROTOTIPO: "RITIRATO", IN_PROVA: "RITIRATO", APPROVATO: "RITIRATO" },
};
