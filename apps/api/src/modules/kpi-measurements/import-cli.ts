/**
 * apps/api/src/modules/kpi-measurements/import-cli.ts — l'import mensile delle misure dei KPI
 * da riga di comando (scelta C di Enzo, 2026-12-08). È l'unica porta d'ingresso: le misure sono
 * una tabella «importato» (000429) e nessuna rotta HTTP la scrive (mandato K, DIF-4).
 *
 *   pnpm --filter @heuresys/api kpi:importa -- --chi <email> --file <lotti.json|misure.csv>
 *        [--tenant <codice>] [--applica]
 *
 * Senza `--applica` è l'anteprima e non scrive niente. `--chi` è la persona che importa: deve
 * avere il permesso kpi:update, e l'import agisce con i suoi ruoli veri (ADR-0063: la scrittura
 * parte dalla conferma di una persona). `--tenant` serve solo al mandato di piattaforma.
 *
 * File JSON: { "lotti": [ { "period": "AAAA-MM", "origin": "...", "recordedAt"?: "ISO con fuso", "rows": [ {kpiCode, positionCode, value, unit?, note?} ] } ] }
 * File CSV (separatore ; o ,): intestazione mese;indicatore;posizione;valore[;unita;nota], un lotto per mese.
 */
import { readFileSync } from "node:fs";
import { pool, closePool } from "../../db/client.js";
import { getUserRoleGrants } from "../auth/repository.js";
import { KpiMeasurementImportBodySchema, type KpiMeasurementImportBody } from "@heuresys/shared";
import type { RoleCode } from "../../config/constants.js";
import { kpiMeasurementsService } from "./service.js";
import { leggiCsv, type LottoGrezzo } from "./import.js";

function argomento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/**
 * La persona che importa, con i suoi ruoli veri: deve avere il permesso kpi:update (ADR-0063: la
 * scrittura parte dalla conferma di una persona). Altrimenti l'import non parte.
 */
export async function attoreDaEmail(chi: string): Promise<{ userId: string; tenantId: string | null; roles: RoleCode[] }> {
  const u = await pool.query<{ id: string; t: string | null }>(
    `SELECT user_id AS id, user_tenant_id AS t FROM sys.sys_users
      WHERE lower(user_email) = lower($1) AND user_status = 'ACTIVE'`, [chi]);
  if (u.rows.length !== 1) throw new Error(`persona non trovata o non univoca: ${chi}`);
  const persona = u.rows[0]!;
  const grants = await getUserRoleGrants(pool, persona.id);
  const roles = [...new Set(grants.map((g) => g.roleCode))] as RoleCode[];
  // Un permesso ritirato con data (ADR-0035, colonna revoked_at) non vale più: la riga resta per la
  // storia ma non concede niente, come nella cache dei permessi del server.
  const perm = await pool.query(
    `SELECT 1 FROM sys.sys_auth_role_permissions rp
       JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE p.auth_permission_code = 'kpi:update' AND r.auth_role_code = ANY($1::text[])
        AND rp.revoked_at IS NULL LIMIT 1`, [roles]);
  if (perm.rowCount === 0) throw new Error(`${chi} non ha il permesso kpi:update: l'import non parte`);
  return { userId: persona.id, tenantId: persona.t, roles };
}

export async function runImportCli(): Promise<Record<string, unknown>> {
  const chi = argomento("chi");
  const file = argomento("file");
  if (!chi || !file) throw new Error("servono --chi <email> e --file <percorso>");
  const applica = process.argv.includes("--applica");
  const testo = readFileSync(file, "utf8");
  const grezzi: LottoGrezzo[] = file.toLowerCase().endsWith(".csv")
    ? leggiCsv(testo, `file ${file.split("/").pop()}`)
    : ((JSON.parse(testo) as { lotti: LottoGrezzo[] }).lotti);

  const actor = await attoreDaEmail(chi);

  let tenantId: string | undefined;
  const codiceTenant = argomento("tenant");
  if (codiceTenant) {
    const t = await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_code = $1`, [codiceTenant]);
    if (!t.rows[0]) throw new Error(`tenant non trovato: ${codiceTenant}`);
    tenantId = t.rows[0].id;
  }

  const esiti: {
    mese: string; applicato: boolean; lotto: string; nuove: number; aggiornate: number; uguali: number;
    scartate: { riga: number; indicatore: string; posizione: string; motivo: string | null }[]; senza_obiettivo: number;
  }[] = [];
  for (const g of grezzi) {
    const body: KpiMeasurementImportBody = KpiMeasurementImportBodySchema.parse({
      period: g.period, origin: g.origin ?? `file ${file.split("/").pop()}`, apply: applica, rows: g.rows,
      ...(g.recordedAt ? { recordedAt: g.recordedAt } : {}),
      ...(tenantId ? { tenantId } : {}),
    });
    const r = await kpiMeasurementsService.importMeasurements(actor, body);
    esiti.push({
      mese: r.period, applicato: r.applied, lotto: r.batchId,
      nuove: r.counts.nuove, aggiornate: r.counts.aggiornate, uguali: r.counts.uguali,
      scartate: r.rows.filter((x) => x.outcome === "SCARTATA").map((x) => ({ riga: x.row, indicatore: x.kpiCode, posizione: x.positionCode, motivo: x.reason })),
      senza_obiettivo: r.rows.filter((x) => x.reason === "SENZA_OBIETTIVO").length,
    });
  }
  const somma = (k: "nuove" | "aggiornate" | "uguali") => esiti.reduce((s, e) => s + e[k], 0);
  const esito = {
    cli: "kpi-importa", applica, chi, lotti: esiti.length,
    nuove: somma("nuove"), aggiornate: somma("aggiornate"), uguali: somma("uguali"),
    scartate: esiti.reduce((s, e) => s + e.scartate.length, 0), dettaglio: esiti,
  };
  console.log(JSON.stringify(esito, null, 2));
  return esito;
}

const diretto = process.argv[1]?.endsWith("import-cli.ts") || process.argv[1]?.endsWith("import-cli.js");
if (diretto) {
  runImportCli()
    .then(async (e) => { await closePool(); process.exit((e.scartate as number) > 0 ? 2 : 0); })
    .catch(async (err: unknown) => { console.error(err instanceof Error ? err.message : err); await closePool(); process.exit(1); });
}
