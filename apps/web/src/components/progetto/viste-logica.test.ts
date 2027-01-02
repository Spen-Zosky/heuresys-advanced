import { describe, expect, it } from "vitest";
import type { ProjectScheda } from "@heuresys/shared";
import { corsie, passaggio, passi, vociDelPiano } from "./viste-logica";

const f = (id: string, kind: "PHASE" | "ACTIVITY" | "MILESTONE", unit: [string, string] | null, rel = "LINEA", start: string | null = null) => ({
  phaseId: id, projectId: "p", parentId: null, kind, ordinal: 1, name: id, description: null, plannedStart: start, plannedEnd: null,
  actualStart: null, actualEnd: null, progressPct: null, status: "PLANNED", ownerMemberId: null, ownerName: null, processStepId: null,
  processStepName: null, unitId: unit?.[0] ?? null, unitName: unit?.[1] ?? null, unitRelation: unit ? rel : null,
}) as unknown as ProjectScheda["phases"][number];
const dep = (a: string, b: string) => ({ dependencyId: a + b, predecessorId: a, successorId: b, kind: "FS", lagDays: 0 }) as ProjectScheda["dependencies"][number];
const sch = (phases: ProjectScheda["phases"], dependencies: ProjectScheda["dependencies"] = []) => ({ phases, dependencies }) as unknown as ProjectScheda;

describe("viste del progetto", () => {
  it("il passo è uno più il massimo dei predecessori", () => {
    const s = sch([f("a", "ACTIVITY", ["u1", "Retail"]), f("b", "ACTIVITY", ["u2", "Crediti"]), f("c", "ACTIVITY", ["u1", "Retail"])], [dep("a", "b"), dep("a", "c"), dep("b", "c")]);
    const p = passi(s, vociDelPiano(s));
    expect([p.get("a"), p.get("b"), p.get("c")]).toEqual([0, 1, 2]);
  });
  it("senza dipendenze il passo è la sequenza per data", () => {
    const s = sch([f("a", "ACTIVITY", null, "LINEA", "2027-02-01"), f("b", "ACTIVITY", null, "LINEA", "2027-01-01")]);
    const p = passi(s, vociDelPiano(s));
    expect([p.get("b"), p.get("a")]).toEqual([0, 1]);
  });
  it("le corsie mettono la linea prima del supporto e «senza unità» in fondo", () => {
    const v = [f("a", "ACTIVITY", ["s", "Antiriciclaggio"], "STAFF"), f("b", "ACTIVITY", null), f("c", "ACTIVITY", ["l", "Retail"]), f("m", "MILESTONE", null)];
    expect(corsie(v, "Senza unità").map((c) => c.nome)).toEqual(["Retail", "Antiriciclaggio", "Senza unità"]);
  });
  it("un passaggio è il legame fra due unità diverse", () => {
    expect(passaggio(f("a", "ACTIVITY", ["l", "R"]), f("b", "ACTIVITY", ["l", "R"]))).toBe(false);
    expect(passaggio(f("a", "ACTIVITY", ["l", "R"]), f("b", "ACTIVITY", ["m", "C"]))).toBe(true);
  });
});
