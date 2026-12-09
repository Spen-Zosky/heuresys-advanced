/**
 * Crescita di carriera (criterio PC-12, regola di Enzo del 7/12/2026): muovere, spostare o
 * proporre una carriera alla persona collegata ha senso solo con una crescita professionale e
 * retributiva corrispondente. Questi frammenti SQL sono la sola definizione, usata da Obiettivo
 * di carriera (`me/repository.ts`) e dalle compatibilità personali (`semantic-matching`).
 * In tutti `$1` è la persona collegata.
 */

/** La posizione PRIMARY attiva della persona, la più recente. */
export const MIA_POSIZIONE_SQL = `
  SELECT a.user_position_assignment_position_id AS pid, p.position_title AS titolo
    FROM sys.sys_user_position_assignments a
    JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
   WHERE a.user_position_assignment_user_id = $1
     AND a.user_position_assignment_kind = 'PRIMARY'
     AND a.user_position_assignment_status = 'ACTIVE'
   ORDER BY a.user_position_assignment_start_date DESC NULLS LAST
   LIMIT 1`;

/** Fascia retributiva (punto medio) e livello di ruolo di ogni posizione. */
export const FASCE_SQL = `
  SELECT p.position_id, b.compensation_band_name AS nome, b.compensation_band_mid_eur AS mid,
         r.job_role_seniority_level AS sen,
         CASE r.job_role_seniority_level WHEN 'ENTRY' THEN 1 WHEN 'MID' THEN 2 WHEN 'SENIOR' THEN 3
              WHEN 'LEAD' THEN 4 WHEN 'EXECUTIVE' THEN 5 END AS sen_r
    FROM sys.sys_positions p
    LEFT JOIN sys.sys_position_compensation_profiles pcp ON pcp.position_id = p.position_id
    LEFT JOIN sys.sys_compensation_bands b ON b.compensation_band_id = pcp.compensation_band_id
    LEFT JOIN sys.sys_job_roles r ON r.job_role_id = p.position_job_role_id`;

/** La mia posizione con fascia, livello di ruolo, posizione a cui riporto e se guido una
 *  struttura: capo di divisione, direzione, Direzione Generale o sede, oppure staff della
 *  Direzione Generale con ruolo LEAD o EXECUTIVE. Apre un WITH: chi lo usa aggiunge le sue CTE. */
export const GUIDA_CARRIERA_SQL = `
  WITH fasce AS (${FASCE_SQL}),
       prim AS (${MIA_POSIZIONE_SQL}),
       guida AS (
         SELECT prim.pid, prim.titolo, p.position_reports_to_position_id AS sup,
                f.nome AS fascia, f.mid, f.sen_r,
                (   (ou.organization_unit_manager_user_id = $1
                     AND ou.organization_unit_type IN ('DIVISION', 'DEPARTMENT', 'GENERAL_MANAGEMENT', 'HEADQUARTERS'))
                 OR (COALESCE(f.sen_r, 0) >= 4
                     AND (ou.organization_unit_type = 'GENERAL_MANAGEMENT'
                          OR (ou.organization_unit_type = 'DEPARTMENT' AND pou.organization_unit_type = 'GENERAL_MANAGEMENT')))
                ) IS TRUE AS leadership
           FROM prim
           JOIN sys.sys_positions p ON p.position_id = prim.pid
           JOIN fasce f ON f.position_id = prim.pid
           LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
           LEFT JOIN sys.sys_organization_units pou ON pou.organization_unit_id = ou.organization_unit_parent_id)`;

/** La posizione f è una crescita per la persona g: fascia con punto medio più alto; nella stessa
 *  fascia solo un livello di ruolo più alto e solo per chi non guida una struttura; se una delle
 *  due fasce manca, decide il livello di ruolo. */
export const CRESCITA_SQL = `(
     (f.mid IS NOT NULL AND g.mid IS NOT NULL AND f.mid > g.mid)
  OR (f.mid IS NOT NULL AND g.mid IS NOT NULL AND f.mid = g.mid AND NOT g.leadership AND f.sen_r > g.sen_r)
  OR ((f.mid IS NULL OR g.mid IS NULL) AND f.sen_r > g.sen_r))`;

/** Per chi guida una struttura, fra le posizioni compatibili restano solo il ruolo superiore e
 *  quelle dei piani di successione in cui è candidato; per gli altri, niente oltre il 60% del
 *  punto medio della propria fascia (un salto proposto deve essere raggiungibile). */
export const COMPATIBILE_AMMESSA_SQL = `(
     (g.leadership AND (p.position_id = g.sup OR p.position_id IN (
        SELECT sp.succession_pool_position_id FROM sys.sys_successor_candidates sc
          JOIN sys.sys_succession_pools sp ON sp.succession_pool_id = sc.successor_candidate_pool_id
         WHERE sc.successor_candidate_user_id = $1)))
  OR (NOT g.leadership AND (f.mid IS NULL OR g.mid IS NULL OR f.mid <= g.mid * 1.6)))`;
