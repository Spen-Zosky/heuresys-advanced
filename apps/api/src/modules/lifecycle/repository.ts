/**
 * apps/api/src/modules/lifecycle/repository.ts — ingressi, cambi di ruolo e uscite, letti dalla
 * storia degli incarichi del tenant (piano pagine mancanti, gruppo 3). Sola lettura, SQL
 * parametrizzato, ogni riga filtrata sul tenant (I5: FK più filtro, mai RLS) e, fuori dal mandato
 * HR, sulle persone del perimetro organizzativo (`userIds`, dal risolutore dell'asse, I16-I20).
 *
 * «Attivo» vuol dire: stato ACTIVE e nessuna fine, o una fine da oggi in poi. Le tre letture
 * usano la stessa definizione, così un ingresso, un cambio e un'uscita non si contraddicono.
 */
import type { Pool, PoolClient } from "pg";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import { OGGI_A_ROMA_SQL, toDateOnly } from "../../lib/date-only.js";

type Db = Pool | PoolClient;

/** Gli incarichi che sono storia vera: una proposta in attesa o annullata non è un ingresso né un cambio. */
const VERI = `a.user_position_assignment_status IN ('ACTIVE', 'ENDED')`;

const ATTIVO = `(a.user_position_assignment_status = 'ACTIVE'
                 AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL}))`;

/** `userIds` null = tutto il tenant (mandato HR); altrimenti il sottoalbero o la persona stessa. */
export interface Finestra { tenantId: string; from: string; to: string; userIds: string[] | null }

/** Chi ha il PRIMO incarico nella finestra. */
export async function ingressi(db: Db, f: Finestra) {
  const r = await db.query<{
    user_id: string; user_name: string | null; position_id: string | null; position_title: string | null;
    unit_id: string | null; unit_name: string | null; start_date: Date | string; still_active: boolean;
  }>(
    `WITH primo AS (
       SELECT DISTINCT ON (a.user_position_assignment_user_id)
              a.user_position_assignment_user_id AS user_id,
              a.user_position_assignment_position_id AS position_id,
              a.user_position_assignment_start_date AS start_date
         FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND ${VERI}
        ORDER BY a.user_position_assignment_user_id, a.user_position_assignment_start_date, a.created_at
     )
     SELECT pr.user_id, ${cognomeNomeSql("u")} AS user_name,
            pr.position_id, p.position_title, o.organization_unit_id AS unit_id, o.organization_unit_name AS unit_name,
            pr.start_date,
            (u.user_status = 'ACTIVE' AND EXISTS (
               SELECT 1 FROM sys.sys_user_position_assignments a
                WHERE a.user_position_assignment_user_id = pr.user_id
                  AND a.user_position_assignment_tenant_id = $1 AND ${ATTIVO})) AS still_active
       FROM primo pr
       JOIN sys.sys_users u ON u.user_id = pr.user_id AND u.user_tenant_id = $1
       LEFT JOIN sys.sys_positions p ON p.position_id = pr.position_id AND p.position_tenant_id = $1
       LEFT JOIN sys.sys_organization_units o ON o.organization_unit_id = p.position_organization_unit_id
      WHERE pr.start_date BETWEEN $2::date AND $3::date
        AND ($4::uuid[] IS NULL OR pr.user_id = ANY($4::uuid[]))
      ORDER BY pr.start_date DESC, user_name`,
    [f.tenantId, f.from, f.to, f.userIds],
  );
  return r.rows.map((x) => ({
    userId: x.user_id,
    userName: x.user_name,
    positionId: x.position_id,
    positionTitle: x.position_title,
    unitId: x.unit_id,
    unitName: x.unit_name,
    startDate: toDateOnly(x.start_date)!,
    stillActive: x.still_active,
  }));
}

/**
 * Chi è passato da una posizione a un'altra nella finestra: incarichi PRINCIPALI in ordine di
 * inizio, per persona; un cambio è un incarico che ne segue un altro su una posizione diversa.
 */
export async function cambi(db: Db, f: Finestra) {
  const r = await db.query<{
    user_id: string; user_name: string | null;
    from_position_id: string | null; from_position_title: string | null; from_unit_id: string | null; from_unit_name: string | null;
    to_position_id: string | null; to_position_title: string | null; to_unit_id: string | null; to_unit_name: string | null;
    change_date: Date | string; current: boolean;
  }>(
    `WITH seq AS (
       SELECT a.user_position_assignment_user_id AS user_id,
              a.user_position_assignment_position_id AS position_id,
              a.user_position_assignment_start_date AS start_date,
              ${ATTIVO} AS attivo,
              lag(a.user_position_assignment_position_id) OVER w AS prev_position_id
         FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND ${VERI}
          AND a.user_position_assignment_kind = 'PRIMARY'
       WINDOW w AS (PARTITION BY a.user_position_assignment_user_id
                    ORDER BY a.user_position_assignment_start_date, a.created_at)
     )
     SELECT s.user_id, ${cognomeNomeSql("u")} AS user_name,
            s.prev_position_id AS from_position_id, pp.position_title AS from_position_title,
            op.organization_unit_id AS from_unit_id, op.organization_unit_name AS from_unit_name,
            s.position_id AS to_position_id, pn.position_title AS to_position_title,
            onu.organization_unit_id AS to_unit_id, onu.organization_unit_name AS to_unit_name,
            s.start_date AS change_date, s.attivo AS current
       FROM seq s
       JOIN sys.sys_users u ON u.user_id = s.user_id AND u.user_tenant_id = $1
       LEFT JOIN sys.sys_positions pp ON pp.position_id = s.prev_position_id AND pp.position_tenant_id = $1
       LEFT JOIN sys.sys_organization_units op ON op.organization_unit_id = pp.position_organization_unit_id
       LEFT JOIN sys.sys_positions pn ON pn.position_id = s.position_id AND pn.position_tenant_id = $1
       LEFT JOIN sys.sys_organization_units onu ON onu.organization_unit_id = pn.position_organization_unit_id
      WHERE s.prev_position_id IS NOT NULL
        AND s.prev_position_id <> s.position_id
        AND s.start_date BETWEEN $2::date AND $3::date
        AND ($4::uuid[] IS NULL OR s.user_id = ANY($4::uuid[]))
      ORDER BY s.start_date DESC, user_name`,
    [f.tenantId, f.from, f.to, f.userIds],
  );
  return r.rows.map((x) => ({
    userId: x.user_id,
    userName: x.user_name,
    fromPositionId: x.from_position_id,
    fromPositionTitle: x.from_position_title,
    fromUnitId: x.from_unit_id,
    fromUnitName: x.from_unit_name,
    toPositionId: x.to_position_id,
    toPositionTitle: x.to_position_title,
    toUnitId: x.to_unit_id,
    toUnitName: x.to_unit_name,
    changeDate: toDateOnly(x.change_date)!,
    unitChanged: (x.from_unit_id ?? null) !== (x.to_unit_id ?? null),
    current: x.current,
  }));
}

/** Chi non ha più un incarico attivo e il cui ultimo incarico è finito nella finestra. */
export async function uscite(db: Db, f: Finestra) {
  const r = await db.query<{
    user_id: string; user_name: string | null; position_id: string | null; position_title: string | null;
    unit_id: string | null; unit_name: string | null; end_date: Date | string; tenure_years: string; user_status: string;
  }>(
    `WITH storia AS (
       SELECT a.user_position_assignment_user_id AS user_id,
              min(a.user_position_assignment_start_date) AS primo_giorno,
              max(a.user_position_assignment_end_date) AS ultimo_giorno,
              bool_or(${ATTIVO}) AS ha_attivo
         FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND ${VERI}
        GROUP BY 1
     ), ultimo AS (
       SELECT DISTINCT ON (a.user_position_assignment_user_id)
              a.user_position_assignment_user_id AS user_id,
              a.user_position_assignment_position_id AS position_id
         FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND ${VERI}
        ORDER BY a.user_position_assignment_user_id, a.user_position_assignment_end_date DESC NULLS LAST,
                 a.user_position_assignment_start_date DESC
     )
     SELECT s.user_id, ${cognomeNomeSql("u")} AS user_name,
            ul.position_id, p.position_title, o.organization_unit_id AS unit_id, o.organization_unit_name AS unit_name,
            s.ultimo_giorno AS end_date,
            round(((s.ultimo_giorno - s.primo_giorno)::numeric / 365.25), 1)::text AS tenure_years,
            u.user_status
       FROM storia s
       JOIN ultimo ul ON ul.user_id = s.user_id
       JOIN sys.sys_users u ON u.user_id = s.user_id AND u.user_tenant_id = $1
       LEFT JOIN sys.sys_positions p ON p.position_id = ul.position_id AND p.position_tenant_id = $1
       LEFT JOIN sys.sys_organization_units o ON o.organization_unit_id = p.position_organization_unit_id
      WHERE NOT s.ha_attivo
        AND s.ultimo_giorno BETWEEN $2::date AND $3::date
        AND ($4::uuid[] IS NULL OR s.user_id = ANY($4::uuid[]))
      ORDER BY s.ultimo_giorno DESC, user_name`,
    [f.tenantId, f.from, f.to, f.userIds],
  );
  return r.rows.map((x) => ({
    userId: x.user_id,
    userName: x.user_name,
    positionId: x.position_id,
    positionTitle: x.position_title,
    unitId: x.unit_id,
    unitName: x.unit_name,
    endDate: toDateOnly(x.end_date)!,
    tenureYears: Number(x.tenure_years),
    userStatus: x.user_status,
  }));
}

/** La finestra in date di calendario, calcolata dal database (il suo «oggi»). */
export async function finestra(db: Db, months: number): Promise<{ from: string; to: string }> {
  const r = await db.query<{ da: Date | string; a: Date | string }>(
    `SELECT (${OGGI_A_ROMA_SQL} - make_interval(months => $1))::date AS da, ${OGGI_A_ROMA_SQL} AS a`,
    [months],
  );
  const row = r.rows[0]!;
  return { from: toDateOnly(row.da)!, to: toDateOnly(row.a)! };
}

/**
 * Il piano della forza lavoro per unità: posizioni attive, coperte e vacanti oggi, persone in
 * forza, e i movimenti della finestra (ingressi, uscite, trasferimenti in entrata e in uscita).
 * Le quattro misure di movimento sono le stesse delle tre viste qui sopra, contate per unità.
 * Fuori dal mandato HR compaiono le sole unità dove lavora oggi almeno una persona del perimetro,
 * e i conteggi di persone contano solo quelle del perimetro.
 */
export async function piano(db: Db, f: Finestra) {
  const r = await db.query<{
    unit_id: string; unit_name: string; positions: number; filled: number; headcount: number;
    entries: number; exits: number; transfers_in: number; transfers_out: number;
  }>(
    `WITH ok AS (
       SELECT a.* FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND ${VERI}
          AND ($4::uuid[] IS NULL OR a.user_position_assignment_user_id = ANY($4::uuid[]))
     ), unita_pos AS (
       SELECT p.position_id, p.position_organization_unit_id AS unit_id
         FROM sys.sys_positions p WHERE p.position_tenant_id = $1 AND p.position_is_active
     ), attivi AS (
       SELECT a.user_position_assignment_user_id AS user_id, up.unit_id, a.user_position_assignment_position_id AS position_id
         FROM ok a JOIN unita_pos up ON up.position_id = a.user_position_assignment_position_id
        WHERE a.user_position_assignment_kind = 'PRIMARY' AND ${ATTIVO}
     ), coperte AS (
       SELECT DISTINCT a.user_position_assignment_position_id AS position_id
         FROM sys.sys_user_position_assignments a
        WHERE a.user_position_assignment_tenant_id = $1 AND a.user_position_assignment_kind = 'PRIMARY' AND ${ATTIVO}
     ), primo AS (
       SELECT DISTINCT ON (a.user_position_assignment_user_id) a.user_position_assignment_user_id AS user_id,
              a.user_position_assignment_position_id AS position_id, a.user_position_assignment_start_date AS d
         FROM ok a ORDER BY a.user_position_assignment_user_id, a.user_position_assignment_start_date, a.created_at
     ), storia AS (
       SELECT a.user_position_assignment_user_id AS user_id, max(a.user_position_assignment_end_date) AS d,
              bool_or(${ATTIVO}) AS ha_attivo
         FROM ok a GROUP BY 1
     ), ultimo AS (
       SELECT DISTINCT ON (a.user_position_assignment_user_id) a.user_position_assignment_user_id AS user_id,
              a.user_position_assignment_position_id AS position_id
         FROM ok a ORDER BY a.user_position_assignment_user_id, a.user_position_assignment_end_date DESC NULLS LAST,
              a.user_position_assignment_start_date DESC
     ), seq AS (
       SELECT a.user_position_assignment_position_id AS position_id, a.user_position_assignment_start_date AS d,
              lag(a.user_position_assignment_position_id) OVER (PARTITION BY a.user_position_assignment_user_id
                ORDER BY a.user_position_assignment_start_date, a.created_at) AS prev_position_id
         FROM ok a WHERE a.user_position_assignment_kind = 'PRIMARY'
     ), trasf AS (
       SELECT pf.position_organization_unit_id AS da, pt.position_organization_unit_id AS a
         FROM seq s
         JOIN sys.sys_positions pf ON pf.position_id = s.prev_position_id
         JOIN sys.sys_positions pt ON pt.position_id = s.position_id
        WHERE s.prev_position_id IS NOT NULL AND s.d BETWEEN $2::date AND $3::date
          AND pf.position_organization_unit_id IS DISTINCT FROM pt.position_organization_unit_id
     )
     SELECT o.organization_unit_id AS unit_id, o.organization_unit_name AS unit_name,
            (SELECT count(*) FROM unita_pos up WHERE up.unit_id = o.organization_unit_id)::int AS positions,
            (SELECT count(*) FROM unita_pos up JOIN coperte c ON c.position_id = up.position_id
              WHERE up.unit_id = o.organization_unit_id)::int AS filled,
            (SELECT count(DISTINCT at.user_id) FROM attivi at WHERE at.unit_id = o.organization_unit_id)::int AS headcount,
            (SELECT count(*) FROM primo pr JOIN unita_pos up ON up.position_id = pr.position_id
              WHERE up.unit_id = o.organization_unit_id AND pr.d BETWEEN $2::date AND $3::date)::int AS entries,
            (SELECT count(*) FROM storia s JOIN ultimo ul ON ul.user_id = s.user_id
               JOIN sys.sys_positions p ON p.position_id = ul.position_id
              WHERE p.position_organization_unit_id = o.organization_unit_id AND NOT s.ha_attivo
                AND s.d BETWEEN $2::date AND $3::date)::int AS exits,
            (SELECT count(*) FROM trasf t WHERE t.a = o.organization_unit_id)::int AS transfers_in,
            (SELECT count(*) FROM trasf t WHERE t.da = o.organization_unit_id)::int AS transfers_out
       FROM sys.sys_organization_units o
      WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_is_active
        AND ($4::uuid[] IS NULL OR EXISTS (SELECT 1 FROM attivi at WHERE at.unit_id = o.organization_unit_id))
      ORDER BY o.organization_unit_name`,
    [f.tenantId, f.from, f.to, f.userIds],
  );
  return r.rows.map((x) => ({
    unitId: x.unit_id,
    unitName: x.unit_name,
    positions: x.positions,
    filled: x.filled,
    vacant: x.positions - x.filled,
    headcount: x.headcount,
    entries: x.entries,
    exits: x.exits,
    transfersIn: x.transfers_in,
    transfersOut: x.transfers_out,
    net: x.entries + x.transfers_in - x.exits - x.transfers_out,
  }));
}
