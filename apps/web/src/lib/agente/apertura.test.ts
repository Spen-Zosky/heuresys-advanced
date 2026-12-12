/**
 * Il pulsante e la scorciatoia dell'assistente (richiesta di Enzo del 2026-12-07).
 */
import { describe, it, expect } from "vitest";
import { eScorciatoiaAssistente, etichettaScorciatoia, statoPulsante } from "./apertura";

const tasto = (key: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o,
});

describe("eScorciatoiaAssistente", () => {
  it("Ctrl+J e ⌘J aprono l'assistente, anche con la J maiuscola", () => {
    expect(eScorciatoiaAssistente(tasto("j", { ctrlKey: true }))).toBe(true);
    expect(eScorciatoiaAssistente(tasto("J", { metaKey: true }))).toBe(true);
  });
  it("Ctrl+K resta alla ricerca dei comandi; J da sola o con Alt e Maiuscolo non apre", () => {
    expect(eScorciatoiaAssistente(tasto("k", { ctrlKey: true }))).toBe(false);
    expect(eScorciatoiaAssistente(tasto("j"))).toBe(false);
    expect(eScorciatoiaAssistente(tasto("j", { ctrlKey: true, altKey: true }))).toBe(false);
    expect(eScorciatoiaAssistente(tasto("j", { ctrlKey: true, shiftKey: true }))).toBe(false);
  });
});

describe("etichettaScorciatoia", () => {
  it("⌘J sul Mac, Ctrl J altrove", () => {
    expect(etichettaScorciatoia("MacIntel")).toBe("⌘J");
    expect(etichettaScorciatoia("Win32")).toBe("Ctrl J");
    expect(etichettaScorciatoia("")).toBe("Ctrl J");
  });
});

describe("statoPulsante", () => {
  it("la decisione prevale sul lavoro, e a riposo senza niente", () => {
    expect(statoPulsante(true, true)).toBe("decisione");
    expect(statoPulsante(true, false)).toBe("lavoro");
    expect(statoPulsante(false, false)).toBe("riposo");
    expect(statoPulsante(false, true)).toBe("decisione");
  });
});
