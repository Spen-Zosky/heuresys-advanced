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

/** Un localStorage minimo per l'ambiente node delle prove. */
function archivioFinto(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => { m.delete(k); },
    setItem: (k: string, v: string) => { m.set(k, v); },
  };
}

describe("sessione di sola iscrizione all'MFA: la sonda non la interroga", () => {
  async function caricaTutto(cookie: string) {
    vi.stubGlobal("document", { cookie });
    vi.stubGlobal("localStorage", archivioFinto());
    return import("./sessione-nota");
  }

  it("dopo un login mfa_enrollment_required il token CSRF non basta: la sonda non parte", async () => {
    const m = await caricaTutto("hrx_csrf=della-iscrizione");
    m.registraEsitoAccesso("mfa_enrollment_required");
    expect(m.haUnaSessioneNota()).toBe(false);
  });

  it("un accesso completo o la scelta del profilo tolgono il segno", async () => {
    const m = await caricaTutto("hrx_csrf=abc");
    m.registraEsitoAccesso("mfa_enrollment_required");
    m.registraEsitoAccesso("success");
    expect(m.haUnaSessioneNota()).toBe(true);
    m.registraEsitoAccesso("mfa_enrollment_required");
    m.registraEsitoAccesso("role_selection_required");
    expect(m.haUnaSessioneNota()).toBe(true);
  });

  it("la sfida MFA (nessun cookie emesso) lascia il segno com'era", async () => {
    const m = await caricaTutto("hrx_csrf=abc");
    m.registraEsitoAccesso("mfa_enrollment_required");
    m.registraEsitoAccesso("mfa_required");
    expect(m.haUnaSessioneNota()).toBe(false);
  });
});
