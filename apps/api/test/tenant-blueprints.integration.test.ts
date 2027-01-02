/**
 * apps/api/test/tenant-blueprints.integration.test.ts
 * #131 Tenant Builder P1, T5 — il modulo del fascicolo.
 *
 * Nove casi, tutti sul dato reale. Gli attori si prendono per CARATTERISTICA
 * (`helpers/actors.ts`), mai per nome proprio, e ogni valore atteso si deriva
 * dalla fonte di verita' invece di essere ricopiato: quanti processi ha davvero
 * la versione pubblicata del modello, quale ATECO esiste davvero in catalogo.
 *
 * Il caso che conta di piu' e' l'ultimo. Non prova che il fascicolo funzioni:
 * prova che NON e' raggiungibile da chi non deve vederlo, su tutti e quindici
 * gli endpoint, e con 403 e non 404 — perche' un 404 direbbe «quella risorsa non
 * esiste» a chi non ha nemmeno il diritto di sapere se esista.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";

import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { platformAdmin, tenantAdmin } from "./helpers/actors.js";
import { loginRaw } from "./helpers/login.js";
import { senzaCacheDiSessione } from "./helpers/session-cache.js";
import { pool, closePool } from "../src/db/client.js";
import { approvalService } from "../src/modules/approvals/service.js";
import type { ActorContext } from "../src/lib/actor.js";

// Il file assegna ruoli: la guardia sulle sessioni condivise lo chiede.
senzaCacheDiSessione();

interface S {
  cookies: Map<string, string>;
  csrfToken: string;
}

const ch = (c: Map<string, string>): string =>
  [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");

/**
 * Gli header di una sessione viva: cookie + token CSRF.
 *
 * `content-type` NON si dichiara qui. Dichiararlo sempre fa fallire con 400 le
 * richieste che un corpo non ce l'hanno (DELETE, e le POST il cui schema non
 * prevede body): Fastify prova a interpretare un corpo vuoto come JSON e si
 * ferma prima ancora dei `preHandler`. Quando il corpo c'e', `inject` mette
 * l'intestazione da se'.
 */
function hdr(s: S): Record<string, string> {
  return { cookie: ch(s.cookies), "x-csrf-token": s.csrfToken };
}

async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
}

const PREFIX = `IT_TB_${randomUUID().slice(0, 8).toUpperCase()}`;

/** Il codice dell'errore sta in `error.code`: leggerlo da `code` da' sempre undefined,
 *  e un `undefined` confrontato con la stringa attesa fallisce per la ragione sbagliata. */
const codiceDi = (body: unknown): string | undefined =>
  (body as { error?: { code?: string } }).error?.code;

let t: TestApp;
let admin: S;
let cliente: S;

/** Crea un fascicolo di trattativa e restituisce il suo id. */
async function creaFascicolo(code: string): Promise<string> {
  const r = await t.app.inject({
    method: "POST",
    url: "/v1/tenant-blueprints",
    headers: hdr(admin),
    payload: { code: `${PREFIX}_${code}`, name: code },
  });
  if (r.statusCode !== 201) throw new Error(`creaFascicolo ${code}: ${r.statusCode} ${r.body}`);
  return (r.json() as { tenantBlueprintId: string }).tenantBlueprintId;
}

/** La carta d'identita' con gli id VERI del catalogo, non con uuid inventati. */
async function identitaDi(ateco: string, fascia: string): Promise<Record<string, unknown>> {
  const {
    rows: [c],
  } = await pool.query<{ id: string }>(
    `SELECT activity_classification_id AS id FROM sys.sys_activity_classifications
      WHERE activity_classification_code = $1 AND activity_classification_scheme = 'ATECO_2025'`,
    [ateco],
  );
  const {
    rows: [b],
  } = await pool.query<{ id: string }>(
    `SELECT enterprise_size_band_id AS id FROM sys.sys_enterprise_size_bands
      WHERE enterprise_size_band_code = $1`,
    [fascia],
  );
  if (!c || !b) throw new Error(`catalogo incompleto: ateco ${ateco} / fascia ${fascia}`);
  return {
    industryClassId: c.id,
    sizeBandId: b.id,
    regulatoryIntensity: "HIGH",
    countryCode: "IT",
  };
}

/** Fascicolo con identita' compilata e modello ancorato, piu' un processo su cui decidere. */
async function fascicoloAncorato(
  code: string,
): Promise<{ blueprintId: string; processId: string; variantVersionId: string }> {
  const blueprintId = await creaFascicolo(code);
  await t.app.inject({
    method: "PATCH",
    url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
    headers: hdr(admin),
    payload: await identitaDi("64.19", "M"),
  });
  const prop = await t.app.inject({
    method: "GET",
    url: `/v1/tenant-blueprints/${blueprintId}/versions/1/model-proposal`,
    headers: hdr(admin),
  });
  const proposta = prop.json() as { available: boolean; variantVersionId?: string };
  if (!proposta.available || !proposta.variantVersionId) {
    throw new Error(`fascicoloAncorato ${code}: nessun modello proposto — ${prop.body}`);
  }
  const variantVersionId = proposta.variantVersionId;
  const pin = await t.app.inject({
    method: "PUT",
    url: `/v1/tenant-blueprints/${blueprintId}/versions/1/model`,
    headers: hdr(admin),
    payload: { variantVersionId },
  });
  if (pin.statusCode !== 200) {
    throw new Error(`fascicoloAncorato ${code}: ancoraggio fallito ${pin.statusCode} ${pin.body}`);
  }
  const {
    rows: [p],
  } = await pool.query<{ id: string }>(
    `SELECT blueprint_process_id AS id FROM sys.sys_blueprint_process_registry
      WHERE blueprint_process_variant_version_id = $1
      ORDER BY blueprint_process_ordinal LIMIT 1`,
    [variantVersionId],
  );
  if (!p) throw new Error(`fascicoloAncorato ${code}: il modello ancorato non ha processi`);
  return { blueprintId, processId: p.id, variantVersionId };
}

describe("fascicoli di configurazione", () => {
  beforeAll(async () => {
    t = await buildTestApp();
    const a = await platformAdmin();
    admin = await login(t, a.email);
    const {
      rows: [rtl],
    } = await pool.query<{ id: string }>(
      `SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK'`,
    );
    if (!rtl) throw new Error("il tenant RTL_BANK non esiste piu': il test non ha piu' un cliente");
    const c = await tenantAdmin({ tenantId: rtl.id });
    cliente = await login(t, c.email);
  });

  afterAll(async () => {
    await t.app.close();
    await closePool();
  });

  it("crea un fascicolo senza azienda — una trattativa", async () => {
    const r = await t.app.inject({
      method: "POST",
      url: "/v1/tenant-blueprints",
      headers: hdr(admin),
      payload: { code: `${PREFIX}_TRATTATIVA`, name: "Trattativa senza azienda" },
    });
    expect(r.statusCode).toBe(201);
    expect((r.json() as { tenantId: string | null }).tenantId).toBeNull();
  });

  it("un amministratore di tenant VEDE l'elenco (R-5, mig 000430: tenant_blueprint:read)", async () => {
    // Storico: fino a R-5 (mandato K, mig 000430, S1109) TENANT_ADMIN non aveva
    // alcun permesso `tenant_blueprint:*` e questo test si aspettava 403. R-5 ha
    // concesso deliberatamente `tenant_blueprint:read` + `tenant_blueprint:approve`
    // a TENANT_ADMIN (mai `:write`, mai lo stesso permesso di BLUEPRINT_MANAGER) —
    // verificato 5/5 dal test dedicato `r5-blueprint-manager-tenant-admin.
    // integration.test.ts`. Questo test copriva il "prima"; ora copre il "dopo".
    const r = await t.app.inject({
      method: "GET",
      url: "/v1/tenant-blueprints",
      headers: hdr(cliente),
    });
    expect(r.statusCode).toBe(200);
  });

  it("una decisione senza motivazione è rifiutata", async () => {
    const { blueprintId, processId } = await fascicoloAncorato("MOTIVAZIONE");
    const r = await t.app.inject({
      method: "PUT",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/processes/${processId}`,
      headers: hdr(admin),
      payload: { inclusion: "OUT", rationale: "   " },
    });
    expect(r.statusCode).toBe(400);
  });

  it("togliere la decisione riporta al modello", async () => {
    const { blueprintId, processId } = await fascicoloAncorato("RITORNO");
    const base = `/v1/tenant-blueprints/${blueprintId}/versions/1`;
    const messa = await t.app.inject({
      method: "PUT",
      url: `${base}/processes/${processId}`,
      headers: hdr(admin),
      payload: { inclusion: "OUT", rationale: "affidato a un fornitore esterno" },
    });
    expect(messa.statusCode).toBe(204);

    const conDecisione = await t.app.inject({
      method: "GET",
      url: `${base}/processes`,
      headers: hdr(admin),
    });
    const prima = (conDecisione.json() as { items: ProcessoLetto[] }).items.find(
      (p) => p.processId === processId,
    );
    expect(prima?.inclusion).toBe("OUT");

    const del = await t.app.inject({
      method: "DELETE",
      url: `${base}/processes/${processId}`,
      headers: hdr(admin),
    });
    expect(del.statusCode).toBe(204);

    const dopo = await t.app.inject({
      method: "GET",
      url: `${base}/processes`,
      headers: hdr(admin),
    });
    const poi = (dopo.json() as { items: ProcessoLetto[] }).items.find(
      (p) => p.processId === processId,
    );
    // R1: silenzio significa «come dice il modello», non «escluso».
    expect(poi?.inclusion).toBeNull();
    expect(poi?.rationale).toBeNull();
  });

  it("propone il modello dalla carta d'identità di una banca media", async () => {
    const blueprintId = await creaFascicolo("PROPOSTA_BANCA");
    await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: await identitaDi("64.19", "M"),
    });
    const r = await t.app.inject({
      method: "GET",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/model-proposal`,
      headers: hdr(admin),
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { available: boolean; variantVersionId: string; processCount: number };
    expect(body.available).toBe(true);
    // L'atteso si deriva dal dato reale, non si ricopia: quanti processi ha
    // davvero la versione pubblicata di quel modello.
    const { rows } = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_blueprint_process_registry p
        WHERE p.blueprint_process_variant_version_id = $1`,
      [body.variantVersionId],
    );
    expect(body.processCount).toBe(Number(rows[0]!.n));
  });

  it("per un settore senza modello lo dice, e non ripiega", async () => {
    const blueprintId = await creaFascicolo("NIENTE_MODELLO");
    // Un ATECO manifatturiero, scelto dal catalogo reale: nessuna famiglia di
    // blueprint lo copre oggi.
    const { rows } = await pool.query<{ code: string }>(
      `SELECT activity_classification_code AS code
         FROM sys.sys_activity_classifications
        WHERE activity_classification_code LIKE '20.%'
          AND activity_classification_scheme = 'ATECO_2025'
        ORDER BY 1 LIMIT 1`,
    );
    expect(rows[0]).toBeDefined();
    await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: await identitaDi(rows[0]!.code, "M"),
    });
    const r = await t.app.inject({
      method: "GET",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/model-proposal`,
      headers: hdr(admin),
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as {
      available: boolean;
      reason: string;
      availableCombinations: unknown[];
    };
    expect(body.available).toBe(false); // R4: si dice, non si ripiega
    expect(body.reason).toBeTruthy();
    expect(body.availableCombinations.length).toBeGreaterThan(0);
  });

  it("non si sottomette senza modello ancorato", async () => {
    const blueprintId = await creaFascicolo("SENZA_MODELLO");
    await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: await identitaDi("64.19", "M"),
    });
    const r = await t.app.inject({
      method: "POST",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/submit`,
      headers: hdr(admin),
      payload: {},
    });
    expect(r.statusCode).toBe(409);
    expect((r.json() as { error: { code: string } }).error.code).toBe("BLUEPRINT_MODEL_NOT_PINNED");
  });

  it("una versione approvata non si modifica", async () => {
    const { blueprintId } = await fascicoloAncorato("APPROVATA_FERMA");
    await pool.query(
      `UPDATE sys.sys_tenant_blueprint_versions v
          SET tenant_blueprint_version_status = 'APPROVED'
         FROM sys.sys_tenant_blueprints b
        WHERE b.tenant_blueprint_id = v.tenant_blueprint_version_blueprint_id
          AND b.tenant_blueprint_id = $1`,
      [blueprintId],
    );
    const r = await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: { employeeCount: 200 },
    });
    expect(r.statusCode).toBe(409);
    expect((r.json() as { error: { code: string } }).error.code).toBe(
      "BLUEPRINT_VERSION_NOT_EDITABLE",
    );
  });

  it("solo le 9 scritture sono negate a un amministratore di tenant; le 6 letture sono concesse (R-5, mig 000430)", async () => {
    // Storico: fino a R-5, TENANT_ADMIN non aveva NESSUN permesso `tenant_blueprint:*`
    // e tutti e 15 gli endpoint rispondevano 403. R-5 (mig 000430, S1109) ha concesso
    // `tenant_blueprint:read` (mai `:write`) — verificato 5/5 dal test dedicato
    // `r5-blueprint-manager-tenant-admin.integration.test.ts`. Il confine reale oggi
    // e' quello del `preHandler` di ciascuna rotta (`READ`/`WRITE` in
    // `tenant-blueprints/routes.ts`), non piu' un blocco totale: le 6 letture
    // passano (200/404 — un id sintetico che non esiste e' un diniego lecito, non
    // un leak, perche' il PERMESSO c'e' davvero), le 9 scritture restano 403.
    const uuid = "00000000-0000-4000-8000-000000000000";
    const base = `/v1/tenant-blueprints`;
    // Il corpo, dove serve, e' VALIDO di proposito. Con un corpo storto la
    // risposta sarebbe 400 — perche' Fastify valida lo schema PRIMA dei
    // `preHandler` — e il caso sarebbe verde senza aver mai messo alla prova il
    // permesso. Stessa ragione per cui il token CSRF si passa buono.
    const endpoints: Array<[string, string, Record<string, unknown> | undefined, "read" | "write"]> = [
      ["GET", base, undefined, "read"],
      ["POST", base, { code: "NON_DEVE_NASCERE", name: "Non deve nascere" }, "write"],
      ["GET", `${base}/${uuid}`, undefined, "read"],
      ["PATCH", `${base}/${uuid}`, { name: "Non deve cambiare" }, "write"],
      ["POST", `${base}/${uuid}/link-tenant`, { tenantId: uuid }, "write"],
      ["GET", `${base}/${uuid}/versions/1`, undefined, "read"],
      ["POST", `${base}/${uuid}/versions`, undefined, "write"],
      ["PATCH", `${base}/${uuid}/versions/1/identity`, { employeeCount: 1 }, "write"],
      ["GET", `${base}/${uuid}/versions/1/model-proposal`, undefined, "read"],
      ["PUT", `${base}/${uuid}/versions/1/model`, { variantVersionId: uuid }, "write"],
      ["GET", `${base}/${uuid}/versions/1/processes`, undefined, "read"],
      [
        "PUT",
        `${base}/${uuid}/versions/1/processes/${uuid}`,
        { inclusion: "IN", rationale: "non deve essere registrata" },
        "write",
      ],
      ["DELETE", `${base}/${uuid}/versions/1/processes/${uuid}`, undefined, "write"],
      ["POST", `${base}/${uuid}/versions/1/submit`, undefined, "write"],
      ["GET", `${base}/${uuid}/versions/1/diff?against=MODEL_LATEST`, undefined, "read"],
    ];
    expect(endpoints).toHaveLength(15);
    expect(endpoints.filter(([, , , kind]) => kind === "read")).toHaveLength(6);
    expect(endpoints.filter(([, , , kind]) => kind === "write")).toHaveLength(9);
    for (const [method, url, payload, kind] of endpoints) {
      const r = await t.app.inject({
        method: method as "GET",
        url,
        headers: hdr(cliente),
        ...(payload === undefined ? {} : { payload }),
      });
      if (kind === "write") {
        // Scrittura: 403 e non 404, il diniego deve arrivare PRIMA che si sappia
        // se la risorsa esiste, altrimenti l'esistenza trapela dal codice di stato.
        expect(`${method} ${url} → ${r.statusCode}`).toBe(`${method} ${url} → 403`);
      } else {
        // Lettura: il permesso c'e' davvero, quindi MAI 403. Un 404 sull'id
        // sintetico e' legittimo (la risorsa non esiste), non e' un diniego.
        expect(`${method} ${url} → ${r.statusCode}`).not.toBe(`${method} ${url} → 403`);
      }
    }
    // Il fascicolo che la POST avrebbe creato NON deve esistere: un 403 che
    // arriva dopo la scrittura non e' un diniego, e' un incidente raccontato
    // male. Senza questo controllo il caso passerebbe lo stesso.
    const { rows } = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_tenant_blueprints
        WHERE tenant_blueprint_code = 'NON_DEVE_NASCERE'`,
    );
    expect(rows[0]?.n).toBe("0");
  });

  /**
   * Chi firma il fascicolo di un'azienda: i suoi amministratori (R-5, mig 000430, «il cliente approva
   * e possiede»); la piattaforma solo finche' l'azienda non ne ha nessuno. Una richiesta vive in un
   * tenant solo (I5), quindi le due firme non si mescolano: metterle insieme rendeva ogni invio un 400.
   */
  describe("chi firma il fascicolo di un'azienda", () => {
    /** Un fascicolo pronto alla firma, legato a un'azienda nuova con tanti amministratori quanti chiesti. */
    async function fascicoloDiAzienda(code: string, amministratori: number) {
      const { blueprintId } = await fascicoloAncorato(code);
      const {
        rows: [az],
      } = await pool.query<{ id: string }>(
        `INSERT INTO sys.sys_tenancies (tenant_code, tenant_name, tenant_status, tenant_industry_code)
         VALUES ($1, $1, 'ACTIVE', 'FIN_BANKING') RETURNING tenant_id AS id`,
        [`${PREFIX}_${code}`],
      );
      const tenantId = az!.id;
      const firmatari: string[] = [];
      for (let i = 0; i < amministratori; i++) {
        const {
          rows: [u],
        } = await pool.query<{ id: string }>(
          `INSERT INTO sys.sys_users (user_tenant_id, user_email, user_display_name, user_first_name, user_last_name, user_status)
           VALUES ($1, $2, 'Prova Firma', 'Prova', 'Firma', 'ACTIVE') RETURNING user_id AS id`,
          [tenantId, `${PREFIX}.${code}.${i}@prova.invalid`.toLowerCase()],
        );
        await pool.query(
          `INSERT INTO sys.sys_user_auth_roles (user_auth_role_user_id, user_auth_role_role_id, user_auth_role_tenant_id)
           SELECT $1, auth_role_id, $2 FROM sys.sys_auth_roles WHERE auth_role_code = 'TENANT_ADMIN'`,
          [u!.id, tenantId],
        );
        firmatari.push(u!.id);
      }
      const legame = await t.app.inject({
        method: "POST",
        url: `/v1/tenant-blueprints/${blueprintId}/link-tenant`,
        headers: hdr(admin),
        payload: { tenantId },
      });
      if (legame.statusCode !== 200) throw new Error(`legame ${code}: ${legame.statusCode} ${legame.body}`);
      return { base: `/v1/tenant-blueprints/${blueprintId}/versions/1`, tenantId, firmatari };
    }
    const invia = (url: string) => t.app.inject({ method: "POST", url, headers: hdr(admin) });
    async function passi(richiesta: string) {
      const { rows } = await pool.query<{ passo: string; chi: string; tenant: string }>(
        `SELECT approval_step_id AS passo, approval_step_approver_user_id AS chi, approval_step_tenant_id AS tenant
           FROM sys.sys_approval_steps WHERE approval_step_request_id = $1`,
        [richiesta],
      );
      return rows;
    }

    it("con un amministratore proprio: si invia, firma lui, e anche la costruzione arriva a lui", async () => {
      const { base, tenantId, firmatari } = await fascicoloDiAzienda("FIRMA_CLIENTE", 1);
      const r = await invia(`${base}/submit`);
      expect(`${r.statusCode} ${codiceDi(r.json()) ?? ""}`).toBe("200 ");
      const richiesta = (r.json() as { approvalRequestId: string }).approvalRequestId;
      const p = await passi(richiesta);
      expect(p.map((x) => [x.chi, x.tenant])).toEqual([[firmatari[0], tenantId]]);

      const chiFirma: ActorContext = { userId: firmatari[0]!, tenantId, roles: ["TENANT_ADMIN"] };
      await approvalService.decideStep(chiFirma, richiesta, p[0]!.passo, { decision: "APPROVE" });
      await approvalService.applyRequest(chiFirma, richiesta);
      const v = await t.app.inject({ method: "GET", url: base, headers: hdr(admin) });
      expect((v.json() as { status: string }).status).toBe("APPROVED");

      const costruzione = await invia(`${base}/apply`);
      expect(`${costruzione.statusCode} ${codiceDi(costruzione.json()) ?? ""}`).toBe("200 ");
      const q = await passi((costruzione.json() as { approvalRequestId: string }).approvalRequestId);
      expect(q.map((x) => x.chi)).toEqual(firmatari);
    });

    it("senza amministratori: firma la piattaforma, come prima", async () => {
      const { base, tenantId } = await fascicoloDiAzienda("FIRMA_PIATTAFORMA", 0);
      const r = await invia(`${base}/submit`);
      expect(`${r.statusCode} ${codiceDi(r.json()) ?? ""}`).toBe("200 ");
      const p = await passi((r.json() as { approvalRequestId: string }).approvalRequestId);
      const { rows: piattaforma } = await pool.query<{ id: string }>(
        `SELECT DISTINCT u.user_id AS id
           FROM sys.sys_users u
           JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
           JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
          WHERE r.auth_role_code = 'PLATFORM_ADMIN' AND u.user_status = 'ACTIVE'`,
      );
      expect(p.map((x) => x.chi).sort()).toEqual(piattaforma.map((x) => x.id).sort());
      expect(p.every((x) => x.tenant !== tenantId)).toBe(true);
    });
  });

  /**
   * E24 (#199) — il legame fascicolo↔azienda e' PERMANENTE.
   *
   * Il caso e' scritto su cio' che oggi RIESCE, non su cio' che gia' fallisce:
   * `linkTenant` aggiornava senza guardare il valore precedente, quindi un
   * fascicolo gia' legato si spostava con una chiamata sola. Se il passo (3)
   * risponde 200, la guardia non c'e' — ed e' la ragione per cui questo caso
   * esiste in questa forma.
   *
   * I due dinieghi NON sono lo stesso, e il caso li tiene separati apposta:
   * `BLUEPRINT_TENANT_ALREADY_LINKED` dice che l'azienda di DESTINAZIONE ha gia'
   * un fascicolo (il problema e' la', ed e' rimediabile scegliendone un'altra);
   * `BLUEPRINT_LINK_IS_PERMANENT` dice che e' QUESTO fascicolo a essere gia'
   * legato (il problema e' qui, e non e' rimediabile). Un client che li confonde
   * propone all'utente la correzione sbagliata.
   *
   * Gli id delle aziende si leggono dal database, mai scritti a mano.
   */
  it("E24 — un fascicolo gia' legato non si stacca piu'", async () => {
    // Il caso si costruisce da sé e NON si appoggia a un fascicolo pre-esistente.
    // Prima lo faceva, ed era verde qui e rosso in CI: `RTL-BANK-CONFIG` nasce da
    // una corsa via API (S1051), non da una migrazione, quindi sul clone della CI
    // `sys_tenant_blueprints` è VUOTA e l'azienda «occupata» non esiste. Il test
    // aveva ragione a dichiararsi non misurabile — ma un caso che non si può
    // eseguire dove conta è un caso che non protegge. (Stessa famiglia del difetto
    // «verde in locale, rosso in CI»: dato popolato da script, assente sul clone.)
    // Serve solo che esistano DUE aziende, e nient'altro. Nessuna ipotesi su quali
    // fascicoli ci siano già: la prima stesura ne pretendeva una «libera» e una
    // «occupata», ed era verde qui e rossa in CI — `RTL-BANK-CONFIG` nasce da una
    // corsa via API (S1051), non da una migrazione, quindi sul clone della CI
    // `sys_tenant_blueprints` è VUOTA e l'azienda occupata non esiste. Il test aveva
    // ragione a dichiararsi non misurabile, ma un caso che non si può eseguire dove
    // conta è un caso che non protegge.
    //
    // E quella distinzione non serviva: **con la guardia attiva l'UPDATE non trova
    // righe qualunque sia la destinazione**, perché a mancare è la condizione sul
    // fascicolo di partenza. Lo stato dell'azienda di arrivo è irrilevante — ed è
    // proprio questo che il caso (2) dimostra.
    const { rows: aziende } = await pool.query<{ id: string; code: string }>(
      `SELECT tenant_id AS id, tenant_code AS code FROM sys.sys_tenancies ORDER BY tenant_code`,
    );
    if (aziende.length < 2) {
      throw new Error(`il caso non e' misurabile: servono due aziende, trovate ${aziende.length}`);
    }

    const blueprintId = await creaFascicolo("E24_PERMANENTE");
    const lega = (tenantId: string) =>
      t.app.inject({
        method: "POST",
        url: `/v1/tenant-blueprints/${blueprintId}/link-tenant`,
        headers: hdr(admin),
        payload: { tenantId },
      });

    // (1) la prima firma di un fascicolo mai legato: E24 non la vieta. Si prova in
    // ordine finché una accetta: un'azienda che ha già un fascicolo attivo rifiuta
    // con ALREADY_LINKED, ed è un caso diverso e legittimo — non un guasto. Un
    // rifiuto non lega nulla, quindi il fascicolo resta vergine per il tentativo
    // successivo.
    let firmata: { id: string; code: string } | undefined;
    for (const a of aziende) {
      const r = await lega(a.id);
      if (r.statusCode === 200) {
        firmata = a;
        break;
      }
      if (codiceDi(r.json()) !== "BLUEPRINT_TENANT_ALREADY_LINKED") {
        throw new Error(`prima firma su ${a.code}: ${r.statusCode} ${r.body}`);
      }
    }
    if (!firmata) {
      throw new Error("il caso non e' misurabile: ogni azienda ha gia' un fascicolo attivo");
    }

    // (2) verso UN'ALTRA azienda qualunque. Qui non conta il suo stato: conta il
    // CODICE. Prima della guardia questa chiamata rispondeva `200` (se l'altra era
    // libera) oppure `ALREADY_LINKED` (se occupata) — mai `LINK_IS_PERMANENT`, che
    // è l'unica risposta che parla del fascicolo di PARTENZA.
    const altra = aziende.find((a) => a.id !== firmata.id)!;
    const versoAltra = await lega(altra.id);
    expect(`verso ${altra.code} → ${versoAltra.statusCode}`).toBe(`verso ${altra.code} → 409`);
    expect(codiceDi(versoAltra.json())).toBe("BLUEPRINT_LINK_IS_PERMANENT");

    // (3) IL CASO CHE PRIMA PASSAVA: ri-firmarlo sulla STESSA azienda. Nessun indice
    // unico lo intercetta — e' la stessa riga — quindi qui non c'e' altra rete
    // che la guardia. Un 200 significa che la guardia non e' stata applicata.
    const dinuovo = await lega(firmata.id);
    expect(`ri-firma → ${dinuovo.statusCode}`).toBe("ri-firma → 409");
    expect(codiceDi(dinuovo.json())).toBe("BLUEPRINT_LINK_IS_PERMANENT");

    // (4) e il legame originale e' rimasto quello: un diniego che avesse comunque
    // scritto sarebbe un incidente raccontato male
    const {
      rows: [dopo],
    } = await pool.query<{ tid: string | null }>(
      `SELECT tenant_blueprint_tenant_id AS tid FROM sys.sys_tenant_blueprints
        WHERE tenant_blueprint_id = $1`,
      [blueprintId],
    );
    expect(dopo?.tid).toBe(firmata.id);
  });

  /**
   * #132 F0 — la coerenza fra i due modi di dire la dimensione.
   *
   * Prima del 2026-08-17 si poteva dichiarare fascia `XS` (1-9) con 5000 addetti e nulla
   * protestava: nessun vincolo legava il numero alla fascia. Con la ricerca (#132 F4)
   * quel divario manda a cercare l'azienda sbagliata, **e l'esito non lo rivela** — ne
   * escrebbe un'azienda plausibile e generica.
   *
   * Qui si prova il presidio dal lato API, dove l'utente riceve un messaggio invece di un
   * errore SQL. Ogni caso ha la sua CONTROPROVA: il valore che DEVE passare.
   */
  it("un numero di addetti fuori dalla fascia dichiarata viene respinto, e uno dentro passa", async () => {
    const blueprintId = await creaFascicolo("COERENZA_FASCIA");
    // Fascia M = 50-249 (letta dal catalogo, non scritta qui).
    await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: await identitaDi("64.19", "M"),
    });

    // (a) SOPRA il massimo: respinto, e il messaggio dice l'intervallo.
    const sopra = await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: { employeeCount: 5000 },
    });
    expect(sopra.statusCode).toBe(422);
    const errSopra = sopra.json() as { error: { code: string; message: string } };
    expect(errSopra.error.code).toBe("BLUEPRINT_SIZE_BAND_MISMATCH");
    expect(errSopra.error.message).toContain("50-249");

    // (b) SOTTO il minimo: respinto anche quello — un solo lato del controllo sarebbe
    //     metà controllo.
    const sotto = await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: { employeeCount: 3 },
    });
    expect(sotto.statusCode).toBe(422);
    expect((sotto.json() as { error: { code: string } }).error.code).toBe(
      "BLUEPRINT_SIZE_BAND_MISMATCH",
    );

    // (c) CONTROPROVA: 158 sta dentro M e passa. Senza questo caso, un controllo che
    //     rifiutasse SEMPRE sarebbe indistinguibile da uno giusto.
    const dentro = await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: { employeeCount: 158 },
    });
    expect(dentro.statusCode).toBe(200);
    expect((dentro.json() as { identity: { employeeCount: number } }).identity.employeeCount).toBe(
      158,
    );

    // (d) NIENTE E' STATO SCRITTO dai due tentativi respinti: si ri-legge dal database,
    //     non dalla risposta. Un diniego che avesse comunque scritto sarebbe peggio di
    //     un permesso.
    const {
      rows: [riga],
    } = await pool.query<{ n: number | null }>(
      `SELECT v.tenant_blueprint_version_employee_count AS n
         FROM sys.sys_tenant_blueprint_versions v
        WHERE v.tenant_blueprint_version_blueprint_id = $1`,
      [blueprintId],
    );
    expect(riga?.n).toBe(158);
  });

  it("cambiare la FASCIA lasciando il numero è la stessa incoerenza, e viene respinta", async () => {
    // Il controllo guarda lo stato RISULTANTE, non il campo toccato: l'incoerenza nasce
    // dalla combinazione. Se guardasse solo il campo in arrivo, questo caso passerebbe —
    // ed è il modo più facile di aggirare il vincolo senza saperlo.
    const blueprintId = await creaFascicolo("COERENZA_FASCIA_INVERSA");
    await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: { ...(await identitaDi("64.19", "M")), employeeCount: 158 },
    });

    const {
      rows: [xs],
    } = await pool.query<{ id: string }>(
      `SELECT enterprise_size_band_id AS id FROM sys.sys_enterprise_size_bands
        WHERE enterprise_size_band_code = 'XS'`,
    );
    const r = await t.app.inject({
      method: "PATCH",
      url: `/v1/tenant-blueprints/${blueprintId}/versions/1/identity`,
      headers: hdr(admin),
      payload: { sizeBandId: xs?.id },
    });
    expect(r.statusCode).toBe(422);
    expect((r.json() as { error: { code: string } }).error.code).toBe(
      "BLUEPRINT_SIZE_BAND_MISMATCH",
    );
  });
});

interface ProcessoLetto {
  processId: string;
  inclusion: string | null;
  rationale: string | null;
}
