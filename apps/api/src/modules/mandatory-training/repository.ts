/**
 * apps/api/src/modules/mandatory-training/repository.ts — le assegnazioni formative obbligatorie del tenant,
 * con lo stato di scadenza calcolato a oggi (piano pagine mancanti, gruppo 4). Sola lettura, SQL
 * parametrizzato, ogni riga filtrata sul tenant (I5: FK più filtro, mai RLS) e, fuori dal mandato HR, sulle
 * persone del perimetro organizzativo (`userIds`, dal risolutore dell'asse, I16-I20).
 */
import type { Pool, PoolClient } from "pg";
import type { MandatoryTrainingState } from "@heuresys/shared";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import { OGGI_A_ROMA_SQL, toDateOnly } from "../../lib/date-only.js";

type Db = Pool | PoolClient;

/** Giorni entro i quali una scadenza è «in scadenza». */
export const GIORNI_IN_SCADENZA = 30;

const STATO = `CASE
    WHEN a.user_learning_assignment_status = 'COMPLETED' THEN 'COMPLETATA'
    WHEN a.user_learning_assignment_status IN ('WAIVED', 'CANCELLED') THEN 'ESONERATA'
    WHEN a.user_learning_assignment_status = 'OVERDUE'
      OR (a.user_learning_assignment_deadline IS NOT NULL AND a.user_learning_assignment_deadline < ${OGGI_A_ROMA_SQL}) THEN 'SCADUTA'
    WHEN a.user_learning_assignment_deadline IS NOT NULL
      AND a.user_learning_assignment_deadline <= ${OGGI_A_ROMA_SQL} + ${GIORNI_IN_SCADENZA} THEN 'IN_SCADENZA'
    WHEN a.user_learning_assignment_status = 'IN_PROGRESS' THEN 'IN_CORSO'
    ELSE 'DA_INIZIARE'
  END`;

export interface Perimetro { tenantId: string; userIds: string[] | null }

/** Tutte le voci obbligatorie del perimetro, con stato; l'ordine mette prima ciò che scade prima. */
export async function voci(db: Db, p: Perimetro) {
  const r = await db.query<{
    assignment_id: string; user_id: string; user_name: string | null; unit_id: string | null; unit_name: string | null;
    title: string | null; kind: "MODULO" | "PERCORSO"; deadline: Date | string | null; days_left: number | null;
    state: MandatoryTrainingState;
  }>(
    `WITH unita AS (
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
     SELECT a.user_learning_assignment_id AS assignment_id, a.user_learning_assignment_user_id AS user_id,
            ${cognomeNomeSql("u")} AS user_name, un.unit_id, un.unit_name,
            COALESCE(m.learning_module_title, mi.learning_module_title, lp.learning_path_name) AS title,
            CASE WHEN a.user_learning_assignment_path_id IS NOT NULL
                  AND a.user_learning_assignment_module_id IS NULL
                  AND a.user_learning_assignment_initiative_id IS NULL THEN 'PERCORSO' ELSE 'MODULO' END AS kind,
            a.user_learning_assignment_deadline AS deadline,
            (a.user_learning_assignment_deadline - ${OGGI_A_ROMA_SQL})::int AS days_left,
            ${STATO} AS state
       FROM sys.sys_user_learning_assignments a
       JOIN sys.sys_users u ON u.user_id = a.user_learning_assignment_user_id AND u.user_tenant_id = $1
       LEFT JOIN unita un ON un.user_id = a.user_learning_assignment_user_id
       LEFT JOIN sys.sys_learning_modules m ON m.learning_module_id = a.user_learning_assignment_module_id
       LEFT JOIN sys.sys_training_initiatives ti ON ti.training_initiative_id = a.user_learning_assignment_initiative_id
                                               AND ti.training_initiative_tenant_id = $1
       LEFT JOIN sys.sys_learning_modules mi ON mi.learning_module_id = ti.training_initiative_module_id
       LEFT JOIN sys.sys_learning_paths lp ON lp.learning_path_id = a.user_learning_assignment_path_id
      WHERE a.user_learning_assignment_tenant_id = $1
        AND a.user_learning_assignment_is_mandatory
        AND ($2::uuid[] IS NULL OR a.user_learning_assignment_user_id = ANY($2::uuid[]))
      ORDER BY a.user_learning_assignment_deadline NULLS LAST, user_name, title`,
    [p.tenantId, p.userIds],
  );
  return r.rows.map((x) => ({
    assignmentId: x.assignment_id,
    userId: x.user_id,
    userName: x.user_name,
    unitId: x.unit_id,
    unitName: x.unit_name,
    title: x.title,
    kind: x.kind,
    deadline: toDateOnly(x.deadline),
    daysLeft: x.days_left,
    state: x.state,
  }));
}
