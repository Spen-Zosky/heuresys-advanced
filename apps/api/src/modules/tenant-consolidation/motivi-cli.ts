/**
 * apps/api/src/modules/tenant-consolidation/motivi-cli.ts — il motivo in inglese delle proposte che non ce l'hanno.
 *
 *   pnpm --filter @heuresys/api consolidation:translate-reasons            (misura soltanto)
 *   pnpm --filter @heuresys/api consolidation:translate-reasons -- --scrivi [--giornale <file>]
 *
 * Difetto del 2026-11-28: nella pagina inglese del consolidamento i motivi scritti dal modello
 * restavano in italiano, perché la colonna inglese esiste solo dalla 000527 e le proposte salvate
 * prima, o scritte da un giudice che aveva scordato `reasonEn`, non ne hanno. Questo comando le
 * porta a entrambe le lingue con lo stesso modello e lo stesso gateway del giudice
 * (`POST /consolidation/translate`, nessuno strumento).
 *
 * Una scrittura di massa, quindi: la misura prima (a secco, di default); la guardia che ricontrolla
 * al momento di scrivere (`reason_en IS NULL` e motivo ancora identico); la post-condizione (cambia
 * solo `reason_en`: conteggi e motivi in italiano uguali a prima); il rollback dichiarato (la colonna
 * era vuota prima, quindi si torna con `UPDATE ... SET ..._reason_en = NULL WHERE ..._id = ANY(<giornale>)`,
 * e il giornale con gli id scritti si salva in un file). I motivi uguali si traducono una volta sola.
 */
import { writeFileSync } from "node:fs";
import { pool } from "../../db/client.js";

const T = "sys.sys_tenant_consolidation_proposals";
const R = "tenant_consolidation_proposal_reason";
const E = "tenant_consolidation_proposal_reason_en";
const ID = "tenant_consolidation_proposal_id";
const GRUPPO = 40;

export interface Traduttore {
  (motivi: Array<{ id: string; reason: string }>): Promise<Map<string, string>>;
}

function argomento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Il traduttore del gateway, configurato come il giudice; `null` se l'ambiente non lo dice. */
export function traduttoreDaAmbiente(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): Traduttore | null {
  const url = env.CONSOLIDATION_GATEWAY_URL;
  const token = env.CONSOLIDATION_GATEWAY_TOKEN;
  if (!url || !token) return null;
  return async (motivi) => {
    const res = await fetchImpl(`${url.replace(/\/$/, "")}/consolidation/translate`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-consolidation-token": token },
      body: JSON.stringify({ motivi }),
      signal: AbortSignal.timeout(180_000),
    });
    const testo = await res.text();
    if (!res.ok) throw new Error(`il gateway ha risposto ${res.status} — ${testo.slice(0, 200)}`);
    const lista = (JSON.parse(testo) as { translations?: Array<{ id?: unknown; reasonEn?: unknown }> }).translations ?? [];
    const fuori = new Map<string, string>();
    for (const t of lista) if (typeof t.id === "string" && typeof t.reasonEn === "string" && t.reasonEn.trim()) fuori.set(t.id, t.reasonEn.trim());
    return fuori;
  };
}

export async function traduciMotiviMancanti(opts: { scrivi: boolean; traduttore: Traduttore | null }) {
  const prima = await pool.query<{ totale: string; senza: string; motivi: string }>(
    `SELECT count(*)::text AS totale, count(*) FILTER (WHERE ${E} IS NULL)::text AS senza,
            md5(string_agg(${R}, '|' ORDER BY ${ID}))::text AS motivi FROM ${T}`,
  );
  const { rows: distinti } = await pool.query<{ reason: string; n: string }>(
    `SELECT ${R} AS reason, count(*)::text AS n FROM ${T} WHERE ${E} IS NULL GROUP BY ${R} ORDER BY ${R}`,
  );
  const misura = { totale: Number(prima.rows[0]!.totale), senzaInglese: Number(prima.rows[0]!.senza), motiviDistinti: distinti.length };
  if (!opts.scrivi) return { ...misura, scritte: 0, nonTradotte: 0, giornale: [] as string[] };
  if (!opts.traduttore) throw new Error("CONSOLIDATION_GATEWAY_URL o CONSOLIDATION_GATEWAY_TOKEN non configurati");

  const giornale: string[] = [];
  let nonTradotte = 0;
  for (let i = 0; i < distinti.length; i += GRUPPO) {
    const gruppo = distinti.slice(i, i + GRUPPO).map((d, k) => ({ id: String(i + k), reason: d.reason }));
    const tr = await opts.traduttore(gruppo);
    for (const m of gruppo) {
      const en = tr.get(m.id);
      if (!en) { nonTradotte++; continue; }
      // Guardia al momento di scrivere: solo dove l'inglese manca ancora e l'italiano è quello tradotto.
      const r = await pool.query<{ id: string }>(
        `UPDATE ${T} SET ${E} = $2 WHERE ${R} = $1 AND ${E} IS NULL RETURNING ${ID} AS id`,
        [m.reason, en],
      );
      giornale.push(...r.rows.map((x) => x.id));
    }
  }
  // Post-condizione: l'italiano non è cambiato, e le righe non sono né più né meno.
  const dopo = await pool.query<{ totale: string; motivi: string }>(
    `SELECT count(*)::text AS totale, md5(string_agg(${R}, '|' ORDER BY ${ID}))::text AS motivi FROM ${T}`,
  );
  if (dopo.rows[0]!.totale !== prima.rows[0]!.totale || dopo.rows[0]!.motivi !== prima.rows[0]!.motivi) {
    throw new Error("post-condizione violata: righe o motivi in italiano diversi da prima");
  }
  return { ...misura, scritte: giornale.length, nonTradotte, giornale };
}

export async function runTranslateReasonsCli() {
  const scrivi = process.argv.includes("--scrivi");
  const esito = await traduciMotiviMancanti({ scrivi, traduttore: traduttoreDaAmbiente() });
  const file = argomento("giornale");
  if (scrivi && file) writeFileSync(file, esito.giornale.join("\n") + "\n", "utf8");
  const { giornale, ...resto } = esito;
  console.log(JSON.stringify({ cli: "consolidation-translate-reasons", ...resto, giornale: file ?? (giornale.length ? "(non salvato: passa --giornale <file>)" : null) }));
  if (scrivi && esito.nonTradotte > 0) throw new Error(`${esito.nonTradotte} motivi senza traduzione: rilancia il comando, riprende da quelli che mancano`);
  return esito;
}

const invoked = process.argv[1] ?? "";
if (invoked.endsWith("motivi-cli.ts") || invoked.endsWith("motivi-cli.js")) {
  runTranslateReasonsCli()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err: unknown) => {
      console.error("consolidation-translate-reasons CLI FAILED:", err instanceof Error ? err.message : err);
      void pool.end().finally(() => process.exit(1));
    });
}
