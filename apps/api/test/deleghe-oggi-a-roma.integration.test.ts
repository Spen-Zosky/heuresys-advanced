/**
 * apps/api/test/deleghe-oggi-a-roma.integration.test.ts — una delega vale dal suo primo giorno al suo
 * ultimo, contati a Roma.
 *
 * Il difetto: le letture confrontavano decorrenza e scadenza con `CURRENT_DATE`, che in produzione
 * segue UTC. Fra la mezzanotte e l'una di Roma (le due d'estate) una delega scaduta il giorno prima
 * dava ancora i poteri del delegante, e una che cominciava quel giorno non li dava ancora.
 *
 * Come in `oggi-a-roma.integration.test.ts`, la prova sposta il fuso della sessione di 24 ore indietro
 * e di 26 avanti: `CURRENT_DATE` non è mai il giorno di Roma, a qualunque ora e stagione giri.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";
import { activeDomainsOf } from "../src/lib/scope/domains.js";
import { chainDelegationsInForceReceived, getDelegation, listDelegations, upcomingApprovedAbsences } from "../src/modules/delegations/repository.js";
import { activeConsolidationDelegations } from "../src/modules/tenant-consolidation/repository.js";

const FUSI = [
  { nome: "la sessione è un giorno indietro", ore: -24 },
  { nome: "la sessione è un giorno avanti", ore: 26 },
];

/** Decorrenza e scadenza come scarto in giorni dal giorno di Roma. */
const CASI = [
  { nome: "comincia oggi", dal: 0, al: null, vale: true },
  { nome: "finisce oggi", dal: -5, al: 0, vale: true },
  { nome: "è finita ieri", dal: -5, al: -1, vale: false },
  { nome: "comincia domani", dal: 1, al: null, vale: false },
];

let tenantId = "";
let delegante = "";
/** Un delegato per caso, con le sue due deleghe: APPROVALS e CONSOLIDATION. */
const caso = new Map<string, { delegato: string; approvazioni: string; consolidamento: string }>();

async function delega(delegato: string, ambito: "APPROVALS" | "CONSOLIDATION", dal: number, al: number | null): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO sys.sys_user_delegations
       (user_delegation_tenant_id, user_delegation_delegator_id, user_delegation_delegate_id, user_delegation_scope,
        user_delegation_groups, user_delegation_starts_on, user_delegation_ends_on, user_delegation_reason)
     VALUES ($1, $2, $3, $4, $5::text[], ${OGGI_A_ROMA_SQL} + $6::int, ${OGGI_A_ROMA_SQL} + $7::int, 'prova: oggi a Roma')
     RETURNING user_delegation_id AS id`,
    [tenantId, delegante, delegato, ambito, ambito === "CONSOLIDATION" ? ["SKILLS"] : null, dal, al],
  );
  return r.rows[0]!.id;
}

beforeAll(async () => {
  // chi decide il consolidamento: la sua delega CONSOLIDATION vale solo se tiene ancora il mandato
  const d = await pool.query<{ u: string; t: string }>(
    `SELECT u.user_id AS u, u.user_tenant_id AS t
       FROM sys.sys_users u
       JOIN sys.sys_user_auth_roles uar ON uar.user_auth_role_user_id = u.user_id AND uar.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_role_permissions rp ON rp.auth_role_id = uar.user_auth_role_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id AND p.auth_permission_code = 'consolidation:decide'
      WHERE u.user_status = 'ACTIVE'
        AND (SELECT count(*) FROM sys.sys_users x WHERE x.user_tenant_id = u.user_tenant_id AND x.user_status = 'ACTIVE') > 20
      ORDER BY u.user_id LIMIT 1`,
  );
  expect(d.rows[0], "una persona attiva con il mandato di decidere il consolidamento").toBeDefined();
  delegante = d.rows[0]!.u;
  tenantId = d.rows[0]!.t;

  // e senza assenze ancora aperte, così quelle scritte dalla prova sono le sole che contano
  const p = await pool.query<{ u: string }>(
    `SELECT u.user_id AS u FROM sys.sys_users u
      WHERE u.user_tenant_id = $1 AND u.user_status = 'ACTIVE' AND u.user_id <> $2
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_delegations x WHERE x.user_delegation_delegate_id = u.user_id)
        AND NOT EXISTS (SELECT 1 FROM sys.sys_time_off_requests q
                         WHERE q.request_subject_user_id = u.user_id AND q.request_end_date >= ${OGGI_A_ROMA_SQL} - 2)
      ORDER BY u.user_id LIMIT $3`,
    [tenantId, delegante, CASI.length],
  );
  expect(p.rows, "un delegato libero per ogni caso").toHaveLength(CASI.length);
  for (const [i, c] of CASI.entries()) {
    const delegato = p.rows[i]!.u;
    caso.set(c.nome, {
      delegato,
      approvazioni: await delega(delegato, "APPROVALS", c.dal, c.al),
      consolidamento: await delega(delegato, "CONSOLIDATION", c.dal, c.al),
    });
  }
});

afterEach(async () => {
  await pool.query("SET TIME ZONE DEFAULT");
});

afterAll(async () => {
  await closePool();
});

describe.each(FUSI)("le deleghe contano i giorni di Roma anche quando $nome", ({ ore }) => {
  it("la sessione spostata non è al giorno di Roma", async () => {
    await pool.query(`SET TIME ZONE ${ore}`);
    const r = await pool.query<{ scarto: number }>(`SELECT CURRENT_DATE - ${OGGI_A_ROMA_SQL} AS scarto`);
    expect(Math.sign(Number(r.rows[0]!.scarto))).toBe(Math.sign(ore));
  });

  it.each(CASI)("una delega che $nome: vale = $vale, in ogni lettura", async ({ nome, vale }) => {
    const c = caso.get(nome)!;
    await pool.query(`SET TIME ZONE ${ore}`);

    expect((await getDelegation(pool, tenantId, c.approvazioni))?.isInForce, "lo stato mostrato").toBe(vale);

    const elenco = await listDelegations(pool, tenantId, { delegateUserId: c.delegato, inForce: true, limit: 50, offset: 0 });
    expect(elenco.items.map((d) => d.delegationId).sort(), "l'elenco delle deleghe in vigore").toEqual(vale ? [c.approvazioni, c.consolidamento].sort() : []);
    expect(elenco.total).toBe(vale ? 2 : 0);

    const catena = await chainDelegationsInForceReceived(pool, tenantId, c.delegato);
    expect(catena.map((d) => d.delegationId), "le approvazioni per conto del delegante").toEqual(vale ? [c.approvazioni] : []);

    const consolidamento = await activeConsolidationDelegations(pool, tenantId, c.delegato);
    expect(consolidamento.map((d) => d.delegationId), "il potere sul consolidamento").toEqual(vale ? [c.consolidamento] : []);

    const domini = await activeDomainsOf(pool, { userId: c.delegato, tenantId, roles: ["USER"] });
    expect(domini.has("delegation"), "il dominio del delegato").toBe(vale);
  });

  it("le assenze per cui proporre una delega: quella che finisce oggi sì, quella finita ieri no", async () => {
    const chi = caso.get("comincia oggi")!.delegato;
    await pool.query(
      `DELETE FROM sys.sys_time_off_requests WHERE request_subject_user_id = $1 AND request_natural_key LIKE 'oggi-a-roma-%'`,
      [chi],
    );
    for (const [dal, al] of [[-3, 0], [-3, -1], [30, 31], [31, 32]] as const) {
      await pool.query(
        `INSERT INTO sys.sys_time_off_requests
           (request_tenant_id, request_natural_key, request_subject_user_id, request_leave_type, request_start_date, request_end_date, request_days_requested, request_status)
         VALUES ($1, $2, $3, 'VACATION', ${OGGI_A_ROMA_SQL} + $4::int, ${OGGI_A_ROMA_SQL} + $5::int, 1, 'APPROVED')`,
        [tenantId, `oggi-a-roma-${randomUUID()}`, chi, dal, al],
      );
    }
    const giorno = async (n: number) =>
      (await pool.query<{ d: string }>(`SELECT to_char(${OGGI_A_ROMA_SQL} + $1::int, 'YYYY-MM-DD') AS d`, [n])).rows[0]!.d;
    // finisce oggi e comincia fra 30 giorni sì; finita ieri e comincia fra 31 giorni no
    const attese = [await giorno(0), await giorno(31)];

    await pool.query(`SET TIME ZONE ${ore}`);
    const fini = (await upcomingApprovedAbsences(pool, tenantId, chi, 30)).map((a) => a.endsOn);
    expect(fini).toEqual(attese);
  });
});
