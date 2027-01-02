/**
 * apps/api/src/modules/shifts/repository.ts — turni e orari ricavati dalle presenze (piano pagine mancanti,
 * gruppo 4). Sola lettura, SQL parametrizzato, ogni riga filtrata sul tenant (I5: FK più filtro, mai RLS) e,
 * fuori dal mandato HR, sulle persone del perimetro organizzativo (`userIds`, I16-I20).
 *
 * Un giorno conta come turno quando ha entrata e uscita; entrata e uscita si arrotondano alla mezz'ora
 * inferiore, in minuti dalla mezzanotte, così 08:07 e 08:22 fanno lo stesso turno delle 08:00.
 */
import type { Pool, PoolClient } from "pg";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import { OGGI_A_ROMA_SQL, toDateOnly } from "../../lib/date-only.js";

type Db = Pool | PoolClient;

export interface Finestra { tenantId: string; from: string; to: string; userIds: string[] | null }

export async function finestra(db: Db, months: number): Promise<{ from: string; to: string }> {
  const r = await db.query<{ da: Date | string; a: Date | string }>(
    `SELECT (${OGGI_A_ROMA_SQL} - make_interval(months => $1))::date AS da, ${OGGI_A_ROMA_SQL} AS a`,
    [months],
  );
  const row = r.rows[0]!;
  return { from: toDateOnly(row.da)!, to: toDateOnly(row.a)! };
}

/** Le righe di presenza della finestra, con entrata e uscita arrotondate (minuti dalla mezzanotte). */
const GIORNI = `SELECT p.attendance_subject_user_id AS user_id, p.attendance_date AS giorno, p.attendance_status AS stato,
         (extract(hour from p.attendance_clock_in)::int * 60 + (extract(minute from p.attendance_clock_in)::int / 30) * 30) AS entra,
         (extract(hour from p.attendance_clock_out)::int * 60 + (extract(minute from p.attendance_clock_out)::int / 30) * 30) AS esce,
         p.attendance_hours_total AS ore, COALESCE(p.attendance_hours_overtime, 0) AS straord,
         COALESCE(p.attendance_hours_night, 0) AS notte, COALESCE(p.attendance_hours_holiday, 0) AS festive
    FROM sys.sys_attendance p
   WHERE p.attendance_tenant_id = $1
     AND p.attendance_date BETWEEN $2::date AND $3::date
     AND ($4::uuid[] IS NULL OR p.attendance_subject_user_id = ANY($4::uuid[]))`;

/** I turni ricorrenti: coppie entrata-uscita con giorni e persone, dal più frequente. */
export async function turni(db: Db, f: Finestra) {
  const r = await db.query<{ entra: number; esce: number; giorni: string; persone: string }>(
    `WITH g AS (${GIORNI})
     SELECT entra, esce, count(*)::text AS giorni, count(DISTINCT user_id)::text AS persone
       FROM g WHERE entra IS NOT NULL AND esce IS NOT NULL
      GROUP BY entra, esce
      ORDER BY count(*) DESC, entra, esce`,
    [f.tenantId, f.from, f.to, f.userIds],
  );
  return r.rows.map((x) => ({ entra: x.entra, esce: x.esce, giorni: Number(x.giorni), persone: Number(x.persone) }));
}

/** L'orario di ogni persona del perimetro con presenze nella finestra. */
export async function orari(db: Db, f: Finestra) {
  const r = await db.query<{
    user_id: string; user_name: string | null; unit_id: string | null; unit_name: string | null;
    entra: number | null; esce: number | null; giorni: string; remoto: string; media: string | null;
    straord: string; notte: string; festive: string; altri: string;
  }>(
    `WITH g AS (${GIORNI}),
     abituale AS (
       SELECT DISTINCT ON (user_id) user_id, entra, esce
         FROM (SELECT user_id, entra, esce, count(*) AS n FROM g
                WHERE entra IS NOT NULL AND esce IS NOT NULL GROUP BY 1, 2, 3) c
        ORDER BY user_id, n DESC, entra, esce
     ),
     unita AS (
       SELECT DISTINCT ON (x.user_position_assignment_user_id)
              x.user_position_assignment_user_id AS user_id,
              o.organization_unit_id AS unit_id, o.organization_unit_name AS unit_name
         FROM sys.sys_user_position_assignments x
         JOIN sys.sys_positions ps ON ps.position_id = x.user_position_assignment_position_id AND ps.position_tenant_id = $1
         LEFT JOIN sys.sys_organization_units o ON o.organization_unit_id = ps.position_organization_unit_id
        WHERE x.user_position_assignment_tenant_id = $1
          AND x.user_position_assignment_status = 'ACTIVE'
          AND (x.user_position_assignment_end_date IS NULL OR x.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
        ORDER BY x.user_position_assignment_user_id, (x.user_position_assignment_kind = 'PRIMARY') DESC,
                 x.user_position_assignment_start_date DESC
     )
     SELECT g.user_id, ${cognomeNomeSql("u")} AS user_name, un.unit_id, un.unit_name,
            a.entra, a.esce,
            count(*) FILTER (WHERE g.stato IN ('PRESENT', 'REMOTE', 'BUSINESS_TRIP'))::text AS giorni,
            count(*) FILTER (WHERE g.stato = 'REMOTE')::text AS remoto,
            round(avg(g.ore) FILTER (WHERE g.stato IN ('PRESENT', 'REMOTE', 'BUSINESS_TRIP') AND g.ore > 0), 2)::text AS media,
            sum(g.straord)::text AS straord, sum(g.notte)::text AS notte, sum(g.festive)::text AS festive,
            count(*) FILTER (WHERE g.entra IS NOT NULL AND g.esce IS NOT NULL
                               AND (g.entra, g.esce) IS DISTINCT FROM (a.entra, a.esce))::text AS altri
       FROM g
       JOIN sys.sys_users u ON u.user_id = g.user_id AND u.user_tenant_id = $1
       LEFT JOIN abituale a ON a.user_id = g.user_id
       LEFT JOIN unita un ON un.user_id = g.user_id
      GROUP BY g.user_id, user_name, un.unit_id, un.unit_name, a.entra, a.esce
      ORDER BY user_name, g.user_id`,
    [f.tenantId, f.from, f.to, f.userIds],
  );
  return r.rows.map((x) => ({
    userId: x.user_id,
    userName: x.user_name,
    unitId: x.unit_id,
    unitName: x.unit_name,
    entra: x.entra,
    esce: x.esce,
    giorni: Number(x.giorni),
    remoto: Number(x.remoto),
    media: x.media === null ? null : Number(x.media),
    straord: Number(x.straord),
    notte: Number(x.notte),
    festive: Number(x.festive),
    altri: Number(x.altri),
  }));
}
