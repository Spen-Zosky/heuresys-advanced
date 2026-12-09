/**
 * apps/api/src/modules/processes/service.ts
 *
 * I processi del tenant e la loro scheda (V4). Visibilità solo-tenant (I5): un mandato di
 * piattaforma vede tutti i tenant; un processo fuori dal proprio tenant risponde 404, senza dire
 * che esiste.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { NotFoundError } from "../../errors/index.js";
import type { TenantProcessListQuery, TenantProcessListResponse, TenantProcessMapResponse, TenantProcessMatrixQuery, TenantProcessMatrixResponse, TenantProcessScheda } from "@heuresys/shared";
import { haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import * as repo from "./repository.js";
import { activityFromMeta, cardFromMeta, mapFromMeta, processCodes, unitCodes } from "./scheda-catalogo.js";

const tenantDi = (a: ActorContext): string | null => (haMandatoPiattaforma(a) ? null : a.tenantId);

export const processService = {
  async list(a: ActorContext, q: TenantProcessListQuery): Promise<TenantProcessListResponse> {
    const items = await repo.listProcesses(pool, tenantDi(a), q);
    return { items, total: items.length };
  },

  /**
   * La matrice processi × unità. Un mandato di piattaforma sceglie il tenant; gli altri vedono il proprio.
   * Senza scelta, un mandato di piattaforma riceve la matrice del primo tenant che ha processi, quello
   * che l'elenco gli mostra: il suo tenant (Heuresys) non ne ha, e ripiegare lì dava una matrice
   * vuota accanto a un elenco pieno (2026-11-21).
   */
  async matrice(a: ActorContext, q: TenantProcessMatrixQuery): Promise<TenantProcessMatrixResponse> {
    const tenantId = await tenantScelto(a, q.tenantId);
    if (tenantId === null) return { tenantId: null, processes: [], units: [], cells: [] };
    return repo.loadMatrix(pool, tenantId);
  },

  /** La mappa dei processi di primo livello (9/12): area, tipo, sottoprocessi, indicatori, relazioni. */
  async mappa(a: ActorContext, q: TenantProcessMatrixQuery, locale: string): Promise<TenantProcessMapResponse> {
    const tenantId = await tenantScelto(a, q.tenantId);
    if (tenantId === null) return { tenantId: null, processes: [] };
    const righe = await repo.loadMap(pool, tenantId);
    return {
      tenantId,
      processes: righe.map((r) => ({
        processId: r.processId, code: r.code, name: r.name,
        ownerUnitName: r.ownerUnitName, ownerPositionTitle: r.ownerPositionTitle,
        activityCount: r.activityCount, subprocesses: r.subprocesses,
        ...mapFromMeta(r.it, r.en, locale),
      })),
    };
  },

  async scheda(a: ActorContext, id: string, locale = "it"): Promise<TenantProcessScheda> {
    const process = await repo.findProcess(pool, tenantDi(a), id);
    if (!process) throw new NotFoundError("Process");
    const tenantId = process.tenantId;
    const subprocesses = process.level === 1 ? await repo.listProcesses(pool, tenantId, { parentId: process.processId }) : [];
    const ids = [process.processId, ...subprocesses.map((s) => s.processId)];
    const [grezze, units, modelli, approvals, projects, meta] = await Promise.all([
      repo.loadActivities(pool, ids),
      repo.loadUnits(pool, tenantId, ids),
      repo.modelProcessIds(pool, ids),
      repo.countApprovals(pool, tenantId, ids),
      repo.loadProjects(pool, tenantId, ids),
      repo.loadCardMeta(pool, process.processId),
    ]);
    // I dettagli del catalogo nella lingua della richiesta (9/12); i metadati grezzi non escono.
    const dettagli = grezze.map((x) => activityFromMeta(x.meta, locale));
    const activities = grezze.map(({ meta: _meta, ...x }, i) => ({ ...x, ...dettagli[i]! }));
    const card = cardFromMeta(meta.it, meta.en, locale);
    const [unitsByCode, relatedProcesses] = await Promise.all([
      repo.unitsByCode(pool, tenantId, unitCodes(card, dettagli)),
      repo.processesByCode(pool, tenantId, processCodes(card, dettagli, new Set(activities.map((x) => x.code)))),
    ]);
    const posizioni = [...new Set(activities.map((x) => x.executorPositionId).filter((x): x is string => x !== null))];
    const [kpis, skills] = await Promise.all([repo.loadKpis(pool, tenantId, modelli), repo.loadSkills(pool, tenantId, posizioni)]);
    return { process, subprocesses, activities, units, kpis, skills, approvals, projects, card, unitsByCode, relatedProcesses };
  },
};

/**
 * Il tenant di una vista d'insieme. Un mandato di piattaforma sceglie il tenant; gli altri vedono il
 * proprio. Senza scelta, un mandato di piattaforma riceve il primo tenant che ha processi, quello
 * che l'elenco gli mostra: il suo tenant (Heuresys) non ne ha, e ripiegare lì dava una vista vuota
 * accanto a un elenco pieno (2026-11-21).
 */
async function tenantScelto(a: ActorContext, scelto: string | undefined): Promise<string | null> {
  let tenantId = haMandatoPiattaforma(a) ? (scelto ?? null) : a.tenantId;
  if (haMandatoPiattaforma(a) && !tenantId) {
    const visti = await repo.listProcesses(pool, null, { level: 1 } as TenantProcessListQuery);
    tenantId = visti[0]?.tenantId ?? a.tenantId;
  }
  return tenantId;
}
