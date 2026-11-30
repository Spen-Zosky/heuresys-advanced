/**
 * La struttura della barra laterale (mig. 000541): le regole che la rendono buona, senza database.
 * Un albero con gruppi alla radice, rami e voci; ogni voce porta una pagina che esiste; nessuna pagina
 * attiva sparisce (nascondere è un flag); niente cicli, niente oltre sei livelli.
 */
import { describe, expect, it } from "vitest";
import type { UiStructureNode } from "@heuresys/shared";
import { difettiDellaStruttura } from "../../src/modules/ui-structure/validate.js";

const PAGINE = new Set(["dashboard", "positions", "skills"]);

const n = (nodeKey: string, kind: UiStructureNode["kind"], parentKey: string | null, interfaceCode: string | null = null, hidden = false): UiStructureNode => ({
  nodeKey, kind, parentKey, position: 0, labelIt: nodeKey, labelEn: nodeKey, icon: null, hidden, interfaceCode,
});

const BUONA: UiStructureNode[] = [
  n("g1", "GROUP", null),
  n("r1", "BRANCH", "g1"),
  n("i-dashboard", "ITEM", "g1", "dashboard"),
  n("i-positions", "ITEM", "r1", "positions"),
  n("i-skills", "ITEM", "r1", "skills"),
];

describe("difettiDellaStruttura", () => {
  it("una struttura buona non ha difetti", () => {
    expect(difettiDellaStruttura(BUONA, PAGINE)).toEqual([]);
  });

  it("una voce nascosta resta nella struttura e non è un difetto", () => {
    const nascosta = BUONA.map((x) => (x.nodeKey === "i-skills" ? { ...x, hidden: true } : x));
    expect(difettiDellaStruttura(nascosta, PAGINE)).toEqual([]);
  });

  it("una pagina copiata in due punti (copia di un ramo) è ammessa", () => {
    const copia = [...BUONA, n("g2", "GROUP", null), n("i-skills-bis", "ITEM", "g2", "skills")];
    expect(difettiDellaStruttura(copia, PAGINE)).toEqual([]);
  });

  it("una pagina attiva che manca è un difetto: non può sparire dal sistema", () => {
    const senza = BUONA.filter((x) => x.nodeKey !== "i-skills");
    expect(difettiDellaStruttura(senza, PAGINE)).toEqual(["la pagina skills manca: si nasconde con il flag, non si toglie"]);
  });

  it("una voce verso una pagina inesistente è un difetto", () => {
    const rotta = [...BUONA, n("i-x", "ITEM", "g1", "non-esiste")];
    expect(difettiDellaStruttura(rotta, PAGINE).join("|")).toContain("non-esiste");
  });

  it("chiavi ripetute, padre mancante, gruppo non alla radice, figli di una voce", () => {
    const d = difettiDellaStruttura([
      ...BUONA,
      n("g1", "GROUP", null),
      n("orfano", "BRANCH", "nessuno"),
      n("g-sotto", "GROUP", "g1"),
      n("figlio", "BRANCH", "i-dashboard"),
    ], PAGINE).join("|");
    expect(d).toContain("chiave ripetuta: g1");
    expect(d).toContain("il padre nessuno non esiste");
    expect(d).toContain("g-sotto: un gruppo sta alla radice");
    expect(d).toContain("figlio: una voce non può avere figli");
  });

  it("un ramo con una pagina e una voce senza pagina sono difetti", () => {
    const d = difettiDellaStruttura([...BUONA, n("r-x", "BRANCH", "g1", "skills"), n("i-y", "ITEM", "g1", null)], PAGINE).join("|");
    expect(d).toContain("r-x: un ramo non porta una pagina");
    expect(d).toContain("i-y: una voce porta una pagina");
  });

  it("un ciclo e la troppa profondità sono difetti", () => {
    const ciclo = [n("g1", "GROUP", null), n("a", "BRANCH", "b"), n("b", "BRANCH", "a"), n("i", "ITEM", "g1", "dashboard"), n("p", "ITEM", "g1", "positions"), n("s", "ITEM", "g1", "skills")];
    expect(difettiDellaStruttura(ciclo, PAGINE).join("|")).toContain("ciclo nell'albero");

    const rami = Array.from({ length: 6 }, (_, i) => n(`b${i}`, "BRANCH", i === 0 ? "g1" : `b${i - 1}`));
    const profonda = [n("g1", "GROUP", null), ...rami, n("i", "ITEM", "b5", "dashboard"), n("p", "ITEM", "g1", "positions"), n("s", "ITEM", "g1", "skills")];
    expect(difettiDellaStruttura(profonda, PAGINE).join("|")).toContain("oltre 6 livelli");
  });
});
