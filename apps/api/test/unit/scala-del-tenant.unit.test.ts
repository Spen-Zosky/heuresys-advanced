/**
 * apps/api/test/unit/scala-del-tenant.unit.test.ts — da dove viene la scala dei livelli di un tenant, senza database.
 *
 * Caso reale (RTL Bank, misurato in sola lettura sulla produzione il 2026-12-01): il modello attivo non porta il contratto
 * collettivo, i suoi livelli stanno nella versione della corsa in consolidamento. La scala si prende dai modelli attivi; se lì non
 * c'è, dalla corsa del tenant che la porta, con fonte CORSA; se non c'è nemmeno lì, resta vuota.
 */
import { describe, expect, it } from "vitest";
import { scalaDelTenant } from "../../src/modules/hierarchy-levels/repository.js";
import type { DbConnector } from "../../src/modules/tenant-materialization/build-source.js";

type Riga = Record<string, unknown>;

/** Un connettore finto: risponde secondo la tabella che la query legge, e registra i parametri delle letture dei livelli. */
function finto(dati: { attive: string[]; corsa: string[]; livelli: Record<string, string[]> }) {
  const chiamate: unknown[][] = [];
  const q = {
    async query(sql: string, params: unknown[] = []): Promise<{ rows: Riga[] }> {
      if (sql.includes("to_regclass")) return { rows: [{ ok: true }] };
      if (sql.includes("sys_blueprint_activations")) return { rows: dati.attive.map((id) => ({ id })) };
      if (sql.includes("sys_blueprint_runs")) {
        expect(params[0]).toBe("tenant-1");
        return { rows: dati.corsa.map((id) => ({ id })) };
      }
      if (sql.includes("sys_blueprint_content_ccnl_levels")) {
        chiamate.push(params);
        const versioni = (params[0] as string[]) ?? [];
        return { rows: versioni.flatMap((v) => (dati.livelli[v] ?? []).map((code) => ({ code }))) };
      }
      throw new Error(`query non prevista: ${sql.slice(0, 60)}`);
    },
  };
  return { q: q as unknown as DbConnector, chiamate };
}

describe("scalaDelTenant", () => {
  it("prende la scala dai modelli attivi quando la portano", async () => {
    const { q } = finto({ attive: ["v-attiva"], corsa: ["v-corsa"], livelli: { "v-attiva": ["L1", "L2"], "v-corsa": ["X"] } });
    const r = await scalaDelTenant(q, "tenant-1");
    expect(r.fonte).toBe("ATTIVAZIONI");
    expect(r.versioni).toEqual(["v-attiva"]);
    expect(r.scala.ordine).toEqual(["L1", "L2"]);
  });

  it("ripiega sulla corsa del tenant quando i modelli attivi non hanno il contratto (caso RTL)", async () => {
    const { q } = finto({ attive: ["v-attiva"], corsa: ["v-corsa"], livelli: { "v-corsa": ["3AREA_L1", "QD1", "DIR"] } });
    const r = await scalaDelTenant(q, "tenant-1");
    expect(r.fonte).toBe("CORSA");
    expect(r.versioni).toEqual(["v-corsa"]);
    expect(r.scala.ordine).toEqual(["3AREA_L1", "QD1", "DIR"]);
  });

  it("resta vuota, con fonte ATTIVAZIONI, se nemmeno una corsa porta il contratto", async () => {
    const { q } = finto({ attive: ["v-attiva"], corsa: [], livelli: {} });
    const r = await scalaDelTenant(q, "tenant-1");
    expect(r.fonte).toBe("ATTIVAZIONI");
    expect(r.scala.ordine).toEqual([]);
  });
});
