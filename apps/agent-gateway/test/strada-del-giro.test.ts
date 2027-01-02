import { describe, expect, it } from "vitest";
import { StradaDelGiro } from "../src/strada-del-giro.js";

describe("strada del giro (R3b del piano RAG)", () => {
  it("senza letture la domanda non è coperta", () => {
    expect(new StradaDelGiro().strada()).toBe("NON_COPERTA");
  });
  it("una ricerca nella biblioteca senza pezzi non copre", () => {
    const s = new StradaDelGiro();
    s.lettura("/assistant-knowledge/search?q=ferie", { hits: [] });
    expect(s.strada()).toBe("NON_COPERTA");
  });
  it("un pezzo della biblioteca copre per BIBLIOTECA", () => {
    const s = new StradaDelGiro();
    s.lettura("/assistant-knowledge/search?q=ferie", { hits: [{ title: "Ferie" }] });
    expect(s.strada()).toBe("BIBLIOTECA");
  });
  it("i dati del tenant vincono sulla biblioteca, anche quando la lettura è negata", () => {
    const s = new StradaDelGiro();
    s.lettura("/assistant-knowledge/search?q=ferie", { hits: [{ title: "Ferie" }] });
    s.lettura("/time-off/balances", null, true);
    expect(s.strada()).toBe("CONCETTO");
  });
  it("il catalogo dei concetti non conta come dato", () => {
    const s = new StradaDelGiro();
    s.lettura("/assistant-knowledge/concepts?q=ferie", { hits: [{ conceptId: "time-off" }] });
    expect(s.strada()).toBe("NON_COPERTA");
  });
  it("R5b: un risultato del web copre per WEB, solo se la ricerca è ESEGUITA con risultati", () => {
    const s = new StradaDelGiro();
    s.lettura("/assistant-knowledge/web?q=lavoro%20agile", { status: "SPENTA", hits: [] });
    s.lettura("/assistant-knowledge/web?q=lavoro%20agile", { status: "BLOCCATA", hits: [] });
    expect(s.strada()).toBe("NON_COPERTA");
    s.lettura("/assistant-knowledge/web?q=lavoro%20agile", { status: "ESEGUITA", hits: [{ url: "https://e.it" }] });
    expect(s.strada()).toBe("WEB");
  });
  it("R5b: le fonti interne vengono prima del web", () => {
    const s = new StradaDelGiro();
    s.lettura("/assistant-knowledge/web?q=x", { status: "ESEGUITA", hits: [{ url: "https://e.it" }] });
    s.lettura("/assistant-knowledge/search?q=ferie", { hits: [{ title: "Ferie" }] });
    expect(s.strada()).toBe("BIBLIOTECA");
  });
});
