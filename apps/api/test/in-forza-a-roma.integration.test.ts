/**
 * apps/api/test/in-forza-a-roma.integration.test.ts — chi cessa esce dall'organico quando comincia il giorno a Roma.
 *
 * Il difetto: «in forza» si chiedeva con `current_date`, che segue il fuso della sessione (UTC in produzione). Fra la
 * mezzanotte e l'una di Roma, le due d'estate, chi era cessato risultava ancora in forza. Come in
 * `oggi-a-roma.integration.test.ts`, la prova sposta il fuso della sessione di un giorno: se qualcuno usa di nuovo il
 * giorno della sessione, sbaglia a qualunque ora la prova giri.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import { OGGI_A_ROMA_SQL, oggiARoma } from "../src/lib/date-only.js";
import { personaInForza } from "../src/lib/scope/persone.js";

const persone = { cessaOggi: "", cessaDomani: "" };

beforeAll(async () => {
  const t = await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK'`);
  for (const [chi, giorni] of [["cessaOggi", 0], ["cessaDomani", 1]] as const) {
    const email = `${chi.toLowerCase()}.${randomUUID().slice(0, 8)}@prova-roma.invalid`;
    const u = await pool.query<{ id: string }>(
      `INSERT INTO sys.sys_users (user_tenant_id, user_email, user_display_name, user_status, user_type)
       VALUES ($1, $2, $2, 'ACTIVE', 'STANDARD') RETURNING user_id AS id`, [t.rows[0]!.id, email]);
    persone[chi] = u.rows[0]!.id;
    await pool.query(
      `INSERT INTO sys.sys_user_employment (user_employment_user_id, user_employment_tenant_id, user_employment_hire_date,
         user_employment_termination_date, user_employment_status)
       VALUES ($1, $2, DATE '2015-01-01', ${OGGI_A_ROMA_SQL} + $3::int, 'ACTIVE')`, [u.rows[0]!.id, t.rows[0]!.id, giorni]);
  }
});

afterEach(async () => {
  await pool.query("SET TIME ZONE DEFAULT");
});

afterAll(async () => {
  await closePool();
});

describe.each([{ nome: "indietro", ore: -24 }, { nome: "avanti", ore: 26 }])("la sessione è un giorno $nome", ({ ore }) => {
  it("chi cessa oggi a Roma è già uscito, chi cessa domani è ancora in forza", async () => {
    await pool.query(`SET TIME ZONE ${ore}`);
    const scarto = await pool.query<{ n: number }>(`SELECT CURRENT_DATE - ${OGGI_A_ROMA_SQL} AS n`);
    expect(Math.sign(Number(scarto.rows[0]!.n)), "il giorno della sessione non è quello di Roma").toBe(Math.sign(ore));
    const r = await pool.query<{ id: string; servizio: boolean; database: boolean }>(
      `SELECT u.user_id AS id, ${personaInForza("u")} AS servizio, sys.sys_cockpit_persona_in_forza(u.user_id) AS database
         FROM sys.sys_users u WHERE u.user_id = ANY($1::uuid[])`, [Object.values(persone)]);
    const di = (id: string) => r.rows.find((x) => x.id === id);
    expect(di(persone.cessaOggi)).toMatchObject({ servizio: false, database: false });
    expect(di(persone.cessaDomani)).toMatchObject({ servizio: true, database: true });
  });
});

describe("il giorno di oggi è uno solo", () => {
  it("nel codice e nel database", async () => {
    const r = await pool.query<{ d: string }>(`SELECT to_char(${OGGI_A_ROMA_SQL}, 'YYYY-MM-DD') AS d`);
    expect(oggiARoma()).toBe(r.rows[0]!.d);
    expect(oggiARoma(0, new Date("2027-07-14T22:30:00Z"))).toBe("2027-07-15");
    expect(oggiARoma(0, new Date("2027-01-14T22:30:00Z"))).toBe("2027-01-14");
    expect(oggiARoma(1, new Date("2027-03-28T00:30:00Z")), "il giorno del cambio dell'ora").toBe("2027-03-29");
  });

  it("nessuna vista e nessuna funzione della piattaforma usa il giorno della sessione", async () => {
    // `now()::date` in una vista diventa `(now())::date`
    const sbagliato = "\\mcurrent_date\\M|\\mnow\\(\\)\\)?::date";
    const r = await pool.query<{ nome: string }>(
      `SELECT viewname AS nome FROM pg_views WHERE schemaname IN ('sys', 'staging') AND definition ~* $1
        UNION ALL
       SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('sys', 'staging') AND p.prosrc ~* $1
          -- i controlli dello storico li crea la custodia dal suo file, non la catena: la prova qui sotto legge il file
          AND p.proname NOT LIKE 'storia36_check_%'
        ORDER BY 1`, [sbagliato]);
    expect(r.rows.map((x) => x.nome), "usa (now() AT TIME ZONE 'Europe/Rome')::date nel file che le crea").toEqual([]);
  });

  it("nemmeno i controlli dello storico, nel file da cui la custodia li crea", () => {
    const file = readFileSync(fileURLToPath(new URL("../../../db/scripts/verify-storia36.sql", import.meta.url)), "utf8");
    const controlli = [...file.matchAll(/CREATE OR REPLACE FUNCTION staging\.(storia36_check_\w+)[\s\S]*?\nEND \$fn\$;/g)];
    expect(controlli.length, "i controlli si riconoscono nel file").toBeGreaterThan(50);
    const senzaCommenti = (sql: string) => sql.replace(/--.*$/gm, "");
    expect(controlli.filter((c) => /\bcurrent_date\b|\bnow\(\)::date/i.test(senzaCommenti(c[0]))).map((c) => c[1])).toEqual([]);
  });
});
