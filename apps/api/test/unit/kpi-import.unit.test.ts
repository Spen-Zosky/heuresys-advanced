/**
 * Import mensile delle misure dei KPI (scelta C di Enzo, 2026-12-08): la parte che decide.
 */
import { describe, it, expect } from "vitest";
import { KpiMeasurementImportBodySchema } from "@heuresys/shared";
import { classify, counts, measurementId, monthBounds, uuidV5, type ImportContext } from "../../src/modules/kpi-measurements/import.js";

const T = "11111111-1111-4111-8111-111111111111";
const K1 = "22222222-2222-4222-8222-222222222222";
const K2 = "33333333-3333-4333-8333-333333333333";
const P1 = "44444444-4444-4444-8444-444444444444";

function ctx(over: Partial<ImportContext> = {}): ImportContext {
  return {
    tenantId: T, currentPeriod: "2026-12",
    kpis: new Map([["NPL", { kpiId: K1, unit: "%" }], ["GG", { kpiId: K2, unit: "giorni" }]]),
    positions: new Map([["POS-CRED", P1]]),
    targets: new Map([[`${K1}|${P1}`, 3]]),
    existing: new Map(), ...over,
  };
}
const body = (rows: unknown[], period = "2026-11") =>
  KpiMeasurementImportBodySchema.parse({ period, origin: "controllo di gestione", rows });

describe("uuidV5", () => {
  it("riproduce il vettore di RFC 9562 (python.org nello spazio DNS)", () => {
    expect(uuidV5("python.org", "6ba7b810-9dad-11d1-80b4-00c04fd430c8")).toBe("886313e1-3b8a-5372-9b90-0c9aee199e5d");
  });
  it("stesso tenant, indicatore, posizione e mese: stesso id", () => {
    expect(measurementId(T, K1, P1, "2026-11")).toBe(measurementId(T, K1, P1, "2026-11"));
    expect(measurementId(T, K1, P1, "2026-11")).not.toBe(measurementId(T, K1, P1, "2026-10"));
  });
});

describe("monthBounds", () => {
  it("dal primo all'ultimo giorno, anche a febbraio bisestile", () => {
    expect(monthBounds("2024-02")).toEqual({ start: "2024-02-01", end: "2024-02-29" });
    expect(monthBounds("2026-12")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });
});

describe("classify", () => {
  it("l'anteprima di default non applica e la riga nuova porta l'obiettivo", () => {
    const b = body([{ kpiCode: "NPL", positionCode: "POS-CRED", value: 3.4 }]);
    expect(b.apply).toBe(false);
    const { outcomes, writes } = classify(b, ctx());
    expect(outcomes[0]).toMatchObject({ outcome: "NUOVA", reason: null, target: 3, previousValue: null });
    expect(writes).toHaveLength(1);
  });
  it("valore uguale: niente da scrivere; valore diverso: aggiornata con il precedente", () => {
    const id = measurementId(T, K1, P1, "2026-11");
    const uguale = classify(body([{ kpiCode: "NPL", positionCode: "POS-CRED", value: 3.4 }]), ctx({ existing: new Map([[id, 3.4]]) }));
    expect(uguale.outcomes[0]!.outcome).toBe("UGUALE");
    expect(uguale.writes).toHaveLength(0);
    const nuovo = classify(body([{ kpiCode: "NPL", positionCode: "POS-CRED", value: 3.1 }]), ctx({ existing: new Map([[id, 3.4]]) }));
    expect(nuovo.outcomes[0]).toMatchObject({ outcome: "AGGIORNATA", previousValue: 3.4 });
    expect(nuovo.writes[0]!.previousValue).toBe(3.4);
  });
  it("scarta con il motivo: indicatore, posizione, doppione, unità, scala, mese futuro", () => {
    const r = classify(body([
      { kpiCode: "XX", positionCode: "POS-CRED", value: 1 },
      { kpiCode: "NPL", positionCode: "NONE", value: 1 },
      { kpiCode: "NPL", positionCode: "POS-CRED", value: 3 },
      { kpiCode: "NPL", positionCode: "POS-CRED", value: 4 },
      { kpiCode: "GG", positionCode: "POS-CRED", value: 5, unit: "ore" },
    ]), ctx());
    expect(r.outcomes.map((o) => o.reason)).toEqual(["KPI_SCONOSCIUTO", "POSIZIONE_SCONOSCIUTA", null, "RIGA_DOPPIA", "UNITA_DIVERSA"]);
    expect(counts(r.outcomes)).toEqual({ nuove: 1, aggiornate: 0, uguali: 0, scartate: 4 });
    const scala = classify(body([{ kpiCode: "NPL", positionCode: "POS-CRED", value: 5000 }]), ctx());
    expect(scala.outcomes[0]!.reason).toBe("FUORI_SCALA");
    const futuro = classify(body([{ kpiCode: "NPL", positionCode: "POS-CRED", value: 3 }], "2027-01"), ctx());
    expect(futuro.outcomes[0]!.reason).toBe("PERIODO_FUTURO");
    expect(futuro.writes).toHaveLength(0);
  });
  it("senza obiettivo la misura entra, con l'avviso", () => {
    const r = classify(body([{ kpiCode: "GG", positionCode: "POS-CRED", value: 5, unit: "Giorni" }]), ctx());
    expect(r.outcomes[0]).toMatchObject({ outcome: "NUOVA", reason: "SENZA_OBIETTIVO", target: null });
  });
  it("il contratto rifiuta il mese malformato e il lotto vuoto", () => {
    expect(() => body([{ kpiCode: "NPL", positionCode: "POS-CRED", value: 1 }], "2026-13")).toThrow();
    expect(() => body([])).toThrow();
  });
});

describe("leggiCsv", () => {
  it("un lotto per mese, separatore punto e virgola, virgola decimale, colonne facoltative", async () => {
    const { leggiCsv } = await import("../../src/modules/kpi-measurements/import.js");
    const l = leggiCsv("﻿mese;indicatore;posizione;valore;unita\r\n2026-10;NPL;POS-CRED;3,4;%\r\n2026-11;NPL;POS-CRED;3,1;\r\n", "file prova.csv");
    expect(l).toEqual([
      { period: "2026-10", origin: "file prova.csv", rows: [{ kpiCode: "NPL", positionCode: "POS-CRED", value: 3.4, unit: "%" }] },
      { period: "2026-11", origin: "file prova.csv", rows: [{ kpiCode: "NPL", positionCode: "POS-CRED", value: 3.1 }] },
    ]);
  });
  it("una cella valore vuota o non numerica ferma il file e nomina la riga, invece di scrivere zero", async () => {
    const { leggiCsv } = await import("../../src/modules/kpi-measurements/import.js");
    expect(() => leggiCsv("mese;indicatore;posizione;valore\n2026-10;NPL;POS-CRED;3,4\n2026-11;NPL;POS-CRED;\n", "x")).toThrow(/riga 3/);
    expect(() => leggiCsv("mese;indicatore;posizione;valore\n2026-11;NPL;POS-CRED;n.d.\n", "x")).toThrow(/riga 2/);
    // le righe vuote non spostano il numero della riga nominata (revisione di #810, R14)
    expect(() => leggiCsv("mese;indicatore;posizione;valore\n\n2026-10;NPL;POS-CRED;3,4\n\n2026-11;NPL;POS-CRED;\n", "x")).toThrow(/riga 5/);
  });
  it("senza una colonna obbligatoria si ferma e la nomina", async () => {
    const { leggiCsv } = await import("../../src/modules/kpi-measurements/import.js");
    expect(() => leggiCsv("mese,indicatore,valore\n2026-10,NPL,3", "x")).toThrow(/posizione/);
  });
});
