/**
 * apps/api/test/unit/oggi-a-roma-colonne.unit.test.ts — il servizio conta i giorni di Roma, mai quelli della
 * sessione del database.
 *
 * `CURRENT_DATE` segue il fuso della sessione, che in produzione è UTC: fra la mezzanotte e l'una di
 * Roma (le due d'estate) è ancora ieri. Le prove `oggi-a-roma`, `deleghe-oggi-a-roma`, `incarichi-oggi-a-roma` e
 * `in-forza-a-roma` misurano il comportamento delle letture principali; questa legge il codice e ferma chi lo
 * riscrive. Viste e funzioni del database le guarda `in-forza-a-roma`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));

const SBAGLIATA = /\bcurrent_date\b|\b(now\(\)|current_timestamp)::date\b|\bcast\(\s*(now\(\)|current_timestamp)\s+as\s+date\b/i;
const COMMENTO = /^\s*(\*|\/\/|\/\*|--)/;

function righeSbagliate(testo: string): number[] {
  return testo.split("\n").flatMap((r, i) => (SBAGLIATA.test(r) && !COMMENTO.test(r) ? [i + 1] : []));
}

describe("il servizio conta i giorni di Roma", () => {
  it("il controllo riconosce il confronto sbagliato e lascia passare quello giusto", () => {
    expect(righeSbagliate("AND a.user_position_assignment_end_date >= current_date")).toEqual([1]);
    expect(righeSbagliate("SET project_member_ends_on = CURRENT_DATE")).toEqual([1]);
    expect(righeSbagliate("AND a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL}")).toEqual([]);
    expect(righeSbagliate("WHERE c.created_at > now()::date")).toEqual([1]);
    expect(righeSbagliate("WHERE c.created_at > CAST(now() AS date)")).toEqual([1]);
    expect(righeSbagliate(" * mai `CURRENT_DATE`, che segue il fuso della sessione")).toEqual([]);
  });

  it("nessuna riga del codice usa il giorno della sessione", () => {
    const file = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    expect(file.length).toBeGreaterThan(100);
    const trovate = file.flatMap((f) => righeSbagliate(readFileSync(`${SRC}${f}`, "utf8")).map((n) => `${f}:${n}`));
    expect(trovate, "usa OGGI_A_ROMA_SQL (src/lib/date-only.ts)").toEqual([]);
  });
});
