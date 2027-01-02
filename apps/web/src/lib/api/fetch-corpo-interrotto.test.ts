/**
 * apps/web/src/lib/api/fetch-corpo-interrotto.test.ts — menu e pulsanti spariti dopo l'accesso (27/12/2026).
 *
 * Chi cambia pagina mentre arriva una risposta 200 ne interrompe il corpo. Prima il client la dava
 * per buona con valore `null`, e il `null` finiva nella copia di sessione come dato fresco: per
 * cinque minuti il menu, o i pulsanti che dipendono dai permessi, mancavano senza nessun errore.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

const JSON_OK = { status: 200, headers: { "content-type": "application/json" } };

/** Una risposta 200 che si interrompe dopo i primi caratteri del corpo. */
function rispostaInterrotta(): Response {
  let inviato = false;
  const corpo = new ReadableStream<Uint8Array>({
    pull(c) {
      if (inviato) return c.error(new TypeError("network error"));
      inviato = true;
      c.enqueue(new TextEncoder().encode('{"permissions":["approval:de'));
    },
  });
  return new Response(corpo, JSON_OK);
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.stubGlobal("document", { cookie: "" });
});

async function carica(risposta: () => Response) {
  vi.stubGlobal("fetch", vi.fn(async () => risposta()));
  const { apiFetch } = await import("./fetch");
  const { NetworkError } = await import("./errors");
  return { apiFetch, NetworkError };
}

describe("una lettura 200 col corpo interrotto non è una risposta", () => {
  it("il corpo che si interrompe è un errore di rete, non null", async () => {
    const { apiFetch, NetworkError } = await carica(rispostaInterrotta);
    await expect(apiFetch("/v1/me/permissions")).rejects.toBeInstanceOf(NetworkError);
  });

  it("il corpo arrivato a metà senza errore è un errore di rete, non null", async () => {
    const { apiFetch, NetworkError } = await carica(() => new Response('{"perspectives":[', JSON_OK));
    await expect(apiFetch("/v1/me/interfaces")).rejects.toBeInstanceOf(NetworkError);
  });

  it("un corpo vuoto resta null", async () => {
    const { apiFetch } = await carica(() => new Response("", JSON_OK));
    await expect(apiFetch("/v1/qualcosa")).resolves.toBeNull();
  });

  it("una scrittura già accettata non diventa un errore: ripeterla la farebbe due volte", async () => {
    const { apiFetch } = await carica(rispostaInterrotta);
    await expect(apiFetch("/v1/qualcosa", { method: "POST", body: {} })).resolves.toBeNull();
  });

  it("un errore dell'API col corpo interrotto resta l'errore dell'API", async () => {
    const { apiFetch } = await carica(() => new Response("{", { status: 503 }));
    await expect(apiFetch("/v1/me/interfaces")).rejects.toMatchObject({ name: "ApiError", status: 503 });
  });
});
