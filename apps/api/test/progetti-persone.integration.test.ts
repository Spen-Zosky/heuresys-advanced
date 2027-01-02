/**
 * apps/api/test/progetti-persone.integration.test.ts — aggiungere, cambiare di ruolo e togliere una
 * persona da un progetto.
 *
 * Il difetto: l'UPDATE riceveva sette valori e ne nominava sei, e PostgreSQL rifiuta un parametro di
 * cui non sa il tipo (42P18). Aggiungere una persona rispondeva 500 sempre, e nessuna prova lo chiedeva.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";
import * as repo from "../src/modules/projects/repository.js";
import { projectsService } from "../src/modules/projects/service.js";

let attore: ActorContext;
let progetto = "";
let persone: string[] = [];
let altroCliente = "";
let oggi = "";
let traUnMese = "";

const membro = async (userId: string) => (await repo.loadProjectMembers(pool, progetto)).filter((m) => m.userId === userId);
const metti = (userId: string, body: Parameters<typeof projectsService.upsertMember>[3]) =>
  projectsService.upsertMember(attore, progetto, userId, body);

beforeAll(async () => {
  const t = await pool.query<{ t: string }>(
    `SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_tenant_id IS NOT NULL AND user_status = 'ACTIVE'
      GROUP BY 1 ORDER BY count(*) DESC LIMIT 1`,
  );
  const tenantId = t.rows[0]!.t;
  const r = await pool.query<{ id: string }>(
    `SELECT user_id AS id FROM sys.sys_users WHERE user_tenant_id = $1 AND user_status = 'ACTIVE' AND user_type IS DISTINCT FROM 'SERVICE'
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e
                         WHERE e.user_employment_user_id = user_id AND e.user_employment_termination_date IS NOT NULL)
      ORDER BY 1 LIMIT 6`, [tenantId]);
  persone = r.rows.map((x) => x.id);
  expect(persone).toHaveLength(6);
  const altro = await pool.query<{ id: string }>(
    `SELECT user_id AS id FROM sys.sys_users WHERE user_tenant_id <> $1 ORDER BY 1 LIMIT 1`, [tenantId]);
  altroCliente = altro.rows[0]!.id;
  const d = await pool.query<{ oggi: string; poi: string }>(
    `SELECT to_char(${OGGI_A_ROMA_SQL}, 'YYYY-MM-DD') AS oggi, to_char(${OGGI_A_ROMA_SQL} + 30, 'YYYY-MM-DD') AS poi`);
  oggi = d.rows[0]!.oggi;
  traUnMese = d.rows[0]!.poi;
  attore = { userId: persone[0]!, tenantId, roles: ["PLATFORM_ADMIN"] } as ActorContext;
  const codice = `persone-${randomUUID().slice(0, 8)}`;
  progetto = await repo.insertProject(pool, tenantId, { code: codice, name: codice, status: "ACTIVE" }, persone[0]!);
});

afterAll(async () => {
  await closePool();
});

describe("le persone di un progetto", () => {
  it("aggiungere una persona: da oggi, con il suo ruolo", async () => {
    const p = await metti(persone[0]!, { role: "MEMBER" });
    expect(p.members).toHaveLength(1);
    expect(await membro(persone[0]!)).toMatchObject([{ role: "MEMBER", startsOn: oggi, endsOn: null, isCurrent: true }]);
  });

  it("cambiarle ruolo aggiorna la stessa appartenenza", async () => {
    await metti(persone[0]!, { role: "LEAD" });
    expect(await membro(persone[0]!)).toMatchObject([{ role: "LEAD", startsOn: oggi, endsOn: null }]);
  });

  it("un secondo capo in carica si rifiuta con un errore che si legge", async () => {
    await expect(metti(persone[1]!, { role: "LEAD" })).rejects.toMatchObject({ code: "PROJECT_LEAD_ALREADY_SET" });
  });

  it("nemmeno da più avanti, e chi guida non ha una scadenza", async () => {
    await expect(metti(persone[1]!, { role: "LEAD", startsOn: traUnMese })).rejects.toMatchObject({ code: "PROJECT_LEAD_ALREADY_SET" });
    await expect(metti(persone[0]!, { role: "LEAD", endsOn: traUnMese })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(await membro(persone[0]!)).toMatchObject([{ role: "LEAD", endsOn: null }]);
  });

  it("chi guida non perde il ruolo per essere stato rimesso nell'elenco", async () => {
    await expect(metti(persone[0]!, { role: "MEMBER" })).rejects.toMatchObject({ code: "PROJECT_LEAD_DEMOTION" });
    expect(await membro(persone[0]!)).toMatchObject([{ role: "LEAD", endsOn: null }]);
  });

  it("tolto il capo, chi c'era già prima si nomina lo stesso giorno", async () => {
    await metti(persone[4]!, { role: "MEMBER", startsOn: "2024-01-01" });
    await projectsService.removeMember(attore, progetto, persone[0]!);
    await metti(persone[4]!, { role: "LEAD" });
    expect(await membro(persone[4]!)).toMatchObject([{ role: "LEAD", startsOn: "2024-01-01", endsOn: null }]);
  });

  it("cambiare ruolo non toglie la data di uscita; dirlo sì", async () => {
    await metti(persone[5]!, { role: "MEMBER", endsOn: traUnMese });
    await metti(persone[5]!, { role: "OBSERVER" });
    expect(await membro(persone[5]!)).toMatchObject([{ role: "OBSERVER", endsOn: traUnMese }]);
    await metti(persone[5]!, { role: "OBSERVER", endsOn: null });
    expect(await membro(persone[5]!)).toMatchObject([{ endsOn: null }]);
  });

  it("chi era in scadenza e diventa responsabile non scade più; chi ha guidato fino a oggi resta con un altro ruolo", async () => {
    await metti(persone[5]!, { role: "OBSERVER", endsOn: traUnMese });
    await projectsService.removeMember(attore, progetto, persone[4]!);
    await metti(persone[5]!, { role: "LEAD" });
    expect(await membro(persone[5]!)).toMatchObject([{ role: "LEAD", endsOn: null }]);

    await projectsService.removeMember(attore, progetto, persone[5]!);
    await metti(persone[5]!, { role: "MEMBER" });
    expect(await membro(persone[5]!), "cominciato oggi: non c'è storia da perdere").toMatchObject([{ role: "MEMBER", startsOn: oggi, endsOn: null }]);

    // una riga per persona, qualunque sia la strada: il ruolo è quello di adesso
    const p = await metti(persone[4]!, { role: "MEMBER" });
    expect(await membro(persone[4]!)).toMatchObject([{ role: "MEMBER", startsOn: "2024-01-01", endsOn: null, isLastDay: false }]);
    expect(p.memberCount).toBe(p.members.filter((m) => m.isCurrent).length);
    await metti(persone[4]!, { role: "LEAD" });
    expect(await membro(persone[4]!), "rimesso a guidare: come se non fosse stato tolto").toMatchObject([
      { role: "LEAD", startsOn: "2024-01-01", endsOn: null, isLastDay: false }]);
  });

  it("nell'ultimo giorno previsto un membro cambia ruolo e si proroga come il giorno prima", async () => {
    await pool.query(
      `UPDATE sys.sys_project_members SET project_member_starts_on = '2024-02-01', project_member_ends_on = $3
        WHERE project_member_project_id = $1 AND project_member_user_id = $2`, [progetto, persone[5], oggi]);
    await metti(persone[5]!, { role: "CONTRIBUTOR", endsOn: traUnMese });
    expect(await membro(persone[5]!)).toMatchObject([{ role: "CONTRIBUTOR", startsOn: "2024-02-01", endsOn: traUnMese }]);
  });

  it("nell'ultimo giorno previsto cambiare solo il ruolo non prolunga nessuno; tolto e rimesso, invece, resta", async () => {
    const scade = () => pool.query(
      `UPDATE sys.sys_project_members SET project_member_ends_on = $3 WHERE project_member_project_id = $1 AND project_member_user_id = $2`,
      [progetto, persone[5], oggi]);
    await scade();
    await metti(persone[5]!, { role: "OBSERVER" });
    expect(await membro(persone[5]!), "la data di uscita resta").toMatchObject([{ role: "OBSERVER", endsOn: oggi, isLastDay: true }]);

    await projectsService.removeMember(attore, progetto, persone[5]!); // tolta proprio oggi, che era già l'ultimo giorno
    await metti(persone[5]!, { role: "CONTRIBUTOR" });
    expect(await membro(persone[5]!)).toMatchObject([{ role: "CONTRIBUTOR", endsOn: null }]);
    await scade(); // la decisione di togliere non vale due volte
    await metti(persone[5]!, { role: "MEMBER" });
    expect(await membro(persone[5]!)).toMatchObject([{ role: "MEMBER", endsOn: oggi }]);
  });

  it("chi ha già cominciato non si sposta nel futuro: la sua storia si perderebbe", async () => {
    for (const startsOn of [traUnMese, oggi]) {
      await expect(metti(persone[4]!, { role: "LEAD", startsOn })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(await membro(persone[4]!)).toMatchObject([{ startsOn: "2024-01-01" }]);
  });

  it("chi è di un altro cliente, o è disattivato, non entra", async () => {
    const assente = { code: "PROJECT_PERSON_NOT_AVAILABLE" };
    await expect(metti(altroCliente, { role: "MEMBER" })).rejects.toMatchObject(assente);
    await expect(metti(randomUUID(), { role: "MEMBER" })).rejects.toMatchObject(assente);
    expect(await membro(altroCliente)).toEqual([]);
    await pool.query(`UPDATE sys.sys_users SET user_status = 'DEACTIVATED' WHERE user_id = $1`, [persone[2]]);
    await expect(metti(persone[2]!, { role: "MEMBER" })).rejects.toMatchObject(assente);
    await pool.query(`UPDATE sys.sys_users SET user_status = 'ACTIVE' WHERE user_id = $1`, [persone[2]]);
  });

  it("una fine che precede l'inizio si rifiuta, anche quando l'inizio non è scritto", async () => {
    await expect(metti(persone[1]!, { role: "MEMBER", startsOn: traUnMese, endsOn: oggi })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(metti(persone[1]!, { role: "MEMBER", endsOn: "2020-01-01" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(metti(persone[1]!, { role: "MEMBER", startsOn: "2019-01-01", endsOn: "2020-01-01" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(await membro(persone[1]!)).toEqual([]);
  });

  it("togliere chi c'è: resta la storia, con oggi come ultimo giorno", async () => {
    await metti(persone[2]!, { role: "MEMBER" });
    await projectsService.removeMember(attore, progetto, persone[2]!);
    expect(await membro(persone[2]!)).toMatchObject([{ endsOn: oggi }]);
    await metti(persone[2]!, { role: "MEMBER" });
    expect(await membro(persone[2]!), "rimessa lo stesso giorno, resta").toMatchObject([{ endsOn: null }]);
  });

  it("togliere chi non ha ancora cominciato: si rifiuta con un errore che si legge, e niente si perde", async () => {
    await metti(persone[3]!, { role: "MEMBER", startsOn: traUnMese });
    expect(await membro(persone[3]!)).toMatchObject([{ startsOn: traUnMese, isCurrent: false }]);
    await expect(projectsService.removeMember(attore, progetto, persone[3]!)).rejects.toMatchObject({ code: "PROJECT_MEMBER_NOT_STARTED" });
    expect(await membro(persone[3]!)).toMatchObject([{ startsOn: traUnMese, endsOn: null }]);
    await metti(persone[3]!, { role: "MEMBER", startsOn: oggi });
    await projectsService.removeMember(attore, progetto, persone[3]!);
    expect(await membro(persone[3]!)).toMatchObject([{ startsOn: oggi, endsOn: oggi }]);
    await projectsService.removeMember(attore, progetto, persone[3]!);
    expect(await membro(persone[3]!), "chiederlo due volte non cambia niente").toMatchObject([{ startsOn: oggi, endsOn: oggi }]);
    await expect(projectsService.removeMember(attore, progetto, altroCliente)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("chi guida decide degli altri e non di sé; tolto, non decide più di nessuno", async () => {
    const capo = { ...attore, userId: persone[4]!, roles: ["TEAM_LEADER"] } as ActorContext;
    const daCapo = (userId: string) => projectsService.upsertMember(capo, progetto, userId, { role: "LEAD" });
    await projectsService.upsertMember(capo, progetto, persone[1]!, { role: "MEMBER" });
    for (const scritto of [persone[4]!, persone[4]!.toUpperCase()]) {
      await expect(daCapo(scritto)).rejects.toMatchObject({ code: "PROJECT_SELF_MEMBERSHIP" });
      await expect(projectsService.removeMember(capo, progetto, scritto)).rejects.toMatchObject({ code: "PROJECT_SELF_MEMBERSHIP" });
    }
    // la pagina offre «Togli» solo dove riesce: non su di sé, non su chi è già stato tolto oggi
    const siToglie = async (chi: ActorContext) => (await projectsService.getById(chi, progetto)).members
      .filter((m) => m.isCurrent && m.canRemove).map((m) => m.userId).sort();
    const presenti = (await repo.loadProjectMembers(pool, progetto)).filter((m) => m.isCurrent && m.endsOn !== oggi).map((m) => m.userId);
    expect(presenti).toContain(persone[4]);
    expect(await siToglie(attore)).toEqual([...presenti].sort());
    expect(await siToglie(capo)).toEqual(presenti.filter((x) => x !== persone[4]).sort());
    await projectsService.removeMember(attore, progetto, persone[4]!);
    expect((await projectsService.getById(capo, progetto)).canManage, "la pagina non gli offre più niente").toBe(false);
    expect(await siToglie(capo)).toEqual([]);
    await metti(persone[1]!, { role: "LEAD" });
    for (const altro of [persone[4]!, persone[5]!]) await expect(daCapo(altro)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    await expect(projectsService.removeMember(capo, progetto, persone[1]!)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    expect((await membro(persone[1]!)).at(-1)).toMatchObject({ role: "LEAD", endsOn: null });
  });

  it("chi è sospeso resta nel progetto e il suo ruolo si può cambiare, ma non può guidarlo", async () => {
    await pool.query(`UPDATE sys.sys_users SET user_status = 'SUSPENDED' WHERE user_id = $1`, [persone[5]]);
    await metti(persone[5]!, { role: "CONTRIBUTOR" });
    expect((await membro(persone[5]!)).at(-1)).toMatchObject({ role: "CONTRIBUTOR" });
    await projectsService.removeMember(attore, progetto, persone[1]!);
    await expect(metti(persone[5]!, { role: "LEAD" })).rejects.toMatchObject({ code: "PROJECT_PERSON_NOT_AVAILABLE" });
    await pool.query(`UPDATE sys.sys_users SET user_status = 'ACTIVE' WHERE user_id = $1`, [persone[5]]);
  });
});
