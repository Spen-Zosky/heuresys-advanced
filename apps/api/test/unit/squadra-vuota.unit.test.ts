/**
 * Il perimetro di squadra vuoto non diventa «tutta la banca» (giro 2, 13/12/2026, classe di G1-10).
 */
import { describe, it, expect } from "vitest";
import { perimetroDiSquadra, NESSUNA_POSIZIONE } from "../../src/lib/scope/squadra-vuota.js";

describe("perimetroDiSquadra", () => {
  it("un capo senza posizioni nel perimetro filtra su una posizione che non esiste", () => {
    expect(perimetroDiSquadra(true, [])).toEqual([NESSUNA_POSIZIONE]);
  });
  it("un capo con posizioni le tiene così come sono", () => {
    expect(perimetroDiSquadra(true, ["a", "b"])).toEqual(["a", "b"]);
  });
  it("fuori dal perimetro di squadra l'elenco vuoto resta vuoto (nessun filtro di squadra)", () => {
    expect(perimetroDiSquadra(false, [])).toEqual([]);
  });
});
