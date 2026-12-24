/**
 * apps/api/src/modules/successione/service.ts — le viste della successione del giro 3 (G3-13).
 *
 * - `tavola`: chi copre i posti che contano (vista 3). Il perimetro è quello di `resolveOrgReadScope`:
 *   il mandato HR vede il tenant, chi guida una struttura il suo sotto-albero di unità; `vertice` restringe al Direttore Generale e alle
 *   prime linee (la vista del Consiglio). Fuori da questi, nessuna riga: si nega.
 * - `chiMiSucede`: il mio posto (solo la copertura, ADR-0069 raccomandazione) e i posti che
 *   riportano al mio (vista 2).
 *
 * Le due risposte contano i candidati per prontezza dichiarata e non nominano nessun candidato.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ForbiddenError, NotFoundError } from "../../errors/index.js";
import { orgSubtreeUnitIds } from "../../lib/scope/org.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import type {
  ChiMiSuccede, Copertura, CriticitaSuccessione, DettaglioPosto, TavolaSuccessione, TavolaSuccessioneQuery,
} from "@heuresys/shared";
import * as repo from "./repository.js";

const copertura = (r: repo.RigaCopertura): Copertura => ({
  candidates: r.candidates,
  readyNow: r.ready_now,
  withinYear: r.within_year,
  withinTwoYears: r.within_two_years,
  hasPlan: r.has_plan,
  updatedOn: r.updated_on,
});

const criticita = (c: string | null) => c as CriticitaSuccessione | null;

function tenantDi(actor: { tenantId: string | null }): string {
  if (!actor.tenantId) throw new ForbiddenError("A tenant is required", "TENANT_ID_REQUIRED");
  return actor.tenantId;
}

/**
 * Il perimetro di lettura canonico (ADR-0027 F1, `orgGate: "service"` sulle rotte): mandato HR, DPO
 * e piattaforma vedono il tenant dell'attore (null = nessun filtro); chi guida una struttura il suo
 * sotto-albero di unità; chi vede solo se stesso non ha una tavola da leggere.
 */
async function unitaLeggibili(actor: ActorContext): Promise<string[] | null> {
  const scope = await resolveOrgReadScope(pool, actor);
  if (scope.kind === "all" || scope.kind === "tenant") return null;
  const unita = scope.kind === "subtree" ? await orgSubtreeUnitIds(pool, actor.userId) : [];
  if (unita.length === 0) {
    throw new ForbiddenError("La tavola della successione è del mandato HR o di chi guida una struttura", "FORBIDDEN");
  }
  return unita;
}

const ENTRO_UN_ANNO = new Set(["READY_NOW", "READY_6_MONTHS", "READY_1_YEAR"]);

export const successioneService = {
  async tavola(actor: ActorContext, q: TavolaSuccessioneQuery): Promise<TavolaSuccessione> {
    const tenantId = tenantDi(actor);
    const unita = await unitaLeggibili(actor);
    const tutto = unita === null;
    const righe = await repo.tavola(pool, tenantId, unita, q.perimetro === "vertice");
    const critiche = righe.filter((r) => r.criticality === "REGISTRO");
    const altaScoperte = righe.filter((r) => r.criticality === "HIGH" && r.candidates === 0);
    const date = righe.map((r) => r.updated_on).filter((d): d is string => d !== null).sort();
    return {
      scope: tutto ? "TENANT" : "UNITA",
      summary: {
        critical: critiche.length,
        criticalWithPlan: critiche.filter((r) => r.has_plan).length,
        criticalReadyNow: critiche.filter((r) => r.ready_now > 0).length,
        criticalWithinYear: critiche.filter((r) => r.within_year > 0).length,
        highWithoutCandidates: altaScoperte.length,
        highWithoutCandidatesBranch: altaScoperte.filter((r) => r.unit_type === "BRANCH").length,
        chainGaps: righe.reduce((n, r) => n + r.chain_gaps, 0),
      },
      items: righe.map((r) => ({
        ...copertura(r),
        positionId: r.position_id,
        positionTitle: r.position_title,
        unitId: r.unit_id,
        unitName: r.unit_name,
        unitType: r.unit_type,
        criticality: criticita(r.criticality),
        chainGaps: r.chain_gaps,
      })),
      al: date.at(-1) ?? null,
    };
  },

  async chiMiSuccede(actor: { userId: string; tenantId: string | null }): Promise<ChiMiSuccede> {
    const tenantId = tenantDi(actor);
    const mio = await repo.mioPosto(pool, tenantId, actor.userId);
    if (!mio) return { mine: null, team: [] };
    const squadra = await repo.postiDellaSquadra(pool, tenantId, mio.position_id);
    return {
      mine: {
        ...copertura(mio),
        positionId: mio.position_id,
        positionTitle: mio.position_title,
        criticality: criticita(mio.criticality),
      },
      team: squadra.map((r) => ({
        ...copertura(r),
        positionId: r.position_id,
        positionTitle: r.position_title,
        holders: r.holders,
        criticality: criticita(r.criticality),
        seniority: r.seniority,
      })),
    };
  },

  /** Il dettaglio di un posto della tavola, nel perimetro di chi guarda. */
  async dettaglio(actor: ActorContext, positionId: string): Promise<DettaglioPosto> {
    const tenantId = tenantDi(actor);
    const unita = await unitaLeggibili(actor);
    const p = await repo.posto(pool, tenantId, positionId);
    if (!p) throw new NotFoundError("Posizione non trovata");
    // Fuori dal sotto-albero si risponde come per una posizione che non c'è: non si dice che esiste.
    if (unita !== null && (p.unit_id === null || !unita.includes(p.unit_id))) throw new NotFoundError("Posizione non trovata");
    const [piani, candidati] = await Promise.all([
      repo.pianiDelPosto(pool, tenantId, positionId),
      repo.candidatiDelPosto(pool, tenantId, positionId),
    ]);
    const successors = candidati.map((c) => ({
      userId: c.user_id,
      name: c.name,
      readiness: c.readiness,
      status: c.status,
      poolId: c.pool_id,
      poolName: c.pool_name,
      updatedOn: c.updated_on,
      ownPost: c.own_position_id && c.own_position_title
        ? { positionId: c.own_position_id, positionTitle: c.own_position_title, unitId: c.own_unit_id, unitName: c.own_unit_name, candidates: c.own_candidates ?? 0 }
        : null,
      chainGap: c.readiness !== null && ENTRO_UN_ANNO.has(c.readiness) && c.own_position_id !== null && (c.own_candidates ?? 0) === 0,
    }));
    return {
      ...copertura(p),
      positionId: p.position_id,
      positionTitle: p.position_title,
      unitId: p.unit_id,
      unitName: p.unit_name,
      criticality: criticita(p.criticality),
      reportsTo: p.reports_to_id && p.reports_to_title ? { positionId: p.reports_to_id, positionTitle: p.reports_to_title } : null,
      holders: p.holders,
      plans: piani.map((x) => ({ poolId: x.pool_id, name: x.name, status: x.status })),
      successors,
      chainGaps: successors.filter((c) => c.chainGap).length,
    };
  },
};
