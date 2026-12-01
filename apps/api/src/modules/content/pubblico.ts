/**
 * apps/api/src/modules/content/pubblico.ts — il pubblico dichiarato di un documento aziendale
 * (ADR-0065 D6, piano del RAG voce R4b), letto dalle pagine dei contenuti, dall'area personale e
 * dalla biblioteca dell'assistente con la stessa regola scritta una volta sola.
 *
 * LA REGOLA. Un documento senza righe di pubblico resta com'era: lo legge chi legge i contenuti
 * del tenant. Con le righe, una persona lo legge se almeno una la comprende:
 *   · TENANT    tutto il tenant;
 *   · RUOLO     chi tiene quel ruolo;
 *   · UNITA     chi lavora nell'unità o la dirige, e con `with_descendants` anche chi sta in
 *               un'unità sotto di lei;
 *   · RISERVATO nessuno oltre a chi gestisce i contenuti.
 * Chi gestisce i contenuti (`content:update`, e la piattaforma) li vede tutti: deve poterli
 * curare, e la pagina di gestione è la sua. È la stessa persona che dichiara il pubblico.
 */
import type { Pool, PoolClient } from "pg";
import type { ActorContext } from "../../lib/actor.js";
import { haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import { ownUnitIds } from "../../lib/scope/org.js";
import { userPermissionCodes } from "../../middleware/rbac.js";

type Db = Pool | PoolClient;

/** Chi legge, ridotto a ciò che decide il pubblico di un documento. */
export interface Pubblico {
  /** chi gestisce i contenuti: il pubblico non lo restringe */
  gestore: boolean;
  ruoli: readonly string[];
  /** le unità in cui la persona lavora o che dirige */
  unita: readonly string[];
  /** le unità sopra quelle: un pubblico UNITA con le sottostanti le comprende */
  antenati: readonly string[];
}

export const PUBBLICO_GESTORE: Pubblico = { gestore: true, ruoli: [], unita: [], antenati: [] };

/** Le unità sopra le unità date, risalendo i genitori (le unità date escluse se non risalite). */
export async function unitaAntenate(db: Db, unita: readonly string[]): Promise<string[]> {
  if (unita.length === 0) return [];
  const { rows } = await db.query<{ id: string }>(
    `WITH RECURSIVE su(id) AS (
       SELECT u.organization_unit_parent_id FROM sys.sys_organization_units u
        WHERE u.organization_unit_id = ANY($1::uuid[]) AND u.organization_unit_parent_id IS NOT NULL
       UNION
       SELECT u.organization_unit_parent_id FROM sys.sys_organization_units u JOIN su ON u.organization_unit_id = su.id
        WHERE u.organization_unit_parent_id IS NOT NULL)
     SELECT id::text AS id FROM su`,
    [unita],
  );
  return rows.map((r) => r.id);
}

export async function pubblicoDi(db: Db, a: ActorContext): Promise<Pubblico> {
  if (haMandatoPiattaforma(a) || userPermissionCodes(a).includes("content:update")) return PUBBLICO_GESTORE;
  const unita = await ownUnitIds(db, a.userId);
  return { gestore: false, ruoli: [...a.roles], unita, antenati: await unitaAntenate(db, unita) };
}

/**
 * Il predicato SQL sul documento `doc` (un'espressione uuid), con i quattro parametri già nelle
 * posizioni date: gestore boolean, ruoli text[], unità uuid[], antenati uuid[].
 */
export function sqlPubblico(doc: string, pos: { gestore: number; ruoli: number; unita: number; antenati: number }): string {
  return `($${pos.gestore}::boolean
    OR NOT EXISTS (SELECT 1 FROM sys.sys_content_document_audiences pa WHERE pa.document_audience_document_id = ${doc})
    OR EXISTS (SELECT 1 FROM sys.sys_content_document_audiences pa
                WHERE pa.document_audience_document_id = ${doc}
                  AND (pa.document_audience_kind = 'TENANT'
                       OR (pa.document_audience_kind = 'RUOLO' AND pa.document_audience_role_code = ANY($${pos.ruoli}::text[]))
                       OR (pa.document_audience_kind = 'UNITA'
                           AND (pa.document_audience_unit_id = ANY($${pos.unita}::uuid[])
                                OR (pa.document_audience_with_descendants
                                    AND pa.document_audience_unit_id = ANY($${pos.antenati}::uuid[])))))))`;
}

export const parametriDelPubblico = (p: Pubblico): unknown[] => [p.gestore, p.ruoli, p.unita, p.antenati];

/** Aggiunge i quattro parametri in coda a `params` e restituisce il predicato sul documento `doc`. */
export function predicatoPubblico(doc: string, p: Pubblico, params: unknown[]): string {
  if (p.gestore) return "TRUE";
  const base = params.length;
  params.push(...parametriDelPubblico(p));
  return sqlPubblico(doc, { gestore: base + 1, ruoli: base + 2, unita: base + 3, antenati: base + 4 });
}

/* --- la dichiarazione del pubblico, dalla pagina di gestione --- */

export type GenerePubblico = "TENANT" | "RUOLO" | "UNITA" | "RISERVATO";
export interface VocePubblico {
  kind: GenerePubblico;
  roleCode: string | null;
  unitId: string | null;
  withDescendants: boolean;
}

export async function leggiPubblico(db: Db, documentId: string): Promise<VocePubblico[]> {
  const { rows } = await db.query<{ kind: GenerePubblico; role: string | null; unit: string | null; disc: boolean }>(
    `SELECT document_audience_kind AS kind, document_audience_role_code AS role,
            document_audience_unit_id::text AS unit, document_audience_with_descendants AS disc
       FROM sys.sys_content_document_audiences
      WHERE document_audience_document_id = $1
      ORDER BY document_audience_kind, document_audience_role_code NULLS FIRST, document_audience_unit_id NULLS FIRST`,
    [documentId],
  );
  return rows.map((r) => ({ kind: r.kind, roleCode: r.role, unitId: r.unit, withDescendants: r.disc }));
}

/** Sostituisce il pubblico del documento con le voci date (vuoto = come prima: tutto il tenant dei contenuti). */
export async function scriviPubblico(db: PoolClient, documentId: string, tenantId: string, voci: readonly VocePubblico[]): Promise<void> {
  await db.query(`DELETE FROM sys.sys_content_document_audiences WHERE document_audience_document_id = $1`, [documentId]);
  for (const v of voci) {
    await db.query(
      `INSERT INTO sys.sys_content_document_audiences
         (document_audience_document_id, document_audience_tenant_id, document_audience_kind,
          document_audience_role_code, document_audience_unit_id, document_audience_with_descendants)
       VALUES ($1, $2, $3, $4, $5::uuid, $6)
       ON CONFLICT DO NOTHING`,
      [documentId, tenantId, v.kind, v.kind === "RUOLO" ? v.roleCode : null, v.kind === "UNITA" ? v.unitId : null, v.withDescendants],
    );
  }
}
