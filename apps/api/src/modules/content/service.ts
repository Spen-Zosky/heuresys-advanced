/**
 * apps/api/src/modules/content/service.ts
 * Cap④ CMS — tenant-scoped content service (P1).
 * Visibility model = tenant-only (mirror surveys/predictions): PLATFORM_ADMIN sees
 * all tenants; everyone else is pinned to their own tenant (I5, FK + middleware).
 * Writes are owned by the actor's tenant. Publish-workflow / restore / ESS = P2.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";

export type { ActorContext };
import { NotFoundError, ForbiddenError, ConflictError, ValidationError } from "../../errors/index.js";
import type {
  ContentBodyFormat,
  ContentCategory,
  ContentCategoryListResponse,
  ContentDocument,
  ContentDocumentDetailResponse,
  ContentDocumentFilter,
  ContentDocumentListResponse,
  ContentSearchResponse,
  ContentKind,
  ContentStatus,
  ContentVersion,
  ContentVersionListResponse,
} from "@heuresys/shared";
import * as repo from "./repository.js";
import { withTransaction } from "../../db/client.js";
import { leggiPubblico, pubblicoDi, scriviPubblico, type VocePubblico } from "./pubblico.js";

function buildScope(a: ActorContext): repo.ScopeFilter {
  const isPlatform = a.roles.includes("PLATFORM_ADMIN");
  return { isPlatform, tenantId: isPlatform ? null : a.tenantId };
}

/** Le letture: in più il pubblico del documento (R4b, ADR-0065 D6). Chi gestisce lo vede tutto. */
async function scopeDiLettura(a: ActorContext): Promise<repo.ScopeFilter> {
  return { ...buildScope(a), pubblico: await pubblicoDi(pool, a) };
}

/**
 * Resolve the tenant a write lands in (mirror of surveys/predictions). Content is
 * tenant-scoped (I5) so every row needs a concrete tenant_id. A PLATFORM_ADMIN's
 * JWT carries a NULL tenant (cross-tenant read scope); they cannot author content
 * without a tenant context → a clean 403, NOT an unhandled not-null 500. Non-platform
 * writers always have their own tenant pinned. (Tenant-targeted platform authoring is
 * a P2 concern — it would add a tenantId to the create body + a tenant selector UI.)
 */
function resolveWriteTenant(a: ActorContext): string {
  if (a.roles.includes("PLATFORM_ADMIN")) {
    if (!a.tenantId) throw new ForbiddenError("PLATFORM_ADMIN must author within a tenant context", "TENANT_ID_REQUIRED");
    return a.tenantId;
  }
  if (!a.tenantId) throw new ForbiddenError("Tenant context required", "TENANT_REQUIRED");
  return a.tenantId;
}
const writeActorRef = (a: ActorContext): repo.ActorRef => ({ userId: a.userId, tenantId: resolveWriteTenant(a) });
// Plain ref for UPDATE paths: updateDocumentAppendVersion stamps the version with the
// DOCUMENT's tenant (cur.tenantId), not the actor's, so a PLATFORM_ADMIN's null tenant
// here is unused — they may edit across tenants consistent with their read scope.
const actorRef = (a: ActorContext): repo.ActorRef => ({ userId: a.userId, tenantId: a.tenantId });

const toDoc = (r: repo.DocumentRow): ContentDocument => ({
  ...r,
  kind: r.kind as ContentKind,
  status: r.status as ContentStatus,
  bodyFormat: r.bodyFormat as ContentBodyFormat,
});
const toVer = (r: repo.VersionRow): ContentVersion => ({ ...r, bodyFormat: r.bodyFormat as ContentBodyFormat });
const toCat = (r: repo.CategoryRow): ContentCategory => r;


/** CATEGORY_REQUIRED: un documento pubblicato sta sempre in una categoria (la web lo traduce). */
function categoriaObbligatoria(): ValidationError {
  return new ValidationError({ field: "categoryId", code: "CATEGORY_REQUIRED" }, "A published document must belong to a category");
}
export const contentService = {
  /* --- documents --- */
  async listDocuments(a: ActorContext, filter: ContentDocumentFilter): Promise<ContentDocumentListResponse> {
    const { items, total } = await repo.listDocuments(pool, await scopeDiLettura(a), filter);
    return { items: items.map(toDoc), total };
  },

  /** P3: ranked full-text search (title+body). Scope-filtered (I5); empty query → empty. */
  async searchDocuments(a: ActorContext, query: string, status?: string): Promise<ContentSearchResponse> {
    const trimmed = query.trim();
    if (!trimmed) return { query: trimmed, items: [], total: 0 };
    const items = await repo.searchDocuments(pool, await scopeDiLettura(a), trimmed, 50, status);
    return { query: trimmed, items, total: items.length };
  },

  async getDocument(a: ActorContext, id: string): Promise<ContentDocumentDetailResponse> {
    const doc = await repo.findDocumentById(pool, await scopeDiLettura(a), id);
    if (!doc) throw new NotFoundError("Content document");
    const currentVersion = doc.currentVersionId ? await repo.findVersionById(pool, doc.currentVersionId) : null;
    return { document: toDoc(doc), currentVersion: currentVersion ? toVer(currentVersion) : null };
  },

  async createDocument(a: ActorContext, input: {
    title: string; kind: ContentKind; body?: string; bodyFormat: ContentBodyFormat;
    categoryId?: string; slug?: string; effectiveDate?: string; expiresDate?: string;
    changeNote?: string; metadata?: Record<string, unknown>;
  }): Promise<ContentDocument> {
    const doc = await repo.createDocument(writeActorRef(a), input);
    return toDoc(doc);
  },

  async updateDocument(a: ActorContext, id: string, input: repo.DocUpdateInput): Promise<ContentDocument> {
    // Un documento pubblicato sta sempre in una categoria (custodia C9b): non gliela si toglie.
    if (input.categoryId === null) {
      const cur = await repo.findDocumentById(pool, buildScope(a), id);
      if (cur && cur.status === "published") throw categoriaObbligatoria();
    }
    const doc = await repo.updateDocumentAppendVersion(buildScope(a), actorRef(a), id, input);
    if (!doc) throw new NotFoundError("Content document");
    return toDoc(doc);
  },

  async deleteDocument(a: ActorContext, id: string): Promise<{ outcome: "archived" | "deleted" }> {
    const r = await repo.deleteDocument(buildScope(a), id);
    if (!r) throw new NotFoundError("Content document");
    return { outcome: r };
  },

  /* --- P2: version restore + publish-workflow --- */

  async restoreVersion(a: ActorContext, docId: string, versionId: string): Promise<ContentDocument> {
    const doc = await repo.restoreVersion(buildScope(a), actorRef(a), docId, versionId);
    if (!doc) throw new NotFoundError("Content document or version");
    return toDoc(doc);
  },

  /** draft|in_review|archived → published (stamps published_at/by). Already-published → 409. */
  async publishDocument(a: ActorContext, id: string): Promise<ContentDocument> {
    const cur = await repo.findDocumentById(pool, buildScope(a), id);
    if (!cur) throw new NotFoundError("Content document");
    if (cur.status === "published") throw new ConflictError("Document is already published", "ALREADY_PUBLISHED");
    // Si pubblica dentro una categoria: un manuale senza indice è un mucchio di file (custodia C9b).
    if (!cur.categoryId) throw categoriaObbligatoria();
    const updated = await repo.setDocumentStatusById(pool, id, "published", { publishedByUserId: a.userId });
    if (!updated) throw new NotFoundError("Content document");
    return toDoc(updated);
  },

  /** published → draft (clears the publish stamp). Non-published → 409. */
  async unpublishDocument(a: ActorContext, id: string): Promise<ContentDocument> {
    const cur = await repo.findDocumentById(pool, buildScope(a), id);
    if (!cur) throw new NotFoundError("Content document");
    if (cur.status !== "published") throw new ConflictError("Document is not published", "NOT_PUBLISHED");
    const updated = await repo.setDocumentStatusById(pool, id, "draft", { clearPublished: true });
    if (!updated) throw new NotFoundError("Content document");
    return toDoc(updated);
  },

  /** draft → in_review (the author submits for review). content:update. */
  async submitForReview(a: ActorContext, id: string): Promise<ContentDocument> {
    const cur = await repo.findDocumentById(pool, buildScope(a), id);
    if (!cur) throw new NotFoundError("Content document");
    if (cur.status !== "draft") throw new ConflictError("Only a draft can be submitted for review", "INVALID_STATE_TRANSITION");
    const updated = await repo.setDocumentStatusById(pool, id, "in_review", {});
    if (!updated) throw new NotFoundError("Content document");
    return toDoc(updated);
  },

  /** in_review → draft (the reviewer returns it to the author). content:publish. */
  async returnToDraft(a: ActorContext, id: string): Promise<ContentDocument> {
    const cur = await repo.findDocumentById(pool, buildScope(a), id);
    if (!cur) throw new NotFoundError("Content document");
    if (cur.status !== "in_review") throw new ConflictError("Only an in-review document can be returned to draft", "INVALID_STATE_TRANSITION");
    const updated = await repo.setDocumentStatusById(pool, id, "draft", {});
    if (!updated) throw new NotFoundError("Content document");
    return toDoc(updated);
  },

  /* --- P2: ESS read surface (published-only, tenant-scoped; consumed by /v1/me/content) --- */

  async listPublishedForMe(a: ActorContext, filter: { q?: string; categoryId?: string; limit: number; offset: number }): Promise<ContentDocumentListResponse> {
    const tenantId = a.tenantId;
    if (!tenantId) throw new ForbiddenError("Tenant context required", "TENANT_REQUIRED");
    const { items, total } = await repo.listPublishedForTenant(pool, tenantId, filter, await pubblicoDi(pool, a));
    return { items: items.map(toDoc), total };
  },

  async getPublishedForMe(a: ActorContext, id: string): Promise<ContentDocumentDetailResponse> {
    const tenantId = a.tenantId;
    if (!tenantId) throw new ForbiddenError("Tenant context required", "TENANT_REQUIRED");
    const doc = await repo.findPublishedByIdForTenant(pool, tenantId, id, await pubblicoDi(pool, a));
    if (!doc) throw new NotFoundError("Content document");
    const currentVersion = doc.currentVersionId ? await repo.findVersionById(pool, doc.currentVersionId) : null;
    return { document: toDoc(doc), currentVersion: currentVersion ? toVer(currentVersion) : null };
  },

  async listVersions(a: ActorContext, id: string): Promise<ContentVersionListResponse> {
    // scope-check the parent first (404 cross-tenant or outside its audience, no leak)
    const doc = await repo.findDocumentById(pool, await scopeDiLettura(a), id);
    if (!doc) throw new NotFoundError("Content document");
    const items = (await repo.listVersions(pool, id)).map(toVer);
    return { items, total: items.length };
  },

  /* --- R4b: il pubblico del documento (ADR-0065 D6), dichiarato da chi gestisce i contenuti --- */

  async getAudience(a: ActorContext, id: string): Promise<{ items: VocePubblico[] }> {
    const doc = await repo.findDocumentById(pool, buildScope(a), id);
    if (!doc) throw new NotFoundError("Content document");
    return { items: await leggiPubblico(pool, id) };
  },

  /** Sostituisce il pubblico. RISERVATO sta da solo: insieme a un altro pubblico non vorrebbe dire niente. */
  async setAudience(a: ActorContext, id: string, voci: VocePubblico[]): Promise<{ items: VocePubblico[] }> {
    const doc = await repo.findDocumentById(pool, buildScope(a), id);
    if (!doc) throw new NotFoundError("Content document");
    if (voci.some((v) => v.kind === "RISERVATO") && voci.length > 1) {
      throw new ValidationError({ reason: "AUDIENCE_RESERVED_ALONE" }, "A reserved document has no other audience");
    }
    await withTransaction(async (c) => scriviPubblico(c, id, doc.tenantId, voci));
    return { items: await leggiPubblico(pool, id) };
  },

  /* --- categories --- */
  async listCategories(a: ActorContext): Promise<ContentCategoryListResponse> {
    const items = (await repo.listCategories(pool, buildScope(a))).map(toCat);
    return { items, total: items.length };
  },

  async createCategory(a: ActorContext, input: { name: string; slug?: string; description?: string; parentId?: string; metadata?: Record<string, unknown> }): Promise<ContentCategory> {
    return toCat(await repo.insertCategory(pool, writeActorRef(a), input));
  },

  async updateCategory(a: ActorContext, id: string, input: { name?: string; slug?: string; description?: string; parentId?: string; metadata?: Record<string, unknown> }): Promise<ContentCategory> {
    const cat = await repo.updateCategory(pool, buildScope(a), id, input);
    if (!cat) throw new NotFoundError("Content category");
    return toCat(cat);
  },

  async deleteCategory(a: ActorContext, id: string): Promise<void> {
    const ok = await repo.deleteCategory(pool, buildScope(a), id);
    if (!ok) throw new NotFoundError("Content category");
  },
};
