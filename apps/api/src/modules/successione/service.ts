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
import { ForbiddenError } from "../../errors/index.js";
import { orgSubtreeUnitIds } from "../../lib/scope/org.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import type {
  ChiMiSuccede, Copertura, CriticitaSuccessione, TavolaSuccessione, TavolaSuccessioneQuery,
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

export const successioneService = {
  async tavola(actor: ActorContext, q: TavolaSuccessioneQuery): Promise<TavolaSuccessione> {
    const tenantId = tenantDi(actor);
    // Il perimetro di lettura canonico (ADR-0027 F1, `orgGate: "service"` sulla rotta): mandato HR,
    // DPO e piattaforma vedono il tenant dell'attore; chi guida una struttura il suo sotto-albero di
    // unità; chi vede solo se stesso non ha una tavola da leggere.
    const scope = await resolveOrgReadScope(pool, actor);
    const tutto = scope.kind === "all" || scope.kind === "tenant";
    const unita = tutto ? null : scope.kind === "subtree" ? await orgSubtreeUnitIds(pool, actor.userId) : [];
    if (unita !== null && unita.length === 0) {
      throw new ForbiddenError("La tavola della successione è del mandato HR o di chi guida una struttura", "FORBIDDEN");
    }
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
};
