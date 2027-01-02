/**
 * apps/web/tests/e2e/fixtures.ts
 *
 * Shared Playwright helpers + seeded persona credentials.
 * Personas come from db/scripts/seed-test-admin.ts.
 */

import path from "node:path";
import * as OTPAuth from "otpauth";
import type { APIRequestContext, Page } from "@playwright/test";
import { FIXTURE_TOTP_SECRETS } from "./mfa-fixture-secrets";

/**
 * API ORIGIN for direct (non-proxied) test requests. Every caller appends its own
 * `/v1/...` path, so this must NOT carry the version segment.
 *
 * `NEXT_PUBLIC_API_BASE_URL` is the WEB app's base and legitimately ends in `/v1`
 * (repo .env: http://localhost:3001/v1). playwright.config.ts hydrates the repo
 * .env into process.env, so locally that value lands here and produced
 * `.../v1/v1/auth/login` → 404. CI has no repo .env, so the fallback hid the bug.
 * Normalize by stripping a trailing `/v1`. Single definition — specs import this
 * instead of re-deriving it (four had drifted copies).
 */
export const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_PROXY_BASE_URL ??
  // ⚠ `PORT` prima del ripiego cablato (#219, 2026-09-05). La 3001 non e' l'API di
  // nessuno — `mappa_porte.py --intrusi` conferma che non e' occupata: e' solo il valore
  // che compariva, con la stessa forma, in tre posti diversi. Due erano ripieghi in
  // codice (`next.config.js`, `e2e-blocchi.mjs`), il terzo era una dichiarazione stantia
  // nel `.env` del gemello. Insieme sono costati tre sessioni di diagnosi sbagliata: i
  // quattro `auth.setup` cadevano e 82 test non giravano, e la colpa e' finita prima su
  // `aide` che satura la VM, poi sul tunnel SSH. Nessuna delle due era la causa.
  (process.env.PORT ? `http://localhost:${process.env.PORT}` : "http://localhost:3001")
).replace(/\/v1\/?$/, "");

// Z-262: non esiste piu' UNA password condivisa — ogni utente ha la propria,
// derivata dalla chiave madre. La costante unica che stava qui e' rimasta dopo
// quel cambiamento e ha fatto fallire il login di ogni persona: i sei setup di
// autenticazione andavano in timeout e con loro l'intera suite. Si deriva
// dall'email di chi si sta autenticando, come lato API.
// Importata E ri-esportata: il solo `export ... from` la renderebbe visibile a
// chi importa questo modulo ma NON al modulo stesso, che la usa qui sotto.
import { passwordFor } from "./mfa-fixture-secrets";
export { passwordFor };

/** Current TOTP code for a fixture persona (S983 WS-E mandatory-MFA). */
export function totpFor(email: string): string {
  const secret = FIXTURE_TOTP_SECRETS[email];
  if (!secret) throw new Error(`No fixture TOTP secret for ${email} — see mfa-fixture-secrets.ts`);
  return new OTPAuth.TOTP({
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate();
}

/**
 * Complete the TOTP step when the login lands on the MFA challenge (live
 * mandatory policy); a no-op when the submit navigates straight to the app
 * (policy off / out-of-scope). Poll-based: deterministic against the
 * navigation-vs-challenge race. Falls through on timeout so the caller's
 * waitForURL fails loud with the real context.
 */
export async function completeMfaIfChallenged(page: Page, email: string): Promise<void> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (!page.url().includes("/login")) return; // navigated — no challenge
    const challenged = await page
      .getByTestId("login-mfa-code")
      .isVisible()
      .catch(() => false);
    if (challenged) {
      await page.getByTestId("login-mfa-code").fill(totpFor(email));
      await page.getByTestId("login-mfa-submit").click();
      return;
    }
    await page.waitForTimeout(250);
  }
}

/**
 * Resolves the persisted Playwright storageState file produced by
 * tests/e2e/auth.setup.ts. Use as `storageState: storageStateFor("employee")`
 * inside a test.use(...) block.
 */
export function storageStateFor(persona: PersonaKey): string {
  return path.join("tests", ".auth", `${persona}.json`);
}

export const PERSONAS = {
  // #258 (2026-09-26): Enzo's personal email REMOVED from this list — #250 gave him
  // his own MFA factor. platform-test-admin@collaudo.invalid is the platform-admin
  // test persona now (SERVICE, PLATFORM_ADMIN, real derived-access TOTP factor —
  // not MFA-exempt).
  platformAdmin: {
    email: "platform-test-admin@collaudo.invalid",
    expectedLandingPath: "/dashboard",
  },
  tenantAdmin: {
    email: "federica.marchetti@rtl-bank.org",
    expectedLandingPath: "/dashboard",
    // Sul database di collaudo porta CEO e TENANT_ADMIN (db/scripts/ruoli-dei-test.json):
    // questa persona serve come amministratore del tenant (ADR-0066).
    profilo: "TENANT_ADMIN",
  },
  // Repertorio interfacce (10/11/2026): chi ha davvero il mandato HR del tenant (TENANT_ADMIN +
  // HRMS_MANAGER) e quindi vede tutte le pagine con tabelle. `tenantAdmin` (federica.marchetti)
  // dopo ADR-0050 è CEO senza TENANT_ADMIN nei dati di produzione: con lei 12 pagine su 27
  // rispondono «Non hai accesso» e il cricchetto non misurerebbe niente.
  // ADR-0066: chi ha più ruoli sceglie il profilo dopo il login; `profilo` dice quale.
  hrManager: {
    email: "valentina.conti@rtl-bank.org",
    expectedLandingPath: "/dashboard",
    profilo: "HRMS_MANAGER",
  },
  manager: {
    email: "paolo.caputo@rtl-bank.org",
    expectedLandingPath: "/dashboard",
    // ADR-0066: sul database di collaudo porta anche TEAM_LEADER e TEAM_MEMBER; qui serve da capo.
    profilo: "MANAGER",
  },
  // S1044 (#116): `tommaso.fiore` era tornato su /me. La riga S1043 che lo mandava
  // sul cruscotto descriveva il difetto, non una scelta: `landingForRoles` mandava
  // li' chiunque avesse un ruolo fuori dal set self-service SENZA verificare che
  // quel ruolo potesse vedere la pagina. Da allora l'atterraggio si deriva dal
  // PERMESSO, e quel commento chiudeva cosi': «se si decide che un capo filiale
  // debba vedere il cruscotto, la correzione e' dargli `dashboard:view` nella mappa
  // RBAC: questa riga seguira' da sola».
  //
  // [S1045] La decisione e' arrivata (Enzo, 2026-08-05) e la riga ha seguito. La
  // mig 000272 gli ha dato `BRANCH_MANAGER` — regge la Filiale di Varese, cioe' un
  // sotto-albero gerarchico vero — quindi ha `dashboard:view` e atterra su
  // /dashboard. Chi guida solo una SQUADRA non lo prende e resta su /me.
  //
  // La chiave si chiama ancora `employee` ma la persona e' un capo filiale: NON e'
  // stata sostituita perche' 34 spec la nominano e dipendono dai suoi dati seminati
  // (carriera, My HR, embedding del profilo). Il caso «utente senza deleghe» e'
  // coperto da `outsider`.
  employee: {
    email: "tommaso.fiore@rtl-bank.org",
    expectedLandingPath: "/dashboard",
    // ADR-0066: porta anche TEAM_LEADER e TEAM_MEMBER; qui serve da capo filiale.
    profilo: "BRANCH_MANAGER",
  },
  outsider: {
    email: "antonio.parisi@rtl-bank.org",
    expectedLandingPath: "/me",
  },
  // #51 E1 (S1026) + D-68 (S1027) + #116 (S1044): il WHISTLEBLOWING_CUSTODIAN
  // (mig 000205) e' un ruolo funzionale/custodiale e NON ha `dashboard:view`
  // (verificato sul DB: TEAM_LEADER+TEAM_MEMBER+USER+WHISTLEBLOWING_CUSTODIAN,
  // nessuno lo concede). Atterra quindi su /me — che e' l'esito voluto: la sua
  // console e' un'altra cosa dal cruscotto, e resta raggiungibile perche' /me vive
  // sotto lo stesso layout autenticato che monta la sidebar.
  custodian: {
    email: "andrea.martino@rtl-bank.org",
    expectedLandingPath: "/me",
    profilo: "WHISTLEBLOWING_CUSTODIAN",
  },
} as const satisfies Record<string, { email: string; expectedLandingPath: string; profilo?: string }>;

/**
 * ADR-0066 D2: se la persona ha più profili, dopo il login arriva alla scelta; qui si sceglie il
 * profilo dichiarato nella persona. Senza un profilo dichiarato la scelta resta aperta e il test
 * fallisce sull'attesa della pagina iniziale, come deve.
 */
export async function chooseProfileIfAsked(page: Page, persona: PersonaKey): Promise<void> {
  const p = PERSONAS[persona] as { profilo?: string; expectedLandingPath: string };
  if (!p.profilo) return;
  // I database di collaudo non sono uguali fra runner: dove la persona ha un solo profilo il login
  // porta dritto alla pagina iniziale, e lì non c'è niente da scegliere.
  const landing = p.expectedLandingPath;
  await page.waitForURL(
    (u) => u.pathname.startsWith("/scegli-profilo") || u.pathname === landing || u.pathname.startsWith(`${landing}/`),
    { timeout: 45_000 },
  );
  if (!new URL(page.url()).pathname.startsWith("/scegli-profilo")) return;
  await page.getByTestId(`profilo-${p.profilo}`).click();
}

export type PersonaKey = keyof typeof PERSONAS;

export async function fillLoginForm(page: Page, email: string, password: string) {
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
}

export async function loginAs(page: Page, persona: PersonaKey) {
  const { email, expectedLandingPath } = PERSONAS[persona];
  await page.goto("/login");
  await fillLoginForm(page, email, passwordFor(email));
  await page.getByTestId("login-submit").click();
  await completeMfaIfChallenged(page, email);
  await chooseProfileIfAsked(page, persona);
  await page.waitForURL(`**${expectedLandingPath}`);
}

type LoginStepBody = {
  status?: string;
  csrfToken?: string;
  user?: { userId: string };
  profiles?: string[];
  lastRoleCode?: string | null;
};

/**
 * ADR-0066: chi ha più profili riceve una sessione di sola scelta e sceglie il profilo con
 * `POST /v1/auth/active-role`. Si sceglie il profilo dichiarato dalla persona in PERSONAS; se la
 * persona non ne dichiara uno, l'ultimo usato o il primo offerto.
 */
async function chooseApiProfile(
  request: APIRequestContext,
  email: string,
  body: LoginStepBody,
): Promise<{ csrfToken: string; user: { userId: string } }> {
  const dichiarato = (Object.values(PERSONAS) as Array<{ email: string; profilo?: string }>).find(
    (p) => p.email === email && p.profilo !== undefined,
  )?.profilo;
  const offerti = body.profiles ?? [];
  const roleCode =
    dichiarato && offerti.includes(dichiarato) ? dichiarato : (body.lastRoleCode ?? offerti[0]);
  if (!roleCode) throw new Error(`API login ${email}: scelta del profilo senza profili offerti`);
  const r = await request.post(`${API_BASE}/v1/auth/active-role`, {
    headers: { "x-csrf-token": body.csrfToken ?? "" },
    data: { roleCode },
  });
  const b = (await r.json()) as LoginStepBody;
  if (r.status() !== 200 || b.status !== "success") {
    throw new Error(`API login ${email}: scelta del profilo ${roleCode} fallita (${r.status()})`);
  }
  return { csrfToken: b.csrfToken ?? "", user: b.user! };
}

/**
 * API-side dual-mode login (S983 WS-E): completes the TOTP step-2 with the
 * fixture secret when the mandatory policy challenges the persona; plain
 * passthrough pre-flip. Returns the FINAL success body (csrfToken, user) —
 * the request context keeps the session cookies for subsequent calls.
 */
export async function completeApiLogin(
  request: APIRequestContext,
  email: string,
  // Z-262: la password si deriva DALL'email di chi si autentica; una
  // costante unica autenticherebbe la persona sbagliata (401).
  password?: string,
): Promise<{ csrfToken: string; user: { userId: string } }> {
  const pw = password ?? passwordFor(email);
  const step1 = await request.post(`${API_BASE}/v1/auth/login`, { data: { email, password: pw } });
  if (step1.status() !== 200) throw new Error(`API login ${email}: ${step1.status()}`);
  const b1 = (await step1.json()) as { status?: string; challengeToken?: string; csrfToken?: string; user?: { userId: string } };
  if (b1.status === "success" || b1.status === undefined) {
    return { csrfToken: b1.csrfToken ?? "", user: b1.user! };
  }
  if (b1.status === "mfa_required") {
    const step2 = await request.post(`${API_BASE}/v1/auth/login`, {
      // `pw`, non `password`: quest'ultimo e' opzionale e resta undefined quando
      // il chiamante non lo passa, sparendo dal JSON — il server rifiuta il body.
      data: { email, password: pw, challengeToken: b1.challengeToken, mfaCode: totpFor(email) },
    });
    const b2 = (await step2.json()) as LoginStepBody;
    if (step2.status() === 200 && b2.status === "role_selection_required") {
      return chooseApiProfile(request, email, b2);
    }
    if (step2.status() !== 200 || b2.status !== "success") {
      throw new Error(`API login ${email}: TOTP step-2 failed (${step2.status()}, ${b2.status ?? "senza stato"})`);
    }
    return { csrfToken: b2.csrfToken ?? "", user: b2.user! };
  }
  if (b1.status === "role_selection_required") {
    return chooseApiProfile(request, email, b1 as LoginStepBody);
  }
  throw new Error(
    `API login ${email}: unexpected status "${b1.status}" — fixture factor missing? run pnpm db:seed-test-admin`,
  );
}

/**
 * Robust navigation to an authenticated route. `next dev` compiles routes on first hit (cold
 * compile can exceed the default 30s) and its HMR websocket keeps the network busy so
 * `waitUntil:"load"` / `networkidle` are unreliable. Instead we wait for `domcontentloaded` with
 * head-room, then for the always-present ESS "My HR" nav link (proves the authenticated shell
 * actually rendered, not the /login redirect). Best-practice: wait for an element, not the network.
 */
export async function gotoAuthenticated(page: Page, route: string) {
  await page.goto(route, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByTestId("nav-me").waitFor({ state: "visible", timeout: 45_000 });
}
