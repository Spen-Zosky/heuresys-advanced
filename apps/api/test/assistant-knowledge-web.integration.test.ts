/**
 * Piano del RAG, voce R5b (ADR-0065 D5): la ricerca sul web dell'assistente.
 *
 * Si prova che: l'interruttore è spento per difetto, e la riga che 000546 scrive per RTL (accesa ma
 * senza la firma di chi l'ha decisa) non accende niente; il permesso per ruolo esclude chi non lo
 * ha; acceso con una firma, il filtro in uscita ferma la domanda che contiene una persona, un'unità,
 * il nome del tenant, un codice, un importo o un valore letto, e chi cerca non viene chiamato;
 * i risultati escono marcati ESTERNA, solo https, con link e data; senza fornitore la risposta è
 * NON_CONFIGURATA e con un fornitore guasto NON_RIUSCITA; ogni ricerca lascia una riga nel diario.
 * Nessuna chiamata vera parte verso il web: chi cerca è sempre finto.
 *
 * Il file gira in una transazione annullata alla fine (test/helpers/tx-isolation.ts): la riga
 * dell'interruttore e le righe del diario non restano.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { mandatoHr } from "./helpers/actors.js";
import { closePool, pool } from "../src/db/client.js";
import { assistantKnowledgeService as svc } from "../src/modules/assistant-knowledge/service.js";
import { filtroInUscita, risultatiEsterni, type CercatoreWeb, type RisultatoGrezzo } from "../src/modules/assistant-knowledge/web.js";
import type { ActorContext } from "../src/lib/actor.js";

const HR = await mandatoHr();
let t: TestApp;
let tenant = "";
let hr: ActorContext;
let persona = { nome: "", cognome: "" };
let unita = "";
let nomeTenant = "";

/** Chi cerca, finto: conta le chiamate e restituisce ciò che gli si dà. */
function finto(risultati: RisultatoGrezzo[] = []): CercatoreWeb & { chiamate: string[] } {
  const chiamate: string[] = [];
  return { chiamate, async cerca(q: string) { chiamate.push(q); return risultati; } };
}
const guasto: CercatoreWeb = { async cerca() { throw new Error("rete giù"); } };

async function interruttore(acceso: boolean, firmato: boolean): Promise<void> {
  await pool.query(
    `INSERT INTO sys.sys_assistant_tenant_settings (assistant_setting_tenant_id, assistant_setting_web_search, assistant_setting_decided_by, assistant_setting_note)
     VALUES ($1, $2, $3, 'prova R5b')
     ON CONFLICT (assistant_setting_tenant_id) DO UPDATE
       SET assistant_setting_web_search = EXCLUDED.assistant_setting_web_search,
           assistant_setting_decided_by = EXCLUDED.assistant_setting_decided_by`,
    [tenant, acceso, firmato ? HR.userId : null],
  );
}

beforeAll(async () => {
  t = await buildTestApp();
  tenant = (await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1`, [HR.userId])).rows[0]!.t;
  hr = { userId: HR.userId, tenantId: tenant, roles: ["HRMS_MANAGER"] } as ActorContext;
  const p = await pool.query<{ nome: string; cognome: string }>(
    `SELECT user_first_name AS nome, user_last_name AS cognome FROM sys.sys_users
      WHERE user_tenant_id = $1 AND user_first_name ~ '^[A-Za-z]{3,}$' AND user_last_name ~ '^[A-Za-z]{3,}$' LIMIT 1`, [tenant]);
  persona = p.rows[0]!;
  const u = await pool.query<{ n: string }>(
    `SELECT organization_unit_name AS n FROM sys.sys_organization_units
      WHERE organization_unit_tenant_id = $1 AND organization_unit_name ~ '^[A-Z][a-z]+ [A-Za-z ]+$' LIMIT 1`, [tenant]);
  unita = u.rows[0]?.n ?? "";
  nomeTenant = (await pool.query<{ n: string }>(`SELECT tenant_name AS n FROM sys.sys_tenancies WHERE tenant_id = $1`, [tenant])).rows[0]!.n;
});

afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("assistant-knowledge — la ricerca sul web (ADR-0065 R5b)", () => {
  it("spenta per difetto: senza riga, e con la riga accesa ma senza firma (come 000546 per RTL)", async () => {
    await pool.query(`DELETE FROM sys.sys_assistant_tenant_settings WHERE assistant_setting_tenant_id = $1`, [tenant]);
    const f = finto([{ url: "https://esempio.it/a", title: "A" }]);
    expect((await svc.cercaSulWeb(hr, { q: "normativa lavoro agile" }, { makeEmbedder: () => { throw new Error("no"); }, cercatoreWeb: f })).status).toBe("SPENTA");
    await interruttore(true, false);
    const r = await svc.cercaSulWeb(hr, { q: "normativa lavoro agile" }, { makeEmbedder: () => { throw new Error("no"); }, cercatoreWeb: f });
    expect(r.status).toBe("SPENTA");
    expect(r.hits).toEqual([]);
    expect(f.chiamate).toEqual([]);
  });

  it("il permesso per ruolo: chi non ha assistant_web_search:use riceve FORBIDDEN, chi lo ha una risposta", async () => {
    const senza = await pool.query<{ email: string }>(
      `SELECT u.user_email AS email FROM sys.sys_users u
        WHERE u.user_tenant_id = $1 AND u.user_email IS NOT NULL
          AND EXISTS (SELECT 1 FROM sys.sys_user_auth_roles ur WHERE ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL)
          AND NOT EXISTS (
            SELECT 1 FROM sys.sys_user_auth_roles ur
              JOIN sys.sys_auth_role_permissions rp ON rp.auth_role_id = ur.user_auth_role_role_id
              JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
             WHERE ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
               AND p.auth_permission_code = 'assistant_web_search:use')
        ORDER BY u.user_email LIMIT 1`,
      [tenant]);
    expect(senza.rows.length).toBe(1);
    const cookie = async (email: string) => (await loginRaw(t.app, email, TEST_PERSONA_PASSWORD)).cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    const no = await t.app.inject({ method: "GET", url: "/v1/assistant-knowledge/web?q=normativa", headers: { cookie: await cookie(senza.rows[0]!.email) } });
    expect(no.statusCode).toBe(403);
    expect((no.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
    const si = await t.app.inject({ method: "GET", url: "/v1/assistant-knowledge/web?q=normativa", headers: { cookie: await cookie(HR.email) } });
    expect(si.statusCode).toBe(200);
    expect(["SPENTA", "NON_CONFIGURATA"]).toContain((si.json() as { status: string }).status);
  });

  it("acceso con la firma: la domanda pulita esce, i risultati sono ESTERNA, solo https, con link e data", async () => {
    await interruttore(true, true);
    const f = finto([
      { url: "https://www.normattiva.it/legge", title: "Legge sul lavoro agile", snippet: "Il lavoro agile è…", publishedAt: "2017-05-22T00:00:00Z" },
      { url: "http://insicuro.example/pagina", title: "in chiaro" },
      { url: "non è un indirizzo", title: "rotto" },
      { url: "https://www.normattiva.it/legge", title: "doppione" },
    ]);
    const r = await svc.cercaSulWeb(hr, { q: "normativa sul lavoro agile" }, { makeEmbedder: () => { throw new Error("no"); }, cercatoreWeb: f });
    expect(r.status).toBe("ESEGUITA");
    expect(f.chiamate).toEqual(["normativa sul lavoro agile"]);
    expect(r.hits).toEqual([{ origin: "ESTERNA", title: "Legge sul lavoro agile", url: "https://www.normattiva.it/legge", snippet: "Il lavoro agile è…", publishedAt: "2017-05-22" }]);
  });

  it("il filtro in uscita ferma persone, unità, tenant, codici, importi e valori letti; chi cerca non è chiamato", async () => {
    await interruttore(true, true);
    const f = finto([{ url: "https://esempio.it/a" }]);
    const deps = { makeEmbedder: () => { throw new Error("no"); }, cercatoreWeb: f };
    const casi: Array<[string, string, "VALORE_LETTO" | undefined]> = [
      [`stipendio medio di ${persona.nome.toLowerCase()} ${persona.cognome.toLowerCase()}`, "PERSONA", undefined],
      [`chi è ${persona.cognome} nel settore bancario`, "PERSONA", undefined],
      [`notizie su ${nomeTenant}`, "TENANT", undefined],
      ["verifica IBAN IT60X0542811101000000123456", "CODICE", undefined],
      ["premio di 2.500 euro è nella media", "NUMERO", undefined],
      ["posizione POS-123 mercato", "CODICE", undefined],
      ["mercato del lavoro bancario", "VALORE_LETTO", "VALORE_LETTO"],
    ];
    if (unita) casi.push([`organizzazione tipica di ${unita} in banca`, "UNITA", undefined]);
    for (const [q, motivo, heldBy] of casi) {
      const r = await svc.cercaSulWeb(hr, { q, ...(heldBy ? { heldBy } : {}) }, deps);
      expect(r.status, q).toBe("BLOCCATA");
      expect(r.reasons, q).toContain(motivo);
      expect(r.hits).toEqual([]);
    }
    expect(f.chiamate).toEqual([]);
  });

  it("senza fornitore NON_CONFIGURATA, con un fornitore guasto NON_RIUSCITA", async () => {
    await interruttore(true, true);
    const base = { makeEmbedder: () => { throw new Error("no"); } };
    expect((await svc.cercaSulWeb(hr, { q: "normativa lavoro agile" }, { ...base, cercatoreWeb: null })).status).toBe("NON_CONFIGURATA");
    expect((await svc.cercaSulWeb(hr, { q: "normativa lavoro agile" }, { ...base, cercatoreWeb: guasto })).status).toBe("NON_RIUSCITA");
  });

  it("ogni ricerca lascia una riga nel diario del cancello, senza il testo della domanda", async () => {
    const { rows } = await pool.query<{ decision: string; reason: string; args_hash: string }>(
      `SELECT decision, reason, args_hash FROM audit.agent_gateway_decisions
        WHERE tool = 'assistant_web_search' AND principal_subject = $1 AND tenant = $2`,
      [HR.userId, tenant]);
    // 2 spente + 1 eseguita + 7 o 8 bloccate + 2 senza esito, più quella della rotta
    expect(rows.length).toBeGreaterThanOrEqual(12);
    expect(rows.filter((r) => r.decision === "allow").map((r) => r.reason)).toContain("ESEGUITA:1");
    expect(rows.some((r) => r.reason.startsWith("BLOCCATA:PERSONA"))).toBe(true);
    expect(rows.every((r) => /^[0-9a-f]{64}$/u.test(r.args_hash))).toBe(true);
  });
});

describe("il filtro in uscita, da solo", () => {
  const dati = { persone: [{ nome: "Mario", cognome: "Conti" }], unita: ["Pagamenti e bonifici", "Vendite"], tenant: ["RTL Bank", "RTL_BANK"] };
  it("lascia passare le parole comuni, le norme e gli anni", () => {
    expect(filtroInUscita("come funzionano i conti correnti", dati)).toEqual([]);
    expect(filtroInUscita("legge 104 del 1992 e art. 18", dati)).toEqual([]);
    expect(filtroInUscita("vendite e pagamenti nel settore", dati)).toEqual([]);
    expect(filtroInUscita("Conti correnti: che cosa dice la normativa", dati)).toEqual([]);
  });
  it("ferma il nome intero, il cognome con la maiuscola, l'unità come la scrive il tenant e il tenant", () => {
    expect(filtroInUscita("mario conti stipendio", dati)).toEqual(["PERSONA"]);
    expect(filtroInUscita("che ne pensi di Conti", dati)).toEqual(["PERSONA"]);
    expect(filtroInUscita("processo di Pagamenti e bonifici", dati)).toEqual(["UNITA"]);
    expect(filtroInUscita("ufficio Vendite", dati)).toEqual(["UNITA"]);
    expect(filtroInUscita("rtl bank bilancio", dati)).toEqual(["TENANT"]);
    expect(filtroInUscita("scrivi a mario.rossi@esempio.it", dati)).toContain("POSTA");
    expect(filtroInUscita("telefono 333 1234567", dati)).toContain("NUMERO");
  });
  it("i risultati: solo https, al più sei, ESTERNA", () => {
    const r = risultatiEsterni(Array.from({ length: 9 }, (_, i) => ({ url: `https://e${i}.it/` })));
    expect(r).toHaveLength(6);
    expect(r.every((h) => h.origin === "ESTERNA" && h.url.startsWith("https://"))).toBe(true);
  });
});
