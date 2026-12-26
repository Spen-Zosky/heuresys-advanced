/**
 * apps/api/test/incarichi-alla-data.integration.test.ts — una chiusura o un trasferimento valgono
 * dalla data scelta, non dal giorno in cui la richiesta è approvata.
 *
 * Il difetto: l'effetto scriveva subito `ENDED` (e apriva subito il nuovo incarico) qualunque fosse la
 * data. Chi doveva spostarsi il mese dopo perdeva posizione e accessi alla firma, e prendeva quelli
 * nuovi un mese prima.
 *
 * Il giorno che arriva si passa al rito (`applicaIncarichiProgrammati(giorno)`): nella transazione del
 * file `now()` è fermo, e aspettare non si può.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool, withTransaction } from "../src/db/client.js";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";
import { activeDomainsOf } from "../src/lib/scope/domains.js";
import { applyPositionAssignment } from "../src/modules/approvals/effects/position-assignment.js";
import { applicaIncarichiProgrammati } from "../src/modules/approvals/incarichi-programmati.js";
import type { ApprovalRequestRow } from "../src/modules/approvals/repository.js";

interface Persona { userId: string; positionId: string; assignmentId: string }
interface Riga { id: string; posizione: string; stato: string; dal: string; al: string | null; programmato: boolean; note: string | null }

let tenantId = "";
let persone: Persona[] = [];
let libere: string[] = [];
const giorno = new Map<number, string>();
const g = (scarto: number) => giorno.get(scarto)!;

async function righe(userId: string): Promise<Riga[]> {
  const r = await pool.query<Riga>(
    `SELECT user_position_assignment_id AS id, user_position_assignment_position_id AS posizione,
            user_position_assignment_status AS stato,
            to_char(user_position_assignment_start_date, 'YYYY-MM-DD') AS dal,
            to_char(user_position_assignment_end_date, 'YYYY-MM-DD') AS al,
            user_position_assignment_metadata ? 'programmato' AS programmato,
            user_position_assignment_notes AS note
       FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_user_id = $1 AND user_position_assignment_start_date >= '1900-01-01'
        AND (user_position_assignment_status = 'ACTIVE' OR user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL} - 30)
      ORDER BY user_position_assignment_start_date`,
    [userId],
  );
  return r.rows;
}

const approva = (metadata: Record<string, unknown>) =>
  withTransaction((client) =>
    applyPositionAssignment(client, { approvalRequestId: "00000000-0000-4000-8000-000000000001", tenantId, metadata } as ApprovalRequestRow));
const termina = (p: Persona, endDate: string, notes: string | null = null) =>
  approva({ action: "TERMINATE", assignmentId: p.assignmentId, endDate, notes });
const trasferisci = (p: Persona, newPositionId: string, startDate: string) =>
  approva({ action: "TRANSFER", assignmentId: p.assignmentId, newPositionId, startDate, notes: null });
const haAccessi = async (p: Persona) =>
  (await activeDomainsOf(pool, { userId: p.userId, tenantId, roles: ["USER"] })).has("process_owner");

beforeAll(async () => {
  // i conteggi del rito sono esatti: le decisioni programmate che il database ha già non c'entrano
  await pool.query(
    `UPDATE sys.sys_user_position_assignments SET user_position_assignment_metadata = user_position_assignment_metadata - 'programmato'
      WHERE user_position_assignment_metadata ? 'programmato'`,
  );
  const r = await pool.query<{ t: string; u: string; p: string; a: string }>(
    `WITH uniche AS (
       SELECT a.user_position_assignment_tenant_id AS t, a.user_position_assignment_user_id AS u,
              a.user_position_assignment_position_id AS p, a.user_position_assignment_id AS a
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users us ON us.user_id = a.user_position_assignment_user_id
                              AND us.user_status = 'ACTIVE' AND us.user_type IS DISTINCT FROM 'SERVICE'
        WHERE a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
          AND a.user_position_assignment_start_date < ${OGGI_A_ROMA_SQL} - 40
          AND a.user_position_assignment_end_date IS NULL
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments x
                           WHERE x.user_position_assignment_id <> a.user_position_assignment_id
                             AND x.user_position_assignment_user_id = a.user_position_assignment_user_id
                             AND (x.user_position_assignment_status = 'ACTIVE'
                                  OR x.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL} - 30))
          AND NOT EXISTS (SELECT 1 FROM sys.sys_process_participants pp
                           WHERE pp.process_participant_position_id = a.user_position_assignment_position_id))
     SELECT * FROM uniche
      WHERE t = (SELECT t FROM uniche GROUP BY t ORDER BY count(*) DESC LIMIT 1)
      ORDER BY u LIMIT 11`,
  );
  expect(r.rows, "undici persone con un solo incarico attivo").toHaveLength(11);
  tenantId = r.rows[0]!.t;
  persone = r.rows.map((x) => ({ userId: x.u, positionId: x.p, assignmentId: x.a }));

  const vuote = await pool.query<{ id: string }>(
    `SELECT p.position_id AS id FROM sys.sys_positions p
      WHERE p.position_tenant_id = $1 AND p.position_is_active
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a WHERE a.user_position_assignment_position_id = p.position_id
                           AND a.user_position_assignment_status = 'ACTIVE')
        AND NOT EXISTS (SELECT 1 FROM sys.sys_process_participants pp WHERE pp.process_participant_position_id = p.position_id)
      ORDER BY 1 LIMIT 2`,
    [tenantId],
  );
  expect(vuote.rows, "due posizioni libere").toHaveLength(2);
  libere = vuote.rows.map((x) => x.id);

  // gli accessi si vedono dal responsabile di processo: un titolo che viene solo dalla posizione
  const processo = await pool.query<{ id: string }>(
    `SELECT organization_unit_process_id AS id FROM sys.sys_organization_unit_processes
      WHERE org_unit_process_tenant_id = $1 ORDER BY 1 LIMIT 1`,
    [tenantId],
  );
  for (const p of persone) {
    await pool.query(
      `INSERT INTO sys.sys_process_participants
         (process_participant_tenant_id, process_participant_org_unit_process_id, process_participant_position_id, process_participant_role)
       VALUES ($1, $2, $3, 'OWNER')`,
      [tenantId, processo.rows[0]!.id, p.positionId],
    );
  }
  for (const scarto of [-1, 0, 1, 9, 10, 11, 20]) {
    const d = await pool.query<{ d: string }>(`SELECT to_char(${OGGI_A_ROMA_SQL} + $1::int, 'YYYY-MM-DD') AS d`, [scarto]);
    giorno.set(scarto, d.rows[0]!.d);
  }
});

afterAll(async () => {
  await closePool();
});

describe("chiudere un incarico vale dalla data scelta", () => {
  it("una data futura: posizione e accessi restano fino all'ultimo giorno compreso", async () => {
    const p = persone[0]!;
    await termina(p, g(10), "fine progetto");
    expect(await righe(p.userId)).toMatchObject([{ id: p.assignmentId, stato: "ACTIVE", al: g(10), programmato: true }]);
    expect(await haAccessi(p), "gli accessi il giorno della firma").toBe(true);

    await applicaIncarichiProgrammati(g(10));
    expect((await righe(p.userId))[0]!.stato, "l'ultimo giorno si lavora ancora").toBe("ACTIVE");

    expect(await applicaIncarichiProgrammati(g(11))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect(await righe(p.userId)).toMatchObject([{ stato: "ENDED", al: g(10), programmato: false, note: "fine progetto" }]);
    expect(await haAccessi(p)).toBe(false);

    expect(await applicaIncarichiProgrammati(g(11)), "rilanciato non fa niente").toEqual({ trovati: 0, applicati: 0, falliti: 0 });
  });

  it("la data di oggi: oggi è l'ultimo giorno, e finisce domani", async () => {
    const p = persone[1]!;
    await termina(p, g(0));
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ACTIVE", al: g(0) });
    await applicaIncarichiProgrammati();
    expect((await righe(p.userId))[0]!.stato).toBe("ACTIVE");
    await applicaIncarichiProgrammati(g(1));
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ENDED", al: g(0) });
  });

  it("una data passata: finisce subito", async () => {
    const p = persone[2]!;
    await termina(p, g(-1));
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ENDED", al: g(-1), programmato: false });
  });
});

describe("trasferire una persona vale dalla data scelta", () => {
  it("una data futura: resta dov'è, e quel giorno passa alla posizione nuova", async () => {
    const p = persone[3]!;
    await trasferisci(p, libere[0]!, g(10));
    expect(await righe(p.userId), "nessun incarico nuovo prima del tempo").toMatchObject([
      { id: p.assignmentId, stato: "ACTIVE", posizione: p.positionId, al: g(9), programmato: true },
    ]);
    expect(await haAccessi(p)).toBe(true);

    await applicaIncarichiProgrammati(g(9));
    expect((await righe(p.userId))[0]!.stato).toBe("ACTIVE");

    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect(await righe(p.userId)).toMatchObject([
      { id: p.assignmentId, stato: "ENDED", al: g(9), programmato: false },
      { stato: "ACTIVE", posizione: libere[0], dal: g(10), al: null, programmato: false },
    ]);
    expect(await haAccessi(p), "gli accessi della vecchia posizione").toBe(false);
  });

  it("la data di oggi: passa subito", async () => {
    const p = persone[4]!;
    await trasferisci(p, libere[1]!, g(0));
    expect((await righe(p.userId)).map((x) => [x.stato, x.posizione, x.al])).toEqual([["ENDED", p.positionId, g(-1)], ["ACTIVE", libere[1], null]]);
  });

  it("una chiusura sostituisce il trasferimento programmato", async () => {
    const p = persone[5]!;
    await trasferisci(p, libere[0]!, g(10));
    await termina(p, g(20));
    await applicaIncarichiProgrammati(g(11));
    expect(await righe(p.userId), "il trasferimento non vale più").toMatchObject([{ stato: "ACTIVE", al: g(20) }]);
    await termina(p, g(-1));
    expect(await righe(p.userId)).toMatchObject([{ stato: "ENDED", al: g(-1), programmato: false }]);
  });

  it("chi ha una chiusura approvata non si trasferisce: resterebbe in servizio", async () => {
    const p = persone[9]!;
    await termina(p, g(20));
    await expect(trasferisci(p, libere[0]!, g(10))).rejects.toThrow(`una chiusura approvata, con ultimo giorno ${g(20)}`);
    await expect(trasferisci(p, libere[0]!, g(0))).rejects.toThrow("una chiusura approvata");
    expect(await righe(p.userId)).toMatchObject([{ stato: "ACTIVE", al: g(20), programmato: true }]);

    // il nuovo incarico principale si può dare dal giorno dopo, e fino ad allora l'errore lo dice
    const nuovo = { action: "ASSIGN", userId: p.userId, positionId: libere[0], kind: "PRIMARY", fte: 0.5, startDate: g(20), notes: null };
    await expect(approva(nuovo)).rejects.toThrow(`finisce il ${g(20)}: questa assegnazione si applica dal giorno dopo`);
    await termina(p, g(-1));
    await approva(nuovo);
    expect((await righe(p.userId)).map((x) => x.stato)).toEqual(["ENDED", "ACTIVE"]);
  });

  it("una posizione disattivata non riceve nessuno: né all'approvazione, né quel giorno", async () => {
    const p = persone[10]!;
    const attiva = (si: boolean) => pool.query(`UPDATE sys.sys_positions SET position_is_active = $2 WHERE position_id = $1`, [libere[1], si]);
    await attiva(false);
    await expect(trasferisci(p, libere[1]!, g(10))).rejects.toThrow("la nuova posizione non e' piu' attiva");
    await attiva(true);
    await trasferisci(p, libere[1]!, g(10));
    await attiva(false);
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 0, falliti: 1 });
    const [riga, ...altre] = await righe(p.userId);
    expect(altre).toEqual([]);
    expect(riga, "resta dov'è, senza fine").toMatchObject({ id: p.assignmentId, stato: "ACTIVE", al: null, programmato: false });
    expect(riga!.note).toContain("la nuova posizione non è più attiva");
    await attiva(true);
    expect(await applicaIncarichiProgrammati(g(11)), "non riprova").toEqual({ trovati: 0, applicati: 0, falliti: 0 });
  });

  it("chi quel giorno non è più attivo lascia la posizione e non riceve la nuova, e gli altri passano lo stesso", async () => {
    const [ferma, passa] = [persone[6]!, persone[7]!];
    await trasferisci(ferma, libere[0]!, g(10));
    await termina(passa, g(9), null);
    await pool.query(`UPDATE sys.sys_users SET user_status = 'DEACTIVATED' WHERE user_id = $1`, [ferma.userId]);
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 2, applicati: 1, falliti: 1 });
    const sue = await righe(ferma.userId);
    expect(sue).toMatchObject([{ id: ferma.assignmentId, stato: "ENDED", al: g(9), programmato: false }]);
    expect(sue[0]!.note).toContain("la persona non è più attiva");
    expect((await righe(passa.userId))[0]!.stato).toBe("ENDED");
  });

  it("il rito non tocca una riga che nessuno ha programmato, né una a cui la data è stata cambiata", async () => {
    const p = persone[8]!;
    await pool.query(
      `UPDATE sys.sys_user_position_assignments SET user_position_assignment_end_date = ${OGGI_A_ROMA_SQL} - 1 WHERE user_position_assignment_id = $1`,
      [p.assignmentId],
    );
    await applicaIncarichiProgrammati();
    expect((await righe(p.userId))[0]!.stato).toBe("ACTIVE");

    await termina(p, g(1));
    for (const altra of [g(9), null]) {
      await pool.query(
        `UPDATE sys.sys_user_position_assignments SET user_position_assignment_end_date = $2 WHERE user_position_assignment_id = $1`,
        [p.assignmentId, altra],
      );
      await applicaIncarichiProgrammati(g(11));
      expect((await righe(p.userId))[0]).toMatchObject({ stato: "ACTIVE", al: altra });
    }
  });
});
