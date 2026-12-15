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
    SELECT a.user_position_assignment_user_id AS uid, a.user_position_assignment_position_id AS pid
      FROM sys.sys_user_position_assignments a
     WHERE a.user_position_assignment_tenant_id = $1
       AND a.user_position_assignment_kind = 'PRIMARY'
       AND a.user_position_assignment_status = 'ACTIVE')`;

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
     SELECT p.position_id, p.position_title, ou.organization_unit_name AS unit_name,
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
      LIMIT 1`,
    [tenantId, userId],
  );
  return r.rows[0] ?? null;
}

export interface RigaSquadraDb extends RigaCopertura {
  holders: string[];
  seniority: string | null;
}

/** Le posizioni attive che riportano alla posizione data, con titolari e copertura. */
export async function postiDellaSquadra(db: Db, tenantId: string, positionId: string): Promise<RigaSquadraDb[]> {
  const r = await db.query<RigaSquadraDb>(
    `WITH ${CANDIDATI_SQL}
     SELECT p.position_id, p.position_title, ${COPERTURA_SQL},
            r.job_role_seniority_level AS seniority,
            COALESCE((SELECT array_agg(u.user_last_name || ', ' || u.user_first_name ORDER BY u.user_last_name, u.user_first_name)
                        FROM sys.sys_user_position_assignments a
                        JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
                       WHERE a.user_position_assignment_position_id = p.position_id
                         AND a.user_position_assignment_status = 'ACTIVE'), '{}') AS holders
       FROM sys.sys_positions p
       LEFT JOIN sys.sys_job_roles r ON r.job_role_id = p.position_job_role_id
      WHERE p.position_tenant_id = $1 AND p.position_is_active AND p.position_reports_to_position_id = $2
      ORDER BY p.position_title, p.position_code`,
    [tenantId, positionId],
  );
  return r.rows;
}
