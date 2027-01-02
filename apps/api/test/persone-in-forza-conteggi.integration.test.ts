/**
 * F3c, seconda passata — i conteggi di persone che contavano anche gli ex dipendenti.
 *
 * Dopo le uscite della storia di RTL (16 utenze disattivate, 158 in forza) la scheda VRIO diceva
 * 174 e l'elenco delle persone «174 persone». Qui due ex dipendenti di prova dentro la transazione
 * del file (rollback a fine file): uno con l'utenza disattivata, uno con l'utenza ancora attiva ma
 * la cessazione già arrivata, entrambi con una competenza. Si prova sui repository, senza login,
 * così la prova gira su qualunque copia del database.
 *
 *  - VRIO: l'organico (denominatore della rarità) e i titolari di una competenza non cambiano;
 *  - elenco persone: `presenza=IN_FORZA` non li mostra, `presenza=USCITI` mostra solo loro (e mai
 *    un'utenza tecnica), senza `presenza` l'elenco resta quello di prima (tutte le utenze).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "../src/db/client.js";
import { loadVrioInputs } from "../src/modules/capability-composition/repository.js";
import { listUsers } from "../src/modules/users/repository.js";
import { UserListQuerySchema } from "@heuresys/shared";

let tenantId = "";
let skillGroupId = "";
const ex: string[] = [];

const elenco = (q: Record<string, unknown>) =>
  listUsers(pool, { tenantId, query: UserListQuerySchema.parse({ limit: 200, ...q }) });

let vrioPrima: Awaited<ReturnType<typeof loadVrioInputs>>;
let elencoPrima: Awaited<ReturnType<typeof elenco>>;
let inForzaPrima: Awaited<ReturnType<typeof elenco>>;

beforeAll(async () => {
  const t = await pool.query<{ tenant_id: string }>(`SELECT tenant_id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK'`);
  if (!t.rows[0]) throw new Error("il tenant RTL_BANK non c'è: il caso da provare non c'è");
  tenantId = t.rows[0].tenant_id;

  vrioPrima = await loadVrioInputs(tenantId);
  const gruppo = vrioPrima.groups.find((g) => g.holders > 0);
  if (!gruppo) throw new Error("nessun gruppo di competenze con titolari: il caso da provare non c'è");
  skillGroupId = gruppo.skillGroupId;
  const sk = await pool.query<{ skill_id: string }>(
    `SELECT skill_id FROM sys.sys_skills WHERE skill_group_id = $1 ORDER BY skill_id LIMIT 1`, [skillGroupId]);
  elencoPrima = await elenco({ type: "STANDARD" });
  inForzaPrima = await elenco({ type: "STANDARD", presenza: "IN_FORZA" });

  for (const [email, stato] of [
    ["ex.disattivata@prova-conteggi.invalid", "DEACTIVATED"],
    ["ex.cessata@prova-conteggi.invalid", "ACTIVE"],
  ] as const) {
    const u = await pool.query<{ user_id: string }>(
      `INSERT INTO sys.sys_users (user_tenant_id, user_email, user_display_name, user_last_name, user_status, user_type)
       VALUES ($1, $2, $2, 'Zzprova', $3, 'STANDARD') RETURNING user_id`, [tenantId, email, stato]);
    const uid = u.rows[0]!.user_id;
    ex.push(uid);
    await pool.query(
      `INSERT INTO sys.sys_user_employment (user_employment_user_id, user_employment_tenant_id,
         user_employment_hire_date, user_employment_termination_date, user_employment_status)
       VALUES ($1, $2, DATE '2015-01-01', current_date - 10, 'TERMINATED')`, [uid, tenantId]);
    await pool.query(
      `INSERT INTO sys.sys_user_skills (user_skill_tenant_id, user_skill_user_id, user_skill_skill_id, user_skill_proficiency)
       VALUES ($1, $2, $3, 'EXPERT')`, [tenantId, uid, sk.rows[0]!.skill_id]);
  }
});

describe("F3c — gli ex dipendenti non entrano nei conteggi di oggi", () => {
  it("VRIO: l'organico e i titolari di una competenza non contano chi è uscito", async () => {
    const dopo = await loadVrioInputs(tenantId);
    expect(dopo.headcount).toBe(vrioPrima.headcount);
    const g = dopo.groups.find((x) => x.skillGroupId === skillGroupId);
    expect(g?.holders).toBe(vrioPrima.groups.find((x) => x.skillGroupId === skillGroupId)?.holders);
  });

  it("VRIO: l'organico è quello delle persone in forza, scritto per esteso", async () => {
    const r = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_users u
        WHERE u.user_tenant_id = $1 AND u.user_type NOT IN ('SERVICE', 'GENERATED_INCUMBENT')
          AND u.user_status <> 'DEACTIVATED'
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e
                           WHERE e.user_employment_user_id = u.user_id
                             AND e.user_employment_termination_date <= current_date)`, [tenantId]);
    expect((await loadVrioInputs(tenantId)).headcount).toBe(r.rows[0]?.n);
  });

  it("elenco persone: «in forza» non mostra gli usciti, «usciti» mostra solo persone uscite", async () => {
    const inForza = await elenco({ type: "STANDARD", presenza: "IN_FORZA" });
    expect(inForza.total).toBe(inForzaPrima.total);
    expect(inForza.items.some((u) => ex.includes(u.userId))).toBe(false);

    const usciti = await elenco({ type: "STANDARD", presenza: "USCITI" });
    for (const id of ex) expect(usciti.items.map((u) => u.userId)).toContain(id);
    expect(usciti.items.every((u) => u.type !== "SERVICE")).toBe(true);
    expect(inForza.total + usciti.total).toBe((await elenco({ type: "STANDARD" })).total);
  });

  it("elenco persone: senza la scelta della presenza l'elenco resta quello di tutte le utenze", async () => {
    expect((await elenco({ type: "STANDARD" })).total).toBe(elencoPrima.total + 2);
  });
});
