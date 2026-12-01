/**
 * apps/api/src/modules/assistant-knowledge/repository.ts — le letture e le scritture della
 * biblioteca dell'assistente (mig 000546, ADR-0065).
 *
 * LA REGOLA DEL FILTRO (D3a). Ogni ricerca parte dall'insieme dei pezzi VISIBILI alla persona
 * (scaffale, pubblico, tenant), e solo su quello calcola parole e vicinanza: un pezzo escluso non
 * entra mai nel calcolo. L'insieme lo costruisce una sola funzione SQL, `visibili`, usata sia dalla
 * ricerca sia dall'apertura di una fonte, così le due strade non possono divergere.
 *
 * LA FUSIONE (D4). Due elenchi ordinati, per parole (ricerca testuale italiana, in OR fra le
 * parole della domanda) e per significato (coseno sul vettore voyage), fusi per rango reciproco
 * (RRF, k = 60): un pezzo in testa a entrambi vince, uno solo in un elenco resta in gara.
 */
import type { Pool, PoolClient } from "pg";
import type { KnowledgeShelf } from "@heuresys/shared";

type Db = Pool | PoolClient;

export const toVectorLiteral = (v: number[]): string => `[${v.join(",")}]`;

/** Chi chiede, ridotto a ciò che decide la visibilità di un pezzo. */
export interface Lettore {
  /** I pubblici dello scaffale 1 che la persona vede: sempre TUTTI, TECNICO per i mandati (D8). */
  pubblici: readonly ("TUTTI" | "TECNICO")[];
  /** R2: si cerca solo nello scaffale della piattaforma; gli scaffali 2 e 3 arrivano con R4. */
  scaffali: readonly KnowledgeShelf[];
}

/** I pezzi che `$1` (pubblici) e `$2` (scaffali) lasciano vedere. Unica definizione del filtro. */
const VISIBILI = `
  SELECT c.knowledge_chunk_id, c.knowledge_chunk_text_id, s.knowledge_source_id
    FROM sys.sys_assistant_knowledge_chunks c
    JOIN sys.sys_assistant_knowledge_sources s ON s.knowledge_source_id = c.knowledge_chunk_source_id
   WHERE s.knowledge_source_shelf = ANY($2::text[])
     -- R2: finché il filtro per tenant, permesso e perimetro degli scaffali 2 e 3 non c'è (R4),
     -- è il SQL stesso a escluderli, qualunque cosa chieda il servizio.
     AND s.knowledge_source_shelf = 'PIATTAFORMA'
     AND s.knowledge_source_tenant_id IS NULL
     AND s.knowledge_source_audience = ANY($1::text[])`;

export interface RigaRisultato {
  source_id: string;
  shelf: KnowledgeShelf;
  kind: string;
  title: string;
  locator: string | null;
  page: number | null;
  text: string;
  date: string | null;
  per_parole: boolean;
  per_significato: boolean;
}

export async function cerca(db: Db, lettore: Lettore, domanda: string, vettore: number[] | null, limite: number): Promise<RigaRisultato[]> {
  const { rows } = await db.query<RigaRisultato>(
    `WITH visibili AS (${VISIBILI}),
     domanda AS (
       SELECT CASE WHEN numnode(plainto_tsquery('italian', $3)) = 0 THEN NULL
                   ELSE replace(plainto_tsquery('italian', $3)::text, ' & ', ' | ')::tsquery END AS q
     ),
     parole AS (
       SELECT v.knowledge_chunk_id,
              row_number() OVER (ORDER BY ts_rank_cd(t.knowledge_text_tsv, d.q) DESC, v.knowledge_chunk_id) AS r
         FROM visibili v
         JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = v.knowledge_chunk_text_id
         CROSS JOIN domanda d
        WHERE d.q IS NOT NULL AND t.knowledge_text_tsv @@ d.q
        ORDER BY ts_rank_cd(t.knowledge_text_tsv, d.q) DESC, v.knowledge_chunk_id
        LIMIT 40
     ),
     significato AS (
       SELECT v.knowledge_chunk_id,
              row_number() OVER (ORDER BY t.knowledge_text_embedding <=> $4::vector, v.knowledge_chunk_id) AS r
         FROM visibili v
         JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = v.knowledge_chunk_text_id
        WHERE $4::vector IS NOT NULL AND t.knowledge_text_embedding IS NOT NULL
        ORDER BY t.knowledge_text_embedding <=> $4::vector, v.knowledge_chunk_id
        LIMIT 40
     ),
     fusi AS (
       SELECT coalesce(p.knowledge_chunk_id, s.knowledge_chunk_id) AS chunk_id,
              coalesce(1.0 / (60 + p.r), 0) + coalesce(1.0 / (60 + s.r), 0) AS punteggio,
              p.r IS NOT NULL AS per_parole, s.r IS NOT NULL AS per_significato
         FROM parole p FULL JOIN significato s ON s.knowledge_chunk_id = p.knowledge_chunk_id
     )
     SELECT src.knowledge_source_id AS source_id, src.knowledge_source_shelf AS shelf,
            src.knowledge_source_kind AS kind, src.knowledge_source_title AS title,
            c.knowledge_chunk_locator AS locator, c.knowledge_chunk_page AS page,
            t.knowledge_text_content AS text, to_char(src.knowledge_source_date, 'YYYY-MM-DD') AS date,
            f.per_parole, f.per_significato
       FROM fusi f
       JOIN sys.sys_assistant_knowledge_chunks c ON c.knowledge_chunk_id = f.chunk_id
       JOIN sys.sys_assistant_knowledge_sources src ON src.knowledge_source_id = c.knowledge_chunk_source_id
       JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = c.knowledge_chunk_text_id
      ORDER BY f.punteggio DESC, c.knowledge_chunk_id
      LIMIT $5`,
    [lettore.pubblici, lettore.scaffali, domanda, vettore ? toVectorLiteral(vettore) : null, limite],
  );
  return rows;
}

export interface RigaConcetto { concept_id: string; per_parole: boolean; per_significato: boolean }

/**
 * R3 (D4, D11 livello 1): i concetti dell'assistente in ordine di rango, per parole e per
 * significato fusi come in `cerca`. Si cerca solo fra le fonti `concetto` della piattaforma e si
 * restituisce solo l'identificativo: il pubblico del testo non conta, perché il testo non esce.
 */
export async function cercaConcetti(db: Db, domanda: string, vettore: number[] | null, limite: number): Promise<RigaConcetto[]> {
  const { rows } = await db.query<RigaConcetto>(
    `WITH concetti AS (
       SELECT s.knowledge_source_ref AS ref, c.knowledge_chunk_text_id AS text_id
         FROM sys.sys_assistant_knowledge_sources s
         JOIN sys.sys_assistant_knowledge_chunks c ON c.knowledge_chunk_source_id = s.knowledge_source_id
        WHERE s.knowledge_source_shelf = 'PIATTAFORMA' AND s.knowledge_source_tenant_id IS NULL
          AND s.knowledge_source_kind = 'concetto'
     ),
     domanda AS (
       SELECT CASE WHEN numnode(plainto_tsquery('italian', $1)) = 0 THEN NULL
                   ELSE replace(plainto_tsquery('italian', $1)::text, ' & ', ' | ')::tsquery END AS q
     ),
     parole AS (
       SELECT x.ref, min(x.r) AS r FROM (
         SELECT k.ref, row_number() OVER (ORDER BY ts_rank_cd(t.knowledge_text_tsv, d.q) DESC, k.ref) AS r
           FROM concetti k
           JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = k.text_id
           CROSS JOIN domanda d
          WHERE d.q IS NOT NULL AND t.knowledge_text_tsv @@ d.q) x
        GROUP BY x.ref ORDER BY min(x.r) LIMIT 40
     ),
     significato AS (
       SELECT x.ref, min(x.r) AS r FROM (
         SELECT k.ref, row_number() OVER (ORDER BY t.knowledge_text_embedding <=> $2::vector, k.ref) AS r
           FROM concetti k
           JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = k.text_id
          WHERE $2::vector IS NOT NULL AND t.knowledge_text_embedding IS NOT NULL) x
        GROUP BY x.ref ORDER BY min(x.r) LIMIT 40
     )
     SELECT substr(coalesce(p.ref, s.ref), length('concetto:') + 1) AS concept_id,
            p.r IS NOT NULL AS per_parole, s.r IS NOT NULL AS per_significato
       FROM parole p FULL JOIN significato s ON s.ref = p.ref
      WHERE coalesce(p.ref, s.ref) LIKE 'concetto:%'
      ORDER BY coalesce(1.0 / (60 + p.r), 0) + coalesce(1.0 / (60 + s.r), 0) DESC, coalesce(p.ref, s.ref)
      LIMIT $3`,
    [domanda, vettore ? toVectorLiteral(vettore) : null, limite],
  );
  return rows;
}

export interface RigaFonte {
  id: string;
  shelf: KnowledgeShelf;
  kind: string;
  title: string;
  ref: string;
  date: string | null;
}

/** Una fonte intera, solo se almeno un suo pezzo è visibile: altrimenti non esiste per chi chiede. */
export async function fonte(db: Db, lettore: Lettore, id: string): Promise<{ fonte: RigaFonte; pezzi: { ord: number; locator: string | null; page: number | null; text: string }[] } | null> {
  const { rows } = await db.query<RigaFonte>(
    `WITH visibili AS (${VISIBILI})
     SELECT s.knowledge_source_id AS id, s.knowledge_source_shelf AS shelf, s.knowledge_source_kind AS kind,
            s.knowledge_source_title AS title, s.knowledge_source_ref AS ref,
            to_char(s.knowledge_source_date, 'YYYY-MM-DD') AS date
       FROM sys.sys_assistant_knowledge_sources s
      WHERE s.knowledge_source_id = $3
        AND EXISTS (SELECT 1 FROM visibili v WHERE v.knowledge_source_id = s.knowledge_source_id)`,
    [lettore.pubblici, lettore.scaffali, id],
  );
  const f = rows[0];
  if (!f) return null;
  const pezzi = await db.query<{ ord: number; locator: string | null; page: number | null; text: string }>(
    `SELECT c.knowledge_chunk_ord AS ord, c.knowledge_chunk_locator AS locator, c.knowledge_chunk_page AS page,
            t.knowledge_text_content AS text
       FROM sys.sys_assistant_knowledge_chunks c
       JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = c.knowledge_chunk_text_id
      WHERE c.knowledge_chunk_source_id = $1
      ORDER BY c.knowledge_chunk_ord`,
    [id],
  );
  return { fonte: f, pezzi: pezzi.rows };
}

// ── scritture del caricatore (scaffale 1) ─────────────────────────────────────────────

export interface FonteDaCaricare {
  kind: string;
  ref: string;
  title: string;
  link: string | null;
  date: string | null;
  hash: string;
  audience: "TUTTI" | "TECNICO";
  pezzi: { ord: number; locator: string | null; text: string; hash: string }[];
}

/** Le impronte delle fonti di piattaforma già caricate, per saltare ciò che non è cambiato. */
export async function impronteDellaPiattaforma(db: Db): Promise<Map<string, { id: string; hash: string; audience: string }>> {
  const { rows } = await db.query<{ kind: string; ref: string; id: string; hash: string; audience: string }>(
    `SELECT knowledge_source_kind AS kind, knowledge_source_ref AS ref, knowledge_source_id AS id,
            knowledge_source_hash AS hash, knowledge_source_audience AS audience
       FROM sys.sys_assistant_knowledge_sources WHERE knowledge_source_tenant_id IS NULL`,
  );
  return new Map(rows.map((r) => [`${r.kind}\u0000${r.ref}`, { id: r.id, hash: r.hash, audience: r.audience }]));
}

/**
 * Scrive (o riscrive) una fonte di piattaforma e i suoi pezzi, nella transazione del chiamante.
 * I pezzi della versione vecchia escono nello stesso giro (D6); i testi restano, condivisi, e
 * quelli rimasti senza pezzi li toglie `togliTestiOrfani`.
 */
export async function scriviFonte(db: PoolClient, f: FonteDaCaricare): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO sys.sys_assistant_knowledge_sources
       (knowledge_source_tenant_id, knowledge_source_shelf, knowledge_source_kind, knowledge_source_ref,
        knowledge_source_title, knowledge_source_link, knowledge_source_date, knowledge_source_hash,
        knowledge_source_audience)
     VALUES (NULL, 'PIATTAFORMA', $1, $2, $3, $4, $5::date, $6, $7)
     ON CONFLICT (knowledge_source_tenant_id, knowledge_source_kind, knowledge_source_ref)
     DO UPDATE SET knowledge_source_title = EXCLUDED.knowledge_source_title,
                   knowledge_source_link = EXCLUDED.knowledge_source_link,
                   knowledge_source_date = EXCLUDED.knowledge_source_date,
                   knowledge_source_hash = EXCLUDED.knowledge_source_hash,
                   knowledge_source_audience = EXCLUDED.knowledge_source_audience,
                   knowledge_source_indexed_at = now()
     RETURNING knowledge_source_id AS id`,
    [f.kind, f.ref, f.title, f.link, f.date, f.hash, f.audience],
  );
  const id = rows[0]!.id;
  await db.query(`DELETE FROM sys.sys_assistant_knowledge_chunks WHERE knowledge_chunk_source_id = $1`, [id]);
  for (const p of f.pezzi) {
    const t = await db.query<{ id: string }>(
      `INSERT INTO sys.sys_assistant_knowledge_texts (knowledge_text_tenant_id, knowledge_text_content, knowledge_text_hash)
       VALUES (NULL, $1, $2)
       ON CONFLICT (knowledge_text_tenant_id, knowledge_text_hash) DO UPDATE SET knowledge_text_hash = EXCLUDED.knowledge_text_hash
       RETURNING knowledge_text_id AS id`,
      [p.text, p.hash],
    );
    await db.query(
      `INSERT INTO sys.sys_assistant_knowledge_chunks
         (knowledge_chunk_source_id, knowledge_chunk_text_id, knowledge_chunk_tenant_id, knowledge_chunk_ord, knowledge_chunk_locator)
       VALUES ($1, $2, NULL, $3, $4)`,
      [id, t.rows[0]!.id, p.ord, p.locator],
    );
  }
  return id;
}

/** Toglie le fonti di piattaforma che non esistono più nel corpus. Elenco esplicito di id. */
export async function togliFonti(db: PoolClient, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const r = await db.query(
    `DELETE FROM sys.sys_assistant_knowledge_sources
      WHERE knowledge_source_tenant_id IS NULL AND knowledge_source_id = ANY($1::uuid[])`,
    [ids],
  );
  return r.rowCount ?? 0;
}

/** Toglie i testi di piattaforma che nessun pezzo usa più: un testo senza pezzi non si trova, e occupa. */
export async function togliTestiOrfani(db: PoolClient): Promise<number> {
  const r = await db.query(
    `DELETE FROM sys.sys_assistant_knowledge_texts t
      WHERE t.knowledge_text_tenant_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM sys.sys_assistant_knowledge_chunks c WHERE c.knowledge_chunk_text_id = t.knowledge_text_id)`,
  );
  return r.rowCount ?? 0;
}

/** I testi di piattaforma senza vettore, o con un vettore di un altro modello. */
export async function testiDaVettorizzare(db: Db, modelId: string): Promise<{ id: string; text: string }[]> {
  const { rows } = await db.query<{ id: string; text: string }>(
    `SELECT knowledge_text_id AS id, knowledge_text_content AS text
       FROM sys.sys_assistant_knowledge_texts
      WHERE knowledge_text_tenant_id IS NULL
        AND (knowledge_text_embedding IS NULL OR knowledge_text_model_id IS DISTINCT FROM $1)
      ORDER BY knowledge_text_created_at, knowledge_text_id`,
    [modelId],
  );
  return rows;
}

export async function scriviVettore(db: Db, id: string, vettore: number[], modelId: string): Promise<void> {
  await db.query(
    `UPDATE sys.sys_assistant_knowledge_texts
        SET knowledge_text_embedding = $2::vector, knowledge_text_model_id = $3, knowledge_text_embedded_at = now()
      WHERE knowledge_text_id = $1`,
    [id, toVectorLiteral(vettore), modelId],
  );
}
