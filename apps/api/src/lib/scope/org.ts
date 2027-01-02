/**
 * apps/api/src/lib/scope/org.ts — F0 of the two-axis authorization model (ADR-0027).
 *
 * The ORGANIZATIONAL axis: the org-chart reports-to chain, traversed TRANSITIVELY
 * (the old `getManagerTeamUserIds` walked it one hop only). This is the axis that
 * gates SENSITIVE personal data (I18/I20): a user may see another user's
 * PERSONAL/COMPENSATION/SKILL/EVALUATION data only if that user is in their
 * organizational sub-tree.
 *
 * FONTE DELLA CATENA — #99 F3 (2026-08-14). Era `sys_positions.position_reports_to_position_id`,
 * l'albero delle POSIZIONI. ADR-0036 dichiara canonico l'albero delle UNITÀ
 * (`organization_unit_parent_id` + `organization_unit_manager_user_id`): il perimetro
 * gerarchico dice *su quali persone*, e chi dirige un'unità dirige il suo sottoalbero (I19).
 *
 * MISURATO PRIMA DI CAMBIARE, sui dati reali (2026-08-14, 161 attori, 43 unità attive):
 * i due alberi producono **lo stesso identico perimetro** — 649 accessi prima, 649 dopo,
 * 0 guadagnati, 0 persi, 161 attori su 161 invariati. Il passaggio non allarga e non
 * restringe l'accesso di nessuno: allinea la fonte alla definizione.
 *
 * Conseguenza sulla PROVA: un test comportamentale sui dati di oggi sarebbe verde con
 * entrambi gli alberi, cioè non proverebbe nulla. La verifica di F3 inietta una divergenza
 * in transazione (sposta il riporto di una POSIZIONE senza toccare l'unità) e pretende che
 * il perimetro NON si muova — se seguisse ancora le posizioni, si muoverebbe.
 *
 * `UNION` (non UNION ALL) così un ciclo malformato nell'albero dedup-a e la ricorsione
 * termina invece di avvitarsi.
 */

import type { Pool, PoolClient } from "pg";

export type DbConnector = Pool | PoolClient;

/**
 * User ids in the actor's organizational sub-tree — their transitive reports — INCLUDING self.
 * This is the allow-list for reading another user's SENSITIVE data (the cardinal rule, I18/I20):
 * `target ∈ orgSubtreeUserIds(actor)` ⟺ actor may see target's sensitive data via the org axis.
 * Self is always present even when the actor holds no position.
 */
export async function orgSubtreeUserIds(q: DbConnector, actorUserId: string): Promise<string[]> {
  const res = await q.query<{ user_id: string }>(
    `WITH RECURSIVE my_units AS (
       -- le unità che l'attore dirige in prima persona
       SELECT o.organization_unit_id AS ou_id
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_manager_user_id = $1
          AND o.organization_unit_is_active
     ),
     subtree AS (
       SELECT ou_id FROM my_units
       UNION
       SELECT o.organization_unit_id
         FROM sys.sys_organization_units o
         JOIN subtree s ON o.organization_unit_parent_id = s.ou_id
        WHERE o.organization_unit_is_active
     )
     SELECT DISTINCT upa.user_position_assignment_user_id AS user_id
       FROM sys.sys_user_position_assignments upa
       JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
       JOIN subtree s ON s.ou_id = p.position_organization_unit_id
      WHERE upa.user_position_assignment_status = 'ACTIVE'
     UNION
     SELECT $1::uuid`,
    [actorUserId],
  );
  return res.rows.map((r) => r.user_id);
}

/**
 * Organization unit ids in the actor's sub-tree — the units they directly manage PLUS every
 * descendant unit, transitively. Same recursion as {@link orgSubtreeUserIds}, stopped one step
 * earlier (before joining to position assignments): useful when the gated resource belongs to a
 * UNIT (mandato K, R-4: a job requisition hangs off a position, which hangs off a unit — not off
 * a person), not to a person directly. Empty array = the actor manages no unit.
 */
export async function orgSubtreeUnitIds(q: DbConnector, actorUserId: string): Promise<string[]> {
  const res = await q.query<{ ou_id: string }>(
    `WITH RECURSIVE my_units AS (
       SELECT o.organization_unit_id AS ou_id
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_manager_user_id = $1
          AND o.organization_unit_is_active
     ),
     subtree AS (
       SELECT ou_id FROM my_units
       UNION
       SELECT o.organization_unit_id
         FROM sys.sys_organization_units o
         JOIN subtree s ON o.organization_unit_parent_id = s.ou_id
        WHERE o.organization_unit_is_active
     )
     SELECT ou_id::text AS ou_id FROM subtree`,
    [actorUserId],
  );
  return res.rows.map((r) => r.ou_id);
}

/**
 * User ids ABOVE the given user in the org chart — their transitive managers (NOT including self).
 * The mirror of {@link orgSubtreeUserIds}; useful for "who may see MY sensitive data".
 */
export async function orgAncestorUserIds(q: DbConnector, userId: string): Promise<string[]> {
  const res = await q.query<{ user_id: string }>(
    `WITH RECURSIVE my_units AS (
       -- le unità in cui la persona è incardinata dalla sua posizione
       SELECT p.position_organization_unit_id AS ou_id
         FROM sys.sys_user_position_assignments upa
         JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
        WHERE upa.user_position_assignment_user_id = $1
          AND upa.user_position_assignment_status = 'ACTIVE'
          AND p.position_organization_unit_id IS NOT NULL
     ),
     ancestors AS (
       -- la propria unità inclusa: chi la dirige sta sopra di me anche se siamo nella stessa
       SELECT ou_id FROM my_units
       UNION
       SELECT o.organization_unit_parent_id
         FROM sys.sys_organization_units o
         JOIN ancestors a ON o.organization_unit_id = a.ou_id
        WHERE o.organization_unit_parent_id IS NOT NULL
     )
     SELECT DISTINCT o.organization_unit_manager_user_id AS user_id
       FROM sys.sys_organization_units o
       JOIN ancestors a ON a.ou_id = o.organization_unit_id
      WHERE o.organization_unit_manager_user_id IS NOT NULL
        AND o.organization_unit_manager_user_id <> $1
        AND o.organization_unit_is_active`,
    [userId],
  );
  return res.rows.map((r) => r.user_id);
}

/* ── ADR-0069 D2 — il CAPO di una persona, uno solo ─────────────────────────── */

/**
 * La risalita che trova il capo: il responsabile dell'unità di partenza; se manca, non è una persona
 * attiva o è fra gli esclusi, quello dell'unità madre, e così via. `partenze` è una SELECT con tre
 * colonne: chiave (text), unità (uuid), persone escluse (uuid[]). Una riga per chiave, solo se il capo c'è.
 */
const risalitaAlCapo = (partenze: string): string => `
  WITH RECURSIVE partenze(chiave, ou, esclusi) AS (${partenze}),
  su AS (
    SELECT chiave, ou, esclusi, 0 AS depth FROM partenze
    UNION ALL
    SELECT su.chiave, o.organization_unit_parent_id, su.esclusi, su.depth + 1
      FROM su JOIN sys.sys_organization_units o ON o.organization_unit_id = su.ou
     WHERE o.organization_unit_parent_id IS NOT NULL AND su.depth < 64
  )
  SELECT DISTINCT ON (su.chiave) su.chiave, o.organization_unit_manager_user_id::text AS capo
    FROM su
    JOIN sys.sys_organization_units o ON o.organization_unit_id = su.ou AND o.organization_unit_is_active
    JOIN sys.sys_users u ON u.user_id = o.organization_unit_manager_user_id AND u.user_status = 'ACTIVE'
   WHERE NOT (o.organization_unit_manager_user_id = ANY(su.esclusi))
   ORDER BY su.chiave, su.depth`;

/** Chi dirige l'unità, o quella più vicina salendo, escludendo `esclusi`; solo persone attive. */
export async function capoDellUnita(q: DbConnector, unitId: string, esclusi: string[]): Promise<string | null> {
  const r = await q.query<{ capo: string }>(risalitaAlCapo("SELECT 'unita'::text, $1::uuid, $2::uuid[]"), [unitId, esclusi]);
  return r.rows[0]?.capo ?? null;
}

/**
 * Il capo di ogni persona chiesta (ADR-0069 D2): il responsabile dell'unità della sua posizione
 * primaria attiva; se è lei stessa la responsabile, quello dell'unità madre. Chi non ha un capo (il
 * vertice) o non ha una posizione non è nella mappa. È la catena del perimetro ({@link orgSubtreeUserIds}):
 * il capo può sempre leggere la persona. L'albero delle posizioni non decide il capo: descrive i
 * riporti e regola la delega ({@link delegationChainUserIds}).
 */
export async function capiDellePersone(q: DbConnector, userIds: readonly string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const r = await q.query<{ chiave: string; capo: string }>(
    risalitaAlCapo(`
      SELECT DISTINCT ON (a.user_position_assignment_user_id)
             a.user_position_assignment_user_id::text, p.position_organization_unit_id,
             ARRAY[a.user_position_assignment_user_id]
        FROM sys.sys_user_position_assignments a
        JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
       WHERE a.user_position_assignment_user_id = ANY($1::uuid[])
         AND a.user_position_assignment_status = 'ACTIVE'
         AND a.user_position_assignment_kind = 'PRIMARY'
         AND p.position_organization_unit_id IS NOT NULL
       ORDER BY a.user_position_assignment_user_id, a.user_position_assignment_start_date DESC NULLS LAST,
                a.user_position_assignment_id`),
    [userIds],
  );
  return new Map(r.rows.map((x) => [x.chiave, x.capo]));
}

/** Il capo di una persona sola: vedi {@link capiDellePersone}. */
export async function capoDellaPersona(q: DbConnector, userId: string): Promise<string | null> {
  return (await capiDellePersone(q, [userId])).get(userId) ?? null;
}

/**
 * True iff the user is the explicit manager of at least one organization unit
 * (`organization_unit_manager_user_id`) — i.e. responsabile di Divisione / Direzione / centro
 * di costo / unità organizzativa. One of the two signals of an explicit managerial role that
 * Enzo's F1 constraint requires before the organizational sub-tree scope applies (the other is
 * an RBAC managerial role; see resolver.ts MANAGERIAL_ROLES).
 */
export async function isOrgUnitManager(q: DbConnector, userId: string): Promise<boolean> {
  const res = await q.query<{ hit: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM sys.sys_organization_units
        WHERE organization_unit_manager_user_id = $1
          AND organization_unit_is_active
     ) AS hit`,
    [userId],
  );
  return res.rows[0]?.hit ?? false;
}

/**
 * True iff `targetUserId` is in `actorUserId`'s organizational sub-tree (self counts).
 * The boolean form of the cardinal-rule check used by the sensitive-data gate in F3.
 */
export async function isInOrgSubtree(
  q: DbConnector,
  actorUserId: string,
  targetUserId: string,
): Promise<boolean> {
  if (actorUserId === targetUserId) return true;
  const res = await q.query<{ hit: boolean }>(
    `WITH RECURSIVE my_units AS (
       SELECT o.organization_unit_id AS ou_id
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_manager_user_id = $1
          AND o.organization_unit_is_active
     ),
     subtree AS (
       SELECT ou_id FROM my_units
       UNION
       SELECT o.organization_unit_id
         FROM sys.sys_organization_units o
         JOIN subtree s ON o.organization_unit_parent_id = s.ou_id
        WHERE o.organization_unit_is_active
     )
     SELECT EXISTS (
       SELECT 1
         FROM sys.sys_user_position_assignments upa
         JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
         JOIN subtree s ON s.ou_id = p.position_organization_unit_id
        WHERE upa.user_position_assignment_user_id = $2
          AND upa.user_position_assignment_status = 'ACTIVE'
     ) AS hit`,
    [actorUserId, targetUserId],
  );
  return res.rows[0]?.hit ?? false;
}

/* ── ADR-0069 D4 — di quali posti un capo legge i nomi dei successori ───────── */

/**
 * Le posizioni sopra cui sta l'attore: quelle delle unità del suo sotto-albero, tranne le proprie.
 * I nomi dei successori li leggono il capo del posto e l'HR: chi occupa il posto ne vede solo la
 * copertura, e chi ha una persona candidata a un posto fuori dalla sua catena non lo sa da qui.
 */
export async function postiSottoDiMe(q: DbConnector, actorUserId: string): Promise<string[]> {
  const unita = await orgSubtreeUnitIds(q, actorUserId);
  if (unita.length === 0) return [];
  const r = await q.query<{ id: string }>(
    `SELECT p.position_id::text AS id
       FROM sys.sys_positions p
      WHERE p.position_organization_unit_id = ANY($1::uuid[])
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                         WHERE a.user_position_assignment_position_id = p.position_id
                           AND a.user_position_assignment_user_id = $2
                           AND a.user_position_assignment_status = 'ACTIVE')`,
    [unita, actorUserId],
  );
  return r.rows.map((x) => x.id);
}

/* ── #99 F4 — il qualificatore «soglia di catena» ──────────────────────────── */

/**
 * A che PROFONDITÀ sta una persona nell'albero delle unità: 1 è la radice (l'azienda),
 * 2 le divisioni, e così scendendo. `null` se non è incardinata in alcuna unità attiva.
 *
 * Serve al qualificatore di cella «soglia di catena» (ADR-0036 §5, terza eccezione al
 * mandato HR): la retribuzione dei vertici è visibile **solo a pari livello o superiore**.
 * Non è una gerarchia di ruoli — è la stessa struttura da cui nasce il perimetro (F3),
 * letta in profondità invece che in ampiezza.
 *
 * Se una persona occupa più posizioni, vale la PIÙ ALTA: il livello è una proprietà della
 * persona, e chi siede in una divisione non la perde per un incarico secondario più in basso.
 */
export async function chainLevelOf(q: DbConnector, userId: string): Promise<number | null> {
  const res = await q.query<{ livello: number | null }>(
    `WITH RECURSIVE albero AS (
       SELECT organization_unit_id AS ou, 1 AS livello
         FROM sys.sys_organization_units
        WHERE organization_unit_parent_id IS NULL AND organization_unit_is_active
       UNION ALL
       SELECT o.organization_unit_id, a.livello + 1
         FROM sys.sys_organization_units o
         JOIN albero a ON o.organization_unit_parent_id = a.ou
        WHERE o.organization_unit_is_active
     )
     SELECT min(a.livello) AS livello
       FROM albero a
       JOIN sys.sys_positions p ON p.position_organization_unit_id = a.ou
       JOIN sys.sys_user_position_assignments upa
            ON upa.user_position_assignment_position_id = p.position_id
           AND upa.user_position_assignment_status = 'ACTIVE'
      WHERE upa.user_position_assignment_user_id = $1`,
    [userId],
  );
  const l = res.rows[0]?.livello;
  return l == null ? null : Number(l);
}

/**
 * Le unità che stanno entro una certa profondità — cioè le unità **di vertice**.
 *
 * Esiste perché la soglia di catena non protegge solo il dato per-persona. Un aggregato
 * retributivo la aggira senza nominare nessuno: misurato il 2026-08-14, a livello 1 c'è
 * **un solo** profilo retributivo, banda 220.000 €, ed è il massimo assoluto dell'azienda.
 * Quindi `overallMaxMidEur` **è** la banda di quella persona, e il punto corrispondente
 * dello scatter è identificabile con certezza, non per inferenza — vale la quarta proprietà
 * di `mask.ts`: «gli aggregati seguono il dato».
 *
 * L'albero è **lo stesso** di `chainLevelOf`, deliberatamente ricopiato invece di essere
 * astratto in una vista: se un giorno divergessero, la persona sarebbe di vertice per una
 * funzione e no per l'altra, che è il difetto peggiore possibile qui. Chi le tocca, le
 * tocchi insieme.
 */
export async function unitaEntroLivello(q: DbConnector, livelloMax: number): Promise<string[]> {
  const res = await q.query<{ ou: string }>(
    `WITH RECURSIVE albero AS (
       SELECT organization_unit_id AS ou, 1 AS livello
         FROM sys.sys_organization_units
        WHERE organization_unit_parent_id IS NULL AND organization_unit_is_active
       UNION ALL
       SELECT o.organization_unit_id, a.livello + 1
         FROM sys.sys_organization_units o
         JOIN albero a ON o.organization_unit_parent_id = a.ou
        WHERE o.organization_unit_is_active
     )
     SELECT DISTINCT ou::text AS ou FROM albero WHERE livello <= $1`,
    [livelloMax],
  );
  return res.rows.map((r) => r.ou);
}

/* ── ADR-0051 — la catena di DELEGA ─────────────────────────────────────────── */

/**
 * Le persone a cui `delegatorUserId` può delegare una sua attività (ADR-0051 §1): l'unione di
 *
 *  (a) il sottoalbero delle unità che dirige — la stessa fonte di {@link orgSubtreeUserIds};
 *  (b) il sottoalbero TRANSITIVO delle posizioni che riportano a una sua posizione attiva
 *      (`position_reports_to_position_id`), cioè i titolari attivi di quelle posizioni.
 *
 * La fonte (b) è quella del referente che non dirige un'unità ma ha persone che gli riportano.
 * Vale SOLO per la delega: il perimetro dei dati sensibili (I18-I20) resta sull'albero delle
 * unità, e un referente senza unità non vede per questo stipendi e valutazioni dei suoi.
 *
 * Il delegante NON è nell'elenco: nessuno delega a se stesso. `UNION` (non UNION ALL) in
 * entrambe le ricorsioni, così un ciclo malformato termina invece di avvitarsi.
 */
export async function delegationChainUserIds(q: DbConnector, delegatorUserId: string): Promise<string[]> {
  const res = await q.query<{ user_id: string }>(
    `WITH RECURSIVE my_units AS (
       SELECT o.organization_unit_id AS ou_id
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_manager_user_id = $1
          AND o.organization_unit_is_active
     ),
     unit_subtree AS (
       SELECT ou_id FROM my_units
       UNION
       SELECT o.organization_unit_id
         FROM sys.sys_organization_units o
         JOIN unit_subtree s ON o.organization_unit_parent_id = s.ou_id
        WHERE o.organization_unit_is_active
     ),
     my_positions AS (
       SELECT upa.user_position_assignment_position_id AS pos_id
         FROM sys.sys_user_position_assignments upa
        WHERE upa.user_position_assignment_user_id = $1
          AND upa.user_position_assignment_status = 'ACTIVE'
     ),
     position_subtree AS (
       SELECT p.position_id AS pos_id
         FROM sys.sys_positions p
         JOIN my_positions m ON p.position_reports_to_position_id = m.pos_id
        WHERE p.position_is_active
       UNION
       SELECT p.position_id
         FROM sys.sys_positions p
         JOIN position_subtree s ON p.position_reports_to_position_id = s.pos_id
        WHERE p.position_is_active
     )
     SELECT upa.user_position_assignment_user_id AS user_id
       FROM sys.sys_user_position_assignments upa
       JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
       JOIN unit_subtree s ON s.ou_id = p.position_organization_unit_id
      WHERE upa.user_position_assignment_status = 'ACTIVE'
        AND upa.user_position_assignment_user_id <> $1
     UNION
     SELECT upa.user_position_assignment_user_id
       FROM sys.sys_user_position_assignments upa
       JOIN position_subtree s ON s.pos_id = upa.user_position_assignment_position_id
      WHERE upa.user_position_assignment_status = 'ACTIVE'
        AND upa.user_position_assignment_user_id <> $1`,
    [delegatorUserId],
  );
  return res.rows.map((r) => r.user_id);
}

/** La forma booleana di {@link delegationChainUserIds}, per il controllo su una sola persona. */
export async function isInDelegationChain(
  q: DbConnector,
  delegatorUserId: string,
  delegateUserId: string,
): Promise<boolean> {
  if (delegatorUserId === delegateUserId) return false;
  return (await delegationChainUserIds(q, delegatorUserId)).includes(delegateUserId);
}

/**
 * Le unità in cui una persona lavora o che dirige: quelle del sottoalbero che dirige più
 * quelle delle sue posizioni attive. Serve a dire se un'attività di processo è «sua»
 * (ADR-0051 §3): l'attività appartiene a un'unità (`tenant_process_step_org_unit_id`).
 */
export async function ownUnitIds(q: DbConnector, userId: string): Promise<string[]> {
  const sotto = await orgSubtreeUnitIds(q, userId);
  const res = await q.query<{ ou_id: string }>(
    `SELECT DISTINCT p.position_organization_unit_id::text AS ou_id
       FROM sys.sys_user_position_assignments upa
       JOIN sys.sys_positions p ON p.position_id = upa.user_position_assignment_position_id
      WHERE upa.user_position_assignment_user_id = $1
        AND upa.user_position_assignment_status = 'ACTIVE'
        AND p.position_organization_unit_id IS NOT NULL`,
    [userId],
  );
  return [...new Set([...sotto, ...res.rows.map((r) => r.ou_id)])];
}
