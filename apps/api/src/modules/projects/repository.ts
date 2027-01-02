/**
 * apps/api/src/modules/projects/repository.ts
 * SQL parametrizzato grezzo su sys.sys_projects + sys.sys_project_members (`#143` F4).
 *
 * ⚠ Nessun `leadUserId` in nessuna query, ed e' voluto: il capo di un progetto e'
 * un'APPARTENENZA con `project_member_role = 'LEAD'` (F2, mig `000363`). Una colonna che
 * duplicasse quel fatto ricreerebbe le due divergenze che F2 ha misurato e sciolto.
 */
import type { Pool, PoolClient } from "pg";

import type {
  Project,
  ProjectCreateBody,
  ProjectMember,
  ProjectUpdateBody,
} from "@heuresys/shared";
import { OGGI_A_ROMA_SQL, toDateOnly } from "../../lib/date-only.js";
import { personaInForza } from "../../lib/scope/persone.js";

type Eseguibile = Pool | PoolClient;

/** Le colonne del progetto piu' il conteggio dei membri CORRENTI (finestra che copre oggi):
 *  contare anche le appartenenze chiuse direbbe quante persone sono passate, non quante ci
 *  lavorano — due domande diverse, e questa e' la seconda. */
const COLONNE = `
  p.project_id, p.project_tenant_id, p.project_code, p.project_name,
  p.project_purpose, p.project_objective, p.project_organization_unit_id,
  p.project_status, p.project_starts_on, p.project_ends_on,
  p.project_progress_pct, p.project_origin_team_id, p.project_metadata,
  p.created_at, p.updated_at,
  (SELECT count(*) FROM sys.sys_project_members m
    WHERE m.project_member_project_id = p.project_id
      AND m.project_member_starts_on <= ${OGGI_A_ROMA_SQL}
      AND (m.project_member_ends_on IS NULL OR m.project_member_ends_on >= ${OGGI_A_ROMA_SQL})
  )::int AS member_count`;

interface RigaProgetto {
  project_id: string;
  project_tenant_id: string;
  project_code: string;
  project_name: string;
  project_purpose: string | null;
  project_objective: string | null;
  project_organization_unit_id: string | null;
  project_status: string;
  project_starts_on: Date | string | null;
  project_ends_on: Date | string | null;
  project_progress_pct: string | number | null;
  project_origin_team_id: string | null;
  project_metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  member_count: number;
}

function mappa(r: RigaProgetto): Project {
  return {
    projectId: r.project_id,
    tenantId: r.project_tenant_id,
    code: r.project_code,
    name: r.project_name,
    purpose: r.project_purpose,
    objective: r.project_objective,
    organizationUnitId: r.project_organization_unit_id,
    status: r.project_status as Project["status"],
    startsOn: toDateOnly(r.project_starts_on),
    endsOn: toDateOnly(r.project_ends_on),
    // `numeric` torna stringa dal driver pg: senza questa conversione lo schema Zod
    // rifiuterebbe un valore che il database ha scritto correttamente.
    progressPct: r.project_progress_pct === null ? null : Number(r.project_progress_pct),
    originTeamId: r.project_origin_team_id,
    metadata: r.project_metadata,
    memberCount: r.member_count,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

export interface FiltroProgetti {
  tenantId?: string;
  /** Restringe ai progetti di cui questa persona e' membro: e' l'asse funzionale. */
  memberUserId?: string;
  status?: string;
  current?: boolean;
  limit: number;
  offset: number;
}

export async function listProjects(
  db: Eseguibile,
  f: FiltroProgetti,
): Promise<{ items: Project[]; total: number }> {
  const dove: string[] = [];
  const val: unknown[] = [];
  if (f.tenantId !== undefined) {
    val.push(f.tenantId);
    dove.push(`p.project_tenant_id = $${val.length}`);
  }
  if (f.memberUserId !== undefined) {
    val.push(f.memberUserId);
    dove.push(`EXISTS (SELECT 1 FROM sys.sys_project_members m
                        WHERE m.project_member_project_id = p.project_id
                          AND m.project_member_user_id = $${val.length}
                          AND m.project_member_starts_on <= ${OGGI_A_ROMA_SQL}
                          AND (m.project_member_ends_on IS NULL
                               OR m.project_member_ends_on >= ${OGGI_A_ROMA_SQL}))`);
  }
  if (f.status !== undefined) {
    val.push(f.status);
    dove.push(`p.project_status = $${val.length}`);
  }
  if (f.current === true) {
    dove.push(`(p.project_starts_on IS NULL OR p.project_starts_on <= ${OGGI_A_ROMA_SQL})
               AND (p.project_ends_on IS NULL OR p.project_ends_on >= ${OGGI_A_ROMA_SQL})`);
  }
  const clausola = dove.length ? `WHERE ${dove.join(" AND ")}` : "";

  const conteggio = await db.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM sys.sys_projects p ${clausola}`, val);

  val.push(f.limit, f.offset);
  const righe = await db.query<RigaProgetto>(
    `SELECT ${COLONNE} FROM sys.sys_projects p ${clausola}
      ORDER BY p.project_name ASC
      LIMIT $${val.length - 1} OFFSET $${val.length}`, val);

  return { items: righe.rows.map(mappa), total: Number(conteggio.rows[0]?.n ?? 0) };
}

export async function findProjectById(db: Eseguibile, id: string): Promise<Project | null> {
  const r = await db.query<RigaProgetto>(
    `SELECT ${COLONNE} FROM sys.sys_projects p WHERE p.project_id = $1`, [id]);
  const riga = r.rows[0];
  return riga ? mappa(riga) : null;
}

export async function findProjectByCode(
  db: Eseguibile, tenantId: string, code: string,
): Promise<Project | null> {
  const r = await db.query<RigaProgetto>(
    `SELECT ${COLONNE} FROM sys.sys_projects p
      WHERE p.project_tenant_id = $1 AND p.project_code = $2`, [tenantId, code]);
  const riga = r.rows[0];
  return riga ? mappa(riga) : null;
}

export async function loadProjectMembers(db: Eseguibile, id: string): Promise<ProjectMember[]> {
  const r = await db.query<{
    project_member_id: string;
    project_member_user_id: string;
    project_member_role: string;
    email: string | null;
    full_name: string | null;
    project_member_starts_on: Date | string;
    project_member_ends_on: Date | string | null;
    is_current: boolean;
    is_last_day: boolean;
  }>(
    `SELECT m.project_member_id, m.project_member_user_id, m.project_member_role,
            u.user_email AS email,
            COALESCE(nullif(concat_ws(', ', nullif(trim(u.user_last_name), ''), nullif(trim(u.user_first_name), '')), ''), nullif(trim(u.user_display_name), '')) AS full_name,
            m.project_member_starts_on, m.project_member_ends_on,
            (m.project_member_starts_on <= ${OGGI_A_ROMA_SQL}
             AND (m.project_member_ends_on IS NULL
                  OR m.project_member_ends_on >= ${OGGI_A_ROMA_SQL})) AS is_current,
            m.project_member_ends_on IS NOT DISTINCT FROM ${OGGI_A_ROMA_SQL} AS is_last_day
       FROM sys.sys_project_members m
       LEFT JOIN sys.sys_users u ON u.user_id = m.project_member_user_id
      WHERE m.project_member_project_id = $1
      ORDER BY (m.project_member_role = 'LEAD') DESC, full_name ASC NULLS LAST /* S-09: «Cognome, Nome» */`, [id]);

  return r.rows.map((x) => ({
    memberId: x.project_member_id,
    userId: x.project_member_user_id,
    role: x.project_member_role as ProjectMember["role"],
    email: x.email,
    fullName: x.full_name,
    startsOn: toDateOnly(x.project_member_starts_on) ?? "",
    endsOn: toDateOnly(x.project_member_ends_on),
    isCurrent: x.is_current,
    isLastDay: x.is_last_day,
  }));
}

/** Se questa persona partecipa ADESSO al progetto (finestra aperta): e' il predicato
 *  dell'asse funzionale, e un'appartenenza chiusa non lo soddisfa. */
export async function userInProject(
  db: Eseguibile, projectId: string, userId: string,
): Promise<boolean> {
  const r = await db.query(
    `SELECT 1 FROM sys.sys_project_members
      WHERE project_member_project_id = $1 AND project_member_user_id = $2
        AND project_member_starts_on <= ${OGGI_A_ROMA_SQL}
        AND (project_member_ends_on IS NULL OR project_member_ends_on >= ${OGGI_A_ROMA_SQL})
      LIMIT 1`, [projectId, userId]);
  return r.rowCount === 1;
}

/** Se questa persona GUIDA il progetto. Il capo si legge dall'appartenenza: non esiste nessuna
 *  colonna da interrogare, ed e' la decisione di F2. Un capo non ha una scadenza: se finisce oggi e'
 *  perche' qualcuno lo ha appena tolto. Vede il progetto fino a mezzanotte, come chiunque ne esce, ma
 *  non lo gestisce piu', o ribalterebbe la decisione che lo riguarda. */
export async function userLeadsProject(
  db: Eseguibile, projectId: string, userId: string,
): Promise<boolean> {
  const r = await db.query(
    `SELECT 1 FROM sys.sys_project_members
      WHERE project_member_project_id = $1 AND project_member_user_id = $2
        AND project_member_role = 'LEAD'
        AND project_member_starts_on <= ${OGGI_A_ROMA_SQL}
        AND (project_member_ends_on IS NULL OR project_member_ends_on > ${OGGI_A_ROMA_SQL})
      LIMIT 1`, [projectId, userId]);
  return r.rowCount === 1;
}

export async function insertProject(
  db: Eseguibile, tenantId: string, body: ProjectCreateBody, actorId: string,
): Promise<string> {
  const r = await db.query<{ project_id: string }>(
    `INSERT INTO sys.sys_projects
       (project_tenant_id, project_code, project_name, project_purpose, project_objective,
        project_organization_unit_id, project_status, project_starts_on, project_ends_on,
        project_metadata, created_by, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,coalesce($7,'ACTIVE'),$8,$9,coalesce($10,'{}'::jsonb),$11,$11)
     RETURNING project_id`,
    [tenantId, body.code, body.name, body.purpose ?? null, body.objective ?? null,
     body.organizationUnitId ?? null, body.status ?? null,
     body.startsOn ?? null, body.endsOn ?? null,
     body.metadata ? JSON.stringify(body.metadata) : null, actorId]);
  return r.rows[0]!.project_id;
}

export async function updateProject(
  db: Eseguibile, id: string, body: ProjectUpdateBody, actorId: string,
): Promise<void> {
  // `coalesce($n, colonna)` invece di comporre la SET a pezzi: il body e' parziale, e questa
  // forma lascia intatto cio' che non e' stato mandato senza costruire SQL variabile.
  // ⚠ Conseguenza dichiarata: un campo non si puo' riportare a NULL da qui. Nessuno dei
  // campi tocca una decisione, quindi il caso non serve; se servisse, va una rotta sua.
  await db.query(
    `UPDATE sys.sys_projects
        SET project_name = coalesce($2, project_name),
            project_purpose = coalesce($3, project_purpose),
            project_objective = coalesce($4, project_objective),
            project_organization_unit_id = coalesce($5, project_organization_unit_id),
            project_status = coalesce($6, project_status),
            project_starts_on = coalesce($7, project_starts_on),
            project_ends_on = coalesce($8, project_ends_on),
            project_metadata = coalesce($9, project_metadata),
            updated_at = now(), updated_by = $10
      WHERE project_id = $1`,
    [id, body.name ?? null, body.purpose ?? null, body.objective ?? null,
     body.organizationUnitId ?? null, body.status ?? null,
     body.startsOn ?? null, body.endsOn ?? null,
     body.metadata ? JSON.stringify(body.metadata) : null, actorId]);
}

export async function updateProgress(
  db: Eseguibile, id: string, pct: number, actorId: string,
): Promise<void> {
  await db.query(
    `UPDATE sys.sys_projects
        SET project_progress_pct = $2, updated_at = now(), updated_by = $3
      WHERE project_id = $1`, [id, pct, actorId]);
}

/** Un altro capo la cui finestra si accavalla con quella chiesta, o `null`. Chi finisce il giorno in
 *  cui il nuovo comincia non si accavalla: si toglie il capo vecchio e si nomina il nuovo lo stesso
 *  giorno. L'indice unico del database vede solo due capi senza fine. */
export async function altroCapo(
  db: Eseguibile, projectId: string, userId: string, startsOn: string, endsOn: string | null,
): Promise<string | null> {
  const r = await db.query<{ project_member_user_id: string }>(
    `SELECT project_member_user_id FROM sys.sys_project_members
      WHERE project_member_project_id = $1 AND project_member_user_id <> $2 AND project_member_role = 'LEAD'
        AND (project_member_ends_on IS NULL OR project_member_ends_on > $3::date)
        AND ($4::date IS NULL OR project_member_starts_on < $4::date)
      LIMIT 1`, [projectId, userId, startsOn, endsOn]);
  return r.rows[0]?.project_member_user_id ?? null;
}

/** Ferma le altre scritture sui membri di questo progetto finché la transazione non finisce, e dice
 *  che giorno è a Roma. */
export async function bloccaMembri(db: Eseguibile, projectId: string): Promise<string> {
  const r = await db.query<{ oggi: string }>(
    `SELECT to_char(${OGGI_A_ROMA_SQL}, 'YYYY-MM-DD') AS oggi FROM sys.sys_projects WHERE project_id = $1 FOR UPDATE`, [projectId]);
  return r.rows[0]!.oggi;
}

export interface Appartenenza { memberId: string; role: string; startsOn: string; endsOn: string | null; toltaOggi: boolean }

/** L'appartenenza non ancora finita di una persona, in corso o futura: la prima che comincia. Se i
 *  dati ne portano due, quella che finisce oggi viene per ultima. */
export async function appartenenzaAperta(
  db: Eseguibile, projectId: string, userId: string,
): Promise<Appartenenza | null> {
  const r = await db.query<Appartenenza>(
    `SELECT project_member_id AS "memberId", project_member_role AS role,
            to_char(project_member_starts_on, 'YYYY-MM-DD') AS "startsOn",
            to_char(project_member_ends_on, 'YYYY-MM-DD') AS "endsOn",
            project_member_metadata ->> 'toltaIl' IS NOT DISTINCT FROM to_char(${OGGI_A_ROMA_SQL}, 'YYYY-MM-DD') AS "toltaOggi"
       FROM sys.sys_project_members
      WHERE project_member_project_id = $1 AND project_member_user_id = $2
        AND (project_member_ends_on IS NULL OR project_member_ends_on >= ${OGGI_A_ROMA_SQL})
      ORDER BY project_member_ends_on IS NOT DISTINCT FROM ${OGGI_A_ROMA_SQL}, project_member_starts_on, project_member_id
      LIMIT 1`, [projectId, userId]);
  return r.rows[0] ?? null;
}

/**
 * Scrive l'appartenenza: aggiorna quella aperta se c'e' (`memberId`), altrimenti ne apre una.
 *
 * ⚠ NIENTE `ON CONFLICT`, e non e' una svista: misurato sullo schema vivo il 2026-09-09,
 * `sys_project_members` **non ha** un vincolo unico su (progetto, persona). Ne ha uno
 * PARZIALE, `sys_project_members_one_open_lead_idx`, che impone **un solo LEAD aperto per
 * progetto**. Che le scritture non si accavallino lo garantisce `bloccaMembri`, nella
 * transazione del chiamante.
 */
export async function scriviMembro(
  db: Eseguibile, projectId: string, userId: string, tenantId: string,
  m: { memberId: string | null; role: string; startsOn: string; endsOn: string | null }, actorId: string,
): Promise<void> {
  if (m.memberId) {
    await db.query(
      `UPDATE sys.sys_project_members
          SET project_member_role = $2, project_member_starts_on = $3, project_member_ends_on = $4,
              project_member_metadata = project_member_metadata - 'toltaIl',
              updated_at = now(), updated_by = $5
        WHERE project_member_id = $1`,
      [m.memberId, m.role, m.startsOn, m.endsOn, actorId]);
    return;
  }
  await db.query(
    `INSERT INTO sys.sys_project_members
       (project_member_project_id, project_member_user_id, project_member_tenant_id,
        project_member_role, project_member_starts_on, project_member_ends_on,
        created_by, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$7)`,
    [projectId, userId, tenantId, m.role, m.startsOn, m.endsOn, actorId]);
}

/** Se la persona è in forza presso questo cliente: nessuno entra in un progetto di un altro (I5), e
 *  chi è uscito non può lavorarci. Per guidarlo serve anche un'utenza attiva: chi è sospeso non entra. */
export async function personaDelCliente(db: Eseguibile, userId: string, tenantId: string, guida: boolean): Promise<boolean> {
  const r = await db.query(
    `SELECT 1 FROM sys.sys_users u WHERE u.user_id = $1 AND u.user_tenant_id = $2 AND ${personaInForza("u")}
        AND (NOT $3 OR u.user_status = 'ACTIVE')`, [userId, tenantId, guida]);
  return r.rowCount === 1;
}

/** Chiude l'appartenenza invece di cancellarla: la finestra temporale esiste per sapere
 *  «chi c'era quando», e una DELETE butterebbe via proprio quel dato (F2). `toltaIl` distingue chi è stato
 *  tolto oggi da chi aveva oggi come ultimo giorno previsto: la data è la stessa, la decisione no. */
export async function closeMember(
  db: Eseguibile, projectId: string, userId: string, actorId: string,
): Promise<boolean> {
  const r = await db.query(
    `UPDATE sys.sys_project_members
        SET project_member_ends_on = ${OGGI_A_ROMA_SQL}, updated_at = now(), updated_by = $3,
            project_member_metadata = project_member_metadata || jsonb_build_object('toltaIl', to_char(${OGGI_A_ROMA_SQL}, 'YYYY-MM-DD'))
      WHERE project_member_project_id = $1 AND project_member_user_id = $2
        AND project_member_starts_on <= ${OGGI_A_ROMA_SQL}
        AND (project_member_ends_on IS NULL OR project_member_ends_on >= ${OGGI_A_ROMA_SQL})
        AND project_member_metadata ->> 'toltaIl' IS DISTINCT FROM to_char(${OGGI_A_ROMA_SQL}, 'YYYY-MM-DD')`,
    [projectId, userId, actorId]);
  return (r.rowCount ?? 0) > 0;
}
