/**
 * apps/api/test/ui-structure.integration.test.ts
 *
 * La struttura della barra laterale salvata nel database (mig. 000542, passo 1 del pennino «Modifica»).
 * La legge ogni persona con una sessione; la gestisce solo PLATFORM_ADMIN (`ui_structure:manage`).
 * Bozza → Pubblica → archivio; «Annulla» scarta; «Ripristina struttura standard» torna a quella del codice.
 * Le prove non assumono un database vuoto: partono dallo stato che trovano e lo confrontano con sé stesso.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { platformAdmin } from "./helpers/actors.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";

interface S { cookies: Map<string, string>; csrfToken: string }
const ch = (c: Map<string, string>) => [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
}

interface Nodo {
  nodeKey: string; kind: "GROUP" | "BRANCH" | "ITEM"; parentKey: string | null; position: number;
  labelIt: string; labelEn: string; icon: string | null; hidden: boolean; interfaceCode: string | null;
}

let suite: TestApp;
let admin: S;
let hr: S;
let utente: S;
let nodiValidi: Nodo[] = [];

const get = (s: S, url: string) => suite.app.inject({ method: "GET", url, headers: { cookie: ch(s.cookies) } });
const scrivi = (s: S, method: "PUT" | "POST", url: string, payload?: unknown) => {
  const headers: Record<string, string> = { cookie: ch(s.cookies), "x-csrf-token": s.csrfToken };
  if (payload !== undefined) headers["content-type"] = "application/json";
  return suite.app.inject({ method, url, headers, payload: payload as object | undefined });
};

describe("/v1/ui-structure (000542)", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    admin = await login(suite, (await platformAdmin()).email);
    hr = await login(suite, "valentina.conti@rtl-bank.org");
    utente = await login(suite, "tommaso.fiore@rtl-bank.org");
    const codici = await pool.query<{ c: string }>(
      `SELECT ui_interface_code AS c FROM sys.sys_ui_interfaces WHERE ui_interface_is_active ORDER BY 1`);
    nodiValidi = [
      { nodeKey: "gruppo-prova", kind: "GROUP", parentKey: null, position: 0, labelIt: "Gruppo di prova", labelEn: "Test group", icon: null, hidden: false, interfaceCode: null },
      ...codici.rows.map((r, i): Nodo => ({
        nodeKey: `voce-${r.c}`, kind: "ITEM", parentKey: "gruppo-prova", position: i,
        labelIt: r.c, labelEn: r.c, icon: null, hidden: false, interfaceCode: r.c,
      })),
    ];
  });
  afterAll(async () => { await suite.app.close(); await closePool(); });

  it("la struttura pubblicata la legge chiunque abbia una sessione; senza sessione è 401", async () => {
    expect((await suite.app.inject({ method: "GET", url: "/v1/ui-structure" })).statusCode).toBe(401);
    for (const s of [admin, hr, utente]) {
      const r = await get(s, "/v1/ui-structure");
      expect(r.statusCode).toBe(200);
      expect(r.json()).toHaveProperty("published");
    }
  });

  it("bozza, versioni, salvataggio, pubblicazione e ripristino: ogni gesto è del solo PLATFORM_ADMIN (UI_STRUCTURE_ADMIN_ONLY)", async () => {
    for (const s of [hr, utente]) {
      for (const [m, u] of [["GET", "/v1/ui-structure/draft"], ["GET", "/v1/ui-structure/versions"], ["GET", "/v1/ui-structure/interfaces"]] as const) {
        const r = await get(s, u);
        expect(r.statusCode, `${m} ${u}`).toBe(403);
        expect(r.json().error.code).toBe("UI_STRUCTURE_ADMIN_ONLY");
      }
      const put = await scrivi(s, "PUT", "/v1/ui-structure/draft", { nodes: nodiValidi });
      expect(put.statusCode).toBe(403);
      expect(put.json().error.code).toBe("UI_STRUCTURE_ADMIN_ONLY");
      for (const u of ["/v1/ui-structure/draft/publish", "/v1/ui-structure/draft/discard", "/v1/ui-structure/restore-standard"]) {
        expect((await scrivi(s, "POST", u)).statusCode, u).toBe(403);
      }
    }
  });

  it("le chiavi che il pennino produce per le copie e le aggiunte («.c1») il server le accetta", async () => {
    const nodi: Nodo[] = [
      ...nodiValidi,
      { nodeKey: "ramo-prova", kind: "BRANCH", parentKey: "gruppo-prova", position: nodiValidi.length, labelIt: "Ramo", labelEn: "Branch", icon: null, hidden: false, interfaceCode: null },
      { nodeKey: "ramo-prova.c1", kind: "BRANCH", parentKey: "gruppo-prova", position: nodiValidi.length + 1, labelIt: "Ramo (copia)", labelEn: "Branch (copy)", icon: null, hidden: false, interfaceCode: null },
    ];
    const put = await scrivi(admin, "PUT", "/v1/ui-structure/draft", { nodes: nodi });
    expect(put.statusCode, put.body).toBe(200);
    expect((await scrivi(admin, "POST", "/v1/ui-structure/draft/discard")).json()).toEqual({ discarded: true });
  });

  it("una struttura che fa sparire una pagina attiva, o che porta una pagina inesistente, si rifiuta con 400", async () => {
    const senzaUna = nodiValidi.slice(0, -1);
    const a = await scrivi(admin, "PUT", "/v1/ui-structure/draft", { nodes: senzaUna });
    expect(a.statusCode).toBe(400);
    const rotta = [...nodiValidi, { ...nodiValidi[1]!, nodeKey: "voce-fantasma", interfaceCode: "non-esiste-davvero" }];
    const b = await scrivi(admin, "PUT", "/v1/ui-structure/draft", { nodes: rotta });
    expect(b.statusCode).toBe(400);
  });

  it("il ciclo completo: salva la bozza (visibile solo a chi gestisce), pubblica per tutti, ripristina lo standard", async () => {
    const prima = (await get(admin, "/v1/ui-structure")).json().published;

    const put = await scrivi(admin, "PUT", "/v1/ui-structure/draft", { nodes: nodiValidi, note: "prova" });
    expect(put.statusCode).toBe(200);
    expect(put.json().status).toBe("DRAFT");
    expect(put.json().nodes).toHaveLength(nodiValidi.length);

    // la bozza non cambia ciò che vedono gli altri
    expect((await get(utente, "/v1/ui-structure")).json().published).toEqual(prima);
    const bozza = (await get(admin, "/v1/ui-structure/draft")).json();
    expect(bozza.draft.versionId).toBe(put.json().versionId);

    // salvare di nuovo sostituisce i nodi della stessa bozza
    const nascosta = nodiValidi.map((x, i) => (i === 1 ? { ...x, hidden: true } : x));
    const put2 = await scrivi(admin, "PUT", "/v1/ui-structure/draft", { nodes: nascosta });
    expect(put2.json().versionId).toBe(put.json().versionId);
    expect(put2.json().nodes.filter((x: Nodo) => x.hidden)).toHaveLength(1);

    const pub = await scrivi(admin, "POST", "/v1/ui-structure/draft/publish");
    expect(pub.statusCode).toBe(200);
    expect(pub.json().published.status).toBe("PUBLISHED");
    const dopo = (await get(utente, "/v1/ui-structure")).json().published;
    expect(dopo.versionId).toBe(put.json().versionId);
    expect(dopo.nodes).toHaveLength(nodiValidi.length);
    expect((await get(admin, "/v1/ui-structure/draft")).json().draft).toBeNull();

    // senza una bozza non c'è niente da pubblicare, e «Annulla» non fa niente
    expect((await scrivi(admin, "POST", "/v1/ui-structure/draft/publish")).statusCode).toBe(404);
    expect((await scrivi(admin, "POST", "/v1/ui-structure/draft/discard")).json()).toEqual({ discarded: false });

    // una seconda bozza scartata resta in storia e non tocca la pubblicata
    expect((await scrivi(admin, "PUT", "/v1/ui-structure/draft", { nodes: nodiValidi })).statusCode).toBe(200);
    expect((await scrivi(admin, "POST", "/v1/ui-structure/draft/discard")).json()).toEqual({ discarded: true });
    expect((await get(utente, "/v1/ui-structure")).json().published.versionId).toBe(put.json().versionId);

    // l'elenco di tutte le pagine attive, per costruire la bozza di partenza
    const tutte = await get(admin, "/v1/ui-structure/interfaces");
    expect(tutte.statusCode).toBe(200);
    expect(tutte.json().total).toBe(tutte.json().items.length);
    expect(tutte.json().total).toBeGreaterThan(0);

    const stati = (await get(admin, "/v1/ui-structure/versions")).json().items.map((v: { status: string }) => v.status);
    expect(stati).toContain("PUBLISHED");
    expect(stati).toContain("DISCARDED");

    // «Ripristina struttura standard»: torna a valere quella del codice, la versione si archivia
    const rip = await scrivi(admin, "POST", "/v1/ui-structure/restore-standard");
    expect(rip.statusCode).toBe(200);
    expect(rip.json().published).toBeNull();
    expect(rip.json().archivedVersionId).toBe(put.json().versionId);
    expect((await get(utente, "/v1/ui-structure")).json().published).toBeNull();
    const ancora = await scrivi(admin, "POST", "/v1/ui-structure/restore-standard");
    expect(ancora.json()).toEqual({ published: null, archivedVersionId: null });
  });
});
