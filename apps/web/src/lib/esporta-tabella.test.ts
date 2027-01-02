import { describe, expect, it } from "vitest";
import { nomeFile, testoCsv } from "./esporta-tabella";
import { applicaVista } from "./agente/vista-tabella";

describe("esportazione delle tabelle", () => {
  it("separa con il punto e virgola in italiano e disarma le formule", () => {
    expect(testoCsv([["a;b", "=1+1", "-3,5", 'x"y']], "it")).toBe('\uFEFF"a;b";"\'=1+1";"-3,5";"x""y"\r\n');
    expect(testoCsv([["x;=1+1", "b"]], "en")).toBe('\uFEFF"x;\'=1+1","b"\r\n');
    expect(testoCsv([["a", "x;=1+1;y"]], "en")).toBe('\uFEFF"a","x;\'=1+1;y"\r\n');
  });
  it("dà un nome di file leggibile", () => {
    expect(nomeFile("Unità organizzative", new Date(2027, 0, 2))).toBe("unita-organizzative_2027-01-02.csv");
  });
  it("ordina le date scritte all'italiana per data, non per testo", () => {
    const righe = ["02/01/2027", "15/03/2026", "ago 2023"];
    expect(applicaVista(righe, (r) => [r], { ordine: { colonna: 0, verso: "crescente" } })).toEqual(["ago 2023", "15/03/2026", "02/01/2027"]);
  });
});
