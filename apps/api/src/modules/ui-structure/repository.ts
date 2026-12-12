/**
 * apps/api/src/modules/ui-structure/repository.ts
 * SQL per sys.sys_ui_structure_versions e sys.sys_ui_structure_nodes (mig. 000542).
 * La struttura è della piattaforma, non di un tenant: nessun filtro per tenant.
 */

import type { Pool, PoolClient } from "pg";
import type {
  UiNodeKind,
  UiStructureInterface,
  UiStructureNode,
  UiStructureVersion,
  UiStructureVersionSummary,
  UiVersionStatus,
} from "@heuresys/shared";

export type DbConnector = Pool | PoolClient;

interface VersionRow {
  ui_structure_version_id: string;
  ui_structure_version_status: UiVersionStatus;
  ui_structure_version_note: string | null;
  created_at: Date;
  published_at: Date | null;
  node_count?: string;
}

interface NodeRow {
  ui_structure_node_key: string;
  ui_structure_node_kind: UiNodeKind;
  ui_structure_node_parent: string | null;
  ui_structure_node_position: number;
  ui_structure_node_label_it: string;
  ui_structure_node_label_en: string;
  ui_structure_node_icon: string | null;
  ui_structure_node_hidden: boolean;
  ui_structure_node_interface: string | null;
}

const VERSION_COLS = `ui_structure_version_id, ui_structure_version_status, ui_structure_version_note,
  created_at, published_at`;

function toSummary(r: VersionRow): UiStructureVersionSummary {
  return {
    versionId: r.ui_structure_version_id,
    status: r.ui_structure_version_status,
    note: r.ui_structure_version_note,
    createdAt: r.created_at.toISOString(),
    publishedAt: r.published_at ? r.published_at.toISOString() : null,
    nodeCount: Number(r.node_count ?? 0),
  };
}

function toNode(r: NodeRow): UiStructureNode {
  return {
    nodeKey: r.ui_structure_node_key,
    kind: r.ui_structure_node_kind,
    parentKey: r.ui_structure_node_parent,
    position: r.ui_structure_node_position,
    labelIt: r.ui_structure_node_label_it,
    labelEn: r.ui_structure_node_label_en,
    icon: r.ui_structure_node_icon,
    hidden: r.ui_structure_node_hidden,
    interfaceCode: r.ui_structure_node_interface,
  };
}

export async function loadNodes(q: DbConnector, versionId: string): Promise<UiStructureNode[]> {
  const res = await q.query<NodeRow>(
    `SELECT ui_structure_node_key, ui_structure_node_kind, ui_structure_node_parent,
            ui_structure_node_position, ui_structure_node_label_it, ui_structure_node_label_en,
            ui_structure_node_icon, ui_structure_node_hidden, ui_structure_node_interface
       FROM sys.sys_ui_structure_nodes
      WHERE ui_structure_version_id = $1
      ORDER BY ui_structure_node_parent NULLS FIRST, ui_structure_node_position, ui_structure_node_key`,
    [versionId],
  );
  return res.rows.map(toNode);
}

/** La versione con un certo stato (al più una per DRAFT e PUBLISHED), con i suoi nodi. */
export async function findByStatus(
  q: DbConnector,
  status: "DRAFT" | "PUBLISHED",
  opts: { forUpdate?: boolean } = {},
): Promise<UiStructureVersion | null> {
  const res = await q.query<VersionRow>(
    `SELECT ${VERSION_COLS} FROM sys.sys_ui_structure_versions
      WHERE ui_structure_version_status = $1 ${opts.forUpdate ? "FOR UPDATE" : ""}`,
    [status],
  );
  const r = res.rows[0];
  if (!r) return null;
  const { nodeCount: _nodeCount, ...base } = toSummary(r);
  return { ...base, nodes: await loadNodes(q, r.ui_structure_version_id) };
}

export async function summaryByStatus(q: DbConnector, status: "PUBLISHED"): Promise<UiStructureVersionSummary | null> {
  const res = await q.query<VersionRow>(
    `SELECT ${VERSION_COLS},
            (SELECT count(*) FROM sys.sys_ui_structure_nodes n WHERE n.ui_structure_version_id = v.ui_structure_version_id) AS node_count
       FROM sys.sys_ui_structure_versions v
      WHERE ui_structure_version_status = $1`,
    [status],
  );
  return res.rows[0] ? toSummary(res.rows[0]) : null;
}

export async function listVersions(q: DbConnector): Promise<UiStructureVersionSummary[]> {
  const res = await q.query<VersionRow>(
    `SELECT ${VERSION_COLS},
            (SELECT count(*) FROM sys.sys_ui_structure_nodes n WHERE n.ui_structure_version_id = v.ui_structure_version_id) AS node_count
       FROM sys.sys_ui_structure_versions v
      ORDER BY created_at DESC, ui_structure_version_id`,
  );
  return res.rows.map(toSummary);
}

export async function insertDraft(q: DbConnector, note: string | null, by: string): Promise<string> {
  const res = await q.query<{ id: string }>(
    `INSERT INTO sys.sys_ui_structure_versions (ui_structure_version_status, ui_structure_version_note, created_by)
     VALUES ('DRAFT', $1, $2) RETURNING ui_structure_version_id AS id`,
    [note, by],
  );
  return res.rows[0]!.id;
}

export async function setNote(q: DbConnector, versionId: string, note: string | null): Promise<void> {
  await q.query(
    `UPDATE sys.sys_ui_structure_versions SET ui_structure_version_note = $2 WHERE ui_structure_version_id = $1`,
    [versionId, note],
  );
}

/** I nodi della bozza si sostituiscono per intero: la bozza è un foglio di lavoro, le versioni pubblicate non si toccano. */
export async function replaceDraftNodes(q: DbConnector, versionId: string, nodes: readonly UiStructureNode[]): Promise<void> {
  await q.query(`DELETE FROM sys.sys_ui_structure_nodes WHERE ui_structure_version_id = $1`, [versionId]);
  if (nodes.length === 0) return;
  await q.query(
    `INSERT INTO sys.sys_ui_structure_nodes
       (ui_structure_version_id, ui_structure_node_key, ui_structure_node_kind, ui_structure_node_parent,
        ui_structure_node_position, ui_structure_node_label_it, ui_structure_node_label_en,
        ui_structure_node_icon, ui_structure_node_hidden, ui_structure_node_interface)
     SELECT $1, k, kind, parent, pos, lit, len, icon, hidden, iface
       FROM unnest($2::text[], $3::text[], $4::text[], $5::int[], $6::text[], $7::text[], $8::text[], $9::bool[], $10::text[])
            AS t(k, kind, parent, pos, lit, len, icon, hidden, iface)`,
    [
      versionId,
      nodes.map((n) => n.nodeKey),
      nodes.map((n) => n.kind),
      nodes.map((n) => n.parentKey),
      nodes.map((n) => n.position),
      nodes.map((n) => n.labelIt),
      nodes.map((n) => n.labelEn),
      nodes.map((n) => n.icon),
      nodes.map((n) => n.hidden),
      nodes.map((n) => n.interfaceCode),
    ],
  );
}

export async function setStatus(
  q: DbConnector,
  versionId: string,
  status: UiVersionStatus,
  publishedBy?: string,
): Promise<void> {
  if (status === "PUBLISHED") {
    await q.query(
      `UPDATE sys.sys_ui_structure_versions
          SET ui_structure_version_status = 'PUBLISHED', published_by = $2, published_at = now()
        WHERE ui_structure_version_id = $1`,
      [versionId, publishedBy ?? null],
    );
    return;
  }
  await q.query(
    `UPDATE sys.sys_ui_structure_versions SET ui_structure_version_status = $2 WHERE ui_structure_version_id = $1`,
    [versionId, status],
  );
}

export async function activeInterfaces(q: DbConnector): Promise<UiStructureInterface[]> {
  const res = await q.query<UiStructureInterface>(
    `SELECT ui_interface_code          AS code,
            ui_interface_route         AS route,
            ui_interface_label         AS label,
            ui_interface_icon          AS icon,
            ui_interface_sidebar_group AS "sidebarGroup",
            ui_interface_order         AS "order"
       FROM sys.sys_ui_interfaces
      WHERE ui_interface_is_active
      ORDER BY ui_interface_order, ui_interface_code`,
  );
  return res.rows;
}

export async function activeInterfaceCodes(q: DbConnector): Promise<Set<string>> {
  const res = await q.query<{ code: string }>(
    `SELECT ui_interface_code AS code FROM sys.sys_ui_interfaces WHERE ui_interface_is_active`,
  );
  return new Set(res.rows.map((r) => r.code));
}

/**
 * Serializza le scritture sulla struttura: una sola transazione alla volta tiene la bozza e la pubblicata.
 * Serve anche quando la bozza non esiste ancora (FOR UPDATE non blocca una riga che non c'è).
 */
export async function lockScritture(q: DbConnector): Promise<void> {
  await q.query(`SELECT pg_advisory_xact_lock(hashtext('ui_structure'))`);
}

export async function touchVersion(q: DbConnector, versionId: string): Promise<void> {
  await q.query(`UPDATE sys.sys_ui_structure_versions SET updated_at = now() WHERE ui_structure_version_id = $1`, [versionId]);
}
