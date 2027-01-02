/**
 * R3 del piano RAG (ADR-0065 D4, D11): la ricerca del catalogo ordina i concetti per punteggio e
 * fonde per rango quelli che la biblioteca trova per significato. La consultazione della biblioteca
 * è catalogo, non dati: non conta fra le letture del giro.
 */
import { describe, it, expect } from "vitest";
import { AtlasOperationResolver } from "../src/atlas-resolver.js";
import { buildHeuresysMcp } from "../src/mcp-tools.js";
import { HeuresysClient, type FetchLike } from "../src/heuresys-client.js";
import { EsitiLetture } from "../src/omissis.js";
import { ordinaConcetti, punteggiConcetti } from "../src/concetti-esclusi.js";

type CallHandler = (req: unknown, extra: unknown) => Promise<{ content: Array<{ text: string }> }>;
const op = (path: string, permission: string) => ({ method: "GET", path, permission });
const IDS = ["compensation", "predictions", "time-off", "users"];
const resolver = AtlasOperationResolver.fromConcepts(
  Object.fromEntries(IDS.map((id) => [id, { solaLettura: true, data: "x", decisione: "x", operations: { get: op("/", `${id}:read`) } }])) as never,
);

function monta(risposta: (url: string) => unknown) {
  const esiti = new EsitiLetture();
  const chiamate: string[] = [];
  const fetchImpl: FetchLike = async (url) => {
    chiamate.push(String(url));
    const corpo = risposta(String(url));
    return { ok: true, status: 200, json: async () => corpo, text: async () => JSON.stringify(corpo) };
  };
  const client = new HeuresysClient({ baseUrl: "http://api", session: { cookieAccess: "x", cookieCsrf: "y", csrf: "y" }, fetchImpl });
  client.collegaEsiti(esiti);
  const server = buildHeuresysMcp(client, resolver, undefined, { whistleblowing: "isolamento assoluto" }) as unknown as {
    instance: { server: { _requestHandlers: Map<string, CallHandler> } };
  };
  const call = server.instance.server._requestHandlers.get("tools/call")!;
  const chiama = async (args: Record<string, unknown>) =>
    JSON.parse((await call({ method: "tools/call", params: { name: "hrx_concepts_search", arguments: args } }, { signal: new AbortController().signal })).content[0]!.text) as {
      concepts: { conceptId: string }[];
    };
  return { esiti, chiamate, chiama };
}

describe("punteggi e fusione dei concetti", () => {
  it("due punti per ogni sinonimo, uno per la parola nell'identificativo", () => {
    const p = punteggiConcetti("retribuzione e stipendio delle persone", IDS);
    expect(p.get("compensation")).toBe(4);
    expect(p.get("users")).toBe(2);
    expect(p.has("predictions")).toBe(false);
  });

  it("la fusione premia chi sta in testa a entrambi gli elenchi e scarta ciò che la mappa non ha", () => {
    const p = new Map([["users", 2], ["compensation", 4]]);
    expect(ordinaConcetti(p, ["users", "sconosciuto", "predictions"], IDS)).toEqual(["users", "compensation", "predictions"]);
    expect(ordinaConcetti(new Map(), [], IDS)).toEqual([]);
  });
});

describe("hrx_concepts_search con la biblioteca", () => {
  it("una domanda senza le parole giuste trova il concetto dalla biblioteca, in testa", async () => {
    const { chiama, chiamate, esiti } = monta((url) =>
      url.includes("/assistant-knowledge/concepts") ? { query: "x", semantic: true, concepts: [{ conceptId: "predictions", matchedBy: "SIGNIFICATO" }] } : {});
    const r = await chiama({ query: "chi rischia di andarsene" });
    expect(r.concepts.map((c) => c.conceptId)[0]).toBe("predictions");
    expect(chiamate.some((u) => u.startsWith("http://api/v1/assistant-knowledge/concepts?"))).toBe(true);
    // la consultazione del catalogo non è una lettura di dati del giro
    expect(esiti.rifiuto()).toBeNull();
  });

  it("se la biblioteca non risponde resta la ricerca per sinonimi, ordinata per punteggio", async () => {
    const { chiama } = monta(() => { throw new Error("giù"); });
    const r = await chiama({ query: "retribuzione delle persone" });
    expect(r.concepts.map((c) => c.conceptId)).toEqual(["compensation", "users"]);
  });

  it("un concetto vietato che la biblioteca propone non entra fra i concetti", async () => {
    const { chiama } = monta(() => ({ concepts: [{ conceptId: "whistleblowing", matchedBy: "PAROLE" }, { conceptId: "users", matchedBy: "PAROLE" }] }));
    const r = await chiama({ query: "zzzz" });
    expect(r.concepts.map((c) => c.conceptId)).toEqual(["users"]);
  });
});
