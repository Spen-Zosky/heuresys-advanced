/**
 * apps/api/src/modules/kpi-measurements/import.ts
 * Import mensile delle misure dei KPI di business (scelta C di Enzo, 2026-12-08):
 * la parte che decide, riga per riga, che cosa succede. Non tocca il database:
 * riceve ciò che il repository ha letto e restituisce gli esiti, così si prova da sola.
 */

import { createHash } from "node:crypto";
import type { KpiMeasurementImportBody, KpiMeasurementImportOutcome } from "@heuresys/shared";

/** Lo stesso spazio dei nomi degli id deterministici della storia di RTL (storia36). */
export const KPI_IMPORT_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
/** Il valore di `kpi_measurement_source` delle misure scritte dall'import. */
export const KPI_IMPORT_SOURCE = "IMPORT_MENSILE";

/** UUID versione 5 (RFC 9562 §5.5): stesso nome, stesso id, così ripetere l'import non duplica. */
export function uuidV5(name: string, namespace = KPI_IMPORT_NAMESPACE): string {
  const ns = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const h = createHash("sha1").update(Buffer.concat([ns, Buffer.from(name, "utf8")])).digest();
  const b = h.subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x50;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const x = b.toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export function measurementId(tenantId: string, kpiId: string, positionId: string, period: string): string {
  return uuidV5(`KPIM::${tenantId}::${kpiId}::${positionId}::${period}`);
}

/** Primo e ultimo giorno del mese AAAA-MM, come date ISO. */
export function monthBounds(period: string): { start: string; end: string } {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(last).padStart(2, "0")}` };
}

export interface KpiLookup { kpiId: string; unit: string | null }
export interface ImportContext {
  tenantId: string;
  /** Mese corrente a Roma, AAAA-MM: un mese successivo non si misura. */
  currentPeriod: string;
  kpis: Map<string, KpiLookup>;
  positions: Map<string, string>;
  /** Chiave `${kpiId}|${positionId}` → valore obiettivo che copre il mese. */
  targets: Map<string, number>;
  /** Id della misura → valore già registrato. */
  existing: Map<string, number>;
}
export interface PlannedWrite {
  measurementId: string; kpiId: string; positionId: string; value: number;
  unit: string | null; note: string | null; previousValue: number | null; row: number;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function classify(body: KpiMeasurementImportBody, ctx: ImportContext): {
  outcomes: KpiMeasurementImportOutcome[]; writes: PlannedWrite[];
} {
  const outcomes: KpiMeasurementImportOutcome[] = [];
  const writes: PlannedWrite[] = [];
  const seen = new Set<string>();
  const future = body.period > ctx.currentPeriod;
  body.rows.forEach((r, i) => {
    const row = i + 1;
    const base = { row, kpiCode: r.kpiCode, positionCode: r.positionCode, value: r.value };
    const reject = (reason: string, target: number | null = null) =>
      outcomes.push({ ...base, outcome: "SCARTATA", reason, previousValue: null, target });
    if (future) return reject("PERIODO_FUTURO");
    const kpi = ctx.kpis.get(r.kpiCode);
    if (!kpi) return reject("KPI_SCONOSCIUTO");
    const positionId = ctx.positions.get(r.positionCode);
    if (!positionId) return reject("POSIZIONE_SCONOSCIUTA");
    const key = `${kpi.kpiId}|${positionId}`;
    const target = ctx.targets.get(key) ?? null;
    if (seen.has(key)) return reject("RIGA_DOPPIA", target);
    seen.add(key);
    if (r.unit !== undefined && kpi.unit !== null && norm(r.unit) !== norm(kpi.unit)) return reject("UNITA_DIVERSA", target);
    if (norm(kpi.unit) === "%" && (r.value < -100 || r.value > 1000)) return reject("FUORI_SCALA", target);
    const id = measurementId(ctx.tenantId, kpi.kpiId, positionId, body.period);
    const prev = ctx.existing.has(id) ? ctx.existing.get(id)! : null;
    const reason = target === null ? "SENZA_OBIETTIVO" : null;
    if (prev !== null && prev === r.value) {
      outcomes.push({ ...base, outcome: "UGUALE", reason, previousValue: prev, target });
      return;
    }
    outcomes.push({ ...base, outcome: prev === null ? "NUOVA" : "AGGIORNATA", reason, previousValue: prev, target });
    writes.push({ measurementId: id, kpiId: kpi.kpiId, positionId, value: r.value, unit: kpi.unit, note: r.note ?? null, previousValue: prev, row });
  });
  return { outcomes, writes };
}

export function counts(outcomes: KpiMeasurementImportOutcome[]) {
  const c = { nuove: 0, aggiornate: 0, uguali: 0, scartate: 0 };
  for (const o of outcomes) {
    if (o.outcome === "NUOVA") c.nuove++;
    else if (o.outcome === "AGGIORNATA") c.aggiornate++;
    else if (o.outcome === "UGUALE") c.uguali++;
    else c.scartate++;
  }
  return c;
}

/** Un CSV di misure (mese;indicatore;posizione;valore[;unita;nota]) diventa un lotto per mese. */
export interface LottoGrezzo { period: string; origin?: string; recordedAt?: string; rows: unknown[] }

export function leggiCsv(testo: string, origine: string): LottoGrezzo[] {
  // il numero di riga si prende prima di togliere le righe vuote, così l'errore indica la riga vera
  // del file (revisione di #810, R14)
  const righe = testo.replace(/^\uFEFF/, "").split(/\r?\n/)
    .map((r, i) => ({ r, n: i + 1 })).filter((x) => x.r.trim() !== "");
  const sep = (righe[0]?.r ?? "").includes(";") ? ";" : ",";
  const testa = (righe.shift()?.r ?? "").split(sep).map((c) => c.trim().toLowerCase());
  const col = (n: string) => testa.indexOf(n);
  for (const n of ["mese", "indicatore", "posizione", "valore"]) if (col(n) < 0) throw new Error(`manca la colonna «${n}» nell'intestazione`);
  const perMese = new Map<string, unknown[]>();
  righe.forEach(({ r, n }) => {
    const c = r.split(sep).map((x) => x.trim());
    // Una cella vuota non è uno zero: Number("") vale 0 e passerebbe il contratto (revisione #785, N2).
    const grezzo = (c[col("valore")] ?? "").replace(",", ".");
    const value = Number(grezzo);
    if (grezzo === "" || !Number.isFinite(value)) throw new Error(`riga ${n}: valore mancante o non numerico («${c[col("valore")] ?? ""}»)`);
    const mese = c[col("mese")]!;
    const unit = col("unita") >= 0 ? c[col("unita")] : undefined;
    const note = col("nota") >= 0 ? c[col("nota")] : undefined;
    const riga = {
      kpiCode: c[col("indicatore")], positionCode: c[col("posizione")],
      value,
      ...(unit ? { unit } : {}), ...(note ? { note } : {}),
    };
    perMese.set(mese, [...(perMese.get(mese) ?? []), riga]);
  });
  return [...perMese.entries()].map(([period, rows]) => ({ period, origin: origine, rows }));
}

