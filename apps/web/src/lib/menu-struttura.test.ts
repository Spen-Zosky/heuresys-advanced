import { describe, expect, it } from "vitest";
import { costruisciDaStruttura, type VoceMenu } from "./menu-albero";

const n = (nodeKey: string, kind: "GROUP" | "BRANCH" | "ITEM", parentKey: string | null, position: number, extra: Partial<{ hidden: boolean; interfaceCode: string | null; labelIt: string; labelEn: string }> = {}) => ({
  nodeKey, kind, parentKey, position, labelIt: extra.labelIt ?? nodeKey, labelEn: extra.labelEn ?? `${nodeKey}-en`, icon: null,
  hidden: extra.hidden ?? false, interfaceCode: extra.interfaceCode ?? null,
});
const v = (id: string, gruppoCodice = "dashboards"): VoceMenu & { gruppoCodice: string } => ({ id, label: id, href: `/${id}`, icona: null, ordine: 1, gruppoCodice });
const visibili = (...ids: string[]) => new Map(ids.map((i) => [i, v(i)]));

const NODI = [
  n("g:dashboards", "GROUP", null, 0),
  n("b:aree", "BRANCH", "g:dashboards", 1),
  n("i:a", "ITEM", "b:aree", 0, { interfaceCode: "a", labelIt: "Alfa" }),
  n("i:b", "ITEM", "b:aree", 1, { interfaceCode: "b", hidden: true }),
  n("b:vuoto", "BRANCH", "g:dashboards", 2),
  n("i:c", "ITEM", "b:vuoto", 0, { interfaceCode: "c" }),
];

describe("costruisciDaStruttura", () => {
  it("mostra solo ciò che il ruolo può aprire e usa il nome della struttura", () => {
    const g = costruisciDaStruttura(NODI, visibili("a", "b"), "it");
    expect(g).toHaveLength(1);
    // «vuoto» sparisce (c non è permessa); b è nascosta, quindi «aree» ha una sola voce e la fa salire
    expect(g[0]!.albero.rami).toEqual([]);
    expect(g[0]!.albero.voci.map((x) => [x.id, x.label])).toEqual([["a", "Alfa"]]);
  });
  it("sceglie la lingua", () => {
    const g = costruisciDaStruttura(NODI, visibili("a"), "en");
    expect(g[0]!.etichetta).toBe("g:dashboards-en");
  });
  it("un gruppo senza voci permesse non compare", () => {
    expect(costruisciDaStruttura(NODI, visibili(), "it")).toEqual([]);
  });
  it("un ramo nascosto toglie anche le sue voci", () => {
    const nodi = NODI.map((x) => (x.nodeKey === "b:aree" ? { ...x, hidden: true } : x));
    const g = costruisciDaStruttura(nodi, visibili("a", "c"), "it");
    expect(g[0]!.albero.rami).toEqual([]);
    expect(g[0]!.albero.voci.map((x) => x.id)).toEqual(["c"]); // «aree» nascosto; «vuoto» ha una sola voce e la fa salire
  });
  it("una voce permessa che la struttura non conosce resta visibile nel suo gruppo", () => {
    const g = costruisciDaStruttura(NODI, visibili("a", "nuova"), "it");
    expect(g[0]!.albero.voci.map((x) => x.id).sort()).toEqual(["a", "nuova"]);
  });
  it("una voce nascosta apposta non rientra come orfana", () => {
    const g = costruisciDaStruttura(NODI, visibili("b"), "it");
    expect(g).toEqual([]);
  });
  it("un ramo con una sola voce permessa e nessun sotto-ramo non fa intestazione: la voce sale, come nella struttura del codice", () => {
    const g = costruisciDaStruttura(NODI, visibili("a", "c"), "it");
    expect(g[0]!.albero.rami.map((r) => r.chiave)).toEqual([]);
    expect(g[0]!.albero.voci.map((x) => x.id).sort()).toEqual(["a", "c"]);
  });
});
