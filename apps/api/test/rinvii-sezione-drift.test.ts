/**
 * apps/api/test/rinvii-sezione-drift.test.ts — guardia anti-deriva dei rinvii a una sezione.
 *
 * Prima (D-66) qui si confrontavano i gruppi di schede scritti a mano in
 * apps/web/src/components/section-tabs.tsx con il registro della barra. Dal 2026-12-07
 * (navigazione A + C, decisione di Enzo) le schede sono le voci del sottogruppo della barra,
 * generate dalla struttura: non c'è più un elenco parallelo che possa derivare. Restano i tre
 * indirizzi vecchi che rinviano a una sezione della pagina madre (apps/web/src/lib/rinvio-sezione.ts):
 *
 *  1. ogni pagina madre è una voce ATTIVA di sys_ui_interfaces — il rinvio porta a una pagina che
 *     la barra mostra, non in un vicolo;
 *  2. ogni madre ha la sua page.tsx, e ogni indirizzo vecchio ha una page.tsx che fa il rinvio.
 *
 * Le attese si ricavano dalle fonti vere (il file dei rinvii, il registro vivo, l'albero delle
 * rotte di Next): nessun elenco duplicato qui.
 */

import { describe, it, expect, afterAll } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pool, closePool } from "../src/db/client.js";

const WEB_ROOT = join(import.meta.dirname, "..", "..", "web", "src");
const RINVII_FILE = join(WEB_ROOT, "lib", "rinvio-sezione.ts");
const APP_DIR = join(WEB_ROOT, "app", "(authenticated)");

interface Rinvio { vecchio: string; madre: string }

function leggiRinvii(): Rinvio[] {
  const src = readFileSync(RINVII_FILE, "utf8");
  return [...src.matchAll(/"(\/[^"]+)":\s*\{\s*madre:\s*"(\/[^"]+)"/g)].map((m) => ({ vecchio: m[1]!, madre: m[2]! }));
}

const pagina = (rotta: string) => join(APP_DIR, ...rotta.replace(/^\//, "").split("/"), "page.tsx");

describe("rinvii a una sezione ↔ registro della barra ↔ albero delle rotte", () => {
  afterAll(async () => {
    await closePool();
  });

  it("legge i rinvii dal file (controllo di sanità)", () => {
    expect(leggiRinvii().length).toBeGreaterThanOrEqual(3);
  });

  it("ogni pagina madre è una voce ATTIVA di sys_ui_interfaces", async () => {
    const res = await pool.query<{ route: string }>(
      `SELECT ui_interface_route AS route FROM sys.sys_ui_interfaces WHERE ui_interface_is_active`,
    );
    const attive = new Set(res.rows.map((r) => r.route));
    for (const r of leggiRinvii()) {
      expect(attive.has(r.madre), `rinvio ${r.vecchio}: la madre ${r.madre} non è una voce attiva della barra`).toBe(true);
    }
  });

  it("ogni madre ha la sua pagina, e ogni indirizzo vecchio è davvero il rinvio", () => {
    for (const r of leggiRinvii()) {
      expect(existsSync(pagina(r.madre)), `manca ${pagina(r.madre)}`).toBe(true);
      const vecchia = pagina(r.vecchio);
      expect(existsSync(vecchia), `manca ${vecchia}`).toBe(true);
      expect(readFileSync(vecchia, "utf8")).toContain(`indirizzoSezione("${r.vecchio}"`);
    }
  });
});
