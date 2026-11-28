import { describe, it, expect } from "vitest";
import { contaBooleani } from "../src/conteggi.js";
import { ISTRUZIONI_ASSISTENTE } from "../src/istruzioni.js";

// Difetto del 2026-11-28: «10 posizioni critiche» su 21 righe, di cui 11 critiche e 10 non critiche.
describe("i conteggi per sottoinsieme li fa il sistema", () => {
  const righe = (critiche: number, altre: number) => ({
    items: [
      ...Array.from({ length: critiche }, (_, i) => ({ id: `c${i}`, isCritical: true, nota: "x" })),
      ...Array.from({ length: altre }, (_, i) => ({ id: `n${i}`, isCritical: false, nota: "x" })),
    ],
    total: critiche + altre,
  });

  it("conta le righe vere e false di un campo sì/no", () => {
    const c = contaBooleani(righe(11, 10));
    expect(c?.suRighe).toBe(21);
    expect(c?.perCampo["isCritical"]).toEqual({ true: 11, false: 10 });
    expect(c?.perCampo["nota"]).toBeUndefined();
  });

  it("non conta un campo che in qualche riga non è vero o falso", () => {
    const d = { items: [{ a: true }, { a: null }, { a: false }] };
    expect(contaBooleani(d)).toBeNull();
  });

  it("niente conteggi su ciò che non è un elenco di righe", () => {
    expect(contaBooleani({ id: "x", ok: true })).toBeNull();
    expect(contaBooleani("testo")).toBeNull();
    expect(contaBooleani({ items: [{ a: true }] })).toBeNull();
  });
});

// Difetto del 2026-11-28, risposta in inglese: «6/3/7/6» su 22 candidati che erano 5/3/7/7.
describe("anche le ripartizioni per valore le fa il sistema", () => {
  const candidati = (conta: Record<string, number>) => ({
    items: Object.entries(conta).flatMap(([readinessLevel, n]) =>
      Array.from({ length: n }, (_, i) => ({ id: `${readinessLevel}-${i}`, readinessLevel, status: "CANDIDATE", note: "testo libero" })),
    ),
  });

  it("conta le righe per ogni valore di un campo a scelta", () => {
    const c = contaBooleani(candidati({ READY_NOW: 5, READY_6_MONTHS: 3, READY_1_YEAR: 7, READY_2_YEARS: 7 }));
    expect(c?.suRighe).toBe(22);
    expect(c?.perValore?.["readinessLevel"]).toEqual({ READY_NOW: 5, READY_6_MONTHS: 3, READY_1_YEAR: 7, READY_2_YEARS: 7 });
    expect(c?.perValore?.["status"]).toEqual({ CANDIDATE: 22 });
    expect(c?.perValore?.["note"]).toBeUndefined();
    expect(c?.perValore?.["id"]).toBeUndefined();
  });

  it("dichiara i vuoti e non conta i campi mascherati", () => {
    const c = contaBooleani({ items: [{ l: "READY_NOW", m: "{omissis}" }, { l: null, m: "READY_NOW" }] });
    expect(c?.perValore?.["l"]).toEqual({ READY_NOW: 1, "(assente)": 1 });
    expect(c?.perValore?.["m"]).toBeUndefined();
  });

  it("dice che i conteggi di un elenco a più pagine sono parziali", () => {
    const items = [{ stato: "ACTIVE" }, { stato: "ACTIVE" }];
    expect(contaBooleani({ items, total: 40 })?.nota).toContain("2 righe di questa pagina su 40");
    expect(contaBooleani({ items, total: 2 })?.nota).not.toContain("questa pagina");
  });

  it("non conta codici, identificativi e valute come scelte", () => {
    const c = contaBooleani({ items: [{ positionCode: "CEO", currency: "EUR", stato: "ACTIVE" }, { positionCode: "CFO", currency: "EUR", stato: "ACTIVE" }] });
    expect(Object.keys(c?.perValore ?? {})).toEqual(["stato"]);
  });

  it("per «posizione critica» le istruzioni indicano il registro, non isCritical", () => {
    expect(ISTRUZIONI_ASSISTENTE).toContain("critical-positions");
    expect(ISTRUZIONI_ASSISTENTE).not.toContain("isCritical=true");
  });

  it("le istruzioni dicono di copiare le ripartizioni da perValore", () => {
    expect(ISTRUZIONI_ASSISTENTE).toContain("perValore");
  });
});

describe("le istruzioni sui numeri e sui dati assenti", () => {
  it("il modello non conta a mente e usa total o conteggi", () => {
    expect(ISTRUZIONI_ASSISTENTE).toContain("non si contano a mente");
    expect(ISTRUZIONI_ASSISTENTE).toContain("campo conteggi");
  });
  it("un null è «dato assente», mai {omissis}", () => {
    expect(ISTRUZIONI_ASSISTENTE).toContain("«dato assente»");
    expect(ISTRUZIONI_ASSISTENTE).toMatch(/Mai \{omissis\} per un null/);
  });
});
