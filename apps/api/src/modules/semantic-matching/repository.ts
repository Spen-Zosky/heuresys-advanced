/**
 * apps/api/src/modules/semantic-matching/repository.ts
 * Raw parameterized SQL for the embedding substrate (sys.sys_*_embeddings) +
 * kNN cosine queries (pgvector <=>). Person profiles are mean-pooled in SQL.
 */
import { COMPATIBILE_AMMESSA_SQL, CRESCITA_SQL, GUIDA_CARRIERA_SQL } from "../../lib/carriera/crescita.js";
import type { Pool, PoolClient } from "pg";
import type { OccupationMatch, SkillMatch, PositionMatch, JobRoleMatch, SimilarUserMatch } from "@heuresys/shared";
import type { PerimetroDiCatalogo } from "../../lib/scope/profilo.js";
import { nelPerimetroSql } from "../../lib/scope/perimetro.js";
import { etichettaOccupazioneSql, type LinguaMatching } from "./etichetta.js";

export type DbConnector = Pool | PoolClient;

/** pgvector text input format: '[v1,v2,...]'. */
export const toVectorLiteral = (v: number[]): string => `[${v.join(",")}]`;

const num = (v: string | null): number => (v === null ? 0 : Number(v));

// ── Corpus reads (entity → text to embed) ──
export interface CorpusItem { id: string; text: string }

export async function readSkillCorpus(q: DbConnector): Promise<CorpusItem[]> {
  const r = await q.query<CorpusItem>(
    `SELECT skill_id AS id,
            btrim(coalesce(skill_name,'') || ' ' || coalesce(skill_description,'')) AS text
     FROM sys.sys_skills
     WHERE skill_name IS NOT NULL AND btrim(skill_name) <> ''`);
  return r.rows;
}

/**
 * ⚠ QUESTO LEGGE L'INTERO CATALOGO, ED E' VOLUTO (C4, 2026-09-10). Costruisce il VOCABOLARIO su
 * cui si calcolano gli embedding, non la RISPOSTA che un utente riceve: un vocabolario parziale
 * darebbe vettori diversi a seconda di chi guarda, cioè un motore che cambia risposta senza che
 * il dato sia cambiato. Il perimetro del cliente si applica dove si risponde —
 * `knnJobRolesForUser` — e non dove si impara.
 */
export async function readJobRoleCorpus(q: DbConnector): Promise<CorpusItem[]> {
  const r = await q.query<CorpusItem>(
    `SELECT job_role_id AS id,
            btrim(coalesce(job_role_name,'') || ' ' || coalesce(job_role_description,'')) AS text
     FROM sys.sys_job_roles
     WHERE job_role_name IS NOT NULL AND btrim(job_role_name) <> ''`);
  return r.rows;
}

export interface OccCorpusItem { uri: string; label: string; isco: string | null; text: string }
export async function readOccupationCorpus(q: DbConnector): Promise<OccCorpusItem[]> {
  // One row per distinct URI (the embedding table is keyed by URI). Text = label.
  const r = await q.query<OccCorpusItem>(
    `SELECT DISTINCT ON (esco_occupation_mapping_esco_uri)
            esco_occupation_mapping_esco_uri   AS uri,
            esco_occupation_mapping_esco_label AS label,
            esco_occupation_mapping_isco_code  AS isco,
            btrim(coalesce(esco_occupation_mapping_esco_label,'')) AS text
     FROM sys.sys_esco_occupation_mappings
     WHERE esco_occupation_mapping_esco_label IS NOT NULL
       AND btrim(esco_occupation_mapping_esco_label) <> ''
     ORDER BY esco_occupation_mapping_esco_uri`);
  return r.rows;
}

// ── Existing-hash reads (for hash-skip idempotency) ──
//
// Si legge la COPPIA (hash del testo, modello), non il solo hash. Il modello è
// parte dell'identità di un vettore quanto il testo: due embedding dello stesso
// testo prodotti da modelli diversi non vivono nello stesso spazio e non sono
// confrontabili fra loro. Confrontando il solo hash, il giorno in cui si cambia
// modello ogni riga risulterebbe "già a posto" e verrebbe saltata: il corpus
// resterebbe misto, vecchi vettori mescolati ai nuovi, e le somiglianze
// sarebbero sbagliate **in silenzio** — nessun errore, nessuna riga rossa, solo
// risultati che non tornano.
export interface EmbeddingFingerprint {
  hash: string;
  /** `null` quando la riga esiste ma non dichiara il modello: sconosciuto ≠ uguale, quindi si ri-embedda. */
  modelId: string | null;
}

export async function readSkillHashes(q: DbConnector): Promise<Map<string, EmbeddingFingerprint>> {
  const r = await q.query<{ skill_id: string; source_text_hash: string | null; model_id: string | null }>(
    `SELECT skill_id, source_text_hash, model_id FROM sys.sys_skill_embeddings`);
  return new Map(r.rows.map((x) => [x.skill_id, { hash: x.source_text_hash ?? "", modelId: x.model_id }]));
}
export async function readJobRoleHashes(q: DbConnector): Promise<Map<string, EmbeddingFingerprint>> {
  const r = await q.query<{ job_role_id: string; source_text_hash: string | null; model_id: string | null }>(
    `SELECT job_role_id, source_text_hash, model_id FROM sys.sys_job_role_embeddings`);
  return new Map(r.rows.map((x) => [x.job_role_id, { hash: x.source_text_hash ?? "", modelId: x.model_id }]));
}
export async function readOccupationHashes(q: DbConnector): Promise<Map<string, EmbeddingFingerprint>> {
  const r = await q.query<{ esco_uri: string; source_text_hash: string | null; model_id: string | null }>(
    `SELECT esco_uri, source_text_hash, model_id FROM sys.sys_esco_occupation_embeddings`);
  return new Map(r.rows.map((x) => [x.esco_uri, { hash: x.source_text_hash ?? "", modelId: x.model_id }]));
}

// ── Upserts (1:1 on the natural key; re-embed = clean overwrite) ──
export async function upsertSkillEmbedding(q: DbConnector, skillId: string, vec: number[], modelId: string, hash: string): Promise<void> {
  await q.query(
    `INSERT INTO sys.sys_skill_embeddings (skill_id, embedding, model_id, source_text_hash)
     VALUES ($1, $2::vector, $3, $4)
     ON CONFLICT (skill_id) DO UPDATE SET embedding = EXCLUDED.embedding, model_id = EXCLUDED.model_id, source_text_hash = EXCLUDED.source_text_hash`,
    [skillId, toVectorLiteral(vec), modelId, hash]);
}
export async function upsertJobRoleEmbedding(q: DbConnector, jobRoleId: string, vec: number[], modelId: string, hash: string): Promise<void> {
  await q.query(
    `INSERT INTO sys.sys_job_role_embeddings (job_role_id, embedding, model_id, source_text_hash)
     VALUES ($1, $2::vector, $3, $4)
     ON CONFLICT (job_role_id) DO UPDATE SET embedding = EXCLUDED.embedding, model_id = EXCLUDED.model_id, source_text_hash = EXCLUDED.source_text_hash`,
    [jobRoleId, toVectorLiteral(vec), modelId, hash]);
}
export async function upsertOccupationEmbedding(q: DbConnector, uri: string, vec: number[], label: string | null, isco: string | null, modelId: string, hash: string): Promise<void> {
  await q.query(
    `INSERT INTO sys.sys_esco_occupation_embeddings (esco_uri, embedding, label_text, isco_code, model_id, source_text_hash)
     VALUES ($1, $2::vector, $3, $4, $5, $6)
     ON CONFLICT (esco_uri) DO UPDATE SET embedding = EXCLUDED.embedding, label_text = EXCLUDED.label_text, isco_code = EXCLUDED.isco_code, model_id = EXCLUDED.model_id, source_text_hash = EXCLUDED.source_text_hash`,
    [uri, toVectorLiteral(vec), label, isco, modelId, hash]);
}

/**
 * Mean-pool every person's skill-evidence skill embeddings into a profile vector (SQL avg).
 * Dedupes to DISTINCT (user, skill) first: sys_user_skill_evidence has no UNIQUE on (user, skill)
 * and allows multiple sources per skill (SELF/MANAGER/CERTIFICATION/...), so without DISTINCT a
 * repeatedly-assessed skill would be weighted N times (skewing the profile) and the count would
 * report evidence-rows, not distinct skills. derived_from_evidence_count = #distinct skills.
 * Returns #profiles written.
 */
/**
 * I profili persona, derivati in SQL dalla media dei vettori delle competenze con evidenza.
 *
 * #158 — questo era **l'unico corpus senza salto**. Non aveva il difetto del salto-per-hash
 * (corretto in `5b557d7a`) perche' non aveva alcun salto: `ON CONFLICT DO UPDATE` riscriveva
 * tutte le 156 righe a ogni corsa, quindi un backfill «a vuoto» a vuoto non era. Non costa
 * chiamate al servizio di embedding — la media si fa in SQL — ma rendeva impossibile
 * rispondere alla domanda che serve dopo ogni corsa: *cosa e' cambiato?*
 *
 * Il `WHERE` sul DO UPDATE fa si' che `rowCount` conti le sole righe davvero cambiate.
 * Misurato sul database di produzione in transazione annullata (2026-08-13): a dato
 * invariato **0 righe**; sporcandone **una** sola, **1**; la query di prima, sullo stesso
 * stato, ne toccava **156**.
 */
export async function deriveUserProfiles(q: DbConnector, modelId: string): Promise<number> {
  const r = await q.query(
    `INSERT INTO sys.sys_user_profile_embeddings (user_id, tenant_id, embedding, derived_from_evidence_count, model_id)
     WITH distinct_skill AS (
       SELECT DISTINCT user_skill_evidence_user_id AS uid, user_skill_evidence_skill_id AS sid
       FROM sys.sys_user_skill_evidence
     )
     SELECT d.uid, u.user_tenant_id, avg(se.embedding), count(*)::int, $1
     FROM distinct_skill d
     JOIN sys.sys_skill_embeddings se ON se.skill_id = d.sid
     JOIN sys.sys_users u ON u.user_id = d.uid
     GROUP BY d.uid, u.user_tenant_id
     ON CONFLICT (user_id) DO UPDATE SET embedding = EXCLUDED.embedding, derived_from_evidence_count = EXCLUDED.derived_from_evidence_count, model_id = EXCLUDED.model_id
     WHERE sys_user_profile_embeddings.model_id IS DISTINCT FROM EXCLUDED.model_id
        OR sys_user_profile_embeddings.derived_from_evidence_count IS DISTINCT FROM EXCLUDED.derived_from_evidence_count
        OR sys_user_profile_embeddings.embedding IS DISTINCT FROM EXCLUDED.embedding`,
    [modelId]);
  return r.rowCount ?? 0;
}

// ── kNN queries (cosine; ORDER BY <=> ASC = nearest) ──
/**
 * Le professioni più vicine a un vettore. Con un tenant il perimetro restringe i candidati PRIMA
 * dell'ordinamento, e `OFFSET 0` tiene fuori l'indice approssimato, che filtrerebbe dopo e renderebbe
 * meno risultati del dovuto (stessa ragione di `knnSimilarSkills`). Il limite è sempre $2.
 */
function vicineSql(vettore: string, paramTenant: number | null): string {
  if (paramTenant === null) {
    return `
       SELECT oe.esco_uri, oe.label_text, oe.isco_code, (1 - (oe.embedding <=> ${vettore})) AS s
       FROM sys.sys_esco_occupation_embeddings oe
       ORDER BY oe.embedding <=> ${vettore}
       LIMIT $2`;
  }
  return `
       SELECT x.esco_uri, x.label_text, x.isco_code, (1 - x.dist) AS s
       FROM (
         SELECT oe.esco_uri, oe.label_text, oe.isco_code, oe.embedding <=> ${vettore} AS dist
         FROM sys.sys_esco_occupation_embeddings oe
         WHERE ${nelPerimetroSql("professioni_esco", "oe.esco_uri::text", paramTenant)}
         OFFSET 0
       ) x
       ORDER BY x.dist, x.esco_uri
       LIMIT $2`;
}

/** `tenantId`: solo le professioni del tipo di azienda di quel tenant (ADR-0046); senza, tutte (piattaforma). */
export async function knnOccupationsForUser(q: DbConnector, userId: string, limit: number, lingua?: LinguaMatching, tenantId?: string): Promise<{ items: OccupationMatch[]; evidenceCount: number }> {
  const prof = await q.query<{ derived_from_evidence_count: number }>(
    `SELECT derived_from_evidence_count FROM sys.sys_user_profile_embeddings WHERE user_id = $1`, [userId]);
  if (prof.rowCount === 0) return { items: [], evidenceCount: 0 };
  const r = await q.query<{ esco_uri: string; label_text: string | null; isco_code: string | null; score: string }>(
    `WITH me AS (SELECT embedding FROM sys.sys_user_profile_embeddings WHERE user_id = $1),
     vicine AS (${vicineSql("(SELECT embedding FROM me)", tenantId === undefined ? null : 3)})
     SELECT v.esco_uri, ${etichettaOccupazioneSql(lingua)} AS label_text, v.isco_code, v.s::text AS score
       FROM vicine v ORDER BY v.s DESC`, tenantId === undefined ? [userId, limit] : [userId, limit, tenantId]);
  return {
    items: r.rows.map((x) => ({ escoUri: x.esco_uri, label: x.label_text, iscoCode: x.isco_code, score: num(x.score) })),
    evidenceCount: prof.rows[0]!.derived_from_evidence_count,
  };
}

/**
 * A skill → top-N similar skills, TENANT-SCOPED: a skill is visible iff in the perimeter of
 * `tenantId` (ADR-0046: tipo di azienda, voci in uso, voci proprie). PLATFORM_ADMIN passes tenantId=undefined → no filter (sees all).
 * The visibility predicate guards BOTH the input-skill existence (return [] when the actor
 * can't see it → no cross-tenant existence oracle) AND the result set.
 */
export async function knnSimilarSkills(q: DbConnector, skillId: string, tenantId: string | undefined, limit: number): Promise<SkillMatch[]> {
  const vis = (paramIdx: number): string =>
    tenantId === undefined ? "" : ` AND ${nelPerimetroSql("competenze", "sk.skill_id", paramIdx)}`;

  // Input skill must be visible to the actor.
  const existsParams: unknown[] = tenantId === undefined ? [skillId] : [skillId, tenantId];
  const exists = await q.query(
    `SELECT 1 FROM sys.sys_skill_embeddings se JOIN sys.sys_skills sk ON sk.skill_id = se.skill_id
     WHERE se.skill_id = $1${vis(2)}`, existsParams);
  if (exists.rowCount === 0) return [];

  const params: unknown[] = tenantId === undefined ? [skillId, limit] : [skillId, tenantId, limit];
  const limIdx = params.length;
  // Exact scan, not the HNSW index: pgvector applies the WHERE filter AFTER the approximate
  // index scan (it returns at most hnsw.ef_search candidates), so a tenant-filtered query could
  // come back short or empty even when visible neighbours exist. The OFFSET 0 subquery keeps the
  // planner from ordering through the index; the skill corpus is small enough for a full scan.
  const r = await q.query<{ skill_id: string; skill_name: string | null; score: string }>(
    `WITH s AS (SELECT embedding FROM sys.sys_skill_embeddings WHERE skill_id = $1)
     SELECT x.skill_id, x.skill_name, (1 - x.dist)::text AS score
     FROM (
       SELECT se.skill_id, sk.skill_name, se.embedding <=> (SELECT embedding FROM s) AS dist
       FROM sys.sys_skill_embeddings se
       JOIN sys.sys_skills sk ON sk.skill_id = se.skill_id
       WHERE se.skill_id <> $1${vis(2)}
       OFFSET 0
     ) x
     ORDER BY x.dist, x.skill_id
     LIMIT $${limIdx}`, params);
  return r.rows.map((x) => ({ skillId: x.skill_id, skillName: x.skill_name, score: num(x.score) }));
}

/**
 * A user's person-profile → top-N best-matching POSITIONS (AI ②·Fase 3, "option C").
 * Positions are not embedded; we rank job_role embeddings by cosine vs the profile and
 * JOIN to sys_positions via position_job_role_id, so each position carries its role-match
 * score. Tenant-scoped (I5): only the target user's tenant positions are considered, unless
 * `tenantId` is undefined (PLATFORM_ADMIN → no filter). Mirrors knnOccupationsForUser's
 * empty-state: evidenceCount=0 → honest empty items (no profile = no matches).
 * Note: many positions can share one job role → they share that role's score; ORDER BY
 * distance then position_code keeps the ordering stable/deterministic.
 */
export async function knnPositionsForUser(
  q: DbConnector,
  userId: string,
  tenantId: string | undefined,
  limit: number,
  soloCrescita = false,
): Promise<{ items: PositionMatch[]; evidenceCount: number }> {
  const prof = await q.query<{ derived_from_evidence_count: number }>(
    `SELECT derived_from_evidence_count FROM sys.sys_user_profile_embeddings WHERE user_id = $1`, [userId]);
  if (prof.rowCount === 0) return { items: [], evidenceCount: 0 };

  const params: unknown[] = tenantId === undefined ? [userId, limit] : [userId, limit, tenantId];
  const tenantFilter = tenantId === undefined ? "" : ` AND p.position_tenant_id = $3`;
  // Nel mio spazio (criterio PC-12, Enzo 7/12/2026) le posizioni compatibili sono solo quelle che
  // per me sono una crescita; la vista di chi amministra resta la compatibilità pura.
  const crescita = soloCrescita
    ? { con: `${GUIDA_CARRIERA_SQL},`, da: `JOIN fasce f ON f.position_id = p.position_id CROSS JOIN guida g`,
        dove: ` AND p.position_id <> g.pid AND ${CRESCITA_SQL} AND ${COMPATIBILE_AMMESSA_SQL}` }
    : { con: "WITH", da: "", dove: "" };
  const r = await q.query<{ position_id: string; position_code: string; position_title: string | null; job_role_id: string | null; score: string }>(
    `${crescita.con} me AS (SELECT embedding FROM sys.sys_user_profile_embeddings WHERE user_id = $1)
     SELECT p.position_id, p.position_code, p.position_title, p.position_job_role_id AS job_role_id,
            (1 - (jre.embedding <=> (SELECT embedding FROM me)))::text AS score
     FROM sys.sys_positions p
     JOIN sys.sys_job_role_embeddings jre ON jre.job_role_id = p.position_job_role_id
     ${crescita.da}
     WHERE p.position_is_active = true${tenantFilter}${crescita.dove}
     ORDER BY jre.embedding <=> (SELECT embedding FROM me), p.position_code
     LIMIT $2`, params);
  return {
    items: r.rows.map((x) => ({
      positionId: x.position_id,
      positionCode: x.position_code,
      positionTitle: x.position_title,
      jobRoleId: x.job_role_id,
      score: num(x.score),
    })),
    evidenceCount: prof.rows[0]!.derived_from_evidence_count,
  };
}

/**
 * A user's person-profile → top-N best-matching JOB_ROLES (AI ②·Fase 2, read-only).
 *
 * ⚠⚠ IL PERIMETRO E' QUELLO DEL PROFILO, dal 2026-09-10 (C4, ADR-0039). Prima questa funzione
 * aveva un filtro di visibilità PROPRIO — «il ruolo esce se nessuna posizione lo usa, oppure se
 * lo usa una posizione del cliente» — e quel predicato lasciava passare tutto ciò che nessuno
 * usa. Misurato il 2026-09-10: i **34 ruoli fuori dal profilo della banca** (pasticcere,
 * operatore di reattore nucleare, le direzioni QSE e R&D) passavano quel filtro **34 su 34**, e
 * **34 su 34 hanno un embedding**: erano quindi proponibili a un utente della banca. La porta
 * che B21 aveva chiuso su `/v1/job-roles` era rimasta aperta qui, e la ragione è che erano due
 * domande scritte due volte invece di una sola posta bene.
 *
 * Ora la domanda è una sola e sta in `lib/scope/profilo.ts`: il profilo del cliente più le sue
 * voci proprie; il catalogo intero solo a chi amministra la piattaforma.
 *
 * Dal 2027-01-02 il cancello di avvio copre anche queste rotte: `matching` è fra le
 * `RISORSE_DI_CATALOGO` di `lib/scope/gate.ts` (ADR-0046 §4).
 *
 * Mirrors the occupations/positions empty-state: evidenceCount=0 → honest empty items.
 */
export async function knnJobRolesForUser(
  q: DbConnector,
  userId: string,
  perimetro: PerimetroDiCatalogo,
  limit: number,
  soloCrescita = false,
): Promise<{ items: JobRoleMatch[]; evidenceCount: number }> {
  const prof = await q.query<{ derived_from_evidence_count: number }>(
    `SELECT derived_from_evidence_count FROM sys.sys_user_profile_embeddings WHERE user_id = $1`, [userId]);
  if (prof.rowCount === 0) return { items: [], evidenceCount: 0 };

  const params: unknown[] = [userId, limit];
  let vis = "";
  if (perimetro.tipo === "profilo") {
    params.push(perimetro.codici);
    const codici = params.length;
    if (perimetro.tenantId === null) {
      vis = ` AND jr.job_role_tenant_id IS NULL AND jr.job_role_code = ANY($${codici}::text[])`;
    } else {
      params.push(perimetro.tenantId);
      const tenant = params.length;
      vis = ` AND ((jr.job_role_tenant_id IS NULL AND jr.job_role_code = ANY($${codici}::text[])) OR jr.job_role_tenant_id = $${tenant})`;
    }
  }
  // Nel mio spazio (PC-12) un ruolo è proponibile solo se nella mia azienda porta a una posizione
  // che per me è una crescita. Un ruolo non ha fascia, e il suo livello dichiarato non regge da
  // solo (misura del 7/12/2026: a una Responsabile di Direzione uscivano ruoli SENIOR e LEAD).
  const cresceIlRuolo = ` AND EXISTS (
       ${GUIDA_CARRIERA_SQL}
       SELECT 1 FROM sys.sys_positions p
         JOIN fasce f ON f.position_id = p.position_id CROSS JOIN guida g
        WHERE p.position_job_role_id = jr.job_role_id AND p.position_is_active
          AND p.position_tenant_id = (SELECT user_tenant_id FROM sys.sys_users WHERE user_id = $1)
          AND p.position_id <> g.pid AND ${CRESCITA_SQL} AND ${COMPATIBILE_AMMESSA_SQL})`;
  const r = await q.query<{ job_role_id: string; job_role_code: string; job_role_name: string | null; job_role_seniority_level: string | null; score: string }>(
    `WITH me AS (SELECT embedding FROM sys.sys_user_profile_embeddings WHERE user_id = $1)
     SELECT jr.job_role_id, jr.job_role_code, jr.job_role_name, jr.job_role_seniority_level,
            (1 - (jre.embedding <=> (SELECT embedding FROM me)))::text AS score
     FROM sys.sys_job_role_embeddings jre
     JOIN sys.sys_job_roles jr ON jr.job_role_id = jre.job_role_id
     WHERE true${vis}${soloCrescita ? cresceIlRuolo : ""}
     ORDER BY jre.embedding <=> (SELECT embedding FROM me), jr.job_role_code
     LIMIT $2`, params);
  return {
    items: r.rows.map((x) => ({
      jobRoleId: x.job_role_id,
      jobRoleCode: x.job_role_code,
      jobRoleName: x.job_role_name,
      seniorityLevel: x.job_role_seniority_level,
      score: num(x.score),
    })),
    evidenceCount: prof.rows[0]!.derived_from_evidence_count,
  };
}

/**
 * Person ↔ person: a user's profile → top-N most-similar OTHER users (AI ②·Fase 2).
 * SELF-EXCLUDED. Tenant-scoped (I5): only profiles in `tenantId` are candidates; `tenantId`
 * undefined (PLATFORM_ADMIN) → all tenants. Returns [] when the queried user has no profile.
 */
export async function knnSimilarUsers(
  q: DbConnector,
  userId: string,
  tenantId: string | undefined,
  limit: number,
): Promise<SimilarUserMatch[]> {
  const exists = await q.query(`SELECT 1 FROM sys.sys_user_profile_embeddings WHERE user_id = $1`, [userId]);
  if (exists.rowCount === 0) return [];

  const params: unknown[] = tenantId === undefined ? [userId, limit] : [userId, limit, tenantId];
  const tenantFilter = tenantId === undefined ? "" : ` AND pe.tenant_id = $3`;
  const r = await q.query<{ user_id: string; user_display_name: string | null; score: string }>(
    `WITH me AS (SELECT embedding FROM sys.sys_user_profile_embeddings WHERE user_id = $1)
     SELECT pe.user_id, u.user_display_name,
            (1 - (pe.embedding <=> (SELECT embedding FROM me)))::text AS score
     FROM sys.sys_user_profile_embeddings pe
     JOIN sys.sys_users u ON u.user_id = pe.user_id
     WHERE pe.user_id <> $1${tenantFilter}
     ORDER BY pe.embedding <=> (SELECT embedding FROM me), pe.user_id
     LIMIT $2`, params);
  return r.rows.map((x) => ({ userId: x.user_id, displayName: x.user_display_name, score: num(x.score) }));
}

/**
 * Free-text kNN (AI ②·Fase 2): rank occupations by an externally-supplied query VECTOR
 * (embedded at request time). Con un tenant, solo le professioni del suo tipo di azienda (ADR-0046).
 */
export async function knnOccupationsByVector(q: DbConnector, vec: number[], limit: number, lingua?: LinguaMatching, tenantId?: string): Promise<OccupationMatch[]> {
  const r = await q.query<{ esco_uri: string; label_text: string | null; isco_code: string | null; score: string }>(
    `WITH vicine AS (${vicineSql("$1::vector", tenantId === undefined ? null : 3)})
     SELECT v.esco_uri, ${etichettaOccupazioneSql(lingua)} AS label_text, v.isco_code, v.s::text AS score
       FROM vicine v ORDER BY v.s DESC`, tenantId === undefined ? [toVectorLiteral(vec), limit] : [toVectorLiteral(vec), limit, tenantId]);
  return r.rows.map((x) => ({ escoUri: x.esco_uri, label: x.label_text, iscoCode: x.isco_code, score: num(x.score) }));
}

/**
 * Free-text kNN (AI ②·Fase 2): rank skills by an externally-supplied query VECTOR.
 * Tenant-scoped: a non-platform actor sees only the perimeter of `tenantId` (ADR-0046).
 */
export async function knnSkillsByVector(q: DbConnector, vec: number[], tenantId: string | undefined, limit: number): Promise<SkillMatch[]> {
  const params: unknown[] = tenantId === undefined ? [toVectorLiteral(vec), limit] : [toVectorLiteral(vec), limit, tenantId];
  const r = await q.query<{ skill_id: string; skill_name: string | null; score: string }>(
    tenantId === undefined
      ? `SELECT se.skill_id, sk.skill_name, (1 - (se.embedding <=> $1::vector))::text AS score
           FROM sys.sys_skill_embeddings se
           JOIN sys.sys_skills sk ON sk.skill_id = se.skill_id
          ORDER BY se.embedding <=> $1::vector
          LIMIT $2`
      // scansione esatta, per la ragione scritta in `knnSimilarSkills`
      : `SELECT x.skill_id, x.skill_name, (1 - x.dist)::text AS score
           FROM (
             SELECT se.skill_id, sk.skill_name, se.embedding <=> $1::vector AS dist
               FROM sys.sys_skill_embeddings se
               JOIN sys.sys_skills sk ON sk.skill_id = se.skill_id
              WHERE ${nelPerimetroSql("competenze", "sk.skill_id", 3)}
             OFFSET 0
           ) x
          ORDER BY x.dist, x.skill_id
          LIMIT $2`, params);
  return r.rows.map((x) => ({ skillId: x.skill_id, skillName: x.skill_name, score: num(x.score) }));
}

/** Resolve a target user's tenant (for admin scope checks). */
export async function findUserTenant(q: DbConnector, userId: string): Promise<string | null> {
  const r = await q.query<{ user_tenant_id: string }>(`SELECT user_tenant_id FROM sys.sys_users WHERE user_id = $1`, [userId]);
  return r.rows[0]?.user_tenant_id ?? null;
}
