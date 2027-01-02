/**
 * apps/api/test/incarichi-annullati.integration.test.ts — una decisione sugli incarichi si può annullare, e una
 * richiesta che non si può più applicare si chiude invece di restare ferma.
 *
 * I difetti: un trasferimento approvato restava «approvato» per sempre se la persona usciva prima che qualcuno lo
 * applicasse; una decisione che aspettava la sua data non si poteva disfare; una chiusura prima dell'inizio, o un
 * incarico principale sopra un altro già finito, si scoprivano solo all'applicazione (il secondo, mai).
 *
 * Giro HTTP intero: propone il responsabile del personale di collaudo, firma e applica la responsabile HR.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deriveCollaudoPassword, readCollaudoKey } from "../scripts/collaudo-access.mjs";
import { closePool, pool } from "../src/db/client.js";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";
import { applicaIncarichiProgrammati } from "../src/modules/approvals/incarichi-programmati.js";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";

senzaCacheDiSessione();

const PROPONE = "people-manager@collaudo.invalid";
const FIRMA = "maria.colombo@rtl-bank.org";
const URL = "/v1/user-position-assignments";

interface Sessione { headers: Record<string, string>; userId: string }
interface Persona { userId: string; positionId: string; assignmentId: string; dal: string }
interface Dettaglio {
  status: string; appliedAt: string | null; metadata: Record<string, unknown>;
  steps: { approvalStepId: string; approverUserId: string }[];
  notApplied: { text: string; message: { code: string; params: Record<string, unknown> } | null } | null;
}
interface InAttesa { approvalRequestId: string; action: string; date: string; cancelRequestId: string | null; canCancel: boolean }

let suite: TestApp;
let propone: Sessione;
let firma: Sessione;
let tenantId = "";
let persone: Persona[] = [];
let libere: string[] = [];
const giorno = new Map<number, string>();
const g = (scarto: number) => giorno.get(scarto)!;

async function entra(email: string, password: string): Promise<Sessione> {
  const r = await loginRaw(suite.app, email, password);
  expect(r.statusCode, r.body).toBe(200);
  const b = r.json() as { csrfToken: string; user: { userId: string } };
  return {
    headers: { cookie: r.cookies.map((c) => `${c.name}=${c.value}`).join("; "), "x-csrf-token": b.csrfToken },
    userId: b.user.userId,
  };
}

const post = (chi: Sessione, url: string, payload?: Record<string, unknown>) =>
  suite.app.inject({ method: "POST", url, headers: chi.headers, ...(payload ? { payload } : {}) });
const codice = (r: { json: () => unknown }) => (r.json() as { error?: { code: string } }).error?.code;
const dettaglio = async (id: string) =>
  (await suite.app.inject({ method: "GET", url: `/v1/approvals/${id}`, headers: firma.headers })).json() as Dettaglio;

async function proponi(url: string, payload: Record<string, unknown>): Promise<string> {
  const r = await post(propone, url, payload);
  expect(r.statusCode, r.body).toBe(201);
  return (r.json() as { approvalRequestId: string }).approvalRequestId;
}
async function approva(id: string): Promise<void> {
  const passo = (await dettaglio(id)).steps.find((s) => s.approverUserId === firma.userId)!;
  const r = await post(firma, `/v1/approvals/${id}/steps/${passo.approvalStepId}/decide`, { decision: "APPROVE" });
  expect(r.statusCode, r.body).toBe(200);
}
const applica = (id: string) => post(firma, `/v1/approvals/${id}/apply`);

/** Proposta, firmata e applicata: torna la richiesta. */
async function decidi(url: string, payload: Record<string, unknown>): Promise<string> {
  const id = await proponi(url, payload);
  await approva(id);
  const r = await applica(id);
  expect(r.statusCode, r.body).toBe(200);
  expect((r.json() as { status: string }).status).toBe("APPLIED");
  return id;
}

async function incarico(id: string) {
  const r = await pool.query<{ stato: string; al: string | null; programmato: boolean; note: string | null }>(
    `SELECT user_position_assignment_status AS stato, to_char(user_position_assignment_end_date, 'YYYY-MM-DD') AS al,
            user_position_assignment_metadata ? 'programmato' AS programmato, user_position_assignment_notes AS note
       FROM sys.sys_user_position_assignments WHERE user_position_assignment_id = $1`, [id]);
  return r.rows[0]!;
}
const stato = (p: Persona, s: string) => pool.query(`UPDATE sys.sys_users SET user_status = $2 WHERE user_id = $1`, [p.userId, s]);
const attese = async (positionId: string) =>
  ((await suite.app.inject({ method: "GET", url: `${URL}/scheduled?positionId=${positionId}`, headers: firma.headers })).json() as { items: InAttesa[] }).items;
/** Chi ha proposto e chi ha firmato hanno l'avviso, che porta alla richiesta. */
async function sannoInDue(id: string): Promise<void> {
  const r = await pool.query<{ uid: string }>(
    `SELECT notification_user_id AS uid FROM sys.sys_inbox_notifications
      WHERE notification_action_url = $1 AND notification_type = 'SYSTEM'`, [`/approvals/${id}`]);
  expect(r.rows.map((x) => x.uid).sort()).toEqual([propone.userId, firma.userId].sort());
}

beforeAll(async () => {
  suite = await buildTestApp();
  propone = await entra(PROPONE, deriveCollaudoPassword(readCollaudoKey(), PROPONE));
  firma = await entra(FIRMA, TEST_PERSONA_PASSWORD);
  tenantId = (await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1`, [firma.userId])).rows[0]!.t;
  const r = await pool.query<Persona>(
    `SELECT a.user_position_assignment_user_id AS "userId", a.user_position_assignment_position_id AS "positionId",
            a.user_position_assignment_id AS "assignmentId", to_char(a.user_position_assignment_start_date, 'YYYY-MM-DD') AS dal
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id AND u.user_status = 'ACTIVE' AND u.user_type IS DISTINCT FROM 'SERVICE'
       JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id AND p.position_is_active
      WHERE a.user_position_assignment_tenant_id = $1 AND a.user_position_assignment_status = 'ACTIVE'
        AND a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_end_date IS NULL
        AND a.user_position_assignment_start_date < ${OGGI_A_ROMA_SQL} - 40
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments x WHERE x.user_position_assignment_user_id = a.user_position_assignment_user_id
                           AND x.user_position_assignment_id <> a.user_position_assignment_id AND x.user_position_assignment_status = 'ACTIVE')
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e WHERE e.user_employment_user_id = u.user_id AND e.user_employment_termination_date IS NOT NULL)
        AND u.user_id <> ALL($2::uuid[])
      ORDER BY 1 LIMIT 9`,
    [tenantId, [propone.userId, firma.userId]],
  );
  expect(r.rows, "nove persone con un incarico solo").toHaveLength(9);
  persone = r.rows;
  libere = (await pool.query<{ id: string }>(
    `SELECT position_id AS id FROM sys.sys_positions p
      WHERE position_tenant_id = $1 AND position_is_active
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a WHERE a.user_position_assignment_position_id = p.position_id
                           AND a.user_position_assignment_status = 'ACTIVE') ORDER BY 1 LIMIT 2`, [tenantId])).rows.map((x) => x.id);
  expect(libere, "due posizioni libere").toHaveLength(2);
  for (const scarto of [-40, -1, 0, 1, 10, 11, 20]) {
    giorno.set(scarto, (await pool.query<{ d: string }>(`SELECT to_char(${OGGI_A_ROMA_SQL} + $1::int, 'YYYY-MM-DD') AS d`, [scarto])).rows[0]!.d);
  }
}, 60_000);

afterAll(async () => {
  await suite.app.close();
  await closePool();
});

describe("una richiesta approvata che non si può più fare si chiude con il motivo", () => {
  it("il trasferimento di chi è uscito prima che lo si applicasse", async () => {
    const p = persone[0]!;
    const id = await proponi(`${URL}/${p.assignmentId}/transfer`, { newPositionId: libere[0], startDate: g(10) });
    await approva(id);
    await stato(p, "DEACTIVATED");

    const r = await applica(id);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ status: "REJECTED", appliedAt: null });
    const d = await dettaglio(id);
    expect(d.notApplied).toMatchObject({ message: { code: "TRANSFER_CANCELLED_PERSONA", params: { from: g(10) } } });
    expect(d.notApplied!.text).toContain("non è più in forza");
    expect(await incarico(p.assignmentId), "chi è uscito lascia la posizione").toMatchObject({ stato: "ENDED", al: g(0) });
    await sannoInDue(id);

    expect((await applica(id)).statusCode, "è chiusa: non si riapplica").toBe(409);
    await stato(p, "ACTIVE");
  }, 30_000);

  it("la chiusura di un incarico finito nel frattempo, e l'assegnazione di una posizione spenta", async () => {
    const p = persone[1]!;
    const prima = await proponi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(-1) });
    const seconda = await proponi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(-1) });
    await approva(prima);
    await approva(seconda);
    expect((await applica(prima)).json()).toMatchObject({ status: "APPLIED" });
    expect((await applica(seconda)).json()).toMatchObject({ status: "REJECTED" });
    expect((await dettaglio(seconda)).notApplied?.message?.code).toBe("TERMINATION_CANCELLED_FINITO");
    expect((await dettaglio(prima)).notApplied).toBeNull();

    const spegni = (si: boolean) => pool.query(`UPDATE sys.sys_positions SET position_is_active = $2 WHERE position_id = $1`, [libere[1], !si]);
    const id = await proponi(URL, { userId: p.userId, positionId: libere[1], startDate: g(0) });
    await approva(id);
    await spegni(true);
    expect((await applica(id)).json()).toMatchObject({ status: "REJECTED" });
    await spegni(false);
    expect((await dettaglio(id)).notApplied?.message?.code).toBe("ASSIGNMENT_CANCELLED_POSIZIONE");
  }, 30_000);

  it("un ostacolo che si può togliere non chiude niente: si riprova", async () => {
    const p = persone[2]!;
    const id = await proponi(URL, { userId: p.userId, positionId: libere[0], kind: "SECONDARY", fte: 0.5, startDate: g(0) });
    await approva(id);
    await stato(p, "SUSPENDED");
    expect((await applica(id)).statusCode).toBe(409);
    expect(await dettaglio(id)).toMatchObject({ status: "APPROVED", notApplied: null });
    await stato(p, "ACTIVE");
    expect((await applica(id)).json()).toMatchObject({ status: "APPLIED" });
  }, 30_000);
});

describe("una decisione che aspetta la sua data si annulla, con la firma di un'altra persona", () => {
  it("una chiusura: l'incarico riprende la fine che aveva, e chi aveva deciso lo sa", async () => {
    const p = persone[3]!;
    await pool.query(`UPDATE sys.sys_user_position_assignments SET user_position_assignment_end_date = $2 WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(20)]);
    await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(11) });
    const chiusura = await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(10) }); // la data corretta dopo
    expect(await incarico(p.assignmentId)).toMatchObject({ al: g(10), programmato: true });

    const id = await proponi(`${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect(await incarico(p.assignmentId), "proporre non basta").toMatchObject({ al: g(10), programmato: true });
    expect(await attese(p.positionId)).toMatchObject([{ approvalRequestId: chiusura, action: "TERMINATE", cancelRequestId: id }]);
    const doppia = await post(propone, `${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect([doppia.statusCode, codice(doppia)]).toEqual([409, "CANCELLATION_PENDING"]);

    await approva(id);
    expect((await applica(id)).json()).toMatchObject({ status: "APPLIED" });
    expect(await incarico(p.assignmentId), "la fine di prima di ogni decisione").toMatchObject({ stato: "ACTIVE", al: g(20), programmato: false });
    expect(await attese(p.positionId)).toEqual([]);
    expect(await dettaglio(chiusura)).toMatchObject({ notApplied: { message: { code: "TERMINATION_CANCELLED_ANNULLATA" } } });
    await sannoInDue(chiusura);
    expect(await applicaIncarichiProgrammati(g(11)), "quel giorno non succede niente").toMatchObject({ applicati: 0 });
    expect((await incarico(p.assignmentId)).stato).toBe("ACTIVE");
  }, 60_000);

  it("un trasferimento e un'assegnazione: nessuno dei due parte quel giorno", async () => {
    const p = persone[4]!;
    const spostamento = await decidi(`${URL}/${p.assignmentId}/transfer`, { newPositionId: libere[0], startDate: g(10) });
    await decidi(`${URL}/scheduled/${spostamento}/cancel`, { reason: "Progetto rinviato" });
    expect(await incarico(p.assignmentId)).toMatchObject({ stato: "ACTIVE", al: null, programmato: false });

    const nuovo = await decidi(URL, { userId: p.userId, positionId: libere[0], kind: "SECONDARY", fte: 0.5, startDate: g(10) });
    await decidi(`${URL}/scheduled/${nuovo}/cancel`, { reason: "Progetto rinviato" });
    expect((await dettaglio(nuovo)).notApplied?.message?.code).toBe("ASSIGNMENT_CANCELLED_ANNULLATA");
    expect(await applicaIncarichiProgrammati(g(10))).toMatchObject({ trovati: 0 });
    const dove = await pool.query(`SELECT 1 FROM sys.sys_user_position_assignments WHERE user_position_assignment_user_id = $1
      AND user_position_assignment_status = 'ACTIVE' AND user_position_assignment_position_id = $2`, [p.userId, libere[0]]);
    expect(dove.rowCount).toBe(0);
  }, 60_000);

  it("non si annulla la chiusura da cui dipende un incarico nuovo, finché quello c'è", async () => {
    const p = persone[5]!;
    const chiusura = await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(10) });
    const nuovo = await decidi(URL, { userId: p.userId, positionId: libere[0], startDate: g(11) });
    const no = await post(propone, `${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect([no.statusCode, codice(no)]).toEqual([409, "POSITION_ASSIGNMENT_NEXT_SCHEDULED"]);
    await decidi(`${URL}/scheduled/${nuovo}/cancel`, { reason: "La persona resta" });
    await decidi(`${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect(await incarico(p.assignmentId)).toMatchObject({ stato: "ACTIVE", al: null, programmato: false });
  }, 60_000);

  it("arrivato il giorno non si annulla più: la richiesta si chiude e lo dice", async () => {
    const p = persone[6]!;
    const chiusura = await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(10) });
    const id = await proponi(`${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    await applicaIncarichiProgrammati(g(11));
    await approva(id);
    expect((await applica(id)).json()).toMatchObject({ status: "REJECTED" });
    expect((await dettaglio(id)).notApplied?.message?.code).toBe("CANCELLATION_TOO_LATE");
    expect(await incarico(p.assignmentId)).toMatchObject({ stato: "ENDED", al: g(10) });
    const dopo = await post(propone, `${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect([dopo.statusCode, codice(dopo)]).toEqual([404, "SCHEDULED_DECISION_NOT_FOUND"]);
  }, 60_000);

  it("firmato e mai applicato, lo applica il rito: il giorno arriva e non succede niente", async () => {
    const p = persone[7]!;
    const spostamento = await decidi(`${URL}/${p.assignmentId}/transfer`, { newPositionId: libere[0], startDate: g(10) });
    const id = await proponi(`${URL}/scheduled/${spostamento}/cancel`, { reason: "Progetto rinviato" });
    await approva(id);
    expect(await applicaIncarichiProgrammati(g(10))).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect(await dettaglio(id)).toMatchObject({ status: "APPLIED", notApplied: null });
    expect(await incarico(p.assignmentId)).toMatchObject({ stato: "ACTIVE", al: null, programmato: false });
  }, 30_000);

  it("il giorno arrivato, anche se il rito non è ancora passato, non si propone più di annullare", async () => {
    const p = persone[7]!;
    const spostamento = await decidi(`${URL}/${p.assignmentId}/transfer`, { newPositionId: libere[0], startDate: g(10) });
    await pool.query(
      `UPDATE sys.sys_user_position_assignments SET user_position_assignment_metadata =
          jsonb_set(user_position_assignment_metadata, '{programmato,startDate}', to_jsonb($2::text)) WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(0)]);
    expect(await attese(p.positionId)).toMatchObject([{ approvalRequestId: spostamento, canCancel: false }]);
    const no = await post(propone, `${URL}/scheduled/${spostamento}/cancel`, { reason: "Progetto rinviato" });
    expect([no.statusCode, codice(no)]).toEqual([409, "POSITION_ASSIGNMENT_NOT_SCHEDULED"]);
    await pool.query(
      `UPDATE sys.sys_user_position_assignments SET user_position_assignment_end_date = NULL,
          user_position_assignment_metadata = user_position_assignment_metadata - 'programmato' WHERE user_position_assignment_id = $1`, [p.assignmentId]);
  }, 30_000);

  it("chi intanto è uscito non torna in servizio, e una fine già passata non nasconde l'incarico che segue", async () => {
    const p = persone[7]!;
    const chiusura = await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(10) });
    const id = await proponi(`${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    await approva(id);
    await stato(p, "DEACTIVATED");
    expect((await applica(id)).json()).toMatchObject({ status: "REJECTED" });
    expect((await dettaglio(id)).notApplied?.message?.code).toBe("CANCELLATION_PERSON_LEFT");
    expect(await incarico(p.assignmentId), "la chiusura resta").toMatchObject({ al: g(10), programmato: true });
    const no = await post(propone, `${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect([no.statusCode, codice(no)]).toEqual([409, "POSITION_ASSIGNMENT_PERSON_LEFT"]);
    await stato(p, "ACTIVE");

    // la fine di prima, rimasta in attesa, intanto è passata: l'incarico riaperto non avrebbe una fine
    await pool.query(
      `UPDATE sys.sys_user_position_assignments SET user_position_assignment_metadata =
          jsonb_set(user_position_assignment_metadata, '{programmato,finePrecedente}', to_jsonb($2::text)) WHERE user_position_assignment_id = $1`,
      [p.assignmentId, g(-1)]);
    const nuovo = await decidi(URL, { userId: p.userId, positionId: libere[0], startDate: g(11) });
    const ancoraNo = await post(propone, `${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    expect([ancoraNo.statusCode, codice(ancoraNo)]).toEqual([409, "POSITION_ASSIGNMENT_NEXT_SCHEDULED"]);
    await decidi(`${URL}/scheduled/${nuovo}/cancel`, { reason: "La persona resta" });
    await decidi(`${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
  }, 60_000);

  it("la persona di cui si decide non è fra chi può firmare", async () => {
    const p = persone[7]!;
    const chiusura = await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(10) });
    const id = await proponi(`${URL}/scheduled/${chiusura}/cancel`, { reason: "La persona resta" });
    const chi = (await dettaglio(id)).steps.map((s) => s.approverUserId);
    expect(chi).not.toContain(p.userId);
    expect(chi, "né chi l'ha chiesto").not.toContain(propone.userId);
    await approva(id);
    await applica(id);
  }, 30_000);
});

describe("ciò che non si potrebbe approvare si rifiuta già alla proposta", () => {
  it("una chiusura prima dell'inizio, un trasferimento nel primo giorno o prima", async () => {
    const p = persone[8]!;
    const vigilia = new Date(Date.parse(p.dal) - 86_400_000).toISOString().slice(0, 10);
    const fine = await post(propone, `${URL}/${p.assignmentId}/terminate`, { endDate: vigilia });
    expect([fine.statusCode, codice(fine)]).toEqual([409, "POSITION_ASSIGNMENT_BEFORE_START"]);
    const sposta = await post(propone, `${URL}/${p.assignmentId}/transfer`, { newPositionId: libere[0], startDate: p.dal });
    expect([sposta.statusCode, codice(sposta)]).toEqual([409, "POSITION_ASSIGNMENT_BEFORE_START"]);
  });

  it("due incarichi principali negli stessi giorni, anche se il primo è già finito", async () => {
    const p = persone[8]!;
    const nuovo = (startDate: string, kind = "PRIMARY") =>
      post(propone, URL, { userId: p.userId, positionId: libere[0], kind, fte: 0.5, startDate });
    const sopra = await nuovo(g(10));
    expect([sopra.statusCode, codice(sopra)]).toEqual([409, "POSITION_ASSIGNMENT_PRIMARY_ACTIVE"]);
    expect((await nuovo(g(10), "SECONDARY")).statusCode, "un secondario convive").toBe(201);

    await proponi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(1) });
    expect((await nuovo(g(1))).statusCode, "l'ultimo giorno è ancora occupato").toBe(409);
    expect((await nuovo(g(10))).statusCode, "la chiusura è già proposta").toBe(201);

    await decidi(`${URL}/${p.assignmentId}/terminate`, { endDate: g(-1) });
    const dentro = await nuovo(g(-1));
    expect([dentro.statusCode, codice(dentro)]).toEqual([409, "POSITION_ASSIGNMENT_OVERLAP"]);
    await decidi(URL, { userId: p.userId, positionId: libere[0], startDate: g(0) });
  }, 60_000);

  it("un incarico già finito e una persona uscita", async () => {
    const finito = persone[6]!;
    const r = await post(propone, `${URL}/${finito.assignmentId}/terminate`, { endDate: g(20) });
    expect([r.statusCode, codice(r)]).toEqual([409, "POSITION_ASSIGNMENT_ENDED"]);
    await stato(finito, "DEACTIVATED");
    const uscita = await post(propone, URL, { userId: finito.userId, positionId: libere[0], startDate: g(20) });
    await stato(finito, "ACTIVE");
    expect([uscita.statusCode, codice(uscita)]).toEqual([409, "POSITION_ASSIGNMENT_PERSON_LEFT"]);
  });
});
