/**
 * apps/api/src/modules/whistleblowing/repository.ts — #51 E/E1.
 * Raw SQL for sys.sys_whistleblowing_reports. No reporter identity is ever stored
 * (anonymity is structural); the tracking code is the only handle a reporter keeps.
 */
import type { Pool, PoolClient } from "pg";
import type {
  WhistleblowingReport, WhistleblowingListItem, WhistleblowingStatusResponse, WhistleblowingUpdate,
} from "@heuresys/shared";

export type DbConnector = Pool | PoolClient;

interface Row {
  whistleblowing_report_id: string;
  whistleblowing_report_tracking_code: string;
  whistleblowing_report_status: string;
  whistleblowing_report_category: string;
  whistleblowing_report_subject: string;
  whistleblowing_report_body: string;
  whistleblowing_report_contact: string | null;
  whistleblowing_report_assignee_user_id: string | null;
  whistleblowing_report_public_message: string | null;
  whistleblowing_report_internal_notes: string | null;
  created_at: Date;
  updated_at: Date;
}

const toReport = (r: Row): WhistleblowingReport => ({
  reportId: r.whistleblowing_report_id,
  trackingCode: r.whistleblowing_report_tracking_code,
  status: r.whistleblowing_report_status as WhistleblowingReport["status"],
  category: r.whistleblowing_report_category as WhistleblowingReport["category"],
  subject: r.whistleblowing_report_subject,
  body: r.whistleblowing_report_body,
  contact: r.whistleblowing_report_contact,
  assigneeUserId: r.whistleblowing_report_assignee_user_id,
  publicMessage: r.whistleblowing_report_public_message,
  internalNotes: r.whistleblowing_report_internal_notes,
  submittedAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});

export async function insertReport(
  q: DbConnector,
  input: { trackingCode: string; tenantId: string | null; category: string; subject: string; body: string; contact: string | null },
): Promise<void> {
  await q.query(
    `INSERT INTO sys.sys_whistleblowing_reports
       (whistleblowing_report_tracking_code, whistleblowing_report_tenant_id,
        whistleblowing_report_category, whistleblowing_report_subject,
        whistleblowing_report_body, whistleblowing_report_contact)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [input.trackingCode, input.tenantId, input.category, input.subject, input.body, input.contact],
  );
}

/** PUBLIC status lookup by code — exposes ONLY the public-safe fields (never body/notes/contact). */
export async function findStatusByCode(q: DbConnector, code: string): Promise<WhistleblowingStatusResponse | null> {
  const res = await q.query<{
    tracking_code: string; status: string; category: string;
    submitted_at: Date; last_update_at: Date; public_message: string | null;
  }>(
    `SELECT whistleblowing_report_tracking_code AS tracking_code,
            whistleblowing_report_status AS status,
            whistleblowing_report_category AS category,
            created_at AS submitted_at, updated_at AS last_update_at,
            whistleblowing_report_public_message AS public_message
       FROM sys.sys_whistleblowing_reports
      WHERE whistleblowing_report_tracking_code = $1`,
    [code],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    trackingCode: r.tracking_code,
    status: r.status as WhistleblowingStatusResponse["status"],
    category: r.category as WhistleblowingStatusResponse["category"],
    submittedAt: r.submitted_at.toISOString(),
    lastUpdateAt: r.last_update_at.toISOString(),
    publicMessage: r.public_message,
  };
}

/**
 * [collaudo B, P1.1] Il tenant del canale, dal codice nell'indirizzo. Solo un tenant attivo riceve
 * segnalazioni; un codice sconosciuto risponde null (il servizio lo dice come «canale non trovato»).
 */
export async function findChannelTenantId(q: DbConnector, codice: string): Promise<string | null> {
  const res = await q.query<{ id: string }>(
    `SELECT tenant_id AS id FROM sys.sys_tenancies
      WHERE upper(tenant_code) = upper($1) AND tenant_status = 'ACTIVE'`,
    [codice],
  );
  return res.rows[0]?.id ?? null;
}

/**
 * CUSTODIAN console — full rows (list view omits body/contact/notes at the schema layer).
 * [collaudo B, P1.1] Solo le segnalazioni dell'azienda del custode (I5): prima l'elenco leggeva
 * tutta la tabella, e il custode di un'azienda leggeva quelle di ogni azienda della piattaforma.
 * Una riga senza azienda non la legge nessuno finché non le si attribuisce l'azienda.
 */
export async function listReports(q: DbConnector, tenantId: string): Promise<WhistleblowingListItem[]> {
  const res = await q.query<Row>(
    `SELECT * FROM sys.sys_whistleblowing_reports
      WHERE whistleblowing_report_tenant_id = $1
      ORDER BY created_at DESC`,
    [tenantId],
  );
  return res.rows.map((r) => {
    const full = toReport(r);
    // WhistleblowingListItem = report without body/contact/internalNotes.
    const { body: _b, contact: _c, internalNotes: _n, ...item } = full;
    return item;
  });
}

export async function findReportById(q: DbConnector, tenantId: string, id: string): Promise<WhistleblowingReport | null> {
  const res = await q.query<Row>(
    `SELECT * FROM sys.sys_whistleblowing_reports
      WHERE whistleblowing_report_id = $1 AND whistleblowing_report_tenant_id = $2`,
    [id, tenantId],
  );
  return res.rows[0] ? toReport(res.rows[0]) : null;
}

export async function updateReport(
  q: DbConnector,
  tenantId: string,
  id: string,
  patch: WhistleblowingUpdate,
): Promise<WhistleblowingReport | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (col: string, val: unknown) => { params.push(val); sets.push(`${col} = $${params.length}`); };
  if (patch.status !== undefined) add("whistleblowing_report_status", patch.status);
  if (patch.assigneeUserId !== undefined) add("whistleblowing_report_assignee_user_id", patch.assigneeUserId);
  if (patch.publicMessage !== undefined) add("whistleblowing_report_public_message", patch.publicMessage);
  if (patch.internalNotes !== undefined) add("whistleblowing_report_internal_notes", patch.internalNotes);
  if (sets.length === 0) return findReportById(q, tenantId, id);
  params.push(id);
  params.push(tenantId);
  const res = await q.query<Row>(
    `UPDATE sys.sys_whistleblowing_reports
        SET ${sets.join(", ")}, updated_at = now()
      WHERE whistleblowing_report_id = $${params.length - 1}
        AND whistleblowing_report_tenant_id = $${params.length}
      RETURNING *`,
    params,
  );
  return res.rows[0] ? toReport(res.rows[0]) : null;
}

/**
 * Il solo numero che il quadro degli insight (C15) chiede alla custodia: segnalazioni aperte e,
 * fra queste, quelle oltre i 30 giorni. La query resta qui, nella custodia (#99 F4); il quadro la
 * chiama solo per chi ha `whistleblowing:read`, e riceve due conteggi, mai una riga.
 */
export async function contaSegnalazioniAperte(
  q: DbConnector,
  clienti: string[] | null,
): Promise<{ aperte: number; vecchie: number }> {
  const r = await q.query<{ aperte: number; vecchie: number }>(
    `SELECT count(*)::int AS aperte,
            count(*) FILTER (WHERE w.created_at < now() - interval '30 days')::int AS vecchie
       FROM sys.sys_whistleblowing_reports w
      WHERE w.whistleblowing_report_status IN ('NEW','UNDER_REVIEW','MORE_INFO_REQUESTED')
        AND ($1::uuid[] IS NULL OR w.whistleblowing_report_tenant_id = ANY($1::uuid[]))`,
    [clienti],
  );
  return { aperte: r.rows[0]?.aperte ?? 0, vecchie: r.rows[0]?.vecchie ?? 0 };
}
