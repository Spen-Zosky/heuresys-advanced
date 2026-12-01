/**
 * ADR-0050 D9 — l'interruttore del secondo fattore per tenant (mig. 000553).
 *
 * `sys.sys_tenancies.tenant_second_factor_required` vale true per tutti. Un tenant demo lo
 * mette a false per i giri di verifica: il suo login non chiede il secondo fattore e D5 non
 * chiede la conferma recente. La lettura è breve e in cache per qualche secondo; un valore che
 * non si legge vale «richiesto» (si chiude, non si apre).
 *
 * Il seam `impostaInterruttoreTenant(false)` ignora l'interruttore (le prove, che girano su
 * copie del database dove RTL può averlo spento, lo fissano così; la prova dedicata lo accende).
 */
import { pool } from "../db/client.js";

type Lettore = { query: (sql: string, params: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

const TTL_MS = 15_000;
let rispetta = true;
const cache = new Map<string, { valore: boolean; scade: number }>();

/** Acceso (predefinito) = si legge la colonna; spento = ogni tenant richiede il secondo fattore. */
export function impostaInterruttoreTenant(attivo: boolean): void {
  rispetta = attivo;
  cache.clear();
}

/** Svuota la cache (le prove che cambiano la colonna). */
export function svuotaCacheInterruttoreTenant(): void {
  cache.clear();
}

/** Vero se il tenant richiede il secondo fattore al login. */
export async function tenantRichiedeSecondoFattore(
  tenantId: string | null | undefined,
  q: Lettore = pool as unknown as Lettore,
): Promise<boolean> {
  if (!rispetta || !tenantId) return true;
  const hit = cache.get(tenantId);
  if (hit && hit.scade > Date.now()) return hit.valore;
  try {
    const r = await q.query(
      `SELECT tenant_second_factor_required AS v FROM sys.sys_tenancies WHERE tenant_id = $1`,
      [tenantId],
    );
    const valore = r.rows[0]?.["v"] !== false;
    cache.set(tenantId, { valore, scade: Date.now() + TTL_MS });
    return valore;
  } catch {
    return true;
  }
}
