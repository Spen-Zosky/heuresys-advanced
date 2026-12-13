/**
 * apps/api/test/whistleblowing-azienda.integration.test.ts — giro 1 del ragionamento, voce G1-12.
 *
 * Ogni segnalazione appartiene a un'azienda (D.Lgs. 24/2023: ogni datore di lavoro ha il proprio
 * canale). Prima del giro 1 le segnalazioni nascevano senza azienda e il custode di qualunque
 * tenant le leggeva tutte. Qui si prova:
 *  - l'invio senza codice d'azienda, o con un codice che non esiste, è un 400 VALIDATION_ERROR e
 *    non scrive niente;
 *  - il codice si riconosce senza badare alle maiuscole;
 *  - il custode legge, apre e aggiorna solo le segnalazioni della propria azienda: quella di
 *    un'altra azienda per lui non esiste (404, non 403).
 *
 * File a parte da `whistleblowing.integration.test.ts` per una ragione misurabile: il canale
 * pubblico ha un limite di 5 invii al minuto per indirizzo, e quel file ne usa già quattro.
 * Ogni file ha la sua istanza dell'app, quindi il suo conto.
 *
 * Il ruolo di custode e la segnalazione dell'altra azienda nascono qui e se ne vanno con la
 * transazione del file (D-52).
 */
import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";
import { insertReport } from "../src/modules/whistleblowing/repository.js";

// Il file MUTA i ruoli dell'attore (concede la custodia): una sessione presa da un altro file
// non porterebbe il ruolo appena concesso.
senzaCacheDiSessione();

interface S { cookies: Map<string, string>; csrfToken: string }
const ch = (c: Map<string, string>) => [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");

const CUSTODE = "antonio.parisi@rtl-bank.org";

let suite: TestApp;
let custode: S;
let rtlTenantId: string;
let altraAzienda: string;
let codiceAltrui: string;
let idAltrui: string;

async function conta(): Promise<number> {
  return (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM sys.sys_whistleblowing_reports`)).rows[0]!.n;
}

function invia(payload: Record<string, unknown>) {
  return suite.app.inject({
    method: "POST", url: "/v1/whistleblowing",
    headers: { "content-type": "application/json" }, // canale pubblico, senza sessione
    payload,
  });
}

const CORPO = { category: "FRAUD", subject: "Segnalazione di prova", body: "Descrizione abbastanza lunga da passare la validazione." };

describe("G1-12 — ogni segnalazione appartiene a un'azienda", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    const t = await pool.query<{ code: string; id: string }>(
      `SELECT tenant_code AS code, tenant_id AS id FROM sys.sys_tenancies WHERE tenant_code IN ('RTL_BANK', 'HEURESYS')`);
    const per = new Map(t.rows.map((r) => [r.code, r.id]));
    if (!per.get("RTL_BANK") || !per.get("HEURESYS")) {
      throw new Error("servono due aziende (RTL_BANK e HEURESYS) per provare il perimetro del custode");
    }
    rtlTenantId = per.get("RTL_BANK")!;
    altraAzienda = per.get("HEURESYS")!;

    // Una segnalazione dell'ALTRA azienda, scritta dal repository come la scriverebbe il canale.
    codiceAltrui = `WB-G112${randomUUID().slice(0, 8).toUpperCase()}`;
    await insertReport(pool, {
      trackingCode: codiceAltrui, tenantId: altraAzienda, category: "OTHER",
      subject: "Segnalazione di un'altra azienda", body: "Corpo della segnalazione dell'altra azienda.", contact: null,
    });
    idAltrui = (await pool.query<{ id: string }>(
      `SELECT whistleblowing_report_id AS id FROM sys.sys_whistleblowing_reports WHERE whistleblowing_report_tracking_code = $1`,
      [codiceAltrui])).rows[0]!.id;

    // La custodia ad antonio (RTL), PRIMA del login, così il token la porta.
    const u = await pool.query<{ id: string; tenant: string }>(
      `SELECT user_id AS id, user_tenant_id AS tenant FROM sys.sys_users WHERE user_email = $1`, [CUSTODE]);
    const role = await pool.query<{ id: string }>(
      `SELECT auth_role_id AS id FROM sys.sys_auth_roles WHERE auth_role_code = 'WHISTLEBLOWING_CUSTODIAN'`);
    await pool.query(
      `INSERT INTO sys.sys_user_auth_roles (user_auth_role_user_id, user_auth_role_role_id, user_auth_role_tenant_id)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [u.rows[0]!.id, role.rows[0]!.id, u.rows[0]!.tenant]);
    expect(u.rows[0]!.tenant, "il custode di prova deve essere di RTL").toBe(rtlTenantId);
    const r = await loginRaw(suite.app, CUSTODE, TEST_PERSONA_PASSWORD);
    const cookies = new Map<string, string>();
    for (const c of r.cookies) cookies.set(c.name, c.value);
    custode = { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
  }, 60_000);

  afterAll(async () => {
    await suite.app.close();
    await closePool();
  });

  it("senza codice d'azienda l'invio è un 400 VALIDATION_ERROR e non scrive niente", async () => {
    const prima = await conta();
    const r = await invia(CORPO);
    expect(r.statusCode).toBe(400);
    expect((r.json() as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
    expect(await conta()).toBe(prima);
  });

  it("con un codice che non esiste l'invio è un 400 VALIDATION_ERROR e non scrive niente", async () => {
    const prima = await conta();
    const r = await invia({ ...CORPO, tenantCode: "AZIENDA_CHE_NON_ESISTE" });
    expect(r.statusCode).toBe(400);
    expect((r.json() as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
    expect(await conta()).toBe(prima);
  });

  it("il codice si riconosce senza badare alle maiuscole, e la riga porta l'azienda", async () => {
    const r = await invia({ ...CORPO, tenantCode: "rtl_bank" });
    expect(r.statusCode).toBe(200);
    const code = (r.json() as { trackingCode: string }).trackingCode;
    const row = await pool.query<{ tenant: string | null }>(
      `SELECT whistleblowing_report_tenant_id AS tenant FROM sys.sys_whistleblowing_reports
        WHERE whistleblowing_report_tracking_code = $1`, [code]);
    expect(row.rows[0]?.tenant).toBe(rtlTenantId);
  });

  it("il custode legge solo le segnalazioni della propria azienda", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/whistleblowing/reports", headers: { cookie: ch(custode.cookies) } });
    expect(r.statusCode).toBe(200);
    const b = r.json() as { items: { reportId: string; trackingCode: string }[]; total: number };
    expect(b.total, "la propria azienda ha almeno la segnalazione appena inviata").toBeGreaterThan(0);
    expect(b.items.map((i) => i.trackingCode)).not.toContain(codiceAltrui);
    // L'atteso dal database: tutte e sole le righe di RTL.
    const attese = await pool.query<{ id: string }>(
      `SELECT whistleblowing_report_id AS id FROM sys.sys_whistleblowing_reports WHERE whistleblowing_report_tenant_id = $1`,
      [rtlTenantId]);
    expect(b.items.map((i) => i.reportId).sort()).toEqual(attese.rows.map((x) => x.id).sort());
  });

  it("la segnalazione di un'altra azienda per il custode non esiste: 404 in lettura e in modifica", async () => {
    const leggi = await suite.app.inject({
      method: "GET", url: `/v1/whistleblowing/reports/${idAltrui}`, headers: { cookie: ch(custode.cookies) },
    });
    expect(leggi.statusCode).toBe(404);
    const modifica = await suite.app.inject({
      method: "PATCH", url: `/v1/whistleblowing/reports/${idAltrui}`,
      headers: { cookie: ch(custode.cookies), "x-csrf-token": custode.csrfToken, "content-type": "application/json" },
      payload: { status: "UNDER_REVIEW" },
    });
    expect(modifica.statusCode).toBe(404);
    const stato = await pool.query<{ status: string }>(
      `SELECT whistleblowing_report_status AS status FROM sys.sys_whistleblowing_reports WHERE whistleblowing_report_id = $1`,
      [idAltrui]);
    expect(stato.rows[0]!.status, "la segnalazione altrui è cambiata").toBe("NEW");
  });
});
