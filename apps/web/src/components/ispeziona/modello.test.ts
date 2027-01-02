import { describe, expect, it } from "vitest";
import { interazioni, livelli, unitaDelle, type Voce } from "./modello";

const v = (id: string, unita: string | null, deps: string[] = [], staff = false, tappa = false): Voce => ({
  id, n: 1, nome: id, unitaId: unita, unitaNome: unita, staff, tappa, fase: null, s: 0, e: 1, deps, ore: null, inizio: null, fine: null, esecutore: null,
});

describe("modello delle viste Ispeziona", () => {
  it("i livelli seguono le precedenze, e senza legami la sequenza", () => {
    const l = livelli([v("a", "x"), v("b", "y", ["a"]), v("c", "x", ["a", "b"])]);
    expect([l.get("a"), l.get("b"), l.get("c")]).toEqual([0, 1, 2]);
    const s = livelli([v("a", "x"), v("b", "y")]);
    expect([s.get("a"), s.get("b")]).toEqual([0, 1]);
  });
  it("le unità: linea, poi supporto, poi senza unità; le tappe non ne hanno", () => {
    const u = unitaDelle([v("a", "s", [], true), v("b", null), v("c", "l"), v("m", null, [], false, true)], "Senza unità");
    expect(u.map((x) => x.nome)).toEqual(["l", "s", "Senza unità"]);
  });
  it("le interazioni sono i legami fra unità diverse", () => {
    const i = interazioni([v("a", "x"), v("b", "y", ["a"]), v("c", "y", ["b"])]);
    expect(i).toHaveLength(1);
    expect(i[0]!.coppie).toHaveLength(1);
  });
});
