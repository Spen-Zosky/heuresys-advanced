/**
 * apps/api/src/modules/contesti/persona.ts — il contesto della persona (giro 3, voce G3-12).
 *
 * Una lettura sola, condivisa dalle viste della crescita (G3-13) e dal confronto cieco (G3-15):
 * dove sta, le valutazioni, gli obiettivi, le competenze rispetto alla posizione, ciò che ha
 * dichiarato, gli obblighi di formazione e i piani di successione in cui è candidata. Ogni
 * sezione porta quanto dato ha (`quanti`) e di che età (`al`): con `quanti = 0` la vista dice
 * «non si sa» e non inventa (PROPOSTA.md §4.3 e §4.4, regole di lettura di giro3/ONDA3D.md).
 *
 * Il punto di vista oggi è solo quello della persona stessa: le valutazioni sono quelle
 * comunicate (ADR-0036 §5, come `me/repository.ts` loadPerformance). Il capo, l'HR e il Consiglio
 * arrivano con ADR-0069 (voce G3-10), che dice che cosa vede ciascuno.
 */
import type { DbConnector } from "../me/repository.js";
import type { ContestoPersona } from "@heuresys/shared";
import { crescitaPer } from "../../lib/carriera/crescita.js";

const GUIDA = crescitaPer({ soggetto: "$1" }).guida;

const n = (v: string | number | null | undefined): number => (v == null ? 0 : Number(v));
const nn = (v: string | number | null | undefined): number | null => (v == null ? null : Number(v));

export async function contestoPersona(q: DbConnector, userId: string, tenantId: string): Promise<ContestoPersona> {
  const [dove, valutazioni, obiettivi, competenze, dichiarato, obblighi, successione] = await Promise.all([
    q.query<{
      pid: string | null; titolo: string | null; uid: string | null; unita: string | null; fascia: string | null; sen: string | null; dal: string | null;
      assunto: string | null; leadership: boolean | null; cf: string | null; quanti: string;
    }>(
      `${GUIDA}
       SELECT g.pid::text AS pid, g.titolo, ou.organization_unit_id::text AS uid, ou.organization_unit_name AS unita,
              g.fascia, r.job_role_seniority_level AS sen,
              to_char(a.user_position_assignment_start_date, 'YYYY-MM-DD') AS dal,
              to_char(e.user_employment_hire_date, 'YYYY-MM-DD') AS assunto,
              g.leadership, g.cf, count(g.pid) OVER ()::text AS quanti
         FROM (SELECT 1) uno
         LEFT JOIN guida g ON true
         LEFT JOIN sys.sys_positions p ON p.position_id = g.pid
         LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
         LEFT JOIN sys.sys_job_roles r ON r.job_role_id = p.position_job_role_id
         -- Da quando fa questo lavoro: si risale la catena degli incarichi PRIMARY sullo stesso ruolo che si
         -- toccano (uno finisce il giorno prima, o lo stesso giorno, in cui comincia il successivo). Il riordino
         -- del 4/8/2026 ha chiuso e riaperto 133 incarichi senza cambiare il lavoro (giro 2): non è una carriera.
         LEFT JOIN LATERAL (
           WITH RECURSIVE inc AS (
             SELECT a.user_position_assignment_start_date AS inizio, p2.position_job_role_id AS ruolo
               FROM sys.sys_user_position_assignments a
               JOIN sys.sys_positions p2 ON p2.position_id = a.user_position_assignment_position_id
              WHERE a.user_position_assignment_user_id = $1 AND a.user_position_assignment_position_id = g.pid
                AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
             UNION
             SELECT b.user_position_assignment_start_date, inc.ruolo
               FROM inc
               JOIN sys.sys_user_position_assignments b ON b.user_position_assignment_user_id = $1
                AND b.user_position_assignment_kind = 'PRIMARY'
                AND b.user_position_assignment_end_date BETWEEN inc.inizio - 1 AND inc.inizio
                AND b.user_position_assignment_start_date < inc.inizio
               JOIN sys.sys_positions pb ON pb.position_id = b.user_position_assignment_position_id
                AND pb.position_job_role_id IS NOT DISTINCT FROM inc.ruolo)
           SELECT min(inizio) AS user_position_assignment_start_date FROM inc) a ON true
         LEFT JOIN LATERAL (
           SELECT e.user_employment_hire_date FROM sys.sys_user_employment e
            WHERE e.user_employment_user_id = $1 ORDER BY e.user_employment_hire_date DESC NULLS LAST LIMIT 1) e ON true`,
      [userId],
    ),
    // Solo le valutazioni comunicate (ADR-0036 §5); `quanti` conta tutte quelle comunicate, `dati` le ultime 4.
    q.query<{ fine: string | null; voto: string | null; calibrata: boolean; potenziale: string | null; quanti: string; al: string | null }>(
      `SELECT to_char(r.review_period_end, 'YYYY-MM-DD') AS fine,
              COALESCE(r.review_calibrated_rating, r.review_overall_rating)::text AS voto,
              r.review_calibrated_rating IS NOT NULL AS calibrata, r.review_potential_rating AS potenziale,
              count(*) OVER ()::text AS quanti,
              to_char(max(r.review_period_end) OVER (), 'YYYY-MM-DD') AS al
         FROM sys.sys_performance_reviews r
        WHERE r.review_subject_user_id = $1 AND r.review_tenant_id = $2
          AND (r.review_shared_at IS NOT NULL OR r.review_acknowledged_at IS NOT NULL)
        ORDER BY r.review_period_end DESC NULLS LAST, r.review_id
        LIMIT 4`,
      [userId, tenantId],
    ),
    // Gli obiettivi degli ultimi 24 mesi: chiusi (con il raggiungimento nel loro avanzamento, Q23), aperti, scaduti.
    q.query<{ chiusi: string; media: string | null; aperti: string; scaduti: string; quanti: string; al: string | null }>(
      `WITH o AS (
         SELECT g.goal_status AS st, g.goal_progress_percent AS pct, g.goal_due_date AS scad,
                -- L'età del dato: l'ultimo check-in o la chiusura, non la scadenza (che può essere futura).
                GREATEST((SELECT max(c.check_in_date) FROM sys.sys_goal_check_ins c WHERE c.check_in_goal_id = g.goal_id),
                         (g.goal_completed_at AT TIME ZONE 'Europe/Rome')::date) AS data
           FROM sys.sys_goals g
          WHERE g.goal_subject_user_id = $1 AND g.goal_tenant_id = $2 AND g.goal_status <> 'CANCELLED'
            AND COALESCE(g.goal_due_date, g.goal_start_date) >= (now() AT TIME ZONE 'Europe/Rome')::date - interval '24 months')
       SELECT count(*) FILTER (WHERE st = 'COMPLETED')::text AS chiusi,
              round(avg(pct) FILTER (WHERE st = 'COMPLETED'))::text AS media,
              count(*) FILTER (WHERE st <> 'COMPLETED')::text AS aperti,
              count(*) FILTER (WHERE st <> 'COMPLETED' AND scad < (now() AT TIME ZONE 'Europe/Rome')::date)::text AS scaduti,
              count(*)::text AS quanti,
              to_char(max(data), 'YYYY-MM-DD') AS al
         FROM o`,
      [userId, tenantId],
    ),
    // I requisiti della posizione contro le competenze rilevate; senza rilevazione: «non rilevata», non divario.
    q.query<{ richieste: string; coperte: string; sotto: string; non_rilevate: string; al: string | null }>(
      `${GUIDA}
       SELECT count(psr.skill_id)::text AS richieste,
              count(*) FILTER (WHERE lu.skill_proficiency_level_rank >= lr.skill_proficiency_level_rank)::text AS coperte,
              count(*) FILTER (WHERE lu.skill_proficiency_level_rank < lr.skill_proficiency_level_rank)::text AS sotto,
              count(psr.skill_id) FILTER (WHERE lu.skill_proficiency_level_rank IS NULL)::text AS non_rilevate,
              to_char(max(us.updated_at) AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS al
         FROM guida g
         JOIN sys.sys_position_skill_requirements psr ON psr.position_id = g.pid
         LEFT JOIN sys.sys_user_skills us ON us.user_skill_skill_id = psr.skill_id AND us.user_skill_user_id = $1
         LEFT JOIN sys.sys_skill_proficiency_levels lu ON lu.skill_proficiency_level_code = us.user_skill_proficiency
         LEFT JOIN sys.sys_skill_proficiency_levels lr ON lr.skill_proficiency_level_code = psr.required_proficiency`,
      [userId],
    ),
    q.query<{ pid: string; titolo: string; stato: string; orizzonte: string | null; quanti: string; al: string | null }>(
      `SELECT p.position_id::text AS pid, COALESCE(p.position_title, p.position_code) AS titolo, t.user_target_position_review_status AS stato,
              t.user_target_position_horizon AS orizzonte, count(*) OVER ()::text AS quanti,
              to_char(max(t.updated_at) OVER () AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS al
         FROM sys.sys_user_target_positions t
         JOIN sys.sys_positions p ON p.position_id = t.user_target_position_position_id
        WHERE t.user_target_position_user_id = $1 AND t.user_target_position_tenant_id = $2
          AND t.user_target_position_review_status <> 'WITHDRAWN'
        ORDER BY t.created_at DESC, t.user_target_position_id`,
      [userId, tenantId],
    ),
    q.query<{ aperti: string; scaduti: string; prossima: string | null; quanti: string; al: string | null }>(
      `SELECT count(*) FILTER (WHERE a.user_learning_assignment_status NOT IN ('COMPLETED', 'WAIVED', 'CANCELLED'))::text AS aperti,
              count(*) FILTER (WHERE a.user_learning_assignment_status NOT IN ('COMPLETED', 'WAIVED', 'CANCELLED')
                                 AND (a.user_learning_assignment_status = 'OVERDUE'
                                      OR a.user_learning_assignment_deadline < (now() AT TIME ZONE 'Europe/Rome')::date))::text AS scaduti,
              to_char(min(a.user_learning_assignment_deadline) FILTER (
                        WHERE a.user_learning_assignment_status NOT IN ('COMPLETED', 'WAIVED', 'CANCELLED')
                          AND a.user_learning_assignment_deadline >= (now() AT TIME ZONE 'Europe/Rome')::date), 'YYYY-MM-DD') AS prossima,
              count(*)::text AS quanti,
              to_char(max(a.updated_at) AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS al
         FROM sys.sys_user_learning_assignments a
        WHERE a.user_learning_assignment_user_id = $1 AND a.user_learning_assignment_tenant_id = $2
          AND a.user_learning_assignment_is_mandatory`,
      [userId, tenantId],
    ),
    q.query<{ pid: string; titolo: string; prontezza: string | null; quanti: string; al: string | null }>(
      `SELECT p.position_id::text AS pid, COALESCE(p.position_title, p.position_code) AS titolo, sc.successor_candidate_readiness_level AS prontezza,
              count(*) OVER ()::text AS quanti,
              to_char(max(sc.updated_at) OVER () AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS al
         FROM sys.sys_successor_candidates sc
         JOIN sys.sys_succession_pools sp ON sp.succession_pool_id = sc.successor_candidate_pool_id
         JOIN sys.sys_positions p ON p.position_id = sp.succession_pool_position_id
        WHERE sc.successor_candidate_user_id = $1 AND sc.successor_candidate_tenant_id = $2
          AND sc.successor_candidate_status <> 'WITHDRAWN' AND sp.succession_pool_status <> 'ARCHIVED'
        ORDER BY p.position_title, p.position_code`,
      [userId, tenantId],
    ),
  ]);

  const d = dove.rows[0];
  const quantiDove = n(d?.quanti);
  const o = obiettivi.rows[0];
  const c = competenze.rows[0];
  const ob = obblighi.rows[0];
  return {
    dove: {
      dati: {
        positionId: d?.pid ?? null, positionTitle: d?.titolo ?? null,
        unitId: d?.uid ?? null, unitName: d?.unita ?? null, bandName: d?.fascia ?? null,
        seniority: d?.sen ?? null, positionSince: d?.dal ?? null, hireDate: d?.assunto ?? null,
        leadership: d?.leadership === true, controlFunction: d?.cf ?? null,
      },
      al: quantiDove > 0 ? (d?.dal ?? null) : null,
      quanti: quantiDove,
    },
    valutazioni: {
      dati: valutazioni.rows.map((r) => ({
        periodEnd: r.fine, rating: nn(r.voto), calibrated: r.calibrata, potential: r.potenziale,
      })),
      al: valutazioni.rows[0]?.al ?? null,
      quanti: n(valutazioni.rows[0]?.quanti),
    },
    obiettivi: {
      dati: { closed: n(o?.chiusi), closedAvgPct: nn(o?.media), open: n(o?.aperti), overdue: n(o?.scaduti) },
      al: o?.al ?? null,
      quanti: n(o?.quanti),
    },
    competenze: {
      dati: { required: n(c?.richieste), covered: n(c?.coperte), below: n(c?.sotto), notAssessed: n(c?.non_rilevate) },
      al: c?.al ?? null,
      // Le righe su cui poggia: i requisiti rilevati sulla persona.
      quanti: n(c?.richieste) - n(c?.non_rilevate),
    },
    dichiarato: {
      dati: dichiarato.rows.map((r) => ({ positionId: r.pid, positionTitle: r.titolo, status: r.stato, horizon: r.orizzonte })),
      al: dichiarato.rows[0]?.al ?? null,
      quanti: n(dichiarato.rows[0]?.quanti),
    },
    obblighi: {
      dati: { open: n(ob?.aperti), overdue: n(ob?.scaduti), nextDeadline: ob?.prossima ?? null },
      al: ob?.al ?? null,
      quanti: n(ob?.quanti),
    },
    successione: {
      dati: successione.rows.map((r) => ({ positionId: r.pid, positionTitle: r.titolo, readiness: r.prontezza })),
      al: successione.rows[0]?.al ?? null,
      quanti: n(successione.rows[0]?.quanti),
    },
  };
}
