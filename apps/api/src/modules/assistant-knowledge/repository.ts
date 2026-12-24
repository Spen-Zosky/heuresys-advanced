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
import { parametriDelPubblico, sqlPubblico, type Pubblico } from "../content/pubblico.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

type Db = Pool | PoolClient;

export const toVectorLiteral = (v: number[]): string => `[${v.join(",")}]`;

/** Chi chiede, ridotto a ciò che decide la visibilità di un pezzo. */
export interface Lettore {
  /** I pubblici dello scaffale 1 che la persona vede: sempre TUTTI, TECNICO per i mandati (D8). */
  pubblici: readonly ("TUTTI" | "TECNICO")[];
  /** Gli scaffali in cui si cerca. */
  scaffali: readonly KnowledgeShelf[];
  /** R4: il tenant della persona; senza tenant lo scaffale TENANT non si vede. */
  tenantId: string | null;
  /** R4: i permessi della persona (per un agente quelli del gettone): la fonte chiede il suo. */
  permessi: readonly string[];
  /** R4, pubblico PERIMETRO: true per i mandati che vedono tutto il tenant. */
  perimetroTenant: boolean;
  /** R4, pubblico PERIMETRO: le unità del perimetro (la catena diretta e la propria unità). */
  unita: readonly string[];
  /** R4b, pubblico DOCUMENTO: chi legge, per la regola del pubblico dei documenti aziendali. */
  pubblico: Pubblico;
  /**
   * R4c, scaffale PERSONE: su chi legge i testi. `io` sono i propri (I17, sempre); degli altri
   * `tutto` il tenant (mandati) oppure le persone di `ids` (la catena sotto di sé, I18), e solo
   * nelle `classiAltri` che la persona legge in chiaro sugli altri (maschere e secondo fattore).
   */
  persone: { io: string | null; tutto: boolean; ids: readonly string[]; classiAltri: readonly string[]; permessiPropri: readonly string[] };
}

/** Un lettore che non vede nessun testo sulle persone. */
export const NESSUNA_PERSONA: Lettore["persone"] = { io: null, tutto: false, ids: [], classiAltri: [], permessiPropri: [] };

/**
 * I pezzi che il lettore (`$1`…`$15`, vedi `parametriDel`) lascia vedere. Unica definizione del filtro.
 *  · scaffale 1: niente tenant, pubblico fra quelli della persona;
 *  · scaffale 2 (R4): il tenant della persona, il permesso della fonte fra i suoi, e per il pubblico
 *    PERIMETRO l'unità della fonte nel suo perimetro. Una fonte senza permesso non si vede mai.
 *    Per il pubblico DOCUMENTO (R4b) il documento dev'essere pubblicato, nella sua finestra, e il
 *    suo pubblico deve comprendere la persona, con la regola delle pagine (`content/pubblico.ts`):
 *    letto adesso, non al caricamento.
 *  · scaffale 3 (R4c): il tenant della persona, il permesso della fonte fra i suoi, e poi la persona
 *    del testo: la persona stessa sempre (I17); un'altra solo se sta nel perimetro (tutto il tenant
 *    o la catena sotto di sé) e la classe del testo è fra quelle che legge in chiaro sugli altri.
 * Le fonti `concetto` restano fuori: hanno la loro ricerca (`cercaConcetti`), e mescolate ai
 * documenti li spingevano in fondo (prova del 2026-12-01 su «ciclo di valutazione»).
 */
const VISIBILI = `
  SELECT c.knowledge_chunk_id, c.knowledge_chunk_text_id, s.knowledge_source_id
    FROM sys.sys_assistant_knowledge_chunks c
    JOIN sys.sys_assistant_knowledge_sources s ON s.knowledge_source_id = c.knowledge_chunk_source_id
   WHERE s.knowledge_source_shelf = ANY($2::text[])
     AND s.knowledge_source_kind <> 'concetto'
     AND (
       (s.knowledge_source_shelf = 'PIATTAFORMA'
          AND s.knowledge_source_tenant_id IS NULL
          AND s.knowledge_source_audience = ANY($1::text[]))
       OR
       (s.knowledge_source_shelf = 'TENANT'
          AND $3::uuid IS NOT NULL
          AND s.knowledge_source_tenant_id = $3::uuid
          AND s.knowledge_source_permission_code = ANY($4::text[])
          AND (s.knowledge_source_audience = 'TUTTI'
               OR (s.knowledge_source_audience = 'PERIMETRO'
                   AND ($5::boolean OR s.knowledge_source_unit_id = ANY($6::uuid[])))
               OR (s.knowledge_source_audience = 'DOCUMENTO'
                   AND s.knowledge_source_table = 'sys_content_documents'
                   AND EXISTS (SELECT 1 FROM sys.sys_content_documents d
                                WHERE d.document_id = s.knowledge_source_row_id
                                  AND d.document_tenant_id = s.knowledge_source_tenant_id
                                  AND d.document_status = 'published'
                                  AND (d.document_effective_date IS NULL OR d.document_effective_date <= ${OGGI_A_ROMA_SQL})
                                  AND (d.document_expires_date IS NULL OR d.document_expires_date >= ${OGGI_A_ROMA_SQL})
                                  AND ${sqlPubblico("d.document_id", { gestore: 7, ruoli: 8, unita: 9, antenati: 10 })}))))
       OR
       (s.knowledge_source_shelf = 'PERSONE'
          AND $3::uuid IS NOT NULL
          AND s.knowledge_source_tenant_id = $3::uuid
          AND s.knowledge_source_audience = 'PERIMETRO'
          AND ((s.knowledge_source_subject_user_id = $13::uuid
                AND s.knowledge_source_permission_code = ANY($15::text[]))
               OR (s.knowledge_source_subject_user_id IS DISTINCT FROM $13::uuid
                   AND s.knowledge_source_permission_code = ANY($4::text[])
                   AND ($11::boolean OR s.knowledge_source_subject_user_id = ANY($12::uuid[]))
                   AND s.knowledge_source_data_class = ANY($14::text[]))))
     )`;

const parametriDel = (l: Lettore): unknown[] => [
  l.pubblici, l.scaffali, l.tenantId, l.permessi, l.perimetroTenant, l.unita, ...parametriDelPubblico(l.pubblico),
  l.persone.tutto, l.persone.ids, l.persone.io, l.persone.classiAltri, l.persone.permessiPropri,
];

/** Quanti pezzi il lettore vede, per scaffale, genere e pubblico: la misura della prova dal vivo (R4, R4b). */
export async function contoVisibili(db: Db, lettore: Lettore): Promise<{ shelf: string; kind: string; audience: string; tenant_id: string | null; permission: string | null; fonti: number; pezzi: number }[]> {
  const { rows } = await db.query<{ shelf: string; kind: string; audience: string; tenant_id: string | null; permission: string | null; fonti: number; pezzi: number }>(
    `SELECT s.knowledge_source_shelf AS shelf, s.knowledge_source_kind AS kind, s.knowledge_source_audience AS audience,
            s.knowledge_source_tenant_id::text AS tenant_id, s.knowledge_source_permission_code AS permission,
            count(DISTINCT s.knowledge_source_id)::int AS fonti, count(*)::int AS pezzi
       FROM (${VISIBILI}) v
       JOIN sys.sys_assistant_knowledge_sources s ON s.knowledge_source_id = v.knowledge_source_id
      GROUP BY 1, 2, 3, 4, 5
      ORDER BY 1, 2, 3, 4, 5`,
    parametriDel(lettore),
  );
  return rows;
}

/**
 * R4c: le persone di cui il lettore vede testi dello scaffale 3, con genere, permesso e classe. Serve
 * alla prova dal vivo (`docs/kb/tools/prova_biblioteca_persone.ts`) per confrontare il filtro con il
 * perimetro: non entra in nessuna risposta dell'API.
 */
export async function personeVisibili(db: Db, lettore: Lettore): Promise<{ subject: string; tenant_id: string | null; kind: string; permission: string | null; data_class: string | null; fonti: number }[]> {
  const { rows } = await db.query<{ subject: string; tenant_id: string | null; kind: string; permission: string | null; data_class: string | null; fonti: number }>(
    `SELECT s.knowledge_source_subject_user_id::text AS subject, s.knowledge_source_tenant_id::text AS tenant_id,
            s.knowledge_source_kind AS kind, s.knowledge_source_permission_code AS permission,
            s.knowledge_source_data_class AS data_class, count(DISTINCT s.knowledge_source_id)::int AS fonti
       FROM (${VISIBILI}) v
       JOIN sys.sys_assistant_knowledge_sources s ON s.knowledge_source_id = v.knowledge_source_id
      WHERE s.knowledge_source_shelf = 'PERSONE'
      GROUP BY 1, 2, 3, 4, 5
      ORDER BY 1, 2, 3, 4, 5`,
    parametriDel(lettore),
  );
  return rows;
}

export interface RigaRisultato {
  source_id: string;
  shelf: KnowledgeShelf;
  kind: string;
  title: string;
  locator: string | null;
  page: number | null;
  text: string;
  date: string | null;
  /** R4: la pagina dell'oggetto (scaffale TENANT) e la sua riga, da cui il servizio ricava la rilettura. */
  link: string | null;
  row_id: string | null;
  /** R4c: la persona del testo, per scegliere la rotta di rilettura (propria o di un altro). */
  subject_user_id: string | null;
  per_parole: boolean;
  per_significato: boolean;
}

export async function cerca(db: Db, lettore: Lettore, domanda: string, vettore: number[] | null, limite: number): Promise<RigaRisultato[]> {
  const { rows } = await db.query<RigaRisultato>(
    `WITH visibili AS (${VISIBILI}),
     domanda AS (
       SELECT CASE WHEN numnode(plainto_tsquery('italian', $16)) = 0 THEN NULL
                   ELSE replace(plainto_tsquery('italian', $16)::text, ' & ', ' | ')::tsquery END AS q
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
              row_number() OVER (ORDER BY t.knowledge_text_embedding <=> $17::vector, v.knowledge_chunk_id) AS r
         FROM visibili v
         JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = v.knowledge_chunk_text_id
        WHERE $17::vector IS NOT NULL AND t.knowledge_text_embedding IS NOT NULL
        ORDER BY t.knowledge_text_embedding <=> $17::vector, v.knowledge_chunk_id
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
            src.knowledge_source_link AS link, src.knowledge_source_row_id AS row_id,
            src.knowledge_source_subject_user_id AS subject_user_id,
            f.per_parole, f.per_significato
       FROM fusi f
       JOIN sys.sys_assistant_knowledge_chunks c ON c.knowledge_chunk_id = f.chunk_id
       JOIN sys.sys_assistant_knowledge_sources src ON src.knowledge_source_id = c.knowledge_chunk_source_id
       JOIN sys.sys_assistant_knowledge_texts t ON t.knowledge_text_id = c.knowledge_chunk_text_id
      ORDER BY f.punteggio DESC, c.knowledge_chunk_id
      LIMIT $18`,
    [...parametriDel(lettore), domanda, vettore ? toVectorLiteral(vettore) : null, limite],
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
      WHERE s.knowledge_source_id = $16
        AND EXISTS (SELECT 1 FROM visibili v WHERE v.knowledge_source_id = s.knowledge_source_id)`,
    [...parametriDel(lettore), id],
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

// ── scritture dei caricatori (scaffale 1, R2; scaffale 2, R4) ─────────────────────────

export interface FonteDaCaricare {
  kind: string;
  ref: string;
  title: string;
  link: string | null;
  date: string | null;
  hash: string;
  audience: "TUTTI" | "TECNICO" | "PERIMETRO" | "DOCUMENTO";
  /** `page`: la pagina del file da cui viene il pezzo (R4b, PDF), quando c'è. */
  pezzi: { ord: number; locator: string | null; page?: number | null; text: string; hash: string }[];
  /** R4: presente per gli scaffali TENANT e PERSONE; senza, la fonte è della piattaforma. */
  tenant?: {
    tenantId: string;
    table: string;
    rowId: string;
    permission: string;
    unitId: string | null;
    /** R4c: la persona a cui il testo si riferisce; con lei la fonte è dello scaffale PERSONE. */
    subjectUserId?: string;
    /** R4c: la classe di dati del testo (ADR-0036), obbligatoria per lo scaffale PERSONE. */
    dataClass?: "PERSONAL" | "SKILL" | "EVALUATION" | "ACTIVITY" | "COMPENSATION";
  };
  /**
   * R5, rilievo b: la fonte è stata letta solo in parte (un PDF che in questo giro non si è potuto
   * leggere). Se esiste già non si riscrive: resta com'era fino al giro che la legge intera.
   */
  incompleta?: true;
}

/** Lo scaffale di una fonte da caricare: la persona fa lo scaffale 3, il tenant lo scaffale 2. */
export function scaffaleDi(f: FonteDaCaricare): KnowledgeShelf {
  if (!f.tenant) return "PIATTAFORMA";
  return f.tenant.subjectUserId ? "PERSONE" : "TENANT";
}

/**
 * Le impronte delle fonti già caricate di un tenant (`null` = la piattaforma), per saltare ciò che
 * non è cambiato. La chiave è tipo + riferimento; il pubblico conta come l'impronta. Per un tenant
 * lo scaffale è il 2, oppure il 3 con `scaffale = "PERSONE"` (R4c): ogni giro toglie solo le sue.
 */
export async function impronteDelloScaffale(db: Db, tenantId: string | null, scaffale: "TENANT" | "PERSONE" = "TENANT"): Promise<Map<string, { id: string; hash: string; audience: string }>> {
  const { rows } = await db.query<{ kind: string; ref: string; id: string; hash: string; audience: string }>(
    `SELECT knowledge_source_kind AS kind, knowledge_source_ref AS ref, knowledge_source_id AS id,
            knowledge_source_hash AS hash, knowledge_source_audience AS audience
       FROM sys.sys_assistant_knowledge_sources
      WHERE knowledge_source_tenant_id IS NOT DISTINCT FROM $1::uuid
        AND knowledge_source_shelf = CASE WHEN $1::uuid IS NULL THEN 'PIATTAFORMA' ELSE $2 END`,
    [tenantId, scaffale],
  );
  return new Map(rows.map((r) => [`${r.kind}\u0000${r.ref}`, { id: r.id, hash: r.hash, audience: r.audience }]));
}

/** Le impronte delle fonti di piattaforma già caricate (R2). */
export const impronteDellaPiattaforma = (db: Db) => impronteDelloScaffale(db, null);

/**
 * Scrive (o riscrive) una fonte e i suoi pezzi, nella transazione del chiamante: della
 * piattaforma senza `tenant`, dello scaffale TENANT con. I pezzi della versione vecchia escono
 * nello stesso giro (D6); i testi restano, condivisi nel loro tenant, e quelli rimasti senza
 * pezzi li toglie `togliTestiOrfani`.
 */
export async function scriviFonte(db: PoolClient, f: FonteDaCaricare): Promise<string> {
  const t = f.tenant ?? null;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO sys.sys_assistant_knowledge_sources
       (knowledge_source_tenant_id, knowledge_source_shelf, knowledge_source_kind, knowledge_source_ref,
        knowledge_source_title, knowledge_source_link, knowledge_source_date, knowledge_source_hash,
        knowledge_source_audience, knowledge_source_table, knowledge_source_row_id,
        knowledge_source_permission_code, knowledge_source_unit_id,
        knowledge_source_subject_user_id, knowledge_source_data_class)
     VALUES ($8::uuid, $15, $1, $2, $3, $4, $5::date, $6, $7, $9, $10::uuid, $11, $12::uuid, $13::uuid, $14)
     ON CONFLICT (knowledge_source_tenant_id, knowledge_source_kind, knowledge_source_ref)
     DO UPDATE SET knowledge_source_title = EXCLUDED.knowledge_source_title,
                   knowledge_source_link = EXCLUDED.knowledge_source_link,
                   knowledge_source_date = EXCLUDED.knowledge_source_date,
                   knowledge_source_hash = EXCLUDED.knowledge_source_hash,
                   knowledge_source_audience = EXCLUDED.knowledge_source_audience,
                   knowledge_source_table = EXCLUDED.knowledge_source_table,
                   knowledge_source_row_id = EXCLUDED.knowledge_source_row_id,
                   knowledge_source_permission_code = EXCLUDED.knowledge_source_permission_code,
                   knowledge_source_unit_id = EXCLUDED.knowledge_source_unit_id,
                   knowledge_source_subject_user_id = EXCLUDED.knowledge_source_subject_user_id,
                   knowledge_source_data_class = EXCLUDED.knowledge_source_data_class,
                   knowledge_source_indexed_at = now()
     RETURNING knowledge_source_id AS id`,
    [f.kind, f.ref, f.title, f.link, f.date, f.hash, f.audience,
     t?.tenantId ?? null, t?.table ?? null, t?.rowId ?? null, t?.permission ?? null, t?.unitId ?? null,
     t?.subjectUserId ?? null, t?.dataClass ?? null, scaffaleDi(f)],
  );
  const id = rows[0]!.id;
  await db.query(`DELETE FROM sys.sys_assistant_knowledge_chunks WHERE knowledge_chunk_source_id = $1`, [id]);
  for (const p of f.pezzi) {
    const tx = await db.query<{ id: string }>(
      `INSERT INTO sys.sys_assistant_knowledge_texts (knowledge_text_tenant_id, knowledge_text_content, knowledge_text_hash)
       VALUES ($3::uuid, $1, $2)
       ON CONFLICT (knowledge_text_tenant_id, knowledge_text_hash) DO UPDATE SET knowledge_text_hash = EXCLUDED.knowledge_text_hash
       RETURNING knowledge_text_id AS id`,
      [p.text, p.hash, t?.tenantId ?? null],
    );
    await db.query(
      `INSERT INTO sys.sys_assistant_knowledge_chunks
         (knowledge_chunk_source_id, knowledge_chunk_text_id, knowledge_chunk_tenant_id, knowledge_chunk_ord,
          knowledge_chunk_locator, knowledge_chunk_page)
       VALUES ($1, $2, $5::uuid, $3, $4, $6::int)`,
      [id, tx.rows[0]!.id, p.ord, p.locator, t?.tenantId ?? null, p.page ?? null],
    );
  }
  return id;
}

/**
 * Toglie le fonti che non esistono più nel corpus, della piattaforma (`tenantId` null) o di un
 * tenant. Elenco esplicito di id, e solo dentro lo scaffale indicato.
 */
export async function togliFonti(db: PoolClient, ids: readonly string[], tenantId: string | null = null): Promise<number> {
  if (ids.length === 0) return 0;
  const r = await db.query(
    `DELETE FROM sys.sys_assistant_knowledge_sources
      WHERE knowledge_source_tenant_id IS NOT DISTINCT FROM $2::uuid AND knowledge_source_id = ANY($1::uuid[])`,
    [ids, tenantId],
  );
  return r.rowCount ?? 0;
}

/** Toglie i testi (della piattaforma o di un tenant) che nessun pezzo usa più: un testo senza pezzi non si trova, e occupa. */
export async function togliTestiOrfani(db: PoolClient, tenantId: string | null = null): Promise<number> {
  const r = await db.query(
    `DELETE FROM sys.sys_assistant_knowledge_texts t
      WHERE t.knowledge_text_tenant_id IS NOT DISTINCT FROM $1::uuid
        AND NOT EXISTS (SELECT 1 FROM sys.sys_assistant_knowledge_chunks c WHERE c.knowledge_chunk_text_id = t.knowledge_text_id)`,
    [tenantId],
  );
  return r.rowCount ?? 0;
}

/** I testi (della piattaforma o di un tenant) senza vettore, o con un vettore di un altro modello. */
export async function testiDaVettorizzare(db: Db, modelId: string, tenantId: string | null = null): Promise<{ id: string; text: string }[]> {
  const { rows } = await db.query<{ id: string; text: string }>(
    `SELECT knowledge_text_id AS id, knowledge_text_content AS text
       FROM sys.sys_assistant_knowledge_texts
      WHERE knowledge_text_tenant_id IS NOT DISTINCT FROM $2::uuid
        AND (knowledge_text_embedding IS NULL OR knowledge_text_model_id IS DISTINCT FROM $1)
      ORDER BY knowledge_text_created_at, knowledge_text_id`,
    [modelId, tenantId],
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

// ── R3b: le strade delle risposte e le proposte della settimana (mig 000552, ADR-0065 D11) ──

/** Nomi e cognomi delle persone del tenant, per togliere dal registro ogni nome (anche in minuscolo). */
export async function nomiDelTenant(db: Db, tenantId: string): Promise<(string | null)[]> {
  const { rows } = await db.query<{ n: string | null }>(
    `SELECT user_first_name AS n FROM sys.sys_users WHERE user_tenant_id = $1
     UNION
     SELECT user_last_name FROM sys.sys_users WHERE user_tenant_id = $1`,
    [tenantId],
  );
  return rows.map((r) => r.n);
}

export interface StradaDaScrivere {
  tenantId: string;
  week: string;
  route: string;
  roles: readonly string[];
  page: string | null;
  genericQuestion: string | null;
}

export async function scriviStrada(db: Db, s: StradaDaScrivere): Promise<void> {
  await db.query(
    `INSERT INTO sys.sys_assistant_question_routes
       (question_route_tenant_id, question_route_week, question_route_route, question_route_roles,
        question_route_page, question_route_generic_question)
     VALUES ($1, $2::date, $3, $4::varchar(64)[], $5, $6)`,
    [s.tenantId, s.week, s.route, s.roles, s.page, s.genericQuestion],
  );
}

export interface RigaCopertura { week: string; concetto: number; biblioteca: number; web: number; non_coperta: number }

/** Le ultime `settimane` settimane con almeno un giro, per il tenant o (null) per tutti. */
export async function copertura(db: Db, tenantId: string | null, settimane: number): Promise<RigaCopertura[]> {
  const { rows } = await db.query<RigaCopertura>(
    `SELECT to_char(question_route_week, 'YYYY-MM-DD') AS week,
            count(*) FILTER (WHERE question_route_route = 'CONCETTO')::int    AS concetto,
            count(*) FILTER (WHERE question_route_route = 'BIBLIOTECA')::int  AS biblioteca,
            count(*) FILTER (WHERE question_route_route = 'WEB')::int         AS web,
            count(*) FILTER (WHERE question_route_route = 'NON_COPERTA')::int AS non_coperta
       FROM sys.sys_assistant_question_routes
      WHERE ($1::uuid IS NULL OR question_route_tenant_id = $1::uuid)
        AND question_route_week >= (date_trunc('week', now())::date - ($2::int - 1) * 7)
      GROUP BY question_route_week
      ORDER BY question_route_week DESC`,
    [tenantId, settimane],
  );
  return rows;
}

export async function domandeNonCoperte(db: Db, week: string): Promise<{ question: string; tenant_id: string }[]> {
  const { rows } = await db.query<{ question: string; tenant_id: string }>(
    `SELECT question_route_generic_question AS question, question_route_tenant_id AS tenant_id
       FROM sys.sys_assistant_question_routes
      WHERE question_route_week = $1::date AND question_route_route = 'NON_COPERTA'
        AND question_route_generic_question IS NOT NULL
      ORDER BY question_route_generic_question, question_route_tenant_id`,
    [week],
  );
  return rows;
}

export interface PropostaDaScrivere {
  week: string;
  kind: "SINONIMO" | "CONCETTO" | "DOCUMENTO";
  conceptId: string | null;
  terms: string;
  questions: string[];
  occurrences: number;
  tenants: number;
  dedupeKey: string;
}

/** Scrive la proposta se la stessa settimana non ne ha già una con la stessa chiave. true se nuova. */
export async function scriviProposta(db: Db, p: PropostaDaScrivere): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO sys.sys_assistant_knowledge_proposals
       (knowledge_proposal_week, knowledge_proposal_kind, knowledge_proposal_concept_id, knowledge_proposal_terms,
        knowledge_proposal_questions, knowledge_proposal_occurrences, knowledge_proposal_tenants, knowledge_proposal_dedupe_key)
     VALUES ($1::date, $2, $3, $4, $5::jsonb, $6, $7, $8)
     ON CONFLICT (knowledge_proposal_week, knowledge_proposal_dedupe_key) DO NOTHING`,
    [p.week, p.kind, p.conceptId, p.terms, JSON.stringify(p.questions), p.occurrences, p.tenants, p.dedupeKey],
  );
  return (rowCount ?? 0) > 0;
}

export interface RigaProposta {
  id: string; week: string; kind: "SINONIMO" | "CONCETTO" | "DOCUMENTO"; concept_id: string | null; terms: string;
  questions: string[]; occurrences: number; tenants: number; status: "PROPOSTA" | "APPROVATA" | "RIFIUTATA"; decided_at: string | null;
}

const COLONNE_PROPOSTA = `knowledge_proposal_id AS id, to_char(knowledge_proposal_week, 'YYYY-MM-DD') AS week,
  knowledge_proposal_kind AS kind, knowledge_proposal_concept_id AS concept_id, knowledge_proposal_terms AS terms,
  knowledge_proposal_questions AS questions, knowledge_proposal_occurrences AS occurrences,
  knowledge_proposal_tenants AS tenants, knowledge_proposal_status AS status,
  to_char(knowledge_proposal_decided_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS decided_at`;

export async function proposte(db: Db, stato: string | null): Promise<RigaProposta[]> {
  const { rows } = await db.query<RigaProposta>(
    `SELECT ${COLONNE_PROPOSTA} FROM sys.sys_assistant_knowledge_proposals
      WHERE ($1::text IS NULL OR knowledge_proposal_status = $1)
      ORDER BY knowledge_proposal_week DESC, knowledge_proposal_occurrences DESC, knowledge_proposal_terms
      LIMIT 200`,
    [stato],
  );
  return rows;
}

/** Decide una proposta ancora aperta. null se non esiste o è già decisa. */
export async function decidiProposta(db: Db, id: string, stato: "APPROVATA" | "RIFIUTATA"): Promise<RigaProposta | null> {
  const { rows } = await db.query<RigaProposta>(
    `UPDATE sys.sys_assistant_knowledge_proposals
        SET knowledge_proposal_status = $2, knowledge_proposal_decided_at = now()
      WHERE knowledge_proposal_id = $1 AND knowledge_proposal_status = 'PROPOSTA'
      RETURNING ${COLONNE_PROPOSTA}`,
    [id, stato],
  );
  return rows[0] ?? null;
}

// ── R5b: la ricerca sul web (ADR-0065 D5) ─────────────────────────────────────────────────────────

/**
 * L'interruttore del tenant. Acceso solo se la riga dice sì E porta la firma di chi l'ha deciso:
 * la riga che 000546 scrive per RTL non ha firma, quindi non accende niente (web.ts).
 */
export async function ricercaWebAccesa(db: Db, tenantId: string): Promise<boolean> {
  const { rows } = await db.query<{ acceso: boolean }>(
    `SELECT (assistant_setting_web_search AND assistant_setting_decided_by IS NOT NULL) AS acceso
       FROM sys.sys_assistant_tenant_settings
      WHERE assistant_setting_tenant_id = $1`,
    [tenantId],
  );
  return rows[0]?.acceso === true;
}

/** Ciò che il filtro in uscita cerca nella domanda: persone, unità e nome del tenant. */
export async function datiPerIlFiltro(db: Db, tenantId: string): Promise<{
  persone: { nome: string | null; cognome: string | null }[]; unita: string[]; tenant: string[];
}> {
  const [persone, unita, tenant] = await Promise.all([
    db.query<{ nome: string | null; cognome: string | null }>(
      `SELECT user_first_name AS nome, user_last_name AS cognome FROM sys.sys_users WHERE user_tenant_id = $1`,
      [tenantId],
    ),
    db.query<{ n: string }>(
      `SELECT DISTINCT organization_unit_name AS n FROM sys.sys_organization_units WHERE organization_unit_tenant_id = $1`,
      [tenantId],
    ),
    db.query<{ nome: string | null; legale: string | null; codice: string | null }>(
      `SELECT tenant_name AS nome, tenant_legal_name AS legale, tenant_code AS codice FROM sys.sys_tenancies WHERE tenant_id = $1`,
      [tenantId],
    ),
  ]);
  const t = tenant.rows[0];
  return {
    persone: persone.rows,
    unita: unita.rows.map((r) => r.n),
    tenant: t ? [t.nome, t.legale, t.codice, t.codice?.replace(/_/gu, " ") ?? null].filter((x): x is string => !!x) : [],
  };
}

export interface RigaDiarioWeb {
  tenantId: string;
  userId: string;
  argsHash: string;
  allow: boolean;
  reason: string;
}

/** Una riga nel diario del cancello per ogni ricerca sul web, anche spenta o bloccata. */
export async function scriviDiarioWeb(db: Db, r: RigaDiarioWeb): Promise<void> {
  await db.query(
    `INSERT INTO audit.agent_gateway_decisions
       (ts, principal_kind, principal_subject, tenant, tool, args_hash, decision, reason, outcome, action_class)
     VALUES (clock_timestamp(), 'user', $1, $2, 'assistant_web_search', $3, $4, $5, $6, 'A')`,
    [r.userId, r.tenantId, r.argsHash, r.allow ? "allow" : "deny", r.reason, r.allow ? "allow-read" : "deny"],
  );
}
