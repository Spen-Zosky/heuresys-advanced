import { describe, expect, it } from "vitest";
import { lunedi, paginaModello, paroleDeiNomi, rendiGenerica } from "../../src/modules/assistant-knowledge/domande.js";
import { raggruppa, termini, tipoDelGruppo } from "../../src/modules/assistant-knowledge/gruppi.js";

const nomi = paroleDeiNomi(["Rinaldi", "Marco", "D'Angelo", "De Luca"]);

describe("domande rese generiche (R3b del piano RAG)", () => {
  it("toglie nomi, cifre, posta e sigle", () => {
    expect(rendiGenerica("quante ferie ha ancora Marco Rinaldi nel 2026 mario@x.it", nomi)).toBe("quante ferie ha ancora nel");
    expect(rendiGenerica("stipendio di HR_MANAGER e RAL", nomi)).toBe("stipendio di e");
  });
  it("toglie i nomi anche in minuscolo e dopo l'apostrofo", () => {
    expect(rendiGenerica("ferie di rinaldi e dell'angelo luca", nomi)).toBe("ferie di e");
  });
  it("toglie i nomi dentro le parole composte e i caratteri di controllo", () => {
    expect(rendiGenerica("ferie di marco.rinaldi e marco-rinaldi oggi", nomi)).toBe("ferie di e oggi");
    expect(rendiGenerica("ferie\u0001 residue", nomi)).toBe("ferie residue");
  });
  it("un taglio che lascia una parola sola non salva niente", () => {
    expect(rendiGenerica(`a ${"x".repeat(400)}`, nomi)).toBeNull();
  });
  it("una domanda che resta di una parola non si salva", () => {
    expect(rendiGenerica("Rinaldi?", nomi)).toBeNull();
    expect(rendiGenerica("ferie Rinaldi", nomi)).toBeNull();
  });
  it("la pagina diventa un modello senza identificativi", () => {
    expect(paginaModello("/persone/3f2a9c1e-0000-4000-8000-000000000001/ferie?anno=2026")).toBe("/persone/:id/ferie");
    expect(paginaModello("relativa")).toBeNull();
    expect(paginaModello(undefined)).toBeNull();
  });
  it("la settimana parte dal lunedì", () => {
    expect(lunedi(new Date("2026-12-06T23:00:00Z"))).toBe("2026-11-30");
    expect(lunedi(new Date("2026-11-30T00:00:00Z"))).toBe("2026-11-30");
  });
});

describe("proposte settimanali", () => {
  const d = (question: string, tenant_id = "t1") => ({ question, tenant_id });
  it("raggruppa le domande simili e lascia sole le diverse", () => {
    const g = raggruppa([
      d("come si calcola il premio di risultato"),
      d("come si calcola il premio di risultato annuale", "t2"),
      d("quali buoni pasto spettano"),
    ]);
    expect(g.map((x) => x.domande.length)).toEqual([2, 1]);
    expect(termini(g[0]!)).toContain("premio");
  });
  it("sceglie il tipo per regole scritte", () => {
    const [come] = raggruppa([d("come si calcola il premio"), d("come si calcola il premio annuale")]);
    expect(tipoDelGruppo(come!, null).kind).toBe("DOCUMENTO");
    expect(tipoDelGruppo(come!, "compensation")).toEqual({ kind: "SINONIMO", conceptId: "compensation" });
    const [dati] = raggruppa([d("elenco buoni pasto erogati"), d("buoni pasto erogati per filiale")]);
    expect(tipoDelGruppo(dati!, null).kind).toBe("CONCETTO");
  });
});
