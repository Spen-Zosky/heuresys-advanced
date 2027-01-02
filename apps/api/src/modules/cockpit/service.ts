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
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../errors/index.js";
import { userHasPermission } from "../../middleware/rbac.js";
import { masksUnderPlatformMandate } from "../../lib/scope/mask.js";
import type { CockpitDecisionBody, CockpitDeploymentStatus, CockpitGhostScope, CockpitHolder, CockpitRole, CockpitRolesResponse, CockpitHeadcount, CockpitSquad, CockpitIndicator, CockpitIntervention, CockpitLight, CockpitThreshold, CockpitTodayResponse, CockpitUnitKpi } from "@heuresys/shared";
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

/** Il modello del cockpit HR: senza `ghost` la vista «Oggi» è la sua, su tutto il tenant. */
const MODELLO_HR = "RISORSE_UMANE_ORGANIZZAZIONE";

/**
 * Lo stato di un obiettivo di business: la misura contro l'obiettivo e il minimo dell'obiettivo
 * stesso. Sotto il minimo (sopra, se più basso è meglio) AVVISO; mancato l'obiettivo ATTENZIONE.
 * Nella forchetta (TARGET_RANGE) conta stare fra minimo e massimo dichiarati, o entro il 10%
 * dell'obiettivo se non sono dichiarati.
 */
export function spiaObiettivo(
  value: number | null, polarity: string | null, target: number, minimum: number | null, stretch: number | null,
): CockpitLight {
  if (value === null) return "NON_MISURATO";
  if (polarity === "LOWER_IS_BETTER") {
    if (minimum !== null && minimum > target && value > minimum) return "AVVISO";
    return value > target ? "ATTENZIONE" : "NORMALE";
  }
  if (polarity === "TARGET_RANGE") {
    // la forchetta dichiarata dall'obiettivo; senza, il 10% attorno all'obiettivo (regola scritta
    // qui finché gli obiettivi del tenant non portano minimo e massimo)
    const lo = minimum !== null && stretch !== null ? Math.min(minimum, stretch) : target - Math.abs(target) * 0.1;
    const hi = minimum !== null && stretch !== null ? Math.max(minimum, stretch) : target + Math.abs(target) * 0.1;
    return value >= lo && value <= hi ? "NORMALE" : "ATTENZIONE";
  }
  if (minimum !== null && minimum < target && value < minimum) return "AVVISO";
  return value < target ? "ATTENZIONE" : "NORMALE";
}

const POLARITA = new Set(["HIGHER_IS_BETTER", "LOWER_IS_BETTER", "TARGET_RANGE"]);

function obiettivo(r: repo.UnitKpiRow): CockpitUnitKpi {
  const value = num(r.value);
  const target = Number(r.target);
  const minimum = num(r.minimum);
  const stretch = num(r.stretch);
  return {
    targetId: r.target_id, kpiId: r.kpi_id, kpiCode: r.kpi_code, name: r.name, nameEn: r.name_en,
    unit: r.unit, polarity: r.polarity && POLARITA.has(r.polarity) ? (r.polarity as CockpitUnitKpi["polarity"]) : null,
    positionCode: r.position_code, positionTitle: r.position_title, unitName: r.unit_name,
    target, minimum, stretch, periodStart: r.period_start, periodEnd: r.period_end,
    value, measuredPeriod: r.measured_period, recordedAt: r.recorded_at ? r.recorded_at.toISOString() : null,
    history: r.history ?? [],
    squad: r.squad, isPrimary: r.is_primary, order: r.display_order,
    light: spiaObiettivo(value, r.polarity, target, minimum, stretch),
    missingReason: value === null ? "MISURA_MANCANTE" : null,
  };
}

export const cockpitService = {
  /**
   * La vista «Oggi». Senza `ghost` è il cockpit HR su tutto il tenant, come prima. Con `ghost` è il
   * cockpit di quel ruolo: gli strumenti del suo modello sul suo perimetro (C1, 2026-12-08), gli
   * obiettivi di business delle posizioni del perimetro (C2) e le squadre del modello, con gli
   * obiettivi agganciati dal tenant (C3, 000564). Un ruolo senza modello agganciato mostra gli
   * strumenti delle persone che sanno restringersi al perimetro.
   */
  async today(actor: ActorContext, tenantId?: string, ghostCode?: string, personaId?: string): Promise<CockpitTodayResponse> {
    if (personaId !== undefined && ghostCode === undefined) {
      throw new ValidationError({ code: "COCKPIT_PERSONA_SENZA_RUOLO" }, "persona needs ghost: a person is seen through a role");
    }
    const t = await resolveTenant(actor, tenantId);
    let scope: repo.Scope = null;
    let ghost: CockpitGhostScope | null = null;
    let modelCode: string | null = MODELLO_HR;
    let unitKpis: CockpitUnitKpi[] = [];
    if (ghostCode !== undefined) {
      const g = await repo.loadGhostScope(pool, t, ghostCode);
      if (!g) throw new NotFoundError("Ghost unit");
      const d = await repo.findGhostDeployment(pool, t, ghostCode);
      // il modello dice che cosa guarda: tutto il tenant (HR) o il sottoalbero dell'unità (000564)
      const delTenant = d !== null && d.model_scope === "TENANT";
      scope = delTenant ? null : g.unit_ids;
      modelCode = d?.model_code ?? null;
      // «come lo vede» (C5): chi tiene il ruolo e, se scelto, il perimetro ristretto alla sua catena
      const holders: CockpitHolder[] = (await repo.loadHolders(pool, t, g.unit_ids))
        .map((h) => ({ userId: h.user_id, name: h.name, unitName: h.unit_name }));
      let viewedAs: CockpitHolder | null = null;
      if (personaId !== undefined) {
        viewedAs = holders.find((h) => h.userId === personaId) ?? null;
        if (!viewedAs) throw new NotFoundError("Holder of this role");
        if (scope !== null) scope = repo.holderScope(await repo.loadScopeUnits(pool, t, g.unit_ids), personaId);
      }
      ghost = {
        ghostCode: g.ghost_code, ghostName: g.ghost_name, ghostKind: g.ghost_kind as CockpitGhostScope["ghostKind"],
        unitCount: scope === null ? g.unit_ids.length : scope.length, modelCode,
        deploymentStatus: (d?.status ?? "DA_PREPARARE") as CockpitGhostScope["deploymentStatus"],
        scoped: !delTenant,
        holders,
        viewedAs,
      };
      if (scope !== null) {
        unitKpis = (await repo.loadUnitKpis(pool, t, scope, d?.deployment_id ?? null, d?.kpi_mode === "AGGANCIATI"))
          .map(obiettivo);
      }
    }
    // un ruolo senza cockpit agganciato vede gli strumenti delle persone che sanno restringersi al
    // perimetro, con le squadre del catalogo HR
    const catalog = await repo.loadCatalog(pool, t, modelCode !== null ? { modelCode } : { codes: [...repo.PERSONE_SENZA_MODELLO] });
    const squads: CockpitSquad[] = modelCode !== null
      ? (await repo.loadSquads(pool, modelCode)).map((q) => ({
          code: q.code, kind: q.kind as CockpitSquad["kind"], name: q.name, nameEn: q.name_en, order: q.display_order,
        }))
      : [];
    const [h, tutti] = await Promise.all([repo.loadHeadcount(pool, t, scope), repo.loadOpenInterventions(pool, t)]);
    // In un perimetro di poche persone una quota sulle valutazioni è quasi individuale: chi le
    // vede mascherate (mandato di piattaforma senza mandato HR, I20) non ne vede la misura
    // (revisione di #785, nota N8).
    const gruppoPiccolo = scope !== null && Number(h.active_people) < repo.GRUPPO_MINIMO
      && masksUnderPlatformMandate(actor, "EVALUATION", null);
    const items: CockpitIndicator[] = await Promise.all(catalog.map(async (r) => {
      const calc = repo.CALCULATORS[r.code];
      const fuori = scope !== null && !repo.SCOPED.has(r.code);
      const piccolo = gruppoPiccolo && repo.VALUTAZIONI.has(r.code);
      const calcolata: repo.Measure | null = calc && !fuori && !piccolo ? await calc(pool, t, scope) : null;
      // anche in un'unità grande una quota sulle valutazioni con pochi casi (1 posizione critica su 1)
      // parla di una sola posizione: per chi le vede mascherate vale la stessa soglia (revisione Opus di #810, B1)
      const pochiCasi = calcolata !== null && scope !== null && repo.VALUTAZIONI.has(r.code)
        && calcolata.denominator !== null && Number(calcolata.denominator) < repo.GRUPPO_MINIMO
        && masksUnderPlatformMandate(actor, "EVALUATION", null);
      const m: repo.Measure = calcolata !== null && !pochiCasi
        ? calcolata
        : pochiCasi
        ? { value: null, numerator: null, denominator: null, reference: null, dataAsOf: null,
            missingReason: "GRUPPO_TROPPO_PICCOLO" as const }
        : { value: null, numerator: null, denominator: null, reference: null, dataAsOf: null,
            missingReason: piccolo ? "GRUPPO_TROPPO_PICCOLO" as const
              : fuori ? "PERIMETRO_NON_SUPPORTATO" as const : "CALCOLO_NON_DISPONIBILE" as const };
      const s = soglia(r);
      return {
        indicatorId: r.indicator_id,
        code: r.code,
        squad: r.squad,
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
    const strumenti = new Set(catalog.map((c) => c.indicator_id));
    // Gli interventi nascono nel cockpit di tutto il tenant e non portano un'unità: in un cockpit
    // di unità non si mostrano, altrimenti un intervento HR comparirebbe in ogni divisione che usa
    // lo stesso strumento (revisione di #785, nota N7).
    const aperti = scope === null ? tutti.filter((x) => strumenti.has(x.indicator_id)) : [];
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
      ghost,
      squads,
      unitKpis,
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
