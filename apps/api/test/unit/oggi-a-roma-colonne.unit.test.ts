/**
 * apps/api/test/unit/oggi-a-roma-colonne.unit.test.ts — documenti, deleghe, incarichi e progetti si
 * confrontano con il giorno di Roma, mai con `CURRENT_DATE`.
 *
 * `CURRENT_DATE` segue il fuso della sessione, che in produzione è UTC: fra la mezzanotte e l'una di
 * Roma (le due d'estate) è ancora ieri. Le prove `oggi-a-roma`, `deleghe-oggi-a-roma` e
 * `incarichi-oggi-a-roma` misurano il comportamento delle letture principali; questa legge il codice e
 * ferma chi riscrive il confronto diretto. Guarda una riga alla volta e solo il servizio: un alias o una
 * funzione del database le sfuggono.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));

const COLONNE = [
  "document_(effective|expires)_date",
  "user_delegation_(starts|ends)_on",
  "user_position_assignment_(start|end)_date",
  "project_(member_)?(starts|ends)_on",
].join("|");
const SBAGLIATA = new RegExp(`(${COLONNE}).*\\bcurrent_date\\b|\\bcurrent_date\\b.*(${COLONNE})`, "i");

function righeSbagliate(testo: string): number[] {
  return testo.split("\n").flatMap((r, i) => (SBAGLIATA.test(r) ? [i + 1] : []));
}

describe("documenti, deleghe, incarichi e progetti contano i giorni di Roma", () => {
  it("il controllo riconosce il confronto sbagliato e lascia passare quello giusto", () => {
    expect(righeSbagliate("AND a.user_position_assignment_end_date >= current_date")).toEqual([1]);
    expect(righeSbagliate("SET project_member_ends_on = CURRENT_DATE")).toEqual([1]);
    expect(righeSbagliate("AND a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL}")).toEqual([]);
    expect(righeSbagliate("AND c.user_contract_end_date >= current_date")).toEqual([]);
  });

  it("nessuna riga del codice confronta quelle date con CURRENT_DATE", () => {
    const file = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    expect(file.length).toBeGreaterThan(100);
    const trovate = file.flatMap((f) => righeSbagliate(readFileSync(`${SRC}${f}`, "utf8")).map((n) => `${f}:${n}`));
    expect(trovate, "usa OGGI_A_ROMA_SQL (src/lib/date-only.ts)").toEqual([]);
  });
});
