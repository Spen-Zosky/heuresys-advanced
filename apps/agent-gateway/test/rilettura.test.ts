/**
 * ADR-0065 D3b, piano del RAG voce R4: i pezzi dello scaffale TENANT arrivano al modello solo
 * come risposta viva della rotta della pagina; un pezzo che la persona non può più leggere esce.
 */
import { describe, it, expect } from "vitest";
import { rileggiPezzi, RILETTURA_MAX } from "../src/rilettura.js";

const risposta = {
  query: "chiusura",
  semantic: false,
  hits: [
    { sourceId: "a", shelf: "PIATTAFORMA", text: "guida", livePath: null },
    { sourceId: "b", shelf: "TENANT", text: "testo dell'indice B", livePath: "/positions/b" },
    { sourceId: "c", shelf: "TENANT", text: "testo dell'indice C", livePath: "/kpi-definitions/c" },
    { sourceId: "d", shelf: "TENANT", text: "testo dell'indice D", livePath: "/processes/d/scheda" },
    { sourceId: "e", shelf: "TENANT", text: "testo dell'indice E", livePath: "/job-roles/e" },
  ],
};

describe("rilettura dal vivo dei pezzi del tenant", () => {
  it("sostituisce il testo dell'indice con la risposta viva e toglie i pezzi negati o spariti", async () => {
    const letti: string[] = [];
    const out = (await rileggiPezzi(risposta, async (p) => {
      letti.push(p);
      if (p === "/positions/b") return { positionId: "b", title: "Analista", ownerName: "{omissis}" };
      if (p === "/kpi-definitions/c") return { esito: "NON_AUTORIZZATO", istruzione: "…" };
      if (p === "/processes/d/scheda") return { esito: "CONFERMA_SECONDO_FATTORE", istruzione: "…" };
      throw new Error("GET /job-roles/e -> 404");
    })) as { hits: { sourceId: string; text: string; riletto?: boolean }[]; pezziTolti?: number };
    expect(letti).toEqual(["/positions/b", "/kpi-definitions/c", "/processes/d/scheda", "/job-roles/e"]);
    expect(out.hits.map((h) => h.sourceId)).toEqual(["a", "b"]);
    expect(out.hits[0]!.text).toBe("guida");
    expect(out.hits[1]!.text).toContain("Analista");
    expect(out.hits[1]!.text).not.toContain("testo dell'indice");
    expect(out.hits[1]!.riletto).toBe(true);
    expect(out.pezziTolti).toBe(3);
  });

  it("tronca una risposta viva troppo lunga", async () => {
    const out = (await rileggiPezzi({ hits: [{ sourceId: "b", livePath: "/positions/b", text: "x" }] },
      async () => ({ lungo: "y".repeat(RILETTURA_MAX * 2) }))) as { hits: { text: string }[] };
    expect(out.hits[0]!.text.length).toBeLessThanOrEqual(RILETTURA_MAX + 1);
  });

  it("un documento aziendale: la rilettura verifica e il testo del pezzo resta, con pagina e paragrafo", async () => {
    const doc = { sourceId: "f", shelf: "TENANT", kind: "documento", locator: "pagina 3, paragrafo 2", text: "art. 12 del regolamento", livePath: "/me/content/f" };
    const tolto = { ...doc, sourceId: "g", livePath: "/me/content/g" };
    const out = (await rileggiPezzi({ hits: [doc, tolto] }, async (p) => {
      if (p === "/me/content/f") return { document: { documentId: "f", status: "published" } };
      throw new Error("GET /me/content/g -> 404");
    })) as { hits: { sourceId: string; text: string; locator: string; riletto?: boolean }[]; pezziTolti?: number };
    expect(out.hits.map((h) => h.sourceId)).toEqual(["f"]);
    expect(out.hits[0]!.text).toBe("art. 12 del regolamento");
    expect(out.hits[0]!.locator).toBe("pagina 3, paragrafo 2");
    expect(out.hits[0]!.riletto).toBe(true);
    expect(out.pezziTolti).toBe(1);
  });

  it("una risposta senza pezzi resta com'è", async () => {
    expect(await rileggiPezzi({ errore: 1 }, async () => ({}))).toEqual({ errore: 1 });
  });
});
