/**
 * apps/api/src/modules/users/service.ts
 * Business logic for the users module. Enforces the 4-tier scope filter
 * (PLATFORM_ADMIN / TENANT_ADMIN / MANAGER team / USER self) per
 * AUTH_SECURITY_PLAN §6 matrix, and the field-level restriction for
 * non-privileged actors on PATCH.
 */

import { pool, withTransaction } from "../../db/client.js";
import { insertLoginEvent, revokeAllRefreshTokensForUser } from "../auth/repository.js";
import type { ActorContext } from "../../lib/actor.js";
import type { PoolClient } from "pg";

export type { ActorContext };
import {
  NotFoundError,
  ConflictError,
  ForbiddenError,
} from "../../errors/index.js";
import type { RoleCode } from "../../config/constants.js";
import type {
  User,
  UserDossier,
  UserListQuery,
  UserListResponse,
  UserAccess,
  CreateUserBody,
  UpdateUserBody,
  RoleGrant,
} from "@heuresys/shared";
import { NON_PRIVILEGED_UPDATABLE_FIELDS } from "@heuresys/shared";
import * as repo from "./repository.js";
// #81 — il dossier non riscrive le letture per-persona: riusa QUELLE del portale
// personale, che sono gia' parametrizzate sull'utente. Una sola implementazione
// per ogni dimensione, cosi' la vista di se' e quella di chi ha titolo non
// possono divergere.
import * as meRepo from "../me/repository.js";
import {
  resolveOrgReadScope, canReadOrgTarget, HR_MANDATED_ROLES, haPerimetroTenantMascherato,
} from "../../lib/scope/resolver.js";
import {
  MANDATE_ROLES, haMandatoUtenze, puoAmministrareUtenzaDi, puoConcedereRuoli, ruoloDelPianoDiPiattaforma,
} from "../../lib/scope/mandati.js";
import { masksSensitiveClass, masksTopOfChainPay, maskFields } from "../../lib/scope/mask.js";
import { chainLevelOf } from "../../lib/scope/org.js";
import { serveConferma } from "../../lib/scope/conferma.js";
import { isPlatform } from "../../lib/actor.js";
import { DOSSIER_PRIV_SECTIONS, type UserDossierProfile } from "@heuresys/shared";
import { cognomeNome } from "../../lib/nome-persona-sql.js";

const NON_PRIVILEGED_FIELDS = new Set<string>(NON_PRIVILEGED_UPDATABLE_FIELDS);

/**
 * #124 D1 (ADR-0032) — cosa il dossier NASCONDE al mandato piattaforma puro.
 * Il dossier e' nato prima del mask (#81 < S1044) ed esponeva buste paga,
 * stipendio e valutazioni altrui al PLATFORM_ADMIN: la riga resta (periodi,
 * stati, esistenza del record), il denaro e il giudizio no. Self (I17) e
 * mandato HR (I20) leggono sempre tutto; /v1/me/* non passa da qui.
 */
const PAY_SLIP_MONEY_FIELDS = ["grossPay", "netPay", "deductions"] as const;
const EMPLOYMENT_PAY_FIELDS = [
  "salary", "currency", "payScaleArea", "payScaleType",
  "payScaleGroup", "payScaleLevel", "payPeriodsPerYear",
] as const;
// l'inquadramento CCNL resta: e' classificazione contrattuale, non importo
const CONTRACT_MONEY_FIELDS = ["grossAnnualSalary", "currency", "salaryType", "paymentFrequency"] as const;
const REVIEW_JUDGMENT_FIELDS = [
  "overallRating", "goalRating", "competencyRating",
  "potentialRating", "performanceBox", "potentialBox",
] as const;

function isPlatformAdmin(a: ActorContext): boolean {
  return a.roles.includes("PLATFORM_ADMIN");
}
function requireOwnTenant(a: ActorContext): string {
  if (!a.tenantId) throw new ForbiddenError("Tenant context required");
  return a.tenantId;
}

/**
 * The actor's organizational read scope, mapped to the users-repo filter shape.
 * Delegates to the shared resolver (ADR-0027 F1): PLATFORM_ADMIN → all; HR-mandated
 * (TENANT_ADMIN, HRMS_MANAGER) → whole tenant; anyone with reports → their TRANSITIVE
 * org sub-tree; everyone else → self. (Was a one-hop MANAGER-team walk.)
 */
async function resolveReadScope(actor: ActorContext): Promise<{
  tenantId?: string;
  userIdAllowList?: string[];
}> {
  const scope = await resolveOrgReadScope(pool, actor);
  switch (scope.kind) {
    case "all":
      return {};
    case "tenant":
      return { tenantId: scope.tenantId };
    case "subtree":
    case "self":
      return { tenantId: scope.tenantId, userIdAllowList: scope.userIdAllowList };
  }
}

async function canActOnTarget(
  actor: ActorContext,
  target: User,
  intent: "read" | "update" | "delete",
): Promise<boolean> {
  if (intent === "delete") {
    // Delete stays a mandate act — no org axis grants it: PLATFORM_ADMIN, or TENANT_ADMIN /
    // HRMS_MANAGER in their own tenant (`haMandatoUtenze`, Enzo 2026-11-28).
    if (isPlatformAdmin(actor)) return true;
    if (!actor.tenantId || target.tenantId !== actor.tenantId) return false;
    return haMandatoUtenze(actor);
  }
  // read / update: self, HR-mandate, or the actor's TRANSITIVE org sub-tree (ADR-0027 F1).
  // Field-level limits for non-admins are enforced separately by ensureFieldsAllowed.
  return canReadOrgTarget(pool, actor, target.userId, target.tenantId);
}

/**
 * Segnalazione di sicurezza sulla #604 (2026-11-29): l'utenza di chi ha un grado pari o superiore
 * (mandato forte, piano di piattaforma) non si modifica, disattiva o cancella da qui. Un mandato si
 * toglie con un atto deciso da un secondo titolare (ADR-0050 D4). La propria utenza resta fuori dalla
 * regola: i suoi limiti sono SELF_DEACTIVATE / SELF_PURGE e i campi ordinari.
 */
async function ensureTargetRankAllowed(actor: ActorContext, target: User): Promise<void> {
  if (target.userId === actor.userId) return;
  const ruoli = (await repo.listRoleGrantsForUser(pool, target.userId)).map((g) => g.roleCode as RoleCode);
  if (!puoAmministrareUtenzaDi(actor, ruoli)) {
    throw new ForbiddenError(
      "The account of a holder of an equal or higher role cannot be changed, deactivated or deleted here; a mandate is withdrawn with a mandate act",
      "TARGET_RANK_FORBIDDEN",
    );
  }
}

function ensureFieldsAllowed(actor: ActorContext, patch: UpdateUserBody): void {
  if (isPlatformAdmin(actor) || haMandatoUtenze(actor)) return;
  for (const k of Object.keys(patch)) {
    if (!NON_PRIVILEGED_FIELDS.has(k)) {
      throw new ForbiddenError(
        `Field '${k}' cannot be updated at your privilege level`,
        "FIELD_NOT_ALLOWED",
      );
    }
  }
}

/** Il mandato sulle utenze: chi vede una persona senza averlo non ne tocca gli accessi. */
const amministraUtenze = (a: ActorContext): boolean => isPlatformAdmin(a) || haMandatoUtenze(a);

async function utenzaVisibile(actor: ActorContext, id: string): Promise<User> {
  const target = await repo.findUserById(pool, id);
  if (!target || !(await canActOnTarget(actor, target, "read"))) throw new NotFoundError("User");
  return target;
}

/** Chi può togliere o ridare gli accessi: il mandato, non su di sé, non su chi ha un grado pari o superiore. */
async function utenzaDaAmministrare(actor: ActorContext, id: string): Promise<User> {
  const target = await utenzaVisibile(actor, id);
  if (!amministraUtenze(actor)) {
    throw new ForbiddenError("Only who administers the accounts can change a person's access", "PERMISSION_DENIED");
  }
  if (target.userId === actor.userId) throw new ConflictError("Cannot change your own access", "SELF_ACCESS_CHANGE");
  await ensureTargetRankAllowed(actor, target);
  return target;
}

/** La traccia: un evento del registro degli accessi, che dice il gesto, il motivo e chi l'ha fatto. */
async function registraAccesso(
  client: PoolClient, target: User, actor: ActorContext,
  details: { action: "REMOVED" | "RESTORED"; reason: string },
): Promise<void> {
  await insertLoginEvent(client, {
    userId: target.userId, tenantId: target.tenantId, type: "ACCOUNT_LOCKED", ip: null, userAgent: null,
    details: { ...details, actorUserId: actor.userId, at: new Date().toISOString() },
  });
}

export const usersService = {
  async list(actor: ActorContext, query: UserListQuery): Promise<UserListResponse> {
    const scope = await resolveReadScope(actor);
    // R5: il filtro per tenant vale solo per chi vede tutti i tenant; per gli altri il
    // perimetro resta quello del servizio, qualunque cosa chieda la richiesta.
    if (scope.tenantId === undefined && query.tenantId) scope.tenantId = query.tenantId;
    return repo.listUsers(pool, { ...scope, query });
  },

  async getById(actor: ActorContext, id: string): Promise<User> {
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    if (!(await canActOnTarget(actor, target, "read"))) {
      // 404 to prevent existence enumeration across tenant / team boundary.
      throw new NotFoundError("User");
    }
    return target;
  },

  /**
   * #81 — il DOSSIER della persona: cio' che la scheda deve saper raccontare.
   *
   * Stesso cancello della lettura anagrafica (`canActOnTarget(read)` →
   * `canReadOrgTarget`): sono dati SENSIBILI e passano dalla catena
   * ORGANIZZATIVA, mai dall'appartenenza a un team (I18, regola cardinale).
   * Come per `getById`, un soggetto fuori portata risponde 404 e non 403: un
   * 403 confermerebbe che quella persona esiste.
   *
   * Le sezioni si caricano in parallelo perche' sono indipendenti fra loro.
   */
  async getDossier(actor: ActorContext, id: string): Promise<UserDossier> {
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    if (!(await canActOnTarget(actor, target, "read"))) {
      throw new NotFoundError("User");
    }

    // I ruoli che contano per la vista sono quelli del SOGGETTO (loadProfileFull
    // li usa per decidere cosa il profilo espone di se'), non quelli di chi guarda.
    const targetRoles = (await repo.listRoleGrantsForUser(pool, id)).map((g) => g.roleCode);

    // alcune letture rendono gia' {items,total}, altre l'array nudo: si
    // normalizza qui, una volta sola, invece di piegare lo schema
    const [
      profile, positionsRes, contracts, paySlips, performance,
      attendance, skillsRes, learningRes, certificationsRes, goals, careerTargetsRes,
    ] = await Promise.all([
      meRepo.loadProfileFull(pool, id, targetRoles),
      meRepo.listMyPositions(pool, id),
      meRepo.loadContracts(pool, id),
      meRepo.loadPaySlips(pool, id),
      meRepo.loadPerformance(pool, id),
      meRepo.loadAttendance(pool, id),
      meRepo.listMySkills(pool, id),
      meRepo.listMyLearning(pool, id),
      meRepo.listMyCertifications(pool, id),
      meRepo.loadMyGoals(pool, id),
      meRepo.listMyCareerTargets(pool, id),
    ]);
    const positions = positionsRes.items;
    const skills = skillsRes.items;
    const learning = learningRes.items;
    const certifications = certificationsRes.items;
    // D3-23: il nome della posizione bersaglio, non il suo identificativo.
    const nomiPosizione = careerTargetsRes.items.length
      ? await pool.query<{ id: string; titolo: string | null }>(
          `SELECT position_id AS id, position_title AS titolo FROM sys.sys_positions WHERE position_id = ANY($1::uuid[])`,
          [careerTargetsRes.items.map((c) => c.positionId)],
        )
      : { rows: [] as Array<{ id: string; titolo: string | null }> };
    const titoli = new Map(nomiPosizione.rows.map((r) => [r.id, r.titolo]));
    const careerTargets = careerTargetsRes.items.map((c) => ({ ...c, positionName: titoli.get(c.positionId) ?? null }));
    if (!profile) throw new NotFoundError("User");

    // ADR-0032: il mandato piattaforma da solo non apre COMPENSATION/EVALUATION.
    // D11 — `masksSensitiveClass` e non più il solo mandato di piattaforma: il dossier è
    // la superficie in cui si vede il terzo stato (tenant-wide mascherato, ADR-0036 §5,
    // quinta eccezione). Per ogni altro attore il predicato risponde esattamente come prima.
    // ADR-0050 D5: per mandato e fuori dalla catena, senza una conferma recente del secondo
    // fattore le due classi si trattengono come per gli altri mascheramenti, e la risposta
    // dice perché, così la pagina può chiedere la conferma invece di mostrare un vuoto.
    const [d5Comp, d5Eval] = await Promise.all([
      serveConferma(pool, actor, "COMPENSATION", id),
      serveConferma(pool, actor, "EVALUATION", id),
    ]);
    const masksEval = masksSensitiveClass(actor, "EVALUATION", id) || d5Eval;

    /* #99 F4 — la soglia di catena arriva anche QUI, e non era un dettaglio.
     *
     * ADR-0036 §5, terza eccezione al mandato HR: la retribuzione di un vertice si legge
     * **solo da pari livello o più in alto**. `compensation/service.ts` la applicava dal
     * 2026-08-14; il dossier no, e usciva lo stesso identico dato. Misurato prima di
     * correggere: un mandato HR di livello 3 leggeva la busta di luglio 2026 di un vertice
     * — 3.741,23 € lordi — aprendo `/v1/users/:id/dossier`, mentre la stessa persona non
     * la vedeva da `/v1/compensation/*`. Due porte, due risposte, stesso dato.
     *
     * Non è una seconda implementazione della regola: sono le stesse due funzioni che usa
     * compensation. La regola vive in un posto solo, e qui la si chiama. */
    const [livelloAttore, livelloSoggetto] = await Promise.all([
      chainLevelOf(pool, actor.userId),
      chainLevelOf(pool, id),
    ]);
    const masksComp =
      masksSensitiveClass(actor, "COMPENSATION", id) ||
      masksTopOfChainPay(actor, id, livelloAttore, livelloSoggetto) ||
      d5Comp;

    // #124 D2 — strato 1: la sfera PRIVATA dell'anagrafica (matrice dei domini,
    // cella line_management/IDENTITY = mask) va a self, mandato HR e mandato
    // piattaforma; il manager di linea riceve il professionale + la
    // dichiarazione di cosa è stato trattenuto.
    // D11 — il perimetro tenant-wide mascherato entra QUI accanto agli altri tre, e non è
    // un allargamento silenzioso: il mandato di D11 lo dice per iscritto — «PERSONAL e SKILL
    // non toccate dal mascheramento», che per il DPO è il proprio mestiere (una richiesta di
    // accesso o di cancellazione si istruisce sull'anagrafica, non sugli stipendi). Ciò che
    // resta tolto sono le due classi che la quinta eccezione di ADR-0036 §5 nomina, ed è
    // `masksComp`/`masksEval` a toglierle, non questa riga.
    const readsPriv =
      actor.userId === id ||
      actor.roles.some((r) => HR_MANDATED_ROLES.has(r)) ||
      haPerimetroTenantMascherato(actor) ||
      isPlatform(actor);
    let outProfile: UserDossierProfile = profile;
    if (!readsPriv) {
      const { addresses: _a, banking: _b, contacts: _c, documents: _d,
              education: _e, emergency: _g, family: _f, identity: _i,
              ...pro } = profile;
      outProfile = { ...pro, maskedSections: [...DOSSIER_PRIV_SECTIONS] };
    }
    if (masksComp && outProfile.employment) {
      outProfile = { ...outProfile, employment: maskFields(outProfile.employment, EMPLOYMENT_PAY_FIELDS) };
    }

    return {
      // R1: la scheda si intitola «Cognome, Nome», non col nome visibile (Nome Cognome).
      profile: { ...outProfile, displayName: cognomeNome({ displayName: outProfile.displayName ?? null, firstName: target.firstName, lastName: target.lastName }) },
      positions,
      contracts: masksComp ? contracts.map((c) => maskFields(c, CONTRACT_MONEY_FIELDS)) : contracts,
      paySlips: masksComp ? paySlips.map((p) => maskFields(p, PAY_SLIP_MONEY_FIELDS)) : paySlips,
      performance: masksEval ? performance.map((r) => maskFields(r, REVIEW_JUDGMENT_FIELDS)) : performance,
      attendance, skills, learning, certifications, goals, careerTargets,
      ...(d5Comp || d5Eval
        ? { stepUpRequired: [...(d5Comp ? ["COMPENSATION" as const] : []), ...(d5Eval ? ["EVALUATION" as const] : [])] }
        : {}),
    };
  },

  async create(actor: ActorContext, body: CreateUserBody): Promise<User> {
    // Route preHandler gates user:create (PLATFORM/TENANT_ADMIN per matrix).
    // PLATFORM_ADMIN may target any tenant via body.tenantId (and is the only
    // path that can create users in tenants other than its own seat). If
    // body.tenantId is omitted, fall back to actor.tenantId; that requires
    // PLATFORM_ADMIN to have a non-null tenant context (rare since their
    // grants are tenant-NULL — so they typically MUST supply body.tenantId).
    // TENANT_ADMIN: ignore body.tenantId entirely; force actor.tenantId.
    let tenantId: string;
    if (isPlatformAdmin(actor)) {
      if (body.tenantId) {
        tenantId = body.tenantId;
      } else if (actor.tenantId) {
        tenantId = actor.tenantId;
      } else {
        throw new ForbiddenError(
          "PLATFORM_ADMIN must supply body.tenantId when creating outside their own tenant",
          "TENANT_ID_REQUIRED",
        );
      }
    } else {
      tenantId = requireOwnTenant(actor);
    }
    const dup = await repo.findUserByEmailInTenant(pool, tenantId, body.email);
    if (dup) {
      throw new ConflictError(
        `Email '${body.email}' already in use in this tenant`,
        "USER_EMAIL_CONFLICT",
      );
    }
    return repo.insertUser(pool, tenantId, body);
  },

  async update(
    actor: ActorContext,
    id: string,
    patch: UpdateUserBody,
  ): Promise<User> {
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    if (!(await canActOnTarget(actor, target, "update"))) {
      throw new NotFoundError("User");
    }
    ensureFieldsAllowed(actor, patch);
    await ensureTargetRankAllowed(actor, target);

    // Email uniqueness check on rename (per-tenant unique index).
    if (patch.email && patch.email.toLowerCase() !== target.email.toLowerCase()) {
      const dup = await repo.findUserByEmailInTenant(pool, target.tenantId, patch.email);
      if (dup && dup.userId !== target.userId) {
        throw new ConflictError(
          `Email '${patch.email}' already in use in this tenant`,
          "USER_EMAIL_CONFLICT",
        );
      }
    }

    const updated = await withTransaction(async (client) => {
      // Gli accessi tolti non tornano da qui: un modulo aperto prima rimanderebbe lo stato di allora, e la
      // persona rientrerebbe senza che nessuno l'abbia deciso. Riletto sotto lock, non da `target`.
      if (patch.status !== undefined && patch.status !== "SUSPENDED" && patch.status !== "DEACTIVATED" &&
          (await repo.lockUserStatus(client, id)) === "SUSPENDED") {
        throw new ConflictError("The access of this user was removed: give it back with its own command", "ACCESS_REMOVED");
      }
      return repo.updateUserPartial(client, id, patch);
    });
    if (!updated) throw new NotFoundError("User");
    return updated;
  },

  /** Gli accessi di una persona e la storia di chi li ha tolti o ridati. */
  async access(actor: ActorContext, id: string): Promise<UserAccess> {
    const target = await utenzaVisibile(actor, id);
    if (!amministraUtenze(actor)) return { status: target.status, canChange: false, items: [] };
    const canChange = (target.status === "ACTIVE" || target.status === "SUSPENDED") && await utenzaDaAmministrare(actor, id).then(() => true, (e: unknown) => {
      if (e instanceof ForbiddenError || e instanceof ConflictError) return false;
      throw e;
    });
    return { status: target.status, canChange, items: await repo.listAccessChanges(pool, id) };
  },

  /**
   * «Togli subito gli accessi»: sospende l'utenza, chiude le sessioni e scrive il motivo, in un atto
   * solo. Vale dalla richiesta dopo (`lib/accesso.ts`). Non tocca incarichi e rapporto di lavoro: è il
   * gesto dell'urgenza, non l'uscita, e si può annullare.
   */
  async removeAccess(actor: ActorContext, id: string, reason: string): Promise<UserAccess> {
    const target = await utenzaDaAmministrare(actor, id);
    await withTransaction(async (client) => {
      if ((await repo.lockUserStatus(client, id)) !== "ACTIVE") {
        throw new ConflictError("This account has no access to remove", "ACCESS_NOT_ACTIVE");
      }
      await repo.setUserStatus(client, id, "SUSPENDED");
      await revokeAllRefreshTokensForUser(client, id, "REVOKED_BY_ADMIN");
      await registraAccesso(client, target, actor, { action: "REMOVED", reason });
    });
    return this.access(actor, id);
  },

  /** Ridà gli accessi a chi li ha sospesi: è la sola strada, così il ritorno ha sempre un motivo e una
   *  traccia. Le sessioni di prima restano chiuse. */
  async restoreAccess(actor: ActorContext, id: string, reason: string): Promise<UserAccess> {
    const target = await utenzaDaAmministrare(actor, id);
    await withTransaction(async (client) => {
      if ((await repo.lockUserStatus(client, id)) !== "SUSPENDED") {
        throw new ConflictError("The access of this user was not removed", "ACCESS_NOT_REMOVED");
      }
      await repo.setUserStatus(client, id, "ACTIVE");
      // anche se la sospensione è arrivata dalla scheda, che le sessioni non le chiude
      await revokeAllRefreshTokensForUser(client, id, "REVOKED_BY_ADMIN");
      await registraAccesso(client, target, actor, { action: "RESTORED", reason });
    });
    return this.access(actor, id);
  },

  async deactivate(actor: ActorContext, id: string): Promise<void> {
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    if (!(await canActOnTarget(actor, target, "delete"))) {
      throw new NotFoundError("User");
    }
    if (target.userId === actor.userId) {
      throw new ConflictError("Cannot deactivate your own account", "SELF_DEACTIVATE");
    }
    await ensureTargetRankAllowed(actor, target);
    const ok = await repo.deactivateUser(pool, id);
    if (!ok) {
      throw new ConflictError("User already deactivated", "USER_ALREADY_DEACTIVATED");
    }
  },

  /**
   * Cancellazione FISICA — «revoca di creazione», non una via alternativa alla
   * disattivazione (ADR-0037).
   *
   * Per una persona CON storia la via canonica è e resta l'anonimizzazione
   * (`DELETE /v1/users/:id` per disattivare, poi l'erasure GDPR): questa rotta
   * esiste per il solo caso dell'utente creato per errore, che non ha ancora
   * prodotto nulla. Il controllo si fa sul catalogo AL MOMENTO della chiamata,
   * mai su una misura ereditata; e se anche fosse sbagliato, il database
   * rifiuterebbe comunque — le RESTRICT restano al loro posto.
   */
  async purge(actor: ActorContext, id: string): Promise<void> {
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    if (!(await canActOnTarget(actor, target, "delete"))) {
      throw new NotFoundError("User");
    }
    if (target.userId === actor.userId) {
      throw new ConflictError("Cannot purge your own account", "SELF_PURGE");
    }
    await ensureTargetRankAllowed(actor, target);
    const blocking = await repo.findBlockingHistory(pool, id);
    if (blocking.length > 0) {
      const dettaglio = blocking
        .map((b) => `${b.schema}.${b.table} (${b.rows})`)
        .join(", ");
      throw new ConflictError(
        `User has operational history and cannot be physically deleted; deactivate instead. Blocking: ${dettaglio}`,
        "USER_HAS_HISTORY",
      );
    }
    const ok = await repo.hardDeleteUser(pool, id);
    if (!ok) throw new NotFoundError("User");
  },

  /* -------------------------------------------------- role grants */

  async listRoles(actor: ActorContext, id: string): Promise<RoleGrant[]> {
    // Reading another user's roles requires admin-level scope. MANAGER/USER
    // can read only their own roles. Stesso predicato di grantRole/revokeRole
    // (mandato K, R-7): chi può concedere un ruolo può vederne l'elenco — un
    // sottoinsieme logico, non un permesso a parte (puoConcedereRuoli copre già
    // PLATFORM_ADMIN e TENANT_ADMIN; SECURITY_ADMIN vi entra con loro).
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    const isSelf = target.userId === actor.userId;
    if (!(puoConcedereRuoli(actor) || isSelf)) {
      // Hide existence.
      throw new NotFoundError("User");
    }
    return repo.listRoleGrantsForUser(pool, id);
  },

  async grantRole(
    actor: ActorContext,
    id: string,
    roleCode: RoleCode,
    requestedTenantId: string | null | undefined,
  ): Promise<RoleGrant> {
    const target = await repo.findUserById(pool, id);
    if (!target) throw new NotFoundError("User");
    // Mandato K, R-1 passo 34 — la capacità "posso concedere ruoli" viene dal mandato
    // (lib/scope/mandati.ts), non da un elenco di nomi ripetuto qui: era la stessa domanda
    // che la rotta chiede già con `role:assign`, riscritta in casa (I-C, sito nominato).
    if (!puoConcedereRuoli(actor)) {
      throw new ForbiddenError("Insufficient privileges to grant roles");
    }
    if (!isPlatformAdmin(actor) && target.tenantId !== actor.tenantId) {
      throw new NotFoundError("User");
    }

    const role = await repo.findRoleByCode(pool, roleCode);
    if (!role) throw new NotFoundError("Role");

    // Resolve grant tenant:
    //   - PLATFORM_ADMIN may grant platform-wide (null) or to any tenant the
    //     body specifies; falls back to target's home tenant if unspecified.
    //   - TENANT_ADMIN may only grant in their own tenant. Platform grants
    //     are rejected (only PLATFORM_ADMIN seeds those).
    let grantTenantId: string | null;
    if (isPlatformAdmin(actor)) {
      if (requestedTenantId === null) {
        if (!role.isPlatform) {
          throw new ConflictError(
            `Role ${roleCode} is not a platform role; tenantId must be provided`,
            "PLATFORM_GRANT_INVALID",
          );
        }
        grantTenantId = null;
      } else {
        grantTenantId = requestedTenantId ?? target.tenantId;
      }
    } else {
      // Ramo di tenant (TENANT_ADMIN, SECURITY_ADMIN, HRMS_MANAGER): niente ruoli del piano di
      // piattaforma, né col flag di catalogo né per appartenenza al piano (B1, revisione della #604).
      if (role.isPlatform || ruoloDelPianoDiPiattaforma(roleCode)) {
        throw new ForbiddenError(
          "Only PLATFORM_ADMIN can grant platform-plane roles",
          "PLATFORM_GRANT_FORBIDDEN",
        );
      }
      grantTenantId = actor.tenantId;
    }

    // ADR-0050 D4 (mig 000475): un mandato forte non si concede con un gesto solo. Si propone
    // un atto (POST /v1/mandate-acts) e lo decide un secondo titolare di mandato.
    if (MANDATE_ROLES.has(roleCode)) {
      throw new ConflictError(
        `Role ${roleCode} is a mandate: propose a mandate act (POST /v1/mandate-acts) for a second holder to approve`,
        "MANDATE_REQUIRES_ACT",
      );
    }

    const dup = await repo.findActiveGrant(pool, id, role.id, grantTenantId);
    if (dup) {
      throw new ConflictError(
        `Role ${roleCode} already granted with the same scope`,
        "ROLE_GRANT_DUPLICATE",
      );
    }

    return repo.insertRoleGrant(pool, {
      userId: id,
      roleId: role.id,
      tenantId: grantTenantId,
      grantedBy: actor.userId,
    });
  },

  async revokeRole(
    actor: ActorContext,
    userId: string,
    grantId: string,
  ): Promise<void> {
    // Mandato K, R-1 passo 34 — stesso predicato di grantRole, stesso motivo.
    if (!puoConcedereRuoli(actor)) {
      throw new ForbiddenError("Insufficient privileges to revoke roles");
    }
    const grant = await repo.findGrantById(pool, grantId);
    if (!grant || grant.userId !== userId) {
      throw new NotFoundError("RoleGrant");
    }
    if (grant.revokedAt !== null) {
      throw new ConflictError("Role grant already revoked", "ROLE_GRANT_ALREADY_REVOKED");
    }
    // TENANT_ADMIN can only revoke grants in their own tenant. Platform
    // grants (tenantId NULL) are PLATFORM_ADMIN-only.
    if (!isPlatformAdmin(actor)) {
      if (grant.tenantId === null) {
        throw new ForbiddenError(
          "Only PLATFORM_ADMIN can revoke platform-scoped grants",
          "PLATFORM_REVOKE_FORBIDDEN",
        );
      }
      if (grant.tenantId !== actor.tenantId) {
        throw new NotFoundError("RoleGrant");
      }
      // Simmetrico a grantRole (B1): un ruolo del piano di piattaforma lo revoca solo PLATFORM_ADMIN.
      if (ruoloDelPianoDiPiattaforma(grant.roleCode as RoleCode)) {
        throw new ForbiddenError(
          "Only PLATFORM_ADMIN can revoke platform-plane roles",
          "PLATFORM_REVOKE_FORBIDDEN",
        );
      }
    }
    // ADR-0050 D4: anche la revoca di un mandato è un atto, deciso da un secondo titolare.
    if (MANDATE_ROLES.has(grant.roleCode as RoleCode)) {
      throw new ConflictError(
        `Role ${grant.roleCode} is a mandate: propose a REVOKE act (POST /v1/mandate-acts) for a second holder to approve`,
        "MANDATE_REQUIRES_ACT",
      );
    }
    await repo.revokeRoleGrant(pool, grantId);
  },
};
