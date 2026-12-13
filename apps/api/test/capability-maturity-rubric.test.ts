/**
 * apps/api/test/capability-maturity-rubric.test.ts — unit (no DB).
 * Gap#1 follow-up (c): the Maturity rubric is now a versioned, reviewable registry
 * (./rubric.ts) instead of magic numbers in the engine. These tests pin (a) the
 * faithful extraction of v1-full and (b) that deriveLevel stays behaviour-preserving
 * (explicit "v1-full" === default) so no score changes.
 */
import { describe, it, expect } from "vitest";
import { RUBRICS, V1_FULL, ACTIVE_RUBRIC_VERSION, getRubric } from "../src/modules/capability-maturity/rubric.js";
import { deriveLevel, computeTenant, type MaturityMetrics } from "../src/modules/capability-maturity/service.js";

describe("capability-maturity rubric registry (versioned, reviewable)", () => {
  it("v1-full is the active rubric with the original L0..L5 ladder", () => {
    expect(ACTIVE_RUBRIC_VERSION).toBe("v1-full");
    const r = getRubric("v1-full");
    expect(r.version).toBe("v1-full");
    expect(r.ladder.map((x) => x.level)).toEqual(["L0", "L1", "L2", "L3", "L4", "L5"]);
    expect(r).toBe(V1_FULL);
    expect(RUBRICS["v1-full"]).toBe(V1_FULL);
  });

  it("v1-full thresholds are the exact original bands (extraction is faithful)", () => {
    const byLevel = Object.fromEntries(V1_FULL.ladder.map((r) => [r.level, r.gates]));
    expect(byLevel.L0).toEqual([]);
    expect(byLevel.L1).toEqual([{ metric: "composite", operator: ">=", threshold: 20 }]);
    expect(byLevel.L2).toEqual([
      { metric: "composite", operator: ">=", threshold: 40 },
      { metric: "skillCoverage", operator: ">=", threshold: 0.4 },
    ]);
    expect(byLevel.L3).toEqual([
      { metric: "composite", operator: ">=", threshold: 55 },
      { metric: "kpiAchievement", operator: ">=", threshold: 0.7 },
      { metric: "skillCoverage", operator: ">=", threshold: 0.6 },
    ]);
    expect(byLevel.L4).toEqual([
      { metric: "composite", operator: ">=", threshold: 70 },
      { metric: "kpiAchievement", operator: ">=", threshold: 0.85 },
      { metric: "readinessCoverage", operator: ">=", threshold: 0.5 },
    ]);
    expect(byLevel.L5).toEqual([
      { metric: "composite", operator: ">=", threshold: 85 },
      { metric: "kpiAchievement", operator: ">=", threshold: 0.85 },
      { metric: "readinessCoverage", operator: ">=", threshold: 0.5 },
      { metric: "majorGapRatio", operator: "==", threshold: 0 },
    ]);
  });

  it("getRubric throws on an unknown version", () => {
    expect(() => getRubric("v2-nope")).toThrow(/Unknown maturity rubric version/);
  });

  it("deriveLevel is behaviour-preserving (explicit v1-full === default) + gated-climb", () => {
    const cases: MaturityMetrics[] = [
      { composite: 95, skillCoverage: 1, kpiAchievement: 0.9, readinessCoverage: 0.8, majorGapRatio: 0 },     // L5
      { composite: 95, skillCoverage: 1, kpiAchievement: 0.5, readinessCoverage: 0.8, majorGapRatio: 0 },     // KPI gate fails at L3 → gated downgrade to L2
      { composite: 10, skillCoverage: 0, kpiAchievement: 0, readinessCoverage: 0, majorGapRatio: 0 },         // L0
      { composite: 50, skillCoverage: 0.5, kpiAchievement: 0.6, readinessCoverage: 0.3, majorGapRatio: 0.2 }, // L2
    ];
    for (const m of cases) {
      expect(deriveLevel(m, "v1-full")).toEqual(deriveLevel(m));
    }
    expect(deriveLevel(cases[0]!).level).toBe("L5");
    expect(deriveLevel(cases[1]!).level).toBe("L2");
    expect(deriveLevel(cases[2]!).level).toBe("L0");
    expect(deriveLevel(cases[3]!).level).toBe("L2");
  });

  // Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026): il divario di competenze è spento
  // per tutti, quindi `majorGapRatio` vale null. Un cancello su un segnale spento non si valuta e
  // non passa: L5 non si raggiunge per assenza di prova, invece di passare da solo con zero.
  it("giro 1: majorGapRatio null non passa il cancello di L5 (si ferma a L4), e il criterio lo dice", () => {
    const m: MaturityMetrics = { composite: 95, skillCoverage: 1, kpiAchievement: 0.9, readinessCoverage: 0.8, majorGapRatio: null };
    const d = deriveLevel(m);
    expect(d.level).toBe("L4");
    const gate = d.criteria.find((c) => c.level === "L5" && c.metric === "majorGapRatio");
    expect(gate).toBeDefined();
    expect(gate!.value).toBeNull();
    expect(gate!.met).toBe(false);
    // Gli altri cancelli di L5 restano valutati: è solo il segnale spento a non passare.
    expect(d.criteria.filter((c) => c.level === "L5" && c.metric !== "majorGapRatio").every((c) => c.met)).toBe(true);
  });

  it("giro 1: computeTenant conta la prontezza dichiarata che riceve e scrive majorGapRatio null", () => {
    // Unità con tre titolari, uno pronto per dichiarazione (readyUsers viene dalle candidature
    // READY_NOW / READY_6_MONTHS di sys_successor_candidates, vedi loadMaturityInputs).
    const rows = computeTenant({
      orgUnits: [{ id: "ou-1", parentId: null, name: "Unità" }],
      positions: [{ positionId: "p-1", ouId: "ou-1" }, { positionId: "p-2", ouId: "ou-1" }, { positionId: "p-3", ouId: "ou-1" }],
      assignments: [{ userId: "u-1", positionId: "p-1" }, { userId: "u-2", positionId: "p-2" }, { userId: "u-3", positionId: "p-3" }],
      composites: [{ ouId: "ou-1", value: 95, coverage: 100 }],
      kpiByUser: new Map([["u-1", 0.9], ["u-2", 0.9], ["u-3", 0.9]]),
      readyUsers: new Set(["u-2"]),
      majorGapUsers: null,
    });
    expect(rows).toHaveLength(1);
    const metrics = (rows[0]!.payload as { derivation: { metrics: Record<string, number | null> } }).derivation.metrics;
    expect(metrics.readinessCoverage).toBeCloseTo(1 / 3, 4);
    expect(metrics.majorGapRatio).toBeNull();
    // Prontezza 1/3 < 0,5: il cancello di L4 non passa, e l'unità si ferma a L3.
    expect(rows[0]!.level).toBe("L3");
  });
});
