/**
 * apps/api/test/incarichi-oggi-a-roma.integration.test.ts — incarichi e progetti valgono dal primo
 * all'ultimo giorno, contati a Roma.
 *
 * Il difetto: le letture confrontavano le date con `CURRENT_DATE`, che in produzione segue UTC. Fra la
 * mezzanotte e l'una di Roma (le due d'estate) chi era uscito il giorno prima da un progetto lo vedeva
 * ancora, e chi cominciava quel giorno un incarico non aveva ancora i suoi accessi.
 *
 * Come in `oggi-a-roma.integration.test.ts`, la prova sposta il fuso della sessione di 24 ore indietro
 * e di 26 avanti: `CURRENT_DATE` non è mai il giorno di Roma, a qualunque ora e stagione giri.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";
import { activeDomainsOf } from "../src/lib/scope/domains.js";
import { posizioniScoperte } from "../src/modules/agent-signals/repository.js";
import { loadHeadcount } from "../src/modules/cockpit/repository.js";
import { caricaPosizioni } from "../src/modules/contesti/repository.js";
import { finestra, ingressi } from "../src/modules/lifecycle/repository.js";
import * as progetti from "../src/modules/projects/repository.js";
import { LENTI } from "../src/modules/quadro/lenti.js";

const FUSI = [
  { nome: "la sessione è un giorno indietro", ore: -24 },
  { nome: "la sessione è un giorno avanti", ore: 26 },
];

/** Primo e ultimo giorno come scarto dal giorno di Roma; `dal` nullo = da prima. */
const CASI = [
  { nome: "comincia oggi", dal: 0, al: null, vale: true },
  { nome: "finisce oggi", dal: null, al: 0, vale: true },
  { nome: "è finito ieri", dal: null, al: -1, vale: false },
  { nome: "comincia domani", dal: 1, al: null, vale: false },
];

interface Persona { userId: string; positionId: string; assignmentId: string }

let tenantId = "";
const caso = new Map<string, Persona>();
let scoperta: Persona;
let liberaDa90: Persona;
let nuovoMembro = "";
const progetto = { inCorso: "", finitoIeri: "", daDomani: "" };
const PFX = `oggi-a-roma-${randomUUID().slice(0, 8)}`;

const spostaLaSessione = (ore: number) => pool.query(`SET TIME ZONE ${ore}`);

async function giornoDiRoma(scarto: number): Promise<string> {
  const r = await pool.query<{ d: string }>(`SELECT to_char(${OGGI_A_ROMA_SQL} + $1::int, 'YYYY-MM-DD') AS d`, [scarto]);
  return r.rows[0]!.d;
}

/** Il valore vero: la stessa lettura con la sessione al fuso di Roma. */
async function aRoma<T>(leggi: () => Promise<T>): Promise<T> {
  await pool.query("SET TIME ZONE 'Europe/Rome'");
  return leggi();
}

beforeAll(async () => {
  // persone in forza con un solo incarico attivo, su una posizione attiva che tengono da sole
  const r = await pool.query<{ t: string; u: string; p: string; a: string }>(
    `WITH uniche AS (
       SELECT a.user_position_assignment_tenant_id AS t, a.user_position_assignment_user_id AS u,
              a.user_position_assignment_position_id AS p, a.user_position_assignment_id AS a
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users us ON us.user_id = a.user_position_assignment_user_id
                              AND us.user_status = 'ACTIVE' AND us.user_type IS DISTINCT FROM 'SERVICE'
         JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id AND p.position_is_active
        WHERE a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
          AND a.user_position_assignment_start_date < ${OGGI_A_ROMA_SQL} - 100
          AND a.user_position_assignment_end_date IS NULL
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments x
                           WHERE x.user_position_assignment_id <> a.user_position_assignment_id
                             AND (x.user_position_assignment_user_id = a.user_position_assignment_user_id
                                  OR x.user_position_assignment_position_id = a.user_position_assignment_position_id)
                             AND (x.user_position_assignment_status = 'ACTIVE'
                                  OR x.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL} - 95))
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e
                           WHERE e.user_employment_user_id = a.user_position_assignment_user_id
                             AND e.user_employment_termination_date IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM sys.sys_process_participants pp
                           WHERE pp.process_participant_position_id = a.user_position_assignment_position_id))
     SELECT * FROM uniche
      WHERE t = (SELECT t FROM uniche GROUP BY t ORDER BY count(*) DESC LIMIT 1)
      ORDER BY u LIMIT 6`,
  );
  expect(r.rows, "sei persone con un solo incarico attivo").toHaveLength(6);
  tenantId = r.rows[0]!.t;
  const persone = r.rows.map((x): Persona => ({ userId: x.u, positionId: x.p, assignmentId: x.a }));

  const processo = await pool.query<{ id: string }>(
    `SELECT organization_unit_process_id AS id FROM sys.sys_organization_unit_processes
      WHERE org_unit_process_tenant_id = $1 ORDER BY 1 LIMIT 1`,
    [tenantId],
  );
  for (const [i, c] of CASI.entries()) {
    const p = persone[i]!;
    caso.set(c.nome, p);
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_start_date = coalesce(${OGGI_A_ROMA_SQL} + $2::int, user_position_assignment_start_date),
              user_position_assignment_end_date = ${OGGI_A_ROMA_SQL} + $3::int
        WHERE user_position_assignment_id = $1`,
      [p.assignmentId, c.dal, c.al],
    );
    await pool.query(
      `INSERT INTO sys.sys_process_participants
         (process_participant_tenant_id, process_participant_org_unit_process_id, process_participant_position_id, process_participant_role)
       VALUES ($1, $2, $3, 'OWNER')`,
      [tenantId, processo.rows[0]!.id, p.positionId],
    );
  }

  scoperta = persone[4]!;
  await pool.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = 'ENDED', user_position_assignment_end_date = ${OGGI_A_ROMA_SQL} - 3
      WHERE user_position_assignment_id = $1`,
    [scoperta.assignmentId],
  );
  nuovoMembro = persone[5]!.userId;

  const crea = async (nome: string, startsOn: string, endsOn: string | null) =>
    progetti.insertProject(pool, tenantId, { code: `${PFX}-${nome}`, name: `${PFX} ${nome}`, status: "ACTIVE", startsOn, ...(endsOn ? { endsOn } : {}) }, nuovoMembro);
  progetto.inCorso = await crea("in corso", await giornoDiRoma(-10), await giornoDiRoma(0));
  progetto.finitoIeri = await crea("finito ieri", await giornoDiRoma(-10), await giornoDiRoma(-1));
  progetto.daDomani = await crea("da domani", await giornoDiRoma(1), null);
  // un secondo «finito ieri»: senza, chi entra e chi esce si compensano e il numero dei membri torna sempre
  await pool.query(
    `INSERT INTO sys.sys_project_members
       (project_member_project_id, project_member_user_id, project_member_tenant_id, project_member_role,
        project_member_starts_on, project_member_ends_on)
     VALUES ($1, $2, $3, 'MEMBER', ${OGGI_A_ROMA_SQL} - 5, ${OGGI_A_ROMA_SQL} - 1)`,
    [progetto.inCorso, scoperta.userId, tenantId],
  );
  // le cessazioni di questi giorni seguono la loro regola, qui e nel database: si tolgono di mezzo
  await pool.query(
    `UPDATE sys.sys_user_employment SET user_employment_termination_date = NULL
      WHERE user_employment_tenant_id = $1
        AND user_employment_termination_date BETWEEN ${OGGI_A_ROMA_SQL} - 3 AND ${OGGI_A_ROMA_SQL} + 3`,
    [tenantId],
  );
  // una posizione scoperta da 90 giorni esatti: il confine di «oltre 90 giorni»
  liberaDa90 = persone[5]!;
  await pool.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = 'ENDED', user_position_assignment_end_date = ${OGGI_A_ROMA_SQL} - 90
      WHERE user_position_assignment_id = $1 AND user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL} - 90`,
    [liberaDa90.assignmentId],
  );
  for (const c of CASI) {
    await pool.query(
      `INSERT INTO sys.sys_project_members
         (project_member_project_id, project_member_user_id, project_member_tenant_id, project_member_role,
          project_member_starts_on, project_member_ends_on)
       VALUES ($1, $2, $3, 'LEAD', ${OGGI_A_ROMA_SQL} + $4::int, ${OGGI_A_ROMA_SQL} + $5::int)`,
      // tutti lo guidano, ognuno nei suoi giorni; di guide senza fine ce ne può essere una sola
      [progetto.inCorso, caso.get(c.nome)!.userId, tenantId, c.dal ?? -5, c.al ?? 30],
    );
  }
});

afterEach(async () => {
  await pool.query("SET TIME ZONE DEFAULT");
});

afterAll(async () => {
  await closePool();
});

describe.each(FUSI)("incarichi e progetti contano i giorni di Roma anche quando $nome", ({ ore }) => {
  it("la sessione spostata non è al giorno di Roma", async () => {
    await spostaLaSessione(ore);
    const r = await pool.query<{ scarto: number }>(`SELECT CURRENT_DATE - ${OGGI_A_ROMA_SQL} AS scarto`);
    expect(Math.sign(Number(r.rows[0]!.scarto))).toBe(Math.sign(ore));
  });

  it.each(CASI)("un incarico che $nome: vale = $vale", async ({ nome, al, vale }) => {
    const p = caso.get(nome)!;
    await spostaLaSessione(ore);

    const domini = await activeDomainsOf(pool, { userId: p.userId, tenantId, roles: ["USER"] });
    expect(domini.has("process_owner"), "gli accessi del responsabile di processo").toBe(vale);

    const posizione = (await caricaPosizioni(pool, tenantId)).find((x) => x.id === p.positionId);
    expect(posizione?.vacante, "la posizione è scoperta").toBe(!vale);
    if (al === -1) expect(posizione?.vacante_dal).toBe(await giornoDiRoma(-1));

    // «ancora attivo» guarda solo la fine: un incarico che comincia domani conta già, come prima
    const [ingresso] = await ingressi(pool, { tenantId, from: "1900-01-01", to: "2999-12-31", userIds: [p.userId] });
    expect(ingresso?.stillActive, "ancora attivo negli ingressi").toBe(al === null || al >= 0);
  });

  it("la finestra degli ingressi finisce oggi", async () => {
    await spostaLaSessione(ore);
    expect((await finestra(pool, 12)).to).toBe(await giornoDiRoma(0));
  });

  it("una posizione scoperta da tre giorni conta tre giorni", async () => {
    await spostaLaSessione(ore);
    const mia = async (giorni: number) => (await posizioniScoperte(pool, giorni)).find((x) => x.position_id === scoperta.positionId);
    expect((await mia(2))?.days).toBe(3);
    expect(await mia(3)).toBeUndefined();
  });

  it("cruscotto: le posizioni scoperte sono quelle che si contano a Roma", async () => {
    const conti = async () => {
      const h = await loadHeadcount(pool, tenantId);
      return [h.vacant_positions, h.vacant_over_90].map(Number);
    };
    const atteso = await aRoma(conti);
    await spostaLaSessione(ore);
    expect(await conti()).toEqual(atteso);

    const oltre90 = (await caricaPosizioni(pool, tenantId)).filter((x) => x.vacante && x.vacante_oltre_90);
    expect(oltre90.length, "i contesti contano come il cruscotto").toBe(atteso[1]);
    expect(oltre90.map((x) => x.id), "novanta giorni esatti contano").toContain(liberaDa90.positionId);
  });

  it.each(CASI)("chi in un progetto $nome: vi partecipa = $vale", async ({ nome, vale }) => {
    const chi = caso.get(nome)!.userId;
    await spostaLaSessione(ore);
    expect(await progetti.userInProject(pool, progetto.inCorso, chi)).toBe(vale);
    // un capo non ha una scadenza: se finisce oggi è appena stato tolto, e non guida più
    expect(await progetti.userLeadsProject(pool, progetto.inCorso, chi), "lo guida").toBe(vale && nome !== "finisce oggi");

    const miei = await progetti.listProjects(pool, { tenantId, memberUserId: chi, limit: 200, offset: 0 });
    expect(miei.items.some((x) => x.projectId === progetto.inCorso), "lo vede nel suo elenco").toBe(vale);

    const membro = (await progetti.loadProjectMembers(pool, progetto.inCorso)).find((m) => m.userId === chi);
    expect(membro?.isCurrent).toBe(vale);
  });

  it("i progetti in corso, i loro membri e quelli oltre la scadenza", async () => {
    const oltre = async () => {
      const lente = LENTI.find((l) => l.chiave === "progetti-oltre-la-scadenza")!;
      return Number((await pool.query<{ valore: number }>(lente.sql, [[tenantId], null])).rows[0]!.valore);
    };
    const atteso = await aRoma(oltre);
    await spostaLaSessione(ore);
    expect(await oltre()).toBe(atteso);

    const { items } = await progetti.listProjects(pool, { tenantId, current: true, limit: 500, offset: 0 });
    const nostri = items.filter((x) => Object.values(progetto).includes(x.projectId));
    expect(nostri.map((x) => x.projectId)).toEqual([progetto.inCorso]);
    expect(nostri[0]!.memberCount).toBe(CASI.filter((c) => c.vale).length);
  });

  it("uscire da un progetto scrive il giorno di Roma", async () => {
    await pool.query(
      `INSERT INTO sys.sys_project_members
         (project_member_project_id, project_member_user_id, project_member_tenant_id, project_member_role, project_member_starts_on)
       VALUES ($1, $2, $3, 'MEMBER', ${OGGI_A_ROMA_SQL} - 5)`,
      [progetto.daDomani, nuovoMembro, tenantId],
    );
    await spostaLaSessione(ore);
    expect(await progetti.closeMember(pool, progetto.daDomani, nuovoMembro, nuovoMembro)).toBe(true);
    const mio = (await progetti.loadProjectMembers(pool, progetto.daDomani)).find((m) => m.userId === nuovoMembro);
    expect(mio?.endsOn).toBe(await giornoDiRoma(0));
    await pool.query(
      `DELETE FROM sys.sys_project_members WHERE project_member_project_id = $1 AND project_member_user_id = $2`,
      [progetto.daDomani, nuovoMembro],
    );
  });
});
