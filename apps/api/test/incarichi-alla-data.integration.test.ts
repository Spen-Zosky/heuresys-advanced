/**
 * apps/api/test/incarichi-alla-data.integration.test.ts — una chiusura, un trasferimento o
 * un'assegnazione nuova valgono dalla data scelta, non dal giorno in cui la richiesta è approvata.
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
import { messaggioDellAvviso } from "../src/lib/notifications/messaggi.js";
import { activeDomainsOf } from "../src/lib/scope/domains.js";
import { chainLevelOf } from "../src/lib/scope/org.js";
import { applyPositionAssignment } from "../src/modules/approvals/effects/position-assignment.js";
import { applicaIncarichiProgrammati } from "../src/modules/approvals/incarichi-programmati.js";
import type { ApprovalRequestRow } from "../src/modules/approvals/repository.js";
import { decisioniInAttesa } from "../src/modules/user-position-assignments/repository.js";

interface Persona { userId: string; positionId: string; assignmentId: string }
interface Riga { id: string; posizione: string; stato: string; dal: string; al: string | null; programmato: boolean; note: string | null }

let tenantId = "";
let prova = "";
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

const approva = (metadata: Record<string, unknown>, createdAt = "2999-01-01T00:00:00Z") =>
  withTransaction((client) =>
    applyPositionAssignment(client, { approvalRequestId: prova, tenantId, metadata, createdAt } as ApprovalRequestRow));
const termina = (p: Persona, endDate: string, notes: string | null = null) =>
  approva({ action: "TERMINATE", assignmentId: p.assignmentId, endDate, notes });
const trasferisci = (p: Persona, newPositionId: string, startDate: string) =>
  approva({ action: "TRANSFER", assignmentId: p.assignmentId, newPositionId, startDate, notes: null });
const haAccessi = async (p: Persona) =>
  (await activeDomainsOf(pool, { userId: p.userId, tenantId, roles: ["USER"] })).has("process_owner");

/** L'avviso arriva a chi ha proposto e a chi ha approvato, e la posta lo sa dire nelle due lingue. */
async function sannoTutti(code: string, richiesta = prova, params: Record<string, string> = { from: g(10) }): Promise<void> {
  const r = await pool.query<{ uid: string; oggetto: string; corpo: string }>(
    `DELETE FROM sys.sys_inbox_notifications WHERE notification_action_url = $1
     RETURNING notification_user_id AS uid, notification_subject AS oggetto, notification_body AS corpo`, [`/approvals/${richiesta}`]);
  expect(r.rows.map((x) => x.uid).sort()).toEqual([persone[0]!.userId, persone[1]!.userId].sort());
  for (const x of r.rows) expect(messaggioDellAvviso("SYSTEM", x.oggetto, x.corpo)).toMatchObject({ code, params });
}

/** Una richiesta già approvata da un'altra persona, com'è quando l'effetto parte. */
async function richiestaApprovata(): Promise<string> {
  const q = await pool.query<{ id: string }>(
    `INSERT INTO sys.sys_approval_requests (approval_request_tenant_id, approval_request_title, approval_request_status, approval_request_resource_type, created_by)
     VALUES ($1, 'prova incarichi alla data', 'APPLIED', 'USER_POSITION_ASSIGNMENT', $2) RETURNING approval_request_id AS id`,
    [tenantId, persone[0]!.userId],
  );
  const id = q.rows[0]!.id;
  await pool.query(
    `INSERT INTO sys.sys_approval_steps
       (approval_step_request_id, approval_step_tenant_id, approval_step_approver_user_id, approval_step_status, approval_step_decided_by, approval_step_decided_at)
     VALUES ($1, $2, $3, 'APPROVED', $3, now())`,
    [id, tenantId, persone[1]!.userId],
  );
  return id;
}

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
      ORDER BY u LIMIT 15`,
  );
  expect(r.rows, "quindici persone con un solo incarico attivo").toHaveLength(15);
  tenantId = r.rows[0]!.t;
  persone = r.rows.map((x) => ({ userId: x.u, positionId: x.p, assignmentId: x.a }));

  prova = await richiestaApprovata();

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
  for (const scarto of [-1, 0, 1, 9, 10, 11, 20, 21]) {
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

  it("l'utenza disattivata prima: l'incarico finisce oggi, e il giorno approvato resta nelle note", async () => {
    const p = persone[14]!;
    await termina(p, g(20));
    await pool.query(`UPDATE sys.sys_users SET user_status = 'DEACTIVATED' WHERE user_id = $1`, [p.userId]);
    expect(await applicaIncarichiProgrammati()).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ENDED", al: g(0), programmato: false });
    expect((await righe(p.userId))[0]!.note).toContain(`Ultimo giorno approvato: ${g(20)}`);
    await sannoTutti("TERMINATION_EARLY", prova, { from: g(20), to: g(0) });
  });

  it("fra due chiusure vale quella proposta dopo, in qualunque ordine si approvino", async () => {
    const p = persone[13]!;
    const chiusura = (endDate: string) => ({ action: "TERMINATE", assignmentId: p.assignmentId, endDate, notes: null });
    // tutte proposte prima che una qualunque sia approvata, com'è quando HR corregge la data
    await approva(chiusura(g(10)), "2020-01-02T00:00:00Z");
    await expect(approva(chiusura(g(20)), "2020-01-01T00:00:00Z")).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_SUPERSEDED" });
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ACTIVE", al: g(10) });
    await approva(chiusura(g(20)), "2020-01-03T00:00:00Z");
    expect((await righe(p.userId))[0], "la correzione").toMatchObject({ stato: "ACTIVE", al: g(20) });
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_end_date = NULL, user_position_assignment_metadata = user_position_assignment_metadata - 'programmato'
        WHERE user_position_assignment_id = $1`, [p.assignmentId]);
  });

  it("come gira in produzione, senza dirgli il giorno: ieri era l'ultimo, oggi finisce", async () => {
    const p = persone[11]!;
    await termina(p, g(1));
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_end_date = $2::date,
              user_position_assignment_metadata = jsonb_set(user_position_assignment_metadata, '{programmato,endDate}', to_jsonb($2::text))
        WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(-1)],
    );
    await applicaIncarichiProgrammati();
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ENDED", al: g(-1) });
  });

  it("un incarico che non è ancora cominciato si disdice subito", async () => {
    const p = persone[12]!;
    await pool.query(`UPDATE sys.sys_user_position_assignments SET user_position_assignment_start_date = $2 WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(10)]);
    await termina(p, g(10));
    expect((await righe(p.userId))[0]).toMatchObject({ stato: "ENDED", al: g(10), programmato: false });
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
    await sannoTutti("TRANSFER_CANCELLED_CHIUSURA");
    await applicaIncarichiProgrammati(g(11));
    expect(await righe(p.userId), "il trasferimento non vale più").toMatchObject([{ stato: "ACTIVE", al: g(20) }]);
    await termina(p, g(-1));
    expect(await righe(p.userId)).toMatchObject([{ stato: "ENDED", al: g(-1), programmato: false }]);
  });

  it("chi ha una chiusura approvata non si trasferisce: resterebbe in servizio", async () => {
    const p = persone[9]!;
    await termina(p, g(20));
    await expect(trasferisci(p, libere[0]!, g(10))).rejects.toThrow(`una chiusura approvata, con ultimo giorno ${g(20)}`);
    await expect(trasferisci(p, libere[0]!, g(0))).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_SCHEDULED" });
    expect(await righe(p.userId)).toMatchObject([{ stato: "ACTIVE", al: g(20), programmato: true }]);

    // il nuovo incarico principale comincia dal giorno dopo l'ultimo, mai prima
    const nuovo = { action: "ASSIGN", userId: p.userId, positionId: libere[0], kind: "PRIMARY", fte: 0.5, startDate: g(20), notes: null };
    await expect(approva(nuovo)).rejects.toThrow(`finisce il ${g(20)}: quello nuovo comincia dal giorno dopo`);
    await expect(approva(nuovo)).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_ENDING" });
    await termina(p, g(-1));
    await approva({ ...nuovo, startDate: g(0) });
    expect((await righe(p.userId)).map((x) => x.stato)).toEqual(["ENDED", "ACTIVE"]);
  });

  it("un secondo trasferimento non cancella quello già approvato", async () => {
    const p = persone[8]!;
    await trasferisci(p, libere[0]!, g(10));
    await expect(trasferisci(p, libere[1]!, g(20))).rejects.toThrow(`gia' un trasferimento approvato, dal ${g(10)}`);
    await expect(trasferisci(p, libere[1]!, g(20))).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_SCHEDULED" });
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_end_date = NULL, user_position_assignment_metadata = user_position_assignment_metadata - 'programmato'
        WHERE user_position_assignment_id = $1`, [p.assignmentId]);
  });

  it("chi è sospeso si sposta lo stesso: è ancora in forza", async () => {
    const p = persone[8]!;
    const stato = (s: string) => pool.query(`UPDATE sys.sys_users SET user_status = $2 WHERE user_id = $1`, [p.userId, s]);
    const prima = (await pool.query<{ p: string }>(
      `SELECT position_id AS p FROM sys.sys_positions WHERE position_id = $1`, [libere[1]])).rows[0]!.p;
    await trasferisci(p, prima, g(10));
    await stato("SUSPENDED");
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect((await righe(p.userId)).map((x) => [x.stato, x.posizione])).toEqual([["ENDED", p.positionId], ["ACTIVE", prima]]);
    await stato("ACTIVE");
  });

  it("una posizione disattivata non riceve nessuno: né all'approvazione, né quel giorno", async () => {
    const p = persone[10]!;
    const attiva = (si: boolean) => pool.query(`UPDATE sys.sys_positions SET position_is_active = $2 WHERE position_id = $1`, [libere[1], si]);
    await attiva(false);
    await expect(trasferisci(p, libere[1]!, g(10))).rejects.toThrow("la nuova posizione non e' piu' attiva");
    await attiva(true);
    await pool.query(`UPDATE sys.sys_user_position_assignments SET user_position_assignment_end_date = $2 WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(20)]);
    await trasferisci(p, libere[1]!, g(10));
    await attiva(false);
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 0, falliti: 1 });
    const [riga, ...altre] = await righe(p.userId);
    expect(altre).toEqual([]);
    expect(riga, "resta dov'è, con la fine che aveva").toMatchObject({ id: p.assignmentId, stato: "ACTIVE", al: g(20), programmato: false });
    expect(riga!.note).toContain("la posizione non è più attiva");
    await attiva(true);
    expect(await applicaIncarichiProgrammati(g(11)), "non riprova").toEqual({ trovati: 0, applicati: 0, falliti: 0 });

    await sannoTutti("TRANSFER_CANCELLED_POSIZIONE");

    // una fine già passata non torna: la persona è ancora lì, e nessuno l'ha chiusa
    await pool.query(`UPDATE sys.sys_user_position_assignments SET user_position_assignment_end_date = $2 WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(-1)]);
    await trasferisci(p, libere[1]!, g(10));
    await attiva(false);
    await applicaIncarichiProgrammati(g(10));
    expect(await righe(p.userId)).toMatchObject([{ stato: "ACTIVE", al: null, programmato: false }]);
    await attiva(true);
    await sannoTutti("TRANSFER_CANCELLED_POSIZIONE");
  });

  it("chi non è più attivo lascia la posizione e non riceve la nuova, e gli altri passano lo stesso", async () => {
    const [ferma, passa] = [persone[6]!, persone[7]!];
    await trasferisci(ferma, libere[0]!, g(10));
    await termina(passa, g(9), null);
    await pool.query(`UPDATE sys.sys_users SET user_status = 'DEACTIVATED' WHERE user_id = $1`, [ferma.userId]);
    expect(await applicaIncarichiProgrammati(), "non aspetta la data dello spostamento").toEqual({ trovati: 1, applicati: 0, falliti: 1 });
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    const sue = await righe(ferma.userId);
    expect(sue).toMatchObject([{ id: ferma.assignmentId, stato: "ENDED", al: g(0), programmato: false }]);
    expect(sue[0]!.note).toContain("la persona non è più in forza");
    await sannoTutti("TRANSFER_CANCELLED_PERSONA");
    await pool.query(`UPDATE sys.sys_users SET user_status = 'ACTIVE' WHERE user_id = $1`, [ferma.userId]);

    const uscita = persone[13]!;
    await pool.query(`UPDATE sys.sys_users SET user_status = 'DEACTIVATED' WHERE user_id = $1`, [uscita.userId]);
    for (const dal of [g(0), g(10)]) {
      await expect(trasferisci(uscita, libere[0]!, dal)).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_PERSON_LEFT" });
    }
    await pool.query(`UPDATE sys.sys_users SET user_status = 'ACTIVE' WHERE user_id = $1`, [uscita.userId]);
    expect((await righe(passa.userId))[0]!.stato).toBe("ENDED");
  });

  it("il rito non tocca una riga che nessuno ha programmato, né una a cui la data è stata cambiata", async () => {
    const p = persone[13]!;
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

  it("chi quel giorno è uscito, con l'utenza ancora attiva, lascia la posizione alla vigilia", async () => {
    const p = persone[13]!;
    await pool.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_end_date = NULL, user_position_assignment_metadata = user_position_assignment_metadata - 'programmato'
        WHERE user_position_assignment_id = $1`, [p.assignmentId]);
    await trasferisci(p, libere[0]!, g(10));
    await pool.query(
      `WITH c AS (UPDATE sys.sys_user_employment SET user_employment_termination_date = ${OGGI_A_ROMA_SQL} - 1
                   WHERE user_employment_user_id = $1 RETURNING 1)
       INSERT INTO sys.sys_user_employment (user_employment_user_id, user_employment_tenant_id, user_employment_termination_date)
       SELECT $1, $2, ${OGGI_A_ROMA_SQL} - 1 WHERE NOT EXISTS (SELECT 1 FROM c)`, [p.userId, tenantId]);
    expect(await applicaIncarichiProgrammati()).toEqual({ trovati: 0, applicati: 0, falliti: 0 });
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 0, falliti: 1 });
    expect(await righe(p.userId)).toMatchObject([{ id: p.assignmentId, stato: "ENDED", al: g(9), programmato: false }]);
    await sannoTutti("TRANSFER_CANCELLED_PERSONA");
  });
});

describe("assegnare una posizione vale dalla data scelta", () => {
  interface Attesa { programmata?: { startDate: string }; esitoProgrammata?: { esito: string; motivo?: string } }
  const attesa = async (id: string): Promise<Attesa> =>
    (await pool.query<{ m: Attesa }>(`SELECT approval_request_metadata AS m FROM sys.sys_approval_requests WHERE approval_request_id = $1`, [id])).rows[0]!.m;
  const assegna = async (p: Persona, positionId: string, startDate: string, kind = "SECONDARY"): Promise<string> => {
    const id = await richiestaApprovata();
    const metadata = { action: "ASSIGN", userId: p.userId.toUpperCase(), positionId, kind, fte: 0.5, startDate, notes: null };
    await withTransaction((client) =>
      applyPositionAssignment(client, { approvalRequestId: id, tenantId, metadata, createdAt: "2999-01-01T00:00:00Z" } as unknown as ApprovalRequestRow));
    return id;
  };
  /** Il livello di catena viene solo dall'incarico, e decide che cosa la persona vede degli altri. */
  const diCatena = () => chainLevelOf(pool, chi.userId);
  let conAccessi = "";
  let chi: Persona;
  const stato = (s: string) => pool.query(`UPDATE sys.sys_users SET user_status = $2 WHERE user_id = $1`, [chi.userId, s]);

  beforeAll(async () => {
    chi = persone[2]!; // ha finito ieri: nessun incarico attivo
    conAccessi = persone[3]!.positionId;
    expect(await diCatena()).toBeNull();
  });

  it("una data futura: nessun incarico e nessun accesso fino a quel giorno", async () => {
    const prima = await righe(chi.userId);
    const id = await assegna(chi, conAccessi, g(10), "PRIMARY");
    expect(await righe(chi.userId), "nessuna riga prima del tempo").toEqual(prima);
    expect(await diCatena(), "gli accessi il giorno della firma").toBeNull();
    expect((await attesa(id)).programmata).toMatchObject({ startDate: g(10) });
    expect(await decisioniInAttesa(pool, tenantId, { positionId: conAccessi })).toMatchObject([
      { approvalRequestId: id, action: "ASSIGN", userId: chi.userId, positionId: conAccessi, date: g(10) }]);

    expect(await applicaIncarichiProgrammati(g(9))).toEqual({ trovati: 0, applicati: 0, falliti: 0 });
    expect(await diCatena()).toBeNull();

    // un solo incarico principale approvato per volta
    await expect(assegna(chi, libere[1]!, g(20), "PRIMARY")).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_SCHEDULED" });
    await expect(assegna(chi, libere[1]!, g(0), "PRIMARY")).rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_SCHEDULED" });

    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect((await righe(chi.userId)).at(-1)).toMatchObject({ stato: "ACTIVE", posizione: conAccessi, dal: g(10), al: null });
    expect(await diCatena()).not.toBeNull();
    expect(await attesa(id)).toMatchObject({ esitoProgrammata: { esito: "APPLICATA" } });
    expect(await applicaIncarichiProgrammati(g(11)), "rilanciato non fa niente").toEqual({ trovati: 0, applicati: 0, falliti: 0 });
  });

  it("la data di oggi: vale subito", async () => {
    await assegna(chi, libere[1]!, g(0));
    expect((await righe(chi.userId)).filter((x) => x.stato === "ACTIVE" && x.posizione === libere[1])).toHaveLength(1);
  });

  it("chi finisce un incarico principale comincia il nuovo il giorno dopo, nello stesso giro", async () => {
    const p = persone[10]!;
    await termina(p, g(10));
    const id = await assegna(p, libere[0]!, g(11), "PRIMARY");
    await expect(termina(p, g(20)), "la fine non scavalca il nuovo").rejects.toMatchObject({ code: "POSITION_ASSIGNMENT_NEXT_SCHEDULED" });
    expect(await applicaIncarichiProgrammati(g(11))).toEqual({ trovati: 2, applicati: 2, falliti: 0 });
    expect(await righe(p.userId)).toMatchObject([{ stato: "ENDED", al: g(10) }, { stato: "ACTIVE", posizione: libere[0], dal: g(11) }]);
    expect((await attesa(id)).programmata).toBeUndefined();
  });

  it("chi è sospeso quel giorno prende il posto lo stesso; chi è uscito no, e lo si dice", async () => {
    await assegna(chi, libere[0]!, g(10));
    await stato("SUSPENDED");
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    await stato("ACTIVE");

    const prima = await righe(chi.userId);
    const id = await assegna(chi, libere[0]!, g(10));
    await stato("DEACTIVATED");
    expect(await applicaIncarichiProgrammati(), "non aspetta la data").toMatchObject({ trovati: 1, falliti: 1 });
    await stato("ACTIVE");
    expect(await righe(chi.userId)).toEqual(prima);
    expect((await attesa(id)).esitoProgrammata).toMatchObject({ esito: "ANNULLATA", motivo: expect.stringContaining("non è più in forza") });
    await sannoTutti("ASSIGNMENT_CANCELLED_PERSONA", id);
  });

  it("se quel giorno la persona ha già un altro incarico principale, non si riprova per sempre: lo si dice", async () => {
    const p = persone[2]!;
    await pool.query(`UPDATE sys.sys_user_position_assignments SET user_position_assignment_status = 'ENDED',
        user_position_assignment_start_date = least(user_position_assignment_start_date, $2::date), user_position_assignment_end_date = $2::date
      WHERE user_position_assignment_user_id = $1 AND user_position_assignment_status = 'ACTIVE'`, [p.userId, g(0)]);
    const id = await assegna(p, libere[0]!, g(10), "PRIMARY");
    await pool.query( // arrivato da un'altra strada, per esempio un'importazione
      `INSERT INTO sys.sys_user_position_assignments
         (user_position_assignment_tenant_id, user_position_assignment_user_id, user_position_assignment_position_id, user_position_assignment_kind,
          user_position_assignment_fte, user_position_assignment_start_date, user_position_assignment_status, origine_dato)
       VALUES ($1, $2, $3, 'PRIMARY', 1, $4, 'ACTIVE', 'IMPORT')`, [tenantId, p.userId, conAccessi, g(1)]);
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 0, falliti: 1 });
    expect(await applicaIncarichiProgrammati(g(11))).toEqual({ trovati: 0, applicati: 0, falliti: 0 });
    await sannoTutti("ASSIGNMENT_CANCELLED_INCARICO", id);
  });

  it("una posizione disattivata non riceve nessuno: né alla firma, né quel giorno", async () => {
    const attiva = (si: boolean) => pool.query(`UPDATE sys.sys_positions SET position_is_active = $2 WHERE position_id = $1`, [libere[1], si]);
    await attiva(false);
    for (const dal of [g(0), g(10)]) await expect(assegna(chi, libere[1]!, dal)).rejects.toMatchObject({ code: "POSITION_NOT_ACTIVE" });
    await attiva(true);
    const id = await assegna(chi, libere[1]!, g(10));
    await attiva(false);
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 0, falliti: 1 });
    await attiva(true);
    await sannoTutti("ASSIGNMENT_CANCELLED_POSIZIONE", id);
  });
});
