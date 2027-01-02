/**
 * apps/api/src/modules/analytics/service.ts
 * Role-gated BI analytics aggregator. Reuses the dashboard role→scope tiering
 * (PLATFORM / TENANT / TEAM) and the dashboard's owned-position lookup so the
 * analytics surface is scoped identically to the admin dashboard.
 */

import { pool } from "../../db/client.js";
import { scopeTierOf } from "../../lib/scope/domains.js";
import { masksUnderPlatformMandate, LIVELLO_VERTICE } from "../../lib/scope/mask.js";
import { HR_MANDATED_ROLES } from "../../lib/scope/resolver.js";
import { chainLevelOf, unitaEntroLivello } from "../../lib/scope/org.js";
import type { ActorContext } from "../../lib/actor.js";

export type { ActorContext };
import type {
  WorkforceAnalyticsResponse,
  KpiAnalyticsResponse,
  AttendanceAnalyticsResponse,
  CompensationAnalyticsResponse,
  SkillsCoverageAnalyticsResponse,
  SkillsCoverageProficiency,
  SkillsByCategoryAnalyticsResponse,
  SkillsByCategoryProficiency,
  OrgNetworkAnalyticsResponse,
  OvertimeAnalyticsResponse,
  OvertimeStatus,
  OvertimeType,
  SkillsGroupShareAnalyticsResponse,
  AnalyticsViewSlug,
} from "@heuresys/shared";
import * as repo from "./repository.js";
import { posizioniNelPerimetroOrganizzativo } from "../dashboard/repository.js";

type ScopeKind = "PLATFORM" | "TENANT" | "TEAM";

// #119 — le tre costanti di fascia stavano qui, identiche in tre moduli.
// La definizione unica vive in lib/scope/domains.ts.
/**
 * #119 — one definition, no fallback. This ladder was copy-pasted here, into
 * dashboard/service.ts and into insights/service.ts, and each copy ended in a
 * silent `return "TEAM"` that showed an empty page to anyone unmatched.
 */
function scopeKind(a: ActorContext): Promise<ScopeKind> {
  return scopeTierOf(pool, a, "analytics");
}

async function buildScope(
  a: ActorContext,
): Promise<{ kind: ScopeKind; filter: repo.ScopeFilter; tenantId: string | null }> {
  const kind = await scopeKind(a);
  const isPlatform = kind === "PLATFORM";
  const teamPositionIds =
    kind === "TEAM" ? await posizioniNelPerimetroOrganizzativo(pool, a.userId) : [];
  const tenantId = isPlatform ? null : a.tenantId;
  return {
    kind,
    tenantId,
    filter: { tenantId, teamPositionIds, teamOnly: kind === "TEAM", isPlatformScope: isPlatform },
  };
}

/**
 * [collaudo B, P1.5] Chi legge in chiaro retribuzioni e dati di persona sulle analisi.
 *
 * Il livello TENANT delle analisi lo danno anche BLUEPRINT_MANAGER e PROCESS_OWNER
 * (`TENANT_WIDE_MANDATES` in lib/scope/domains.ts), che lo hanno per i cataloghi e i processi:
 * quel livello, lo dice lo stesso file, legge statistiche «without reading anyone's salary». Qui
 * lo si rende vero: sul livello TENANT legge in chiaro solo chi ci arriva per un mandato HR
 * (ADR-0036, I20); il mandato di piattaforma resta mascherato come prima (ADR-0032). Il livello
 * TEAM è l'asse della catena (I18-I19) e non cambia.
 */
function leggeDatiDiPersonaInChiaro(a: ActorContext, kind: ScopeKind): boolean {
  if (masksUnderPlatformMandate(a, "COMPENSATION", null)) return false;
  if (kind === "TENANT" && !a.roles.some((r) => HR_MANDATED_ROLES.has(r))) return false;
  return true;
}

export const analyticsService = {
  async workforce(a: ActorContext): Promise<WorkforceAnalyticsResponse> {
    const s = await buildScope(a);
    const w = await repo.getWorkforceTotals(pool, s.filter);
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      totalHeadcount: w.total,
      byOrgUnit: w.byOrgUnit,
      byJobRole: w.byJobRole,
      generatedAt: new Date().toISOString(),
    };
  },

  async kpi(a: ActorContext): Promise<KpiAnalyticsResponse> {
    const s = await buildScope(a);
    // G1-10: un capo senza posizioni nel perimetro non ha una squadra: niente target, non quelli della banca.
    const k = s.kind === "TEAM" && s.filter.teamPositionIds.length === 0
      ? { totalTargets: 0, distinctKpis: 0, datoAl: null, byKpi: [] }
      : await repo.getKpiAchievement(pool, s.filter);
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      totalTargets: k.totalTargets,
      distinctKpis: k.distinctKpis,
      datoAl: k.datoAl,
      byKpi: k.byKpi,
      generatedAt: new Date().toISOString(),
    };
  },

  async attendance(a: ActorContext): Promise<AttendanceAnalyticsResponse> {
    const s = await buildScope(a);
    const at = await repo.getAttendanceTotals(pool, s.filter);
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      totalRegularHours: at.totalRegularHours,
      totalOvertimeHours: at.totalOvertimeHours,
      totalHours: at.totalHours,
      // Repo rows carry the bucket label as `dimension`; the monthly response
      // field is `month` (the by-OU field stays `dimension`).
      monthly: at.monthly.map((m) => ({
        month: m.dimension,
        regularHours: m.regularHours,
        overtimeHours: m.overtimeHours,
        totalHours: m.totalHours,
      })),
      // [collaudo B, P1.5] Le ore per unità sono ore di persone riconoscibili nelle unità piccole:
      // a chi arriva al livello TENANT senza un mandato HR (gestori dei modelli e dei processi)
      // restano i totali, e l'elenco per unità si dichiara tolto. La piattaforma non cambia.
      ...(s.kind === "TENANT" && !leggeDatiDiPersonaInChiaro(a, s.kind)
        ? { byOrgUnit: [], masked: ["byOrgUnit"] }
        : { byOrgUnit: at.byOrgUnit }),
      generatedAt: new Date().toISOString(),
    };
  },

  async compensation(a: ActorContext): Promise<CompensationAnalyticsResponse> {
    const s = await buildScope(a);

    /* #99 F4 — la soglia di catena vale anche sugli AGGREGATI.
     *
     * Il commento sotto (VINCOLO 5) aveva già visto la cosa giusta — ogni punto dello
     * scatter È la retribuzione di una persona — ma la conclusione si fermava al mandato
     * tecnico. Misurato il 2026-08-14: a livello 1 c'è **un solo** profilo retributivo,
     * banda 220.000 €, ed è il massimo assoluto dell'azienda. Quindi per un mandato HR di
     * livello 3 quel punto non era un'inferenza statistica: era il CEO, in chiaro, e
     * `overallMaxMidEur` ripeteva la stessa cifra.
     *
     * L'esclusione è a MONTE (clausola SQL), non a valle: i tre estremi si ricalcolano da
     * soli sull'universo ridotto. Un filtro sui risultati avrebbe tolto il punto e lasciato
     * il massimo — cioè avrebbe nascosto l'addendo pubblicando la somma. */
    const livelloAttore = await chainLevelOf(pool, a.userId);
    const sottoSoglia = livelloAttore === null || livelloAttore > LIVELLO_VERTICE;
    const unitaEscluse = sottoSoglia ? await unitaEntroLivello(pool, LIVELLO_VERTICE) : [];
    const c = await repo.getCompensationEquity(pool, s.filter, unitaEscluse);
    const base = {
      scope: { kind: s.kind, tenantId: s.tenantId },
      totalProfiles: c.totalProfiles,
      ouCount: c.ouCount,
      topUnitsExcluded: unitaEscluse.length > 0,
      generatedAt: new Date().toISOString(),
    };

    // VINCOLO 5 (ADR-0032): un aggregato su una classe mascherata e' una fuga
    // aritmetica. Qui non e' teorico — MISURATO 2026-08-12: 280 posizioni su 299
    // hanno UN SOLO titolare, quindi ogni punto dello scatter (titolo, banda,
    // mediana) E' la retribuzione di quella persona, e il mandato tecnico di
    // piattaforma non deve leggerla. Restano visibili i CONTEGGI (quante
    // posizioni, quante unita'): dicono la forma dell'organizzazione senza
    // dire quanto prende nessuno.
    if (!leggeDatiDiPersonaInChiaro(a, s.kind)) {
      return {
        ...base,
        masked: [
          "bandingByOu",
          "overallMaxMidEur",
          "overallMedianMidEur",
          "overallMinMidEur",
          "scatter",
        ],
      };
    }

    return {
      ...base,
      overallMinMidEur: c.overallMinMidEur,
      overallMaxMidEur: c.overallMaxMidEur,
      overallMedianMidEur: c.overallMedianMidEur,
      bandingByOu: c.bandingByOu,
      scatter: c.scatter,
    };
  },

  async skills(a: ActorContext): Promise<SkillsCoverageAnalyticsResponse> {
    const s = await buildScope(a);
    const sk = await repo.getSkillsCoverage(pool, s.filter);
    // Repo carries proficiency as string; the live values are guaranteed to be in
    // the enum (declared_proficiency CHECK) — narrow to the schema union here.
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      orgUnits: sk.orgUnits,
      proficiencyLevels: sk.proficiencyLevels as SkillsCoverageProficiency[],
      cells: sk.cells.map((c) => ({
        orgUnit: c.orgUnit,
        proficiency: c.proficiency as SkillsCoverageProficiency,
        evidenceCount: c.evidenceCount,
        distinctUsers: c.distinctUsers,
      })),
      byProficiency: sk.byProficiency.map((b) => ({
        proficiency: b.proficiency as SkillsCoverageProficiency,
        evidenceCount: b.evidenceCount,
        distinctUsers: b.distinctUsers,
      })),
      totalEvidence: sk.totalEvidence,
      distinctUsers: sk.distinctUsers,
      distinctOrgUnits: sk.distinctOrgUnits,
      generatedAt: new Date().toISOString(),
    };
  },

  async skillsByCategory(a: ActorContext): Promise<SkillsByCategoryAnalyticsResponse> {
    const s = await buildScope(a);
    const sk = await repo.getSkillsByCategory(pool, s.filter);
    // Repo carries proficiency as string; the live values are guaranteed to be in
    // the enum (declared_proficiency CHECK) — narrow to the schema union here.
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      categories: sk.categories,
      proficiencyLevels: sk.proficiencyLevels as SkillsByCategoryProficiency[],
      cells: sk.cells.map((c) => ({
        category: c.category,
        proficiency: c.proficiency as SkillsByCategoryProficiency,
        evidenceCount: c.evidenceCount,
        distinctUsers: c.distinctUsers,
      })),
      byCategory: sk.byCategory.map((b) => ({
        category: b.category,
        evidenceCount: b.evidenceCount,
        distinctUsers: b.distinctUsers,
      })),
      totalEvidence: sk.totalEvidence,
      distinctUsers: sk.distinctUsers,
      distinctCategories: sk.distinctCategories,
      generatedAt: new Date().toISOString(),
    };
  },

  async orgNetwork(a: ActorContext): Promise<OrgNetworkAnalyticsResponse> {
    const s = await buildScope(a);
    const o = await repo.getOrgNetwork(pool, s.filter);
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      totalPositions: o.totalPositions,
      rootPositions: o.rootPositions,
      managersCount: o.managersCount,
      vacantPositions: o.vacantPositions,
      avgSpanOfControl: o.avgSpanOfControl,
      maxDepth: o.maxDepth,
      byDepth: o.byDepth,
      topSpan: o.topSpan,
      topReach: o.topReach,
      generatedAt: new Date().toISOString(),
    };
  },

  async overtime(a: ActorContext): Promise<OvertimeAnalyticsResponse> {
    const s = await buildScope(a);
    const o = await repo.getOvertimeRollups(pool, s.filter);
    // [collaudo B, P1.5] Il compenso degli straordinari è retribuzione: la stessa regola delle
    // analisi retributive. Prima usciva intero a ogni livello, piattaforma compresa.
    const inChiaro = leggeDatiDiPersonaInChiaro(a, s.kind);
    // Repo carries status/type as string; the live values are guaranteed in the
    // CHECK domains — narrow to the schema unions here (same pattern as skills).
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      totalRequests: o.totalRequests,
      totalHours: o.totalHours,
      totalCompensationEur: inChiaro ? o.totalCompensationEur : null,
      byStatus: o.byStatus.map((r) => ({
        status: r.status as OvertimeStatus,
        count: r.count,
        hours: r.hours,
        compensationEur: inChiaro ? r.compensationEur : null,
      })),
      ...(inChiaro ? {} : { masked: ["totalCompensationEur", "byStatus.compensationEur"] }),
      byType: o.byType.map((r) => ({
        type: r.type as OvertimeType,
        count: r.count,
        hours: r.hours,
      })),
      monthly: o.monthly.map((m) => ({
        month: m.dimension,
        count: m.count,
        hours: m.hours,
      })),
      byOrgUnit: o.byOrgUnit.map((r) => ({
        dimension: r.dimension,
        count: r.count,
        hours: r.hours,
      })),
      generatedAt: new Date().toISOString(),
    };
  },

  // The ESCO skill catalogue is platform-global (tenantId=null), so the group
  // I21: global for the platform mandate; a tenant sees the skills its people actually hold.
  async skillsGroupShare(a: ActorContext): Promise<SkillsGroupShareAnalyticsResponse> {
    const s = await buildScope(a);
    const g = await repo.getSkillsGroupShare(pool, s.kind === "PLATFORM" ? null : s.tenantId);
    return {
      scope: { kind: s.kind, tenantId: s.tenantId },
      groups: g.groups,
      otherGroupsCount: g.otherGroupsCount,
      otherSkillCount: g.otherSkillCount,
      totalSkills: g.totalSkills,
      totalGrouped: g.totalGrouped,
      ungroupedSkills: g.ungroupedSkills,
      distinctGroups: g.distinctGroups,
      generatedAt: new Date().toISOString(),
    };
  },

  /**
   * Export dispatcher — re-runs one of the 9 view aggregators by its route slug.
   * Returns the same scope-filtered payload the view endpoint returns; the route
   * layer serialises it to CSV or JSON. Slugs mirror AnalyticsViewSlugSchema and
   * the route segments in routes.ts.
   */
  async exportView(a: ActorContext, view: AnalyticsViewSlug): Promise<Record<string, unknown>> {
    switch (view) {
      case "workforce":
        return this.workforce(a);
      case "kpi":
        return this.kpi(a);
      case "attendance":
        return this.attendance(a);
      case "compensation":
        return this.compensation(a);
      case "skills":
        return this.skills(a);
      case "skills-by-category":
        return this.skillsByCategory(a);
      case "org-network":
        return this.orgNetwork(a);
      case "overtime":
        return this.overtime(a);
      case "skills-group-share":
        return this.skillsGroupShare(a);
    }
  },
};
