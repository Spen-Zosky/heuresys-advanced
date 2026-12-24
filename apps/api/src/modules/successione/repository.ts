/**
 * apps/api/src/modules/successione/repository.ts — le letture delle viste della successione
 * (giro 3, G3-13, domanda D07). Solo conteggi per prontezza dichiarata: nessun nome di candidato.
 *
 * Definizioni, una volta sola:
 * - candidato: riga di `sys_successor_candidates` non ritirata, in un piano non archiviato;
 * - critica: posizione attiva nel registro (`nelRegistroCritiche`); il grado dell'anagrafica si
 *   conta a parte (`lib/posizioni-critiche.ts`);
 * - buco a catena: candidato pronto entro un anno (anche ora) il cui posto primario attivo non ha a
 *   sua volta un candidato (la stessa regola del segnalatore BUCO_A_CATENA di G3-14).
 */
import type { Pool, PoolClient } from "pg";
import { nelRegistroCritiche } from "../../lib/posizioni-critiche.js";

type Db = Pool | PoolClient;

/** CTE comuni: i candidati validi e la copertura di ogni posizione. `$1` è il tenant. */
const CANDIDATI_SQL = `
  cand AS (
    SELECT sp.succession_pool_position_id AS pid, sc.successor_candidate_user_id AS uid,
           sc.successor_candidate_readiness_level AS pr, sc.updated_at
      FROM sys.sys_succession_pools sp
      JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
     WHERE sp.succession_pool_tenant_id = $1
       AND sp.succession_pool_status <> 'ARCHIVED'
       AND sc.successor_candidate_status <> 'WITHDRAWN'),
  piani AS (
    SELECT DISTINCT sp.succession_pool_position_id AS pid
      FROM sys.sys_succession_pools sp
     WHERE sp.succession_pool_tenant_id = $1 AND sp.succession_pool_status <> 'ARCHIVED'),
  posto_del_candidato AS (
    SELECT a.user_position_assignment_user_id AS uid, a.user_position_assignment_position_id AS pid,
           a.user_position_assignment_start_date AS dal
      FROM sys.sys_user_position_assignments a
     WHERE a.user_position_assignment_tenant_id = $1
       AND a.user_position_assignment_kind = 'PRIMARY'
       AND a.user_position_assignment_status = 'ACTIVE')`;

/** «Cognome, Nome» della persona `u` (alias); se mancano, il nome mostrato e poi l'email: mai null. */
const NOME_SQL = `
  COALESCE(NULLIF(concat_ws(', ', NULLIF(trim(u.user_last_name), ''), NULLIF(trim(u.user_first_name), '')), ''), u.user_display_name, u.user_email)`;

/** I titolari attivi della posizione `p` (alias), come JSON `[{userId, name}]`. */
const TITOLARI_SQL = `
  COALESCE((SELECT json_agg(json_build_object('userId', u.user_id, 'name', ${NOME_SQL})
                            ORDER BY u.user_last_name, u.user_first_name)
              FROM sys.sys_user_position_assignments a
              JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
             WHERE a.user_position_assignment_position_id = p.position_id
               AND a.user_position_assignment_status = 'ACTIVE'), '[]'::json)`;

/** Colonne di copertura per la posizione `p` (alias), con le CTE di `CANDIDATI_SQL`. */
const COPERTURA_SQL = `
  (SELECT count(*) FROM cand c WHERE c.pid = p.position_id)::int AS candidates,
  (SELECT count(*) FROM cand c WHERE c.pid = p.position_id AND c.pr = 'READY_NOW')::int AS ready_now,
  (SELECT count(*) FROM cand c WHERE c.pid = p.position_id AND c.pr IN ('READY_6_MONTHS', 'READY_1_YEAR'))::int AS within_year,
  (SELECT count(*) FROM cand c WHERE c.pid = p.position_id AND c.pr = 'READY_2_YEARS')::int AS within_two_years,
  EXISTS (SELECT 1 FROM piani pi WHERE pi.pid = p.position_id) AS has_plan,
  (SELECT to_char(max(c.updated_at AT TIME ZONE 'Europe/Rome'), 'YYYY-MM-DD') FROM cand c WHERE c.pid = p.position_id) AS updated_on,
  CASE WHEN ${nelRegistroCritiche("p.position_id")} THEN 'REGISTRO' ELSE p.position_criticality END AS criticality`;

export interface RigaCopertura {
  position_id: string;
  position_title: string;
  candidates: number;
  ready_now: number;
  within_year: number;
  within_two_years: number;
  has_plan: boolean;
  updated_on: string | null;
  criticality: string | null;
}

export interface RigaTavolaDb extends RigaCopertura {
  unit_id: string | null;
  unit_name: string | null;
  unit_type: string | null;
  chain_gaps: number;
}

/**
 * La tavola: le posizioni attive del perimetro che sono critiche, ad alta criticità o hanno un
 * piano. `unita` null = tutto il tenant; `vertice` = Direttore Generale e prime linee. Il vertice è
 * la posizione attiva senza riporto nella sede o nella direzione generale: in RTL il Direttore
 * Generale sta nell'unità HEADQUARTERS, non in GENERAL_MANAGEMENT (misura del 15/12/2026).
 */
export async function tavola(db: Db, tenantId: string, unita: string[] | null, vertice: boolean): Promise<RigaTavolaDb[]> {
  const r = await db.query<RigaTavolaDb>(
    `WITH ${CANDIDATI_SQL},
     vertice AS (
       SELECT p.position_id
         FROM sys.sys_positions p
         JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
        WHERE p.position_tenant_id = $1 AND p.position_is_active
          AND p.position_reports_to_position_id IS NULL
          AND ou.organization_unit_type IN ('HEADQUARTERS', 'GENERAL_MANAGEMENT'))
     SELECT p.position_id, p.position_title, ou.organization_unit_id AS unit_id, ou.organization_unit_name AS unit_name,
            ou.organization_unit_type AS unit_type, ${COPERTURA_SQL},
            (SELECT count(*) FROM cand c
              WHERE c.pid = p.position_id AND c.pr IN ('READY_NOW', 'READY_6_MONTHS', 'READY_1_YEAR')
                AND EXISTS (SELECT 1 FROM posto_del_candidato pc WHERE pc.uid = c.uid)
                AND NOT EXISTS (SELECT 1 FROM posto_del_candidato pc JOIN cand c2 ON c2.pid = pc.pid
                                 WHERE pc.uid = c.uid))::int AS chain_gaps
       FROM sys.sys_positions p
       LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
      WHERE p.position_tenant_id = $1 AND p.position_is_active
        AND (${nelRegistroCritiche("p.position_id")}
             OR p.position_criticality IN ('CRITICAL', 'HIGH')
             OR EXISTS (SELECT 1 FROM piani pi WHERE pi.pid = p.position_id))
        AND ($2::uuid[] IS NULL OR p.position_organization_unit_id = ANY($2::uuid[]))
        AND (NOT $3::boolean OR p.position_id IN (SELECT position_id FROM vertice)
             OR p.position_reports_to_position_id IN (SELECT position_id FROM vertice))
      ORDER BY CASE ou.organization_unit_type WHEN 'GENERAL_MANAGEMENT' THEN 0 WHEN 'HEADQUARTERS' THEN 1
                    WHEN 'DIVISION' THEN 2 WHEN 'DEPARTMENT' THEN 3 ELSE 4 END,
               ou.organization_unit_name NULLS LAST, p.position_title, p.position_code`,
    [tenantId, unita, vertice],
  );
  return r.rows;
}

/** Il posto primario attivo di una persona, con la sua copertura. */
export async function mioPosto(db: Db, tenantId: string, userId: string): Promise<RigaCopertura | null> {
  const r = await db.query<RigaCopertura>(
    `WITH ${CANDIDATI_SQL}
     SELECT p.position_id, p.position_title, ${COPERTURA_SQL}
       FROM posto_del_candidato pc
       JOIN sys.sys_positions p ON p.position_id = pc.pid
      WHERE pc.uid = $2
      ORDER BY pc.dal DESC, pc.pid
      LIMIT 1`,
    [tenantId, userId],
  );
  return r.rows[0] ?? null;
}

export interface Titolare { userId: string; name: string }

export interface RigaSquadraDb extends RigaCopertura {
  holders: Titolare[];
  seniority: string | null;
}

/** Le posizioni attive che riportano alla posizione data, con titolari e copertura. */
export async function postiDellaSquadra(db: Db, tenantId: string, positionId: string): Promise<RigaSquadraDb[]> {
  const r = await db.query<RigaSquadraDb>(
    `WITH ${CANDIDATI_SQL}
     SELECT p.position_id, p.position_title, ${COPERTURA_SQL},
            r.job_role_seniority_level AS seniority,
            ${TITOLARI_SQL} AS holders
       FROM sys.sys_positions p
       LEFT JOIN sys.sys_job_roles r ON r.job_role_id = p.position_job_role_id
      WHERE p.position_tenant_id = $1 AND p.position_is_active AND p.position_reports_to_position_id = $2
      ORDER BY p.position_title, p.position_code`,
    [tenantId, positionId],
  );
  return r.rows;
}

export interface PostoDb extends RigaCopertura {
  unit_id: string | null;
  unit_name: string | null;
  reports_to_id: string | null;
  reports_to_title: string | null;
  holders: Titolare[];
}

/** Una posizione attiva del tenant con la sua copertura e i titolari; null se non c'è. */
export async function posto(db: Db, tenantId: string, positionId: string): Promise<PostoDb | null> {
  const r = await db.query<PostoDb>(
    `WITH ${CANDIDATI_SQL}
     SELECT p.position_id, p.position_title, ${COPERTURA_SQL},
            ou.organization_unit_id AS unit_id, ou.organization_unit_name AS unit_name,
            rp.position_id AS reports_to_id, rp.position_title AS reports_to_title,
            ${TITOLARI_SQL} AS holders
       FROM sys.sys_positions p
       LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
       LEFT JOIN sys.sys_positions rp ON rp.position_id = p.position_reports_to_position_id
      WHERE p.position_tenant_id = $1 AND p.position_id = $2`,
    [tenantId, positionId],
  );
  return r.rows[0] ?? null;
}

export interface PianoDb { pool_id: string; name: string | null; status: string }

/** I piani di successione non archiviati del posto. */
export async function pianiDelPosto(db: Db, tenantId: string, positionId: string): Promise<PianoDb[]> {
  const r = await db.query<PianoDb>(
    `SELECT sp.succession_pool_id AS pool_id, sp.succession_pool_name AS name, sp.succession_pool_status AS status
       FROM sys.sys_succession_pools sp
      WHERE sp.succession_pool_tenant_id = $1 AND sp.succession_pool_position_id = $2
        AND sp.succession_pool_status <> 'ARCHIVED'
      ORDER BY sp.succession_pool_name`,
    [tenantId, positionId],
  );
  return r.rows;
}

export interface CandidatoDb {
  user_id: string;
  name: string;
  readiness: string | null;
  status: string;
  pool_id: string;
  pool_name: string | null;
  updated_on: string | null;
  own_position_id: string | null;
  own_position_title: string | null;
  own_unit_id: string | null;
  own_unit_name: string | null;
  own_candidates: number | null;
}

/** I candidati validi del posto, con il loro posto primario e quanti candidati lo coprono. */
export async function candidatiDelPosto(db: Db, tenantId: string, positionId: string): Promise<CandidatoDb[]> {
  const r = await db.query<CandidatoDb>(
    `WITH ${CANDIDATI_SQL}
     SELECT u.user_id, ${NOME_SQL} AS name,
            sc.successor_candidate_readiness_level AS readiness, sc.successor_candidate_status AS status,
            sp.succession_pool_id AS pool_id, sp.succession_pool_name AS pool_name,
            to_char(sc.updated_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS updated_on,
            op.position_id AS own_position_id, op.position_title AS own_position_title,
            oou.organization_unit_id AS own_unit_id, oou.organization_unit_name AS own_unit_name,
            CASE WHEN op.position_id IS NULL THEN NULL
                 ELSE (SELECT count(*) FROM cand c WHERE c.pid = op.position_id)::int END AS own_candidates
       FROM sys.sys_succession_pools sp
       JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
       JOIN sys.sys_users u ON u.user_id = sc.successor_candidate_user_id
       LEFT JOIN LATERAL (SELECT pc.pid FROM posto_del_candidato pc WHERE pc.uid = u.user_id ORDER BY pc.dal DESC, pc.pid LIMIT 1) mio ON true
       LEFT JOIN sys.sys_positions op ON op.position_id = mio.pid
       LEFT JOIN sys.sys_organization_units oou ON oou.organization_unit_id = op.position_organization_unit_id
      WHERE sp.succession_pool_tenant_id = $1 AND sp.succession_pool_position_id = $2
        AND sp.succession_pool_status <> 'ARCHIVED' AND sc.successor_candidate_status <> 'WITHDRAWN'
      ORDER BY CASE sc.successor_candidate_readiness_level WHEN 'READY_NOW' THEN 0 WHEN 'READY_6_MONTHS' THEN 1
                    WHEN 'READY_1_YEAR' THEN 2 WHEN 'READY_2_YEARS' THEN 3 ELSE 4 END, name`,
    [tenantId, positionId],
  );
  return r.rows;
}
