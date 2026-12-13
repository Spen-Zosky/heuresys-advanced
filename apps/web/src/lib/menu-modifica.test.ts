import { describe, expect, it } from "vitest";
import { UiStructureNodeSchema } from "@heuresys/shared/schemas/ui-structure";
import { aggiungiRamo, aggiungiVoce, bozzaDaCodice, copiaRamo, destinazioni, muoviIn, nascondi, rinomina, sposta, type Nodo } from "./menu-modifica";

const n = (nodeKey: string, kind: Nodo["kind"], parentKey: string | null, position: number, interfaceCode: string | null = null): Nodo =>
  ({ nodeKey, kind, parentKey, position, labelIt: nodeKey, labelEn: `${nodeKey}-en`, icon: null, hidden: false, interfaceCode });
const NODI: Nodo[] = [
  n("g1", "GROUP", null, 0), n("g2", "GROUP", null, 1),
  n("b1", "BRANCH", "g1", 0), n("i1", "ITEM", "b1", 0, "p1"), n("i2", "ITEM", "b1", 1, "p2"),
  n("i3", "ITEM", "g1", 1, "p3"),
];

describe("operazioni del pennino", () => {
  it("sposta scambia con il fratello e non esce dai bordi", () => {
    const a = sposta(NODI, "i3", -1);
    expect(a.find((x) => x.nodeKey === "i3")!.position).toBe(0);
    expect(a.find((x) => x.nodeKey === "b1")!.position).toBe(1);
    expect(sposta(NODI, "b1", -1)).toEqual(NODI);
  });
  it("muoviIn rifiuta un discendente, una voce come destinazione e il padre di ora", () => {
    expect(destinazioni(NODI, "b1").map((d) => d.nodeKey)).toEqual(["g2"]);
    expect(muoviIn(NODI, "b1", "b1")).toEqual(NODI);
    const m = muoviIn(NODI, "i3", "b1");
    expect(m.find((x) => x.nodeKey === "i3")).toMatchObject({ parentKey: "b1", position: 2 });
  });
  it("un gruppo non si sposta dentro un altro", () => {
    expect(destinazioni(NODI, "g1")).toEqual([]);
  });
  it("nascondi non toglie il nodo; rinomina tiene il vecchio nome se il nuovo è vuoto", () => {
    const h = nascondi(NODI, "b1", true);
    expect(h).toHaveLength(NODI.length);
    expect(h.find((x) => x.nodeKey === "b1")!.hidden).toBe(true);
    expect(rinomina(NODI, "i1", "  ", "New").find((x) => x.nodeKey === "i1")).toMatchObject({ labelIt: "i1", labelEn: "New" });
  });
  it("copiaRamo duplica il ramo con le voci, stesse pagine, chiavi nuove, subito dopo l'originale", () => {
    const c = copiaRamo(NODI, "b1");
    expect(c).toHaveLength(NODI.length + 3);
    const nuovo = c.find((x) => x.nodeKey === "b1.c1")!;
    expect(nuovo).toMatchObject({ parentKey: "g1", labelIt: "b1 (copia)" });
    expect(nuovo.position).toBe(1);
    expect(c.filter((x) => x.parentKey === "b1.c1").map((x) => x.interfaceCode)).toEqual(["p1", "p2"]);
    expect(new Set(c.map((x) => x.nodeKey)).size).toBe(c.length);
    expect(c.find((x) => x.nodeKey === "i3")!.position).toBe(2);
    expect(copiaRamo(NODI, "i1")).toEqual(NODI);
  });
  it("aggiungiVoce mette la pagina in fondo al padre", () => {
    const a = aggiungiVoce(NODI, "g2", { code: "p9", route: "/x", label: "Nove", icon: null, sidebarGroup: "g", order: 1 });
    expect(a.at(-1)).toMatchObject({ kind: "ITEM", parentKey: "g2", position: 0, interfaceCode: "p9" });
  });
  it("bozzaDaCodice porta ogni pagina attiva in un nodo voce, dentro un gruppo", () => {
    const pagine = [
      { code: "dash", route: "/dashboard", label: "Cruscotto", icon: null, sidebarGroup: "dashboards", order: 100 },
      { code: "uten", route: "/users", label: "Utenti", icon: null, sidebarGroup: "people", order: 400 },
    ];
    const b = bozzaDaCodice(pagine, (_k, d) => d, (_k, d) => `${d}-en`);
    expect(b.filter((x) => x.kind === "ITEM").map((x) => x.interfaceCode).sort()).toEqual(["dash", "uten"]);
    expect(b.filter((x) => x.kind === "GROUP")).toHaveLength(2);
    for (const x of b) if (x.parentKey) expect(b.some((p) => p.nodeKey === x.parentKey)).toBe(true);
  });
  it("ogni nodo prodotto, anche le copie e le aggiunte, passa lo schema che il server applica", () => {
    let n = copiaRamo(NODI, "b1");
    n = copiaRamo(n, "b1");
    n = copiaRamo(n, "b1.c1");
    n = aggiungiRamo(n, "g2", "Nuovo", "New");
    n = aggiungiVoce(n, "g2", { code: "p9", route: "/x", label: "Nove", icon: null, sidebarGroup: "g", order: 1 });
    n = aggiungiVoce(n, "g1", { code: "p9", route: "/x", label: "Nove", icon: null, sidebarGroup: "g", order: 1 });
    for (const x of n) expect(UiStructureNodeSchema.safeParse(x).success, x.nodeKey).toBe(true);
    expect(new Set(n.map((x) => x.nodeKey)).size).toBe(n.length);
    const b = bozzaDaCodice(
      [{ code: "a", route: "/dashboard/company", label: "A", icon: null, sidebarGroup: "dashboards", order: 1 }, { code: "b", route: "/dashboard/org", label: "B", icon: null, sidebarGroup: "dashboards", order: 2 }],
      (_k, d) => d, (_k, d) => d,
    );
    for (const x of b) expect(UiStructureNodeSchema.safeParse(x).success, x.nodeKey).toBe(true);
  });
});

describe("importa ed esporta una struttura intera (pennino, 2026-12-06)", () => {
  const pagine = [
    { code: "dash", route: "/dashboard", label: "Panoramica", icon: null, sidebarGroup: "dashboards", order: 100 },
    { code: "org", route: "/organization/org-chart", label: "Organigramma", icon: null, sidebarGroup: "organization", order: 200 },
    { code: "pers", route: "/users", label: "Persone", icon: null, sidebarGroup: "people", order: 400 },
  ];
  const tr = (_k: string, d: string) => d;
  const valida = (nodi: Nodo[]) => nodi.every((x) => UiStructureNodeSchema.safeParse(x).success);

  it("legge il formato della pagina di prova: nomi propri, voci senza pagina fuori, pagine non citate nascoste", async () => {
    const { importaStruttura } = await import("./menu-modifica");
    const proto = {
      ver: "7-proposta",
      tree: [
        { id: "g:dashboards", kids: [{ id: "l:/dashboard" }, { id: "b:dash_aree", kids: [{ id: "l:/organization/org-chart" }, { id: "l:/non-esiste" }] }] },
      ],
      names: { "l:/dashboard": { it: "La panoramica", en: "The overview" } },
    };
    const e = importaStruttura(proto, pagine, tr, tr);
    expect(e.senzaPagina).toEqual(["/non-esiste"]);
    expect(e.aggiunteNascoste).toEqual(["/users"]);
    expect(e.nodi.find((x) => x.interfaceCode === "dash")).toMatchObject({ labelIt: "La panoramica", labelEn: "The overview", hidden: false });
    expect(e.nodi.find((x) => x.interfaceCode === "pers")).toMatchObject({ hidden: true });
    expect(e.nodi.filter((x) => x.kind === "ITEM").map((x) => x.interfaceCode).sort()).toEqual(["dash", "org", "pers"]);
    expect(valida(e.nodi)).toBe(true);
  });

  it("rilegge ciò che esporta", async () => {
    const { importaStruttura, esportaStruttura } = await import("./menu-modifica");
    const base = bozzaDaCodice(pagine, tr, tr);
    const e = importaStruttura(JSON.parse(esportaStruttura(base)), pagine, tr, tr);
    expect(e.nodi).toEqual(base);
    expect(e.senzaPagina).toEqual([]);
  });

  it("rifiuta un file che non è una struttura", async () => {
    const { importaStruttura } = await import("./menu-modifica");
    expect(() => importaStruttura({ a: 1 }, pagine, tr, tr)).toThrow();
  });
});
