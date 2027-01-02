/**
 * apps/api/src/modules/positions/service.ts
 * Business logic for the positions module. Scope filter:
 *  - PLATFORM_ADMIN: cross-tenant
 *  - Others: own-tenant only (positions are tenant-scoped)
 *  - position:update for MANAGER: must own the position (• per AUTH §6)
 *  - position:delete for MANAGER: not granted (— per AUTH §6)
 */

import { pool, withTransaction } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";

export type { ActorContext };
import { NotFoundError, ConflictError, ForbiddenError, ValidationError } from "../../errors/index.js";
import type {
  Position,
  PositionListQuery,
  PositionListResponse,
  CreatePositionBody,
  UpdatePositionBody,
  PositionSkillRequirement,
  AddPositionSkillBody,
  PositionKpiRequirement,
  AddPositionKpiBody,
  UpdatePositionKpiBody,
  PositionIntelligenceProfile,
  PositionLearningRequirement,
  PositionLearningModule,
} from "@heuresys/shared";
import { TENANT_WIDE_MANDATE_ROLES } from "../../lib/scope/resolver.js";
import { activeDomainsOf } from "../../lib/scope/domains.js";
import { modalitaDellaVista } from "../../lib/scope/matrix.js";
import { maskFields, type Masked } from "../../lib/scope/mask.js";
import * as repo from "./repository.js";
import { esigiNelPerimetro } from "../../lib/scope/perimetro.js";

/**
 * S-7 del piano interfacce (docs/piani/PIANO_interfacce_20261103.md; analisi V4 D-03,
 * decisione 5 confermata da Enzo il 2026-11-03).
 *
 * Il peso economico di una posizione e' una retribuzione indiretta: misurato nel 2026-08,
 * 280 posizioni su 299 hanno un solo titolare, quindi il valore e' individuale. La rotta
 * delle retribuzioni (`compensation/service.ts`) lo maschera gia'; qui usciva in chiaro a
 * chiunque avesse `position:read`. Insieme al peso si trattiene il proprietario della
 * posizione, che e' il nome da cui il peso si ricondurrebbe a una persona; e nel profilo
 * della posizione (PIP) il profilo retributivo, che porta la banda.
 *
 * CHI LO VEDE lo decide M1, non una lista di ruoli: solo chi legge `COMPENSATION` in chiaro
 * (`edit` o `read`) per uno dei suoi domini. Oggi e' il solo mandato HR; il capo di una
 * catena ha `mask`, il mandato di piattaforma `mask`, i domini funzionali `none`. Il valore
 * resta nel database e il servizio decide `canUpdate` sulla riga vera: la maschera riguarda
 * solo cio' che si consegna.
 */
const CAMPI_ECONOMICI_DELLA_POSIZIONE = ["economicWeight", "ownerUserId"] as const;
const CAMPI_ECONOMICI_DEL_PROFILO = ["compensationProfile", "economicWeight", "ownerUserId"] as const;

/** I17: chi e' proprietario della posizione vede di esserlo; il peso resta trattenuto. */
function campiDaTrattenere(
  actor: ActorContext,
  ownerUserId: string | null,
  campi: readonly string[],
): string[] {
  return campi.filter((c) => !(c === "ownerUserId" && ownerUserId !== null && ownerUserId === actor.userId));
}

async function nascondeIlPesoEconomico(actor: ActorContext): Promise<boolean> {
  const domini = await activeDomainsOf(pool, actor);
  return modalitaDellaVista(domini, ["COMPENSATION"]) !== "open";
}

function mascheraPosizione(actor: ActorContext, maschera: boolean, p: Position): Masked<Position> {
  return maschera
    ? maskFields(p, campiDaTrattenere(actor, p.ownerUserId ?? null, CAMPI_ECONOMICI_DELLA_POSIZIONE))
    : p;
}

// [#99 F3] Era una lista locale: `["PLATFORM_ADMIN", "TENANT_ADMIN", "HRMS_MANAGER"]`.
// Stessi ruoli, ma ora composti dai mandati canonici — un ruolo che entra o esce da un
// mandato arriva qui da se', invece di restare indietro in silenzio.

function isPlatformAdmin(a: ActorContext): boolean {
  return a.roles.includes("PLATFORM_ADMIN");
}
function isAdminLike(a: ActorContext): boolean {
  return a.roles.some((r) => TENANT_WIDE_MANDATE_ROLES.has(r));
}
function isManager(a: ActorContext): boolean {
  return a.roles.includes("MANAGER");
}
function requireOwnTenant(a: ActorContext): string {
  if (!a.tenantId) throw new ForbiddenError("Tenant context required");
  return a.tenantId;
}

async function ensureSameTenant(actor: ActorContext, target: Position): Promise<void> {
  if (isPlatformAdmin(actor)) return;
  if (!actor.tenantId || target.tenantId !== actor.tenantId) {
    throw new NotFoundError("Position"); // anti-enumeration
  }
}

async function canUpdate(actor: ActorContext, target: Position): Promise<boolean> {
  if (isAdminLike(actor)) {
    if (isPlatformAdmin(actor)) return true;
    return target.tenantId === actor.tenantId;
  }
  if (isManager(actor)) {
    return target.tenantId === actor.tenantId && target.ownerUserId === actor.userId;
  }
  return false;
}

const MOTIVAZIONE_DELL_AGENTE = "Registrata dall'agente per conto di chi ha confermato la scrittura.";

/**
 * La motivazione da scrivere nel registro delle posizioni critiche (000533), o `null` se non c'è
 * niente da scrivere. Quando una posizione **diventa** critica la persona deve dire perché; se la
 * scrittura arriva dall'agente e non la porta, la registra l'agente.
 */
function motivazioneCritica(
  actor: ActorContext,
  body: { criticality?: string | null; criticalityRationale?: string },
  prima: string | null,
): string | null {
  const dopo = body.criticality === undefined ? prima : body.criticality;
  if (dopo !== "CRITICAL") return null;
  if (body.criticalityRationale) return body.criticalityRationale;
  if (prima === "CRITICAL") return null;
  if (actor.agente) return MOTIVAZIONE_DELL_AGENTE;
  throw new ValidationError(
    { criticalityRationale: "required" },
    "A rationale is required to mark a position as critical",
  );
}

export const positionsService = {
  async list(actor: ActorContext, query: PositionListQuery): Promise<PositionListResponse> {
    // R5: la piattaforma vede tutti i tenant e può filtrarne uno; per chi ha un tenant il
    // filtro della richiesta è ignorato, il perimetro resta il suo.
    const tenantId = isPlatformAdmin(actor) ? query.tenantId : requireOwnTenant(actor);
    const page = await repo.listPositions(pool, { tenantId, query });
    const maschera = await nascondeIlPesoEconomico(actor);
    return {
      ...page,
      items: page.items.map((p) => {
        const {
          incumbentFirstName, incumbentLastName, incumbentDisplayName,
          organizationUnitName, siteName, tenantName, ...pos
        } = p;
        return {
          ...mascheraPosizione(actor, maschera, pos),
          incumbentFirstName, incumbentLastName, incumbentDisplayName,
          organizationUnitName, siteName, tenantName,
        };
      }),
    };
  },

  async getById(actor: ActorContext, id: string): Promise<Position> {
    const target = await repo.findPositionById(pool, id);
    if (!target) throw new NotFoundError("Position");
    await ensureSameTenant(actor, target);
    return mascheraPosizione(actor, await nascondeIlPesoEconomico(actor), target);
  },

  async create(actor: ActorContext, body: CreatePositionBody): Promise<Position> {
    // Route preHandler gates position:create (PLATFORM/TENANT/HRMS_MANAGER).
    let tenantId: string;
    if (isPlatformAdmin(actor)) {
      tenantId = body.tenantId ?? actor.tenantId ?? "";
      if (!tenantId) {
        throw new ForbiddenError(
          "PLATFORM_ADMIN must supply body.tenantId",
          "TENANT_ID_REQUIRED",
        );
      }
    } else {
      tenantId = requireOwnTenant(actor);
    }
    const dup = await repo.findPositionByCodeInTenant(pool, tenantId, body.code);
    if (dup) {
      throw new ConflictError(
        `Position code '${body.code}' already in use in this tenant`,
        "POSITION_CODE_CONFLICT",
      );
    }
    const motivazione = motivazioneCritica(actor, body, null);
    const created = await withTransaction(async (tx) => {
      const nuova = await repo.insertPosition(tx, tenantId, body, actor.userId);
      if (motivazione) {
        await repo.motivaPosizioneCritica(tx, nuova.positionId, motivazione, { userId: actor.userId, agente: !!actor.agente });
      }
      return nuova;
    });
    return mascheraPosizione(actor, await nascondeIlPesoEconomico(actor), created);
  },

  async update(actor: ActorContext, id: string, patch: UpdatePositionBody): Promise<Position> {
    const target = await repo.findPositionById(pool, id);
    if (!target) throw new NotFoundError("Position");
    if (!(await canUpdate(actor, target))) {
      // Hide existence for cross-tenant; 403 within tenant on insufficient scope.
      if (isPlatformAdmin(actor) || target.tenantId === actor.tenantId) {
        throw new ForbiddenError(
          "Insufficient privileges to update this position",
          "POSITION_UPDATE_FORBIDDEN",
        );
      }
      throw new NotFoundError("Position");
    }
    const updated = await withTransaction(async (tx) => {
      // letta nella transazione: due scritture insieme non decidono su un valore vecchio
      const motivazione = motivazioneCritica(actor, patch, await repo.criticitaBloccata(tx, id));
      const riga = await repo.updatePositionPartial(tx, id, patch, actor.userId);
      if (riga && motivazione) {
        await repo.motivaPosizioneCritica(tx, id, motivazione, { userId: actor.userId, agente: !!actor.agente });
      }
      return riga;
    });
    if (!updated) throw new NotFoundError("Position");
    return mascheraPosizione(actor, await nascondeIlPesoEconomico(actor), updated);
  },

  async softDelete(actor: ActorContext, id: string): Promise<void> {
    const target = await repo.findPositionById(pool, id);
    if (!target) throw new NotFoundError("Position");
    // Only admin-like roles per matrix.
    if (!isAdminLike(actor)) {
      throw new ForbiddenError(
        "Insufficient privileges to delete positions",
        "POSITION_DELETE_FORBIDDEN",
      );
    }
    if (!isPlatformAdmin(actor) && target.tenantId !== actor.tenantId) {
      throw new NotFoundError("Position");
    }
    const ok = await repo.softDeletePosition(pool, id);
    if (!ok) {
      throw new ConflictError("Position already inactive", "POSITION_ALREADY_INACTIVE");
    }
  },

  /* -------------------------------------------------- PIP read */

  async getIntelligenceProfile(
    actor: ActorContext,
    id: string,
  ): Promise<PositionIntelligenceProfile> {
    const profile = await repo.findIntelligenceProfile(pool, id);
    if (!profile) throw new NotFoundError("Position");
    if (!isPlatformAdmin(actor)) {
      if (!actor.tenantId || profile.tenantId !== actor.tenantId) {
        throw new NotFoundError("Position");
      }
    }
    return (await nascondeIlPesoEconomico(actor))
      ? maskFields(profile, campiDaTrattenere(actor, profile.ownerUserId ?? null, CAMPI_ECONOMICI_DEL_PROFILO))
      : profile;
  },

  /* -------------------------------------------------- skill requirements */

  async listSkills(actor: ActorContext, positionId: string): Promise<PositionSkillRequirement[]> {
    const pos = await this.getById(actor, positionId); // re-uses scope check
    return repo.listSkillRequirements(pool, pos.positionId);
  },

  async addSkill(
    actor: ActorContext,
    positionId: string,
    body: AddPositionSkillBody,
  ): Promise<PositionSkillRequirement> {
    const pos = await this.getById(actor, positionId);
    if (!(await canUpdate(actor, pos))) {
      throw new ForbiddenError(
        "Insufficient privileges to modify this position's skills",
        "POSITION_SKILL_WRITE_FORBIDDEN",
      );
    }
    const dup = await repo.findSkillRequirement(pool, pos.positionId, body.skillId);
    if (dup) {
      throw new ConflictError(
        "Skill requirement already exists on this position",
        "POSITION_SKILL_DUPLICATE",
      );
    }
    await esigiNelPerimetro(pool, "competenze", body.skillId, pos.tenantId);
    return repo.insertSkillRequirement(pool, pos.positionId, pos.tenantId, body, actor.userId);
  },

  async removeSkill(actor: ActorContext, positionId: string, skillId: string): Promise<void> {
    const pos = await this.getById(actor, positionId);
    if (!(await canUpdate(actor, pos))) {
      throw new ForbiddenError(
        "Insufficient privileges to modify this position's skills",
        "POSITION_SKILL_WRITE_FORBIDDEN",
      );
    }
    const ok = await repo.deleteSkillRequirement(pool, pos.positionId, skillId);
    if (!ok) throw new NotFoundError("Skill requirement");
  },

  /* -------------------------------------------------- learning bridge (#25 A/L5, read-only) */

  /** Come sono cambiati nel tempo i requisiti di competenza della posizione. */
  async listSkillRequirementHistory(actor: ActorContext, positionId: string) {
    const pos = await this.getById(actor, positionId); // riusa il controllo di visibilita'
    return repo.listSkillRequirementHistory(pool, pos.positionId, pos.tenantId ?? undefined);
  },

  async listLearningRequirements(
    actor: ActorContext,
    positionId: string,
  ): Promise<PositionLearningRequirement[]> {
    const pos = await this.getById(actor, positionId); // re-uses scope check
    return repo.listLearningRequirements(pool, pos.positionId);
  },

  async listLearningModules(
    actor: ActorContext,
    positionId: string,
  ): Promise<PositionLearningModule[]> {
    const pos = await this.getById(actor, positionId); // re-uses scope check
    return repo.listLearningModuleCoverage(pool, pos.positionId);
  },

  /* -------------------------------------------------- kpi requirements (WI-D2: read + write) */

  async listKpis(actor: ActorContext, positionId: string): Promise<PositionKpiRequirement[]> {
    const pos = await this.getById(actor, positionId);
    return repo.listKpiRequirements(pool, pos.positionId);
  },

  async addKpi(
    actor: ActorContext,
    positionId: string,
    body: AddPositionKpiBody,
  ): Promise<PositionKpiRequirement> {
    const pos = await this.getById(actor, positionId);
    if (!(await canUpdate(actor, pos))) {
      throw new ForbiddenError(
        "Insufficient privileges to modify this position's KPIs",
        "POSITION_KPI_WRITE_FORBIDDEN",
      );
    }
    const dup = await repo.findKpiRequirement(pool, pos.positionId, body.kpiDefinitionId);
    if (dup) {
      throw new ConflictError(
        "KPI requirement already exists on this position",
        "POSITION_KPI_DUPLICATE",
      );
    }
    await esigiNelPerimetro(pool, "indicatori", body.kpiDefinitionId, pos.tenantId);
    return repo.insertKpiRequirement(pool, pos.positionId, pos.tenantId, body, actor.userId);
  },

  async updateKpi(
    actor: ActorContext,
    positionId: string,
    kpiDefinitionId: string,
    patch: UpdatePositionKpiBody,
  ): Promise<PositionKpiRequirement> {
    const pos = await this.getById(actor, positionId);
    if (!(await canUpdate(actor, pos))) {
      throw new ForbiddenError(
        "Insufficient privileges to modify this position's KPIs",
        "POSITION_KPI_WRITE_FORBIDDEN",
      );
    }
    const updated = await repo.updateKpiRequirement(pool, pos.positionId, kpiDefinitionId, patch, actor.userId);
    if (!updated) throw new NotFoundError("KPI requirement");
    return updated;
  },

  async removeKpi(actor: ActorContext, positionId: string, kpiDefinitionId: string): Promise<void> {
    const pos = await this.getById(actor, positionId);
    if (!(await canUpdate(actor, pos))) {
      throw new ForbiddenError(
        "Insufficient privileges to modify this position's KPIs",
        "POSITION_KPI_WRITE_FORBIDDEN",
      );
    }
    const ok = await repo.deleteKpiRequirement(pool, pos.positionId, kpiDefinitionId);
    if (!ok) throw new NotFoundError("KPI requirement");
  },
};
