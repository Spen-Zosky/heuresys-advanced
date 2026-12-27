/**
 * apps/api/test/approvals-regole.integration.test.ts — le regole dei tipi di richiesta (approvals/regole.ts).
 *
 * Ogni tipo che il prodotto riconosce dichiara chi fa nascere la richiesta e chi la può decidere. Qui si prova che:
 *  - ogni effetto registrato ha la sua regola, e la rotta generica non apre i tipi che hanno un modulo;
 *  - le richieste sulle aziende si aprono dalla rotta generica solo per mano della piattaforma;
 *  - dove decide un'altra persona, chi chiede e chi ne è il destinatario non sono approvatori, non decidono
 *    nemmeno attraverso un delegato, e l'effetto non parte;
 *  - la strada regolare continua a funzionare, e una richiesta libera resta libera.
 *
 * Gli attori si derivano dal database vivo; tutto si annulla con la transazione del file (D-52).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { approvalService } from "../src/modules/approvals/service.js";
import { regolaDi, tipiConRegola } from "../src/modules/approvals/regole.js";
import { getApplyEffect } from "../src/modules/approvals/effects/index.js";
import { unCapoConSottoposti, unSottopostoOrganizzativo, type Attore } from "./helpers/org-actors.js";
import type { ActorContext } from "../src/lib/actor.js";

const HR = "responsabile-hr@collaudo.invalid";
const CREA = Object.freeze({ tipoRiservato: true as const });

let t: TestApp;
let tenantId: string;
let chiede: Attore; // un MANAGER con un incarico: crea e decide approvazioni
let decide: Attore; // un altro MANAGER
let incarico: { id: string; posizione: string };
let posizioneNuova: string;
const sessioni = new Map<string, { cookie: string; csrf: string }>();

async function chiama(email: string, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  let s = sessioni.get(email);
  if (!s) {
    const l = await loginRaw(t.app, email);
    s = {
      cookie: (l.cookies as { name: string; value: string }[]).map((c) => `${c.name}=${c.value}`).join("; "),
      csrf: (l.json() as { csrfToken: string }).csrfToken,
    };
    sessioni.set(email, s);
  }
  return t.app.inject({
    method, url,
    headers: { cookie: s.cookie, ...(method === "POST" ? { "x-csrf-token": s.csrf } : {}) },
    ...(payload ? { payload } : {}),
  });
}
const codice = (r: { json(): unknown }) => (r.json() as { error?: { code?: string } }).error?.code;
const attore = (p: Attore): ActorContext => ({ userId: p.userId, tenantId, roles: ["MANAGER"] });
const oggi = () => new Date().toISOString().slice(0, 10);

async function titolare(): Promise<string[]> {
  const r = await pool.query<{ p: string }>(
    `SELECT user_position_assignment_position_id AS p FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_user_id = $1 AND user_position_assignment_kind = 'PRIMARY'
        AND user_position_assignment_status = 'ACTIVE'`,
    [chiede.userId],
  );
  return r.rows.map((x) => x.p);
}

const spostamento = () => ({
  action: "TRANSFER", assignmentId: incarico.id, newPositionId: posizioneNuova, startDate: oggi(), notes: null,
});

/** Una richiesta già scritta nel database, com'è chi la trova: non passa dai controlli di creazione. */
async function richiestaScritta(o: {
  tipo: string; metadata: Record<string, unknown>; creata: string; approvatore: string; decisaDa?: string;
}): Promise<{ id: string; passo: string }> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO sys.sys_approval_requests
       (approval_request_tenant_id, approval_request_title, approval_request_resource_type, approval_request_metadata,
        approval_request_status, created_by)
     VALUES ($1, 'TEST-REGOLE', $2, $3, $4, $5) RETURNING approval_request_id AS id`,
    [tenantId, o.tipo, JSON.stringify(o.metadata), o.decisaDa ? "APPROVED" : "PENDING", o.creata],
  );
  const id = r.rows[0]!.id;
  const s = await pool.query<{ id: string }>(
    `INSERT INTO sys.sys_approval_steps
       (approval_step_request_id, approval_step_tenant_id, approval_step_approver_user_id, approval_step_ordinal,
        approval_step_status, approval_step_decided_by, approval_step_decided_at)
     VALUES ($1, $2, $3, 1, $4, $5::uuid, CASE WHEN $5::uuid IS NULL THEN NULL ELSE now() END)
     RETURNING approval_step_id AS id`,
    [id, tenantId, o.approvatore, o.decisaDa ? "APPROVED" : "PENDING", o.decisaDa ?? null],
  );
  return { id, passo: s.rows[0]!.id };
}
async function stato(id: string): Promise<string> {
  const r = await pool.query<{ s: string }>(
    `SELECT approval_request_status AS s FROM sys.sys_approval_requests WHERE approval_request_id = $1`, [id],
  );
  return r.rows[0]!.s;
}

beforeAll(async () => {
  t = await buildTestApp();
  const capi = await pool.query<Attore & { tenant: string; incarico: string; posizione: string }>(
    `SELECT DISTINCT ON (u.user_email) u.user_id AS "userId", u.user_email AS email, u.user_tenant_id AS tenant,
            a.user_position_assignment_id AS incarico, a.user_position_assignment_position_id AS posizione
       FROM sys.sys_users u
       JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id AND r.auth_role_code = 'MANAGER'
       JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = u.user_id
        AND a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_status = 'ACTIVE'
        AND a.user_position_assignment_start_date < CURRENT_DATE
      WHERE u.user_status = 'ACTIVE' AND u.user_email LIKE '%@rtl-bank.org'
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles x JOIN sys.sys_auth_roles rx ON rx.auth_role_id = x.user_auth_role_role_id
                         WHERE x.user_auth_role_user_id = u.user_id AND x.user_auth_role_revoked_at IS NULL
                           AND rx.auth_role_code IN ('PLATFORM_ADMIN', 'HRMS_MANAGER', 'PEOPLE_MANAGER', 'TENANT_ADMIN'))
      ORDER BY u.user_email LIMIT 2`,
  );
  expect(capi.rows.length, "servono due persone con il solo ruolo di MANAGER").toBe(2);
  const [a, b] = capi.rows as [typeof capi.rows[0], typeof capi.rows[0]];
  chiede = a!; decide = b!;
  tenantId = a!.tenant;
  incarico = { id: a!.incarico, posizione: a!.posizione };
  posizioneNuova = (await pool.query<{ id: string }>(
    `SELECT p.position_id AS id FROM sys.sys_positions p
      WHERE p.position_tenant_id = $1 AND p.position_is_active AND p.position_id <> $2
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments x
                         WHERE x.user_position_assignment_position_id = p.position_id AND x.user_position_assignment_status = 'ACTIVE')
      ORDER BY p.position_id LIMIT 1`,
    [tenantId, incarico.posizione],
  )).rows[0]!.id;
}, 60_000);

afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("chi fa nascere una richiesta", () => {
  it("ogni tipo con un effetto ha una regola, e i tipi del prodotto ci sono tutti", () => {
    expect(tipiConRegola()).toEqual([
      "EMPLOYEE_REQUEST", "TENANT_ACTIVATION", "TENANT_BLUEPRINT_APPLICATION", "TENANT_BLUEPRINT_APPROVAL",
      "TENANT_IMPORT_RUN", "TENANT_MATERIALIZATION", "TIME_OFF_REQUEST", "USER_POSITION_ASSIGNMENT", "kpi_definition",
    ]);
    // L'unico senza effetto: la sua approvazione fa fede nell'area personale.
    expect(tipiConRegola().filter((x) => !getApplyEffect(x))).toEqual(["EMPLOYEE_REQUEST"]);
  });

  it("dalla rotta generica un ruolo del tenant non apre nessun tipo con una regola", async () => {
    for (const email of [chiede.email, HR]) {
      for (const tipo of tipiConRegola()) {
        const r = await chiama(email, "POST", "/v1/approvals", {
          title: "TEST-REGOLE", resourceType: tipo, approverUserIds: [decide.userId], metadata: spostamento(),
        });
        expect(r.statusCode, `${tipo}: ${r.body.slice(0, 200)}`).toBe(403);
        expect(codice(r)).toBe("RESOURCE_TYPE_RESERVED");
      }
    }
    const nate = await pool.query(`SELECT 1 FROM sys.sys_approval_requests WHERE approval_request_title = 'TEST-REGOLE'`);
    expect(nate.rowCount).toBe(0);
  }, 60_000);

  it("la piattaforma apre dalla rotta generica le richieste sulle aziende, e solo quelle", async () => {
    for (const tipo of tipiConRegola()) {
      const r = await chiama("platform-test-admin@collaudo.invalid", "POST", "/v1/approvals", {
        title: "TEST-REGOLE piattaforma", resourceType: tipo, approverUserIds: [decide.userId],
      });
      const ammesso = regolaDi(tipo)!.creazione === "PIATTAFORMA";
      expect(r.statusCode, `${tipo}: ${r.body.slice(0, 200)}`).toBe(ammesso ? 200 : 403);
    }
    expect(tipiConRegola().filter((x) => regolaDi(x)!.creazione === "PIATTAFORMA"))
      .toEqual(["TENANT_ACTIVATION", "TENANT_MATERIALIZATION"]);
  }, 60_000);

  it("una richiesta libera resta libera, anche con sé stessi come approvatore", async () => {
    const r = await chiama(chiede.email, "POST", "/v1/approvals", { title: "TEST-REGOLE libera", approverUserIds: [chiede.userId] });
    expect(r.statusCode, r.body).toBe(200);
    const id = (r.json() as { approvalRequestId: string }).approvalRequestId;
    const passo = (await pool.query<{ id: string }>(
      `SELECT approval_step_id AS id FROM sys.sys_approval_steps WHERE approval_step_request_id = $1`, [id])).rows[0]!.id;
    expect((await chiama(chiede.email, "POST", `/v1/approvals/${id}/steps/${passo}/decide`, { decision: "APPROVE" })).statusCode).toBe(200);
  });
});

describe("dove decide un'altra persona", () => {
  it("chi chiede o è il destinatario non può essere fra gli approvatori", async () => {
    const casi: Array<[string, Record<string, unknown>]> = [
      ["USER_POSITION_ASSIGNMENT", spostamento()],
      ["USER_POSITION_ASSIGNMENT", { action: "ASSIGN", userId: chiede.userId.toUpperCase(), positionId: posizioneNuova }],
      ["TIME_OFF_REQUEST", { subjectUserId: chiede.userId }],
      ["EMPLOYEE_REQUEST", { subjectUserId: chiede.userId }],
    ];
    for (const [tipo, metadata] of casi) {
      const corpo = { title: "TEST-REGOLE approvatore", resourceType: tipo, metadata, approverUserIds: [chiede.userId] };
      // Il destinatario, quando a chiedere è un altro…
      await expect(approvalService.createRequest(attore(decide), corpo, CREA), tipo).rejects.toMatchObject({ code: "APPROVER_IS_INVOLVED" });
      // …e chi chiede.
      await expect(approvalService.createRequest(attore(chiede), corpo, CREA), tipo).rejects.toMatchObject({ code: "APPROVER_IS_INVOLVED" });
    }
  });

  it("la proposta di un incarico non sceglie come approvatore la persona di cui si decide l'incarico", async () => {
    for (const [url, payload] of [
      [`/v1/user-position-assignments/${incarico.id}/transfer`, { newPositionId: posizioneNuova, startDate: oggi() }],
      [`/v1/user-position-assignments/${incarico.id}/terminate`, { endDate: oggi() }],
      ["/v1/user-position-assignments", { userId: chiede.userId.toUpperCase(), positionId: posizioneNuova, kind: "SECONDARY", fte: 0.5, startDate: oggi() }],
    ] as const) {
      const r = await chiama(HR, "POST", url, payload);
      expect(r.statusCode, `${url}: ${r.body.slice(0, 300)}`).toBe(201);
      const passi = await pool.query<{ u: string }>(
        `SELECT approval_step_approver_user_id AS u FROM sys.sys_approval_steps WHERE approval_step_request_id = $1`,
        [(r.json() as { approvalRequestId: string }).approvalRequestId],
      );
      const approvatori = passi.rows.map((x) => x.u);
      expect(approvatori, "gli altri titolari del permesso restano approvatori").toContain(decide.userId);
      expect(approvatori).not.toContain(chiede.userId);
    }
  }, 60_000);

  it("una richiesta che la riguarda, la persona non la approva né la respinge", async () => {
    for (const [creata, tipo, metadata] of [
      [chiede.userId, "USER_POSITION_ASSIGNMENT", spostamento()],
      [decide.userId, "USER_POSITION_ASSIGNMENT", spostamento()],
      [chiede.userId, "TIME_OFF_REQUEST", { subjectUserId: decide.userId }],
      [decide.userId, "TIME_OFF_REQUEST", { subjectUserId: chiede.userId }],
      [decide.userId, "EMPLOYEE_REQUEST", { subjectUserId: chiede.userId }],
    ] as const) {
      const r = await richiestaScritta({ tipo, metadata, creata, approvatore: chiede.userId });
      for (const decision of ["APPROVE", "REJECT"]) {
        const d = await chiama(chiede.email, "POST", `/v1/approvals/${r.id}/steps/${r.passo}/decide`, { decision });
        expect(d.statusCode, `${tipo}: ${d.body.slice(0, 200)}`).toBe(403);
        expect(codice(d)).toBe("OWN_REQUEST_DECISION");
      }
      expect(await stato(r.id)).toBe("PENDING");
    }
  }, 60_000);

  it("nemmeno attraverso un delegato", async () => {
    const capo = await unCapoConSottoposti(pool);
    const sotto = await unSottopostoOrganizzativo(pool, capo.userId);
    const d = await chiama(capo.email, "POST", "/v1/me/delegations", {
      delegateUserId: sotto.userId, scope: "APPROVALS", requestType: "TIME_OFF_REQUEST", startsOn: oggi(), endsOn: oggi(),
    });
    expect(d.statusCode, d.body.slice(0, 300)).toBe(201);
    const r = await richiestaScritta({
      tipo: "TIME_OFF_REQUEST", metadata: { subjectUserId: capo.userId }, creata: capo.userId, approvatore: capo.userId,
    });
    const esito = await chiama(sotto.email, "POST", `/v1/me/delegations/approvals/${r.id}/steps/${r.passo}/decide`, { decision: "APPROVE" });
    expect(esito.statusCode, esito.body.slice(0, 300)).toBe(403);
    expect(codice(esito)).toBe("OWN_REQUEST_DECISION");
  }, 60_000);

  it("una richiesta approvata senza un'altra persona non si applica, e non cambia niente", async () => {
    const prima = await titolare();
    const r = await richiestaScritta({
      tipo: "USER_POSITION_ASSIGNMENT", metadata: spostamento(), creata: chiede.userId, approvatore: chiede.userId, decisaDa: chiede.userId,
    });
    for (const email of [chiede.email, HR]) {
      const a = await chiama(email, "POST", `/v1/approvals/${r.id}/apply`);
      expect(a.statusCode, a.body.slice(0, 200)).toBe(409);
      expect(codice(a)).toBe("DECISION_NOT_INDEPENDENT");
    }
    expect(await stato(r.id)).toBe("APPROVED");
    expect(await titolare()).toEqual(prima);
  });

  it("decisa da un'altra persona, la stessa richiesta si applica", async () => {
    const r = await richiestaScritta({
      tipo: "USER_POSITION_ASSIGNMENT", metadata: spostamento(), creata: chiede.userId, approvatore: decide.userId,
    });
    const d = await chiama(decide.email, "POST", `/v1/approvals/${r.id}/steps/${r.passo}/decide`, { decision: "APPROVE" });
    expect(d.statusCode, d.body.slice(0, 300)).toBe(200);
    const a = await chiama(decide.email, "POST", `/v1/approvals/${r.id}/apply`);
    expect(a.statusCode, a.body.slice(0, 300)).toBe(200);
    expect(await titolare()).toEqual([posizioneNuova]);
  });
});
