/**
 * apps/web/src/lib/api/sessione-nota.test.ts — la pagina di accesso non sonda i permessi da anonima.
 *
 * Ogni visita alla pagina di accesso chiedeva `GET /v1/me/permissions` prima ancora che la persona
 * scrivesse la password: un 401 sicuro, visibile nel registro dell'API a ogni accesso (6/12/2026).
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

async function carica(cookie: string) {
  vi.stubGlobal("document", { cookie });
  return (await import("./sessione-nota")).haUnaSessioneNota;
}

describe("traccia di sessione nel browser", () => {
  it("senza il cookie del token CSRF non c'è sessione: la sonda non parte", async () => {
    expect((await carica(""))()).toBe(false);
    expect((await carica("altro=1; tema=scuro"))()).toBe(false);
  });

  it("con il cookie del token CSRF c'è una sessione: la sonda parte", async () => {
    expect((await carica("hrx_csrf=abc123"))()).toBe(true);
    expect((await carica("tema=scuro; hrx_csrf=abc123"))()).toBe(true);
  });
});
