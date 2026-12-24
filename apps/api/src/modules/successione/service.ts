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
 * - `dettaglio`: i nomi dei candidati di un posto, con le stesse due regole di
 *   `successor-candidates`: chi guida una struttura legge solo le persone della sua catena
 *   (ADR-0027 F3; le altre si contano), e la prontezza non arriva a chi legge per il solo mandato
 *   di piattaforma o con il perimetro mascherato (ADR-0032). Gli aggregati seguono il dato.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ForbiddenError, NotFoundError } from "../../errors/index.js";
import { orgSubtreeUnitIds } from "../../lib/scope/org.js";
import { HR_MANDATED_ROLES, resolveOrgReadScope } from "../../lib/scope/resolver.js";
import { masksSensitiveClass } from "../../lib/scope/mask.js";
import type {
  ChiMiSuccede, Copertura, CoperturaMascherabile, CriticitaSuccessione, DettaglioPosto, TavolaSuccessione, TavolaSuccessioneQuery,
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

/** I conteggi che dicono la prontezza: si trattengono insieme al giudizio da cui derivano. */
const CONTEGGI_PRONTEZZA = ["chainGaps", "readyNow", "withinTwoYears", "withinYear"];

/** La copertura con i buchi a catena; se `nascondi`, senza ciò che dice la prontezza. */
function coperturaPer(r: repo.RigaCopertura, chainGaps: number, nascondi: boolean): CoperturaMascherabile & { chainGaps?: number } {
  if (!nascondi) return { ...copertura(r), chainGaps };
  return { candidates: r.candidates, hasPlan: r.has_plan, updatedOn: r.updated_on, masked: [...CONTEGGI_PRONTEZZA] };
}

const criticita = (c: string | null) => c as CriticitaSuccessione | null;

function tenantDi(actor: { tenantId: string | null }): string {
  if (!actor.tenantId) throw new ForbiddenError("A tenant is required", "TENANT_ID_REQUIRED");
  return actor.tenantId;
}

/**
 * Il perimetro di lettura canonico (ADR-0027 F1, `orgGate: "service"` sulle rotte): mandato HR, DPO
 * e piattaforma vedono il tenant dell'attore (null = nessun filtro); chi guida una struttura il suo
 * sotto-albero di unità; chi vede solo se stesso ha un perimetro vuoto (tavola senza righe, posti 404).
 * `persone` sono quelle che può leggere per nome (null = tutte quelle del tenant).
 */
async function perimetroDi(actor: ActorContext): Promise<{ unita: string[] | null; persone: Set<string> | null }> {
  const scope = await resolveOrgReadScope(pool, actor);
  if (scope.kind === "all" || scope.kind === "tenant") return { unita: null, persone: null };
  const unita = scope.kind === "subtree" ? await orgSubtreeUnitIds(pool, actor.userId) : [];
  return { unita, persone: new Set(scope.userIdAllowList) };
}

const ENTRO_UN_ANNO = new Set(["READY_NOW", "READY_6_MONTHS", "READY_1_YEAR"]);

export const successioneService = {
  async tavola(actor: ActorContext, q: TavolaSuccessioneQuery): Promise<TavolaSuccessione> {
    const tenantId = tenantDi(actor);
    const { unita } = await perimetroDi(actor);
    const tutto = unita === null;
    const nascondi = masksSensitiveClass(actor, "EVALUATION", null);
    const righe = await repo.tavola(pool, tenantId, unita, q.perimetro === "vertice");
    const critiche = righe.filter((r) => r.criticality === "REGISTRO");
    const altaScoperte = righe.filter((r) => r.criticality === "HIGH" && r.candidates === 0);
    const date = righe.map((r) => r.updated_on).filter((d): d is string => d !== null).sort();
    return {
      scope: tutto ? "TENANT" : "UNITA",
      summary: {
        critical: critiche.length,
        criticalWithPlan: critiche.filter((r) => r.has_plan).length,
        highWithoutCandidates: altaScoperte.length,
        highWithoutCandidatesBranch: altaScoperte.filter((r) => r.unit_type === "BRANCH").length,
        ...(nascondi
          ? { masked: ["chainGaps", "criticalReadyNow", "criticalWithinYear"] }
          : {
            criticalReadyNow: critiche.filter((r) => r.ready_now > 0).length,
            criticalWithinYear: critiche.filter((r) => r.within_year > 0).length,
            chainGaps: righe.reduce((n, r) => n + r.chain_gaps, 0),
          }),
      },
      items: righe.map((r) => ({
        ...coperturaPer(r, r.chain_gaps, nascondi),
        positionId: r.position_id,
        positionTitle: r.position_title,
        unitId: r.unit_id,
        unitName: r.unit_name,
        unitType: r.unit_type,
        criticality: criticita(r.criticality),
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
    const { unita, persone } = await perimetroDi(actor);
    const p = await repo.posto(pool, tenantId, positionId);
    if (!p) throw new NotFoundError("Posizione non trovata");
    // Fuori dal sotto-albero si risponde come per una posizione che non c'è: non si dice che esiste.
    if (unita !== null && (p.unit_id === null || !unita.includes(p.unit_id))) throw new NotFoundError("Posizione non trovata");
    const [piani, candidati] = await Promise.all([
      repo.pianiDelPosto(pool, tenantId, positionId),
      repo.candidatiDelPosto(pool, tenantId, positionId),
    ]);
    const lasciaBuco = (c: repo.CandidatoDb) =>
      c.readiness !== null && ENTRO_UN_ANNO.has(c.readiness) && c.own_position_id !== null && (c.own_candidates ?? 0) === 0;
    const nascondi = masksSensitiveClass(actor, "EVALUATION", null);
    // Fuori dal mandato HR il titolare vede la copertura del proprio posto, non chi lo coprirebbe.
    const mioPosto = p.holders.some((h) => h.userId === actor.userId);
    const mandatoHr = actor.roles.some((r) => HR_MANDATED_ROLES.has(r));
    const leggibili = candidati.filter((c) => mandatoHr || (!mioPosto && (persone === null || persone.has(c.user_id))));
    // L'ordine del repository è per prontezza: a chi non la può leggere direbbe chi è più pronto.
    if (nascondi) leggibili.sort((a, b) => a.name.localeCompare(b.name, "it"));
    const successors = leggibili.map((c) => ({
      userId: c.user_id,
      name: c.name,
      ...(masksSensitiveClass(actor, "EVALUATION", c.user_id)
        ? { masked: ["chainGap", "readiness"] }
        : { readiness: c.readiness, chainGap: lasciaBuco(c) }),
      status: c.status,
      poolId: c.pool_id,
      poolName: c.pool_name,
      updatedOn: c.updated_on,
      ownPost: c.own_position_id && c.own_position_title
        ? { positionId: c.own_position_id, positionTitle: c.own_position_title, unitId: c.own_unit_id, unitName: c.own_unit_name, candidates: c.own_candidates ?? 0 }
        : null,
    }));
    return {
      ...coperturaPer(p, candidati.filter(lasciaBuco).length, nascondi),
      positionId: p.position_id,
      positionTitle: p.position_title,
      unitId: p.unit_id,
      unitName: p.unit_name,
      criticality: criticita(p.criticality),
      reportsTo: p.reports_to_id && p.reports_to_title ? { positionId: p.reports_to_id, positionTitle: p.reports_to_title } : null,
      holders: p.holders,
      plans: piani.map((x) => ({ poolId: x.pool_id, name: x.name, status: x.status })),
      successors,
      successorsOutOfScope: candidati.length - leggibili.length,
    };
  },
};
