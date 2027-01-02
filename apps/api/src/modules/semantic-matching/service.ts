/**
 * apps/api/src/modules/semantic-matching/service.ts
 * Read-only semantic matching. Self-scope (me) + admin scope (any in-tenant user).
 * Skills catalog is largely global → similar-skills is matching:read for any actor.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";

export type { ActorContext };
import { NotFoundError, ForbiddenError } from "../../errors/index.js";
import { env } from "../../config/env.js";
import type { RoleCode } from "../../config/constants.js";
import type { MatchQuery, FreeTextQuery } from "@heuresys/shared";
import * as repo from "./repository.js";
import { canReadOrgTarget } from "../../lib/scope/resolver.js";
import { haMandatoHr } from "../../lib/scope/mandati.js";
import { perimetroDiCatalogo } from "../../lib/scope/profilo.js";
import { runBackfill, type BackfillSummary } from "./backfill.js";
import { makeEmbedder, type Embedder } from "./voyage-client.js";
import { withQueryCache } from "./query-embedding-cache.js";

const isPlatform = (a: ActorContext): boolean => a.roles.includes("PLATFORM_ADMIN");
// A non-platform actor with no tenant sees only global skills → match no real tenant.
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";
/**
 * BROWSE capability only — NOT target access (Z-203, ADR-0027 §F1-bis).
 *
 * This set governs one question: may the actor *browse* "people similar to X" at all? That is a
 * leadership tool, not an ESS surface, so a rank-and-file actor gets 403 even on its own profile.
 *
 * It must NOT be used to decide whether a peer's data is readable. That decision belongs to
 * `canReadOrgTarget` alone (self I17 · HR mandate I20 · managerial + org sub-tree I18 · tenant),
 * and duplicating it here produced a real divergence: an actor whose only RBAC role is `USER` but
 * who *manages an org unit* is managerial for the resolver, while this list called it self-only —
 * so peer reads that every other F3 module grants were 404 here. Measured 2026-07-26: 5 real
 * org-unit managers were in that state, of whom 1 actually had reports (7) — for the other 4 the
 * denial was inert, not absent. Removing the list cannot widen access: it was an EXTRA filter in
 * front of a gate that ran anyway, so dropping it can only remove denials, never add one.
 */
const BROWSE_SELF_ONLY_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["USER", "TEAM_MEMBER", "READ_ONLY"]);
/** May the actor browse peer-similarity at all? Capability gate, not a per-target gate. */
const canBrowsePeers = (a: ActorContext): boolean => a.roles.some((r) => !BROWSE_SELF_ONLY_ROLES.has(r));

/**
 * Free-text feature is OFF → 404 with the precise code MATCHING_FREETEXT_DISABLED (the route is
 * effectively absent for the caller). Subclasses NotFoundError so the errorHandler maps it to 404,
 * but carries its own stable code instead of the generic NOT_FOUND.
 */
class FreeTextDisabledError extends NotFoundError {
  constructor() {
    super("Free-text matching");
    this.code = "MATCHING_FREETEXT_DISABLED";
    this.message = "Free-text matching is disabled";
  }
}

/** Injectable seams (DI) so the integration suite can stub the destructive backfill + the embedder. */
export interface SemanticMatchingDeps {
  /** Defaults to the real backfill (Voyage). Tests inject a no-op stub → non-destructive. */
  backfill: (embedder?: Embedder) => Promise<BackfillSummary>;
  /** Builds the request-time embedder for free-text. Defaults to the real (Voyage) embedder. */
  makeEmbedder: () => Embedder;
}
// L'embedder di produzione passa dalla cache di query: `makeEmbedder()` viene
// invocato A OGNI richiesta, quindi una cache interna all'embedder si perderebbe
// ogni volta — la sede e' l'istanza condivisa di processo, non l'oggetto usa-e-getta.
export const defaultDeps: SemanticMatchingDeps = {
  backfill: runBackfill,
  makeEmbedder: () => withQueryCache(makeEmbedder()),
};

export const semanticMatchingService = {
  /** Caller's own person-profile → top-N ESCO occupations. */
  async myOccupations(a: ActorContext, q: MatchQuery) {
    // Le professioni del tipo di azienda della persona, anche per un mandato di piattaforma che guarda sé stesso.
    const casa = a.tenantId ?? (await repo.findUserTenant(pool, a.userId)) ?? undefined;
    return repo.knnOccupationsForUser(pool, a.userId, q.limit, q.lingua, casa);
  },

  /**
   * Any user in the actor's scope → top-N occupations (admin/manager surface). 404 outside scope.
   * Who may read a peer is decided by `canReadOrgTarget` and by nothing else (Z-203): self (I17),
   * HR mandate (I20), managerial role OR org-unit manager + org sub-tree (I18), same tenant (I5).
   * 404 (not 403) avoids an enumeration oracle. The ESS self path stays /me/occupations.
   */
  async userOccupations(a: ActorContext, userId: string, q: MatchQuery) {
    const tenant = await repo.findUserTenant(pool, userId);
    if (tenant === null) throw new NotFoundError("User");
    if (!isPlatform(a) && (a.tenantId === null || tenant !== a.tenantId)) throw new NotFoundError("User");
    if (!(await canReadOrgTarget(pool, a, userId, tenant))) throw new NotFoundError("User");
    // Il perimetro è quello dell'azienda del BERSAGLIO, chiunque guardi.
    return repo.knnOccupationsForUser(pool, userId, q.limit, q.lingua, tenant);
  },

  /** A skill → top-N similar skills (catalog dedup/discovery), tenant-scoped (I5). */
  async similarSkills(a: ActorContext, skillId: string, q: MatchQuery) {
    const tenantId = isPlatform(a) ? undefined : (a.tenantId ?? ZERO_UUID);
    const items = await repo.knnSimilarSkills(pool, skillId, tenantId, q.limit);
    return { items, total: items.length };
  },

  /**
   * Caller's own person-profile → top-N best-matching POSITIONS (AI ②·Fase 3, "option C").
   * Tenant-scoped (I5): a non-platform actor only sees positions in its own tenant; a no-tenant
   * non-platform actor matches no real tenant (ZERO_UUID). PLATFORM_ADMIN sees all positions.
   */
  async myPositions(a: ActorContext, q: MatchQuery) {
    // Il mio spazio (Enzo, 7/12/2026): le posizioni compatibili con me sono quelle della mia
    // azienda, anche per un mandato di piattaforma (che qui guarda sé stesso, non i clienti).
    const tenantId = a.tenantId ?? (await repo.findUserTenant(pool, a.userId)) ?? ZERO_UUID;
    return repo.knnPositionsForUser(pool, a.userId, tenantId, q.limit, true);
  },

  /**
   * Any user in the actor's scope → top-N position matches (admin/manager surface). 404 outside scope.
   * Same gating as userOccupations: `canReadOrgTarget` is the only authority on peer access, and a
   * cross-tenant or out-of-scope target is a 404 (no enumeration oracle). Positions are scoped to the
   * TARGET user's tenant (I5), so a manager sees the peer's matches within that tenant.
   */
  async userPositions(a: ActorContext, userId: string, q: MatchQuery) {
    const tenant = await repo.findUserTenant(pool, userId);
    if (tenant === null) throw new NotFoundError("User");
    if (!isPlatform(a) && (a.tenantId === null || tenant !== a.tenantId)) throw new NotFoundError("User");
    if (!(await canReadOrgTarget(pool, a, userId, tenant))) throw new NotFoundError("User");
    const tenantId = isPlatform(a) ? undefined : tenant;
    // Giro 3, G3-11: la crescita è una funzione del soggetto (crescita.ts), quindi anche capo e HR
    // ricevono per una persona solo le posizioni che per LEI sono una crescita, con i vincoli di
    // indipendenza. La rotta resta spenta (COMPATIBILI_DI_ALTRI) finché non passa il confronto cieco.
    // La vista tecnica di chi amministra la piattaforma (tenantId assente) resta la compatibilità
    // pura, come già nel repository: non propone carriere a nessuno.
    return repo.knnPositionsForUser(pool, userId, tenantId, q.limit, tenantId !== undefined);
  },

  // ── AI ②·Fase 2 ──────────────────────────────────────────────────────────

  /**
   * Caller's own person-profile → top-N best-matching JOB_ROLES (ESS self).
   * ⚠ Dal 2026-09-10 il perimetro è quello del PROFILO del cliente (C4, ADR-0039), non più il
   * predicato «ruolo non usato da nessuno» che lasciava passare i 34 ruoli fuori profilo.
   */
  async myJobRoles(a: ActorContext, q: MatchQuery) {
    // Il mio spazio (Enzo, 7/12/2026): i ruoli del profilo della MIA azienda, anche per un
    // mandato di piattaforma, che qui guarda sé stesso e non l'intero catalogo.
    const casa = a.tenantId ?? (await repo.findUserTenant(pool, a.userId));
    return repo.knnJobRolesForUser(
      pool, a.userId,
      await perimetroDiCatalogo(pool, { ...a, roles: a.roles.filter((r) => r !== "PLATFORM_ADMIN"), tenantId: casa }, "job_roles"),
      q.limit,
      true,
    );
  },

  /**
   * Any user in the actor's scope → top-N job-role matches (admin/manager surface). 404 outside scope.
   * Same gating as occupations/positions: `canReadOrgTarget` decides peer access; a cross-tenant or
   * out-of-scope target is a 404 (no enumeration oracle). Roles scoped to the TARGET user's tenant (I5).
   */
  async userJobRoles(a: ActorContext, userId: string, q: MatchQuery) {
    const tenant = await repo.findUserTenant(pool, userId);
    if (tenant === null) throw new NotFoundError("User");
    if (!isPlatform(a) && (a.tenantId === null || tenant !== a.tenantId)) throw new NotFoundError("User");
    if (!(await canReadOrgTarget(pool, a, userId, tenant))) throw new NotFoundError("User");
    // Il perimetro è quello del cliente del BERSAGLIO, non dell'attore: i controlli qui sopra
    // hanno già stabilito che l'attore può vederlo, e i ruoli proponibili sono quelli
    // dell'azienda in cui quella persona lavora.
    const perimetro = isPlatform(a)
      ? ({ tipo: "tutto" } as const)
      : await perimetroDiCatalogo(pool, { ...a, tenantId: tenant }, "job_roles");
    // Giro 3, G3-11: come per le posizioni, solo i ruoli che portano a una crescita del soggetto;
    // la vista tecnica della piattaforma (perimetro «tutto») resta la compatibilità pura.
    return repo.knnJobRolesForUser(pool, userId, perimetro, q.limit, perimetro.tipo !== "tutto");
  },

  /**
   * Person ↔ person: top-N users most similar to `userId`'s profile (manager/admin discovery tool).
   * ELEVATED-ROLE ONLY — a plain USER/TEAM_MEMBER/READ_ONLY is FORBIDDEN (403, not self-only): browsing
   * "people similar to me" is a leadership tool, not an ESS self surface. The target user must be in the
   * actor's scope (cross-tenant → 404). Results are self-excluded + tenant-scoped (I5).
   */
  async similarPeople(a: ActorContext, userId: string, q: MatchQuery) {
    if (!canBrowsePeers(a)) throw new ForbiddenError("Browsing similar people requires an elevated role", "PERMISSION_DENIED");
    const tenant = await repo.findUserTenant(pool, userId);
    if (tenant === null) throw new NotFoundError("User");
    const daPiattaforma = isPlatform(a);
    if (!daPiattaforma && (a.tenantId === null || tenant !== a.tenantId)) throw new NotFoundError("User");
    if (!(await canReadOrgTarget(pool, a, userId, tenant))) throw new NotFoundError("User");
    // Giro 2 (13/12/2026): «chi somiglia a questa persona» misura solo la somiglianza delle
    // competenze, come le compatibilità di un'altra persona spente al giro 1 (COMPATIBILI_DI_ALTRI).
    // Un capo non la legge più sui suoi collaboratori; resta ai mandati HR e alla piattaforma, che
    // la usano come ricerca nel bacino del tenant e non come proposta.
    if (!daPiattaforma && !haMandatoHr(a)) {
      throw new ForbiddenError("Le persone simili le legge solo chi ha un mandato HR", "PERMISSION_DENIED");
    }
    const tenantId = daPiattaforma ? undefined : tenant;
    const items = await repo.knnSimilarUsers(pool, userId, tenantId, q.limit);
    return { items, total: items.length };
  },

  /**
   * Free-text search (behind MATCHING_FREETEXT_ENABLED, default OFF). When OFF → 404
   * MATCHING_FREETEXT_DISABLED (the route does not exist for the caller). When ON, the query is
   * embedded AT REQUEST TIME via the injectable Embedder seam (Voyage in prod, Fake in tests),
   * then kNN over occupations (global) + skills (tenant-scoped I5). matching:read.
   */
  async freeTextSearch(a: ActorContext, q: FreeTextQuery, deps: SemanticMatchingDeps = defaultDeps) {
    if (!env.MATCHING_FREETEXT_ENABLED) {
      throw new FreeTextDisabledError();
    }
    const embedder = deps.makeEmbedder();
    const [vec] = await embedder.embed([q.q], "query");
    if (!vec) throw new FreeTextDisabledError();
    const skillTenant = isPlatform(a) ? undefined : (a.tenantId ?? ZERO_UUID);
    const [occupations, skills] = await Promise.all([
      repo.knnOccupationsByVector(pool, vec, q.limit, q.lingua, skillTenant),
      repo.knnSkillsByVector(pool, vec, skillTenant, q.limit),
    ]);
    return { occupations, skills };
  },

  /**
   * POST /v1/matching/reindex (matching:admin) — trigger the embedding backfill. The backfill is
   * hash-skip idempotent so a real Voyage re-run on populated tables is a cheap no-op (no destructive
   * overwrite). `deps.backfill` is injected so the integration suite stubs it to a no-op summary,
   * NEVER touching the real embedding tables. Returns the per-corpus counts.
   */
  async reindex(_a: ActorContext, deps: SemanticMatchingDeps = defaultDeps) {
    const summary = await deps.backfill();
    return { accepted: true, ...summary };
  },
};
