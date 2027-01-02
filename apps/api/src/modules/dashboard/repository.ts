/**
 * apps/api/src/modules/dashboard/repository.ts
 * Aggregate read-only queries for GET /v1/dashboard/widgets.
 * No writes; composed at request time from existing sys.* tables.
 */

import type { Pool, PoolClient } from "pg";
import { NESSUNA_POSIZIONE } from "../../lib/scope/squadra-vuota.js";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import { personaInForza, soloPersone } from "../../lib/scope/persone.js";
import type {
  DashboardCounters,
  DashboardLearningDeadline,
  DashboardRecentActivity,
  DashboardTrend,
  DashboardTrendKey,
} from "@heuresys/shared";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

export type DbConnector = Pool | PoolClient;

export interface ScopeFilter {
  /** When set, all counters are filtered to this tenant. */
  tenantId: string | null;
  /** When set, counters are further constrained to positions in this set (MANAGER team scope). */
  teamPositionIds: string[];
  /** Include cross-tenant counters (tenants/blueprints) only for PLATFORM. */
  isPlatformScope: boolean;
  /**
   * Chi guarda puo' aprire le analisi retributive (`compensation_intelligence:read`)? Senza,
   * le proposte retributive non entrano nei contatori (D7).
   */
  puoVedereRetribuzioni?: boolean;
}

export async function getDashboardCounters(
  q: DbConnector,
  scope: ScopeFilter,
): Promise<DashboardCounters> {
  // Use 1 query per counter (clear + tenant-isolated). The aggregate is
  // small (158 positions in test seed) so this is fine for MVP.
  let userCount: number;
  let positionCount: number;
  let ouCount: number;
  let learningPathCount: number | null;
  let learningGapCount: number;

  if (scope.teamPositionIds.length > 0) {
    // MANAGER scope: only the subordinate positions' incumbents + learning content tied to those positions.
    const r1 = await q.query<{ c: string }>(
      `SELECT count(DISTINCT a.user_position_assignment_user_id)::text AS c
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_position_id = ANY($1::uuid[])
          AND a.user_position_assignment_status = 'ACTIVE'
          AND ${personaInForza("u")}`,
      [scope.teamPositionIds],
    );
    userCount = Number(r1.rows[0]?.c ?? 0);

    positionCount = scope.teamPositionIds.filter((id) => id !== NESSUNA_POSIZIONE).length;

    const r3 = await q.query<{ c: string }>(
      `SELECT count(DISTINCT position_organization_unit_id)::text AS c
         FROM sys.sys_positions
        WHERE position_id = ANY($1::uuid[])
          AND position_organization_unit_id IS NOT NULL`,
      [scope.teamPositionIds],
    );
    ouCount = Number(r3.rows[0]?.c ?? 0);

    // D7: i percorsi formativi non hanno un legame con le posizioni: per una catena non c'e'
    // un numero onesto, e mostrare quello dell'intero tenant accanto a «4 persone» e' una
    // scala diversa. Resta assente.
    learningPathCount = null;

    const r5 = await q.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM sys.sys_learning_gaps lg
         JOIN sys.sys_user_position_assignments a
           ON a.user_position_assignment_user_id = lg.learning_gap_user_id
        WHERE a.user_position_assignment_position_id = ANY($1::uuid[])
          AND a.user_position_assignment_status = 'ACTIVE'`,
      [scope.teamPositionIds],
    );
    learningGapCount = Number(r5.rows[0]?.c ?? 0);
  } else if (scope.tenantId) {
    // TENANT / HRMS_MANAGER / BLUEPRINT_MANAGER scope: own-tenant counters.
    const r = await q.query<{
      users: string;
      positions: string;
      ous: string;
      learning_paths: string;
      learning_gaps: string;
    }>(
      `SELECT
         (SELECT count(*) FROM sys.sys_users u WHERE u.user_tenant_id = $1 AND ${personaInForza("u")})::text AS users,
         (SELECT count(*) FROM sys.sys_positions WHERE position_tenant_id = $1 AND position_is_active = true)::text AS positions,
         (SELECT count(*) FROM sys.sys_organization_units WHERE organization_unit_tenant_id = $1)::text AS ous,
         (SELECT count(*) FROM sys.sys_learning_paths WHERE learning_path_tenant_id = $1)::text AS learning_paths,
         (SELECT count(*) FROM sys.sys_learning_gaps WHERE learning_gap_tenant_id = $1)::text AS learning_gaps`,
      [scope.tenantId],
    );
    const row = r.rows[0]!;
    userCount = Number(row.users);
    positionCount = Number(row.positions);
    ouCount = Number(row.ous);
    learningPathCount = Number(row.learning_paths);
    learningGapCount = Number(row.learning_gaps);
  } else {
    // PLATFORM scope: cross-tenant counters.
    const r = await q.query<{
      users: string;
      positions: string;
      ous: string;
      learning_paths: string;
      learning_gaps: string;
    }>(
      `SELECT
         (SELECT count(*) FROM sys.sys_users u WHERE ${personaInForza("u")})::text AS users,
         (SELECT count(*) FROM sys.sys_positions WHERE position_is_active = true)::text AS positions,
         (SELECT count(*) FROM sys.sys_organization_units)::text AS ous,
         (SELECT count(*) FROM sys.sys_learning_paths)::text AS learning_paths,
         (SELECT count(*) FROM sys.sys_learning_gaps)::text AS learning_gaps`,
    );
    const row = r.rows[0]!;
    userCount = Number(row.users);
    positionCount = Number(row.positions);
    ouCount = Number(row.ous);
    learningPathCount = Number(row.learning_paths);
    learningGapCount = Number(row.learning_gaps);
  }

  // Platform-only counters.
  let tenantsCount: number | null = null;
  let blueprintsCount: number | null = null;
  if (scope.isPlatformScope) {
    const r = await q.query<{ tenants: string; blueprints: string }>(
      `SELECT
         (SELECT count(*) FROM sys.sys_tenancies)::text AS tenants,
         (SELECT count(*) FROM sys.sys_blueprint_variants)::text AS blueprints`,
    );
    tenantsCount = Number(r.rows[0]?.tenants ?? 0);
    blueprintsCount = Number(r.rows[0]?.blueprints ?? 0);
  } else if (scope.tenantId && scope.teamPositionIds.length === 0) {
    // D7: non per una catena, il numero e' dell'intero tenant. Tenant-scoped blueprints: count active blueprint activations for this tenant.
    const r = await q.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM sys.sys_blueprint_activations
        WHERE blueprint_activation_tenant_id = $1`,
      [scope.tenantId],
    );
    blueprintsCount = Number(r.rows[0]?.c ?? 0);
  }

  // HRMS_MANAGER+ tenant-scoped: pending compensation recommendations.
  let pendingRecommendations: number | null = null;
  if (scope.tenantId && scope.teamPositionIds.length === 0 && scope.puoVedereRetribuzioni !== false) {
    const r = await q.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM sys.sys_compensation_recommendations
        WHERE compensation_recommendation_tenant_id = $1
          AND compensation_recommendation_signal = 'PROPOSED'`,
      [scope.tenantId],
    );
    pendingRecommendations = Number(r.rows[0]?.c ?? 0);
  }

  return {
    tenants: tenantsCount,
    users: userCount,
    positions: positionCount,
    organizationUnits: ouCount,
    learningPaths: learningPathCount,
    learningGaps: learningGapCount,
    blueprints: blueprintsCount,
    pendingRecommendations,
  };
}

export async function getUpcomingLearningDeadlines(
  q: DbConnector,
  scope: ScopeFilter,
  limit: number,
): Promise<DashboardLearningDeadline[]> {
  const where: string[] = ["lg.learning_gap_severity IN ('HIGH', 'CRITICAL')"];
  const params: unknown[] = [];
  if (scope.tenantId) {
    params.push(scope.tenantId);
    where.push(`lg.learning_gap_tenant_id = $${params.length}`);
  }
  if (scope.teamPositionIds.length > 0) {
    params.push(scope.teamPositionIds);
    where.push(`a.user_position_assignment_position_id = ANY($${params.length}::uuid[])`);
  }
  params.push(limit);
  const limIdx = params.length;

  const r = await q.query<{
    learning_gap_id: string;
    user_id: string;
    user_display_name: string;
    position_id: string | null;
    position_title: string | null;
    skill_id: string | null;
    skill_name: string | null;
    severity: string;
    detected_at: Date;
  }>(
    `SELECT
       lg.learning_gap_id,
       lg.learning_gap_user_id   AS user_id,
       ${cognomeNomeSql('u')} AS user_display_name,
       COALESCE(lg.learning_gap_position_id, a.user_position_assignment_position_id) AS position_id,
       p.position_title,
       lg.learning_gap_skill_id AS skill_id,
       s.skill_name,
       lg.learning_gap_severity AS severity,
       lg.learning_gap_detected_at AS detected_at
     FROM sys.sys_learning_gaps lg
     JOIN sys.sys_users u ON u.user_id = lg.learning_gap_user_id AND u.user_tenant_id = lg.learning_gap_tenant_id
     LEFT JOIN sys.sys_user_position_assignments a
       ON a.user_position_assignment_user_id = lg.learning_gap_user_id
      AND a.user_position_assignment_status = 'ACTIVE'
      AND a.user_position_assignment_kind = 'PRIMARY'
     LEFT JOIN sys.sys_positions p
       ON p.position_id = COALESCE(lg.learning_gap_position_id, a.user_position_assignment_position_id)
     LEFT JOIN sys.sys_skills s
       ON s.skill_id = lg.learning_gap_skill_id
     WHERE ${where.join(" AND ")}
     ORDER BY
       CASE lg.learning_gap_severity WHEN 'CRITICAL' THEN 0 ELSE 1 END,
       lg.learning_gap_detected_at DESC
     LIMIT $${limIdx}`,
    params,
  );

  return r.rows.map((row) => ({
    learningGapId: row.learning_gap_id,
    userId: row.user_id,
    userDisplayName: row.user_display_name,
    positionId: row.position_id,
    positionTitle: row.position_title,
    skillId: row.skill_id,
    skillName: row.skill_name,
    severity: row.severity,
    detectedAt: row.detected_at.toISOString(),
  }));
}

export async function getRecentActivity(
  q: DbConnector,
  scope: ScopeFilter,
  limit: number,
): Promise<DashboardRecentActivity[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (scope.tenantId) {
    params.push(scope.tenantId);
    where.push(`tenant_id = $${params.length}`);
  }
  // D2: nel perimetro di chi guarda (I19: niente delle catene sorelle). Per una catena, le
  // sole posizioni governate e le persone che le occupano oggi.
  let userScope = "";
  let positionScope = "";
  if (scope.teamPositionIds.length > 0) {
    params.push(scope.teamPositionIds);
    const idx = params.length;
    userScope = `AND EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                              WHERE a.user_position_assignment_user_id = u.user_id
                                AND a.user_position_assignment_status = 'ACTIVE'
                                AND a.user_position_assignment_position_id = ANY($${idx}::uuid[]))`;
    positionScope = `AND p.position_id = ANY($${idx}::uuid[])`;
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  params.push(limit);
  const limIdx = params.length;

  const r = await q.query<{
    kind: string;
    occurred_at: Date;
    subject: string;
    resource_id: string;
  }>(
    `WITH events AS (
       SELECT 'USER_CREATED'::text AS kind,
              created_at AS occurred_at,
              -- Solo il soggetto, la persona «Cognome, Nome» (R1): la frase la compone il web nella lingua di chi guarda.
              coalesce(nullif(concat_ws(', ', nullif(user_last_name, ''), nullif(user_first_name, '')), ''), user_display_name) AS subject,
              user_id AS resource_id,
              user_tenant_id AS tenant_id
         FROM sys.sys_users u
        WHERE ${soloPersone("u")} ${userScope}
       UNION ALL
       SELECT 'POSITION_CREATED'::text AS kind,
              created_at AS occurred_at,
              position_title AS subject,
              position_id AS resource_id,
              position_tenant_id AS tenant_id
         FROM sys.sys_positions p
        WHERE TRUE ${positionScope}
     )
     SELECT kind, occurred_at, subject, resource_id
       FROM events
       ${whereSql}
       ORDER BY occurred_at DESC
       LIMIT $${limIdx}`,
    params,
  );

  return r.rows.map((row) => ({
    kind: row.kind as DashboardRecentActivity["kind"],
    occurredAt: row.occurred_at.toISOString(),
    subject: row.subject,
    resourceId: row.resource_id,
  }));
}

/**
 * Il catalogo dei cruscotti con le loro viste e le classi che espongono (#142 F3a).
 *
 * UNA query sola, non N+1: le famiglie sono otto e le viste ventisette, ma il numero è
 * destinato a crescere e un `SELECT` per cruscotto diventerebbe una lista di chiamate in
 * un ciclo — il difetto che non si vede finché il catalogo è piccolo.
 *
 * L'ordinamento è quello DICHIARATO nel modello (`dashboard_order`, `dashboard_block_order`),
 * non alfabetico: l'ordine con cui i cruscotti si presentano è una decisione di prodotto
 * scritta nella migrazione, e il repository la rispetta invece di rifarla.
 */
export async function caricaCatalogoCruscotti(q: DbConnector): Promise<CruscottoRiga[]> {
  const r = await q.query<CruscottoRiga>(
    `SELECT d.dashboard_code            AS code,
            d.dashboard_name            AS name,
            d.dashboard_route           AS route,
            d.dashboard_permission_code AS permission_code,
            d.dashboard_order           AS ord,
            d.dashboard_is_active       AS is_active,
            coalesce(
              json_agg(
                json_build_object(
                  'code',        b.dashboard_block_code,
                  'name',        b.dashboard_block_name,
                  'order',       b.dashboard_block_order,
                  'dataClasses', coalesce(c.classi, '{}')
                )
                ORDER BY b.dashboard_block_order, b.dashboard_block_code
              ) FILTER (WHERE b.dashboard_block_id IS NOT NULL),
              '[]'
            ) AS blocks
       FROM sys.sys_dashboards d
       LEFT JOIN sys.sys_dashboard_blocks b
              ON b.dashboard_id = d.dashboard_id AND b.dashboard_block_is_active
       LEFT JOIN LATERAL (
              SELECT array_agg(x.data_class ORDER BY x.data_class) AS classi
                FROM sys.sys_dashboard_block_data_classes x
               WHERE x.dashboard_block_id = b.dashboard_block_id
            ) c ON true
      GROUP BY d.dashboard_id, d.dashboard_code, d.dashboard_name, d.dashboard_route,
               d.dashboard_permission_code, d.dashboard_order, d.dashboard_is_active
      ORDER BY d.dashboard_order, d.dashboard_code`,
  );
  return r.rows;
}

export interface CruscottoRiga {
  code: string;
  name: string;
  route: string;
  permission_code: string | null;
  ord: number;
  is_active: boolean;
  blocks: { code: string; name: string; order: number; dataClasses: string[] }[];
}

/**
 * Le posizioni nel perimetro ORGANIZZATIVO dell'attore (#142 F2).
 *
 * SI CHIAMAVA `findOwnedPositionIds` E PERCORREVA L'ALBERO SBAGLIATO. Selezionava le
 * posizioni di cui l'attore e' `position_owner_user_id`, cioe' l'albero delle POSIZIONI,
 * mentre ADR-0036 fissa canonico quello delle UNITA' (`organization_unit_parent_id` +
 * `organization_unit_manager_user_id`). Era un residuo di #99 F3 in un punto che F3 non
 * aveva toccato, e non era locale a questo modulo: la funzione ha TRE consumatori di
 * produzione — `dashboard`, `analytics`, `insights` — che percio' calcolavano tutti e tre
 * il perimetro sull'albero non canonico. Correggerla qui li corregge insieme; correggerne
 * uno solo avrebbe dato a una stessa persona due perimetri diversi su due pagine, che e'
 * peggio di un perimetro sbagliato ma coerente.
 *
 * ⚠ La firma NON cambia — restituisce ancora id di POSIZIONE — apposta: i tre repository
 * filtrano per `position_id`, e cambiare anche quello avrebbe trasformato una correzione di
 * perimetro in una riscrittura di tre moduli. Cambia da DOVE vengono gli id.
 *
 * `I19` (principio della catena) e' la ragione della ricorsione: chi e' a capo di una catena
 * vede tutto cio' che le sta sotto, a ogni livello, e niente delle catene sorelle. `UNION`
 * (non `UNION ALL`) come in `orgSubtreeUserIds`: un ciclo malformato dedup-a e la ricorsione
 * termina invece di avvitarsi.
 */
export async function posizioniNelPerimetroOrganizzativo(
  q: DbConnector,
  actorUserId: string,
): Promise<string[]> {
  const r = await q.query<{ position_id: string }>(
    `WITH RECURSIVE mie_unita AS (
       SELECT o.organization_unit_id AS ou_id
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_manager_user_id = $1
          AND o.organization_unit_is_active
     ),
     sottoalbero AS (
       SELECT ou_id FROM mie_unita
       UNION
       SELECT o.organization_unit_id
         FROM sys.sys_organization_units o
         JOIN sottoalbero s ON o.organization_unit_parent_id = s.ou_id
        WHERE o.organization_unit_is_active
     )
     SELECT DISTINCT p.position_id
       FROM sys.sys_positions p
       JOIN sottoalbero s ON s.ou_id = p.position_organization_unit_id
      WHERE p.position_is_active = true`,
    [actorUserId],
  );
  return r.rows.map((x) => x.position_id);
}

/**
 * Le **unità** che l'attore governa, in cascata (#142 F3b).
 *
 * Gemella di `posizioniNelPerimetroOrganizzativo`, e gira sullo **stesso** albero — quello
 * delle unità, `organization_unit_parent_id` + `organization_unit_manager_user_id`, che
 * ADR-0036 (I16) dichiara fonte canonica del perimetro gerarchico. La differenza è cosa
 * restituisce: là le posizioni incardinate, qui le unità stesse, perché i contenuti dei
 * cruscotti si aggregano per unità e passare dalle posizioni costringerebbe ogni query a
 * risalire indietro.
 *
 * Vuoto significa «non governa una catena», e chi chiama lo interpreta come «l'intero
 * tenant» solo quando il tier lo autorizza — mai come «niente», che è il difetto #119:
 * una pagina che dice «non hai dati» quando la verità è «non ho saputo collocarti».
 */
export async function unitaNelPerimetroOrganizzativo(
  q: DbConnector,
  actorUserId: string,
): Promise<string[]> {
  const r = await q.query<{ ou_id: string }>(
    `WITH RECURSIVE mie_unita AS (
       SELECT o.organization_unit_id AS ou_id
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_manager_user_id = $1
          AND o.organization_unit_is_active
     ),
     sottoalbero AS (
       SELECT ou_id FROM mie_unita
       UNION
       SELECT o.organization_unit_id
         FROM sys.sys_organization_units o
         JOIN sottoalbero s ON o.organization_unit_parent_id = s.ou_id
        WHERE o.organization_unit_is_active
     )
     SELECT DISTINCT ou_id FROM sottoalbero`,
    [actorUserId],
  );
  return r.rows.map((x) => x.ou_id);
}

/**
 * Trend entities, contati alla DATA DI COMPETENZA (giro 1 del ragionamento, G1-6, 8/12/2026).
 * Prima la serie contava le righe per data di CARICAMENTO (`created_at`): dopo un'importazione la
 * tendenza era sempre 0%. Ora ogni settimana conta ciò che era in essere alla sua fine: persone
 * assunte e non ancora cessate, posizioni e unità valide. I percorsi formativi (un catalogo) e i
 * divari formativi (data di rilevazione non verificata) non hanno più una tendenza.
 * `presente` è la condizione su una riga `t` alla data DATA (fine della settimana).
 */
const TREND_ENTITIES: ReadonlyArray<{
  key: DashboardTrendKey;
  table: string;
  tenantColumn: string;
  presente: string;
}> = [
  {
    key: "users", table: "sys.sys_users", tenantColumn: "user_tenant_id",
    presente: `t.user_type IS DISTINCT FROM 'SERVICE' AND EXISTS (
      SELECT 1 FROM sys.sys_user_employment e
       WHERE e.user_employment_user_id = t.user_id
         AND e.user_employment_hire_date <= DATA
         AND (e.user_employment_termination_date IS NULL OR e.user_employment_termination_date > DATA))`,
  },
  {
    key: "positions", table: "sys.sys_positions", tenantColumn: "position_tenant_id",
    presente: `t.position_effective_from <= DATA AND (t.position_effective_to IS NULL OR t.position_effective_to > DATA)`,
  },
  {
    key: "organizationUnits", table: "sys.sys_organization_units", tenantColumn: "organization_unit_tenant_id",
    presente: `t.organization_unit_effective_from <= DATA AND (t.organization_unit_effective_to IS NULL OR t.organization_unit_effective_to > DATA)`,
  },
];

function trendDelta(current: number, previousWeek: number): {
  deltaPct: number | null;
  direction: DashboardTrend["direction"];
} {
  if (current === previousWeek) return { deltaPct: 0, direction: "flat" };
  // Giro 1 del ragionamento (G1-14): da zero non c'è una percentuale. Prima si scriveva +100%,
  // un numero inventato; ora la variazione «non si sa» e la pagina non la mostra.
  if (previousWeek === 0) return { deltaPct: null, direction: "up" };
  const pct = ((current - previousWeek) / previousWeek) * 100;
  return { deltaPct: Math.round(pct * 10) / 10, direction: current > previousWeek ? "up" : "down" };
}

/**
 * Weekly cumulative count series per trend entity (oldest→newest), derived from
 * real timestamps. PLATFORM = no tenant filter; TENANT = tenant-filtered. TEAM
 * scope returns [] (no fabricated team-disaggregated history).
 */
export async function getDashboardTrends(
  q: DbConnector,
  scope: ScopeFilter,
  weeks: number,
): Promise<DashboardTrend[]> {
  if (scope.teamPositionIds.length > 0) return [];

  const out: DashboardTrend[] = [];
  for (const e of TREND_ENTITIES) {
    // $1 = number of weekly buckets; $2 = tenantId (only when tenant-scoped).
    const params: unknown[] = [weeks];
    let tenantClause = "";
    if (scope.tenantId) {
      params.push(scope.tenantId);
      tenantClause = `AND t.${e.tenantColumn} = $${params.length}`;
    }
    // La fine di ogni settimana (domenica), l'ultima è oggi: la serie dice quanti erano in essere.
    const presente = e.presente.replaceAll("DATA", "wk.d");
    const r = await q.query<{ c: number }>(
      `WITH wk AS (
         SELECT least((w + interval '6 days')::date, ${OGGI_A_ROMA_SQL}) AS d
           FROM generate_series(
             date_trunc('week', ${OGGI_A_ROMA_SQL}::timestamp) - ($1::int - 1) * interval '1 week',
             date_trunc('week', ${OGGI_A_ROMA_SQL}::timestamp),
             interval '1 week'
           ) AS w
       )
       SELECT (SELECT count(*) FROM ${e.table} t WHERE ${presente} ${tenantClause})::int AS c
         FROM wk
        ORDER BY wk.d`,
      params,
    );
    const series = r.rows.map((row) => Number(row.c));
    const current = series.length > 0 ? series[series.length - 1]! : 0;
    const previousWeek = series.length >= 2 ? series[series.length - 2]! : current;
    const { deltaPct, direction } = trendDelta(current, previousWeek);
    out.push({ key: e.key, current, previousWeek, deltaPct, direction, series, weeks });
  }
  return out;
}
