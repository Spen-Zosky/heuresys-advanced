/**
 * apps/web/tests/e2e/whistleblowing.spec.ts — #51 E1 whistleblowing channel
 * (D.Lgs 24/2023).
 *
 * NON-PERSISTENT BY DESIGN: this spec never completes a valid anonymous submit.
 * Unlike the demo/lead flows (purged by global-teardown), a whistleblowing report
 * has no such cleanup hook by design — the channel is meant to be tamper-evident,
 * not casually deletable — so a real POST here would permanently write a report
 * into the live D.Lgs 24/2023 channel. The public-form test only exercises
 * CLIENT-SIDE validation (react-hook-form + zodResolver rejects the submit before
 * any network call fires) and the honeypot's hidden-but-present DOM state.
 *
 * Giro 1 del ragionamento (G1-12, 8/12/2026): ogni segnalazione appartiene all'azienda di chi
 * segnala (D.Lgs. 24/2023: ogni datore di lavoro ha il proprio canale). Il modulo chiede il codice
 * dell'azienda (`wb-company`, il `tenant_code` di sys_tenancies), lo precompila da `?azienda=`, e
 * l'API rifiuta con 400 un codice assente o sconosciuto. Le prove restano non persistenti: il solo
 * invio che arriva all'API porta un codice che non esiste, e l'API lo respinge prima di scrivere.
 */
import { test, expect } from "@playwright/test";
import { storageStateFor, gotoAuthenticated } from "./fixtures";

/** Il codice dell'azienda di RTL Bank (`tenant_code` in sys.sys_tenancies). */
const CODICE_RTL = "RTL_BANK";
/** Un codice che nessuna azienda porta: l'API lo deve respingere con 400, senza scrivere. */
const CODICE_INESISTENTE = "E2E-AZIENDA-INESISTENTE";

test.describe("Whistleblowing — public channel (anonymous)", () => {
  test("form renders with 7 categories; a too-short subject is blocked client-side; honeypot stays hidden", async ({ page }) => {
    await page.goto("/whistleblowing", { waitUntil: "networkidle", timeout: 60_000 });
    await expect(page.getByTestId("wb-page")).toBeVisible();
    await expect(page.getByTestId("wb-form")).toBeVisible();

    await expect(page.getByTestId("wb-category").locator("option")).toHaveCount(7);

    const honeypot = page.getByTestId("wb-honeypot");
    await expect(honeypot).toBeAttached();
    await expect(honeypot).toBeHidden();
    await expect(honeypot).toHaveValue("");

    // Isolate the subject-length failure: company code and body get valid values so
    // only "subject" is expected to fail zod validation.
    await page.getByTestId("wb-company").fill(CODICE_RTL);
    await page.getByTestId("wb-subject").fill("A");
    await page.getByTestId("wb-body").fill("Corpo della segnalazione con più di dieci caratteri.");

    await page.getByTestId("wb-submit").click();

    // zodResolver rejects before mutationFn ever runs — the form stays mounted
    // (never flips to the wb-success card) and marks the offending field invalid.
    await expect(page.getByTestId("wb-subject")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("wb-company")).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("wb-form")).toBeVisible();
    await expect(page.getByTestId("wb-success")).toHaveCount(0);
  });

  test("il codice dell'azienda arriva da ?azienda= ed è obbligatorio: senza, il modulo non parte", async ({ page }) => {
    // Il collegamento della propria azienda porta il codice e il modulo lo precompila.
    await page.goto(`/whistleblowing?azienda=${CODICE_RTL}`, { waitUntil: "networkidle", timeout: 60_000 });
    await expect(page.getByTestId("wb-company")).toHaveValue(CODICE_RTL);

    // Senza il parametro il campo è vuoto, e un invio con oggetto e descrizione validi si ferma
    // nel browser sul solo codice mancante: nessuna chiamata POST parte.
    await page.goto("/whistleblowing", { waitUntil: "networkidle", timeout: 60_000 });
    await expect(page.getByTestId("wb-company")).toHaveValue("");
    let inviate = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().includes("/v1/whistleblowing")) inviate += 1;
    });
    await page.getByTestId("wb-subject").fill("Oggetto valido");
    await page.getByTestId("wb-body").fill("Corpo della segnalazione con più di dieci caratteri.");
    await page.getByTestId("wb-submit").click();
    await expect(page.getByTestId("wb-company")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("wb-subject")).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("wb-form")).toBeVisible();
    await expect(page.getByTestId("wb-success")).toHaveCount(0);
    expect(inviate, "un modulo senza codice dell'azienda non deve chiamare l'API").toBe(0);
  });

  test("un codice d'azienda sconosciuto è respinto dall'API con 400, e niente si scrive", async ({ page }) => {
    await page.goto(`/whistleblowing?azienda=${CODICE_INESISTENTE}`, { waitUntil: "networkidle", timeout: 60_000 });
    await expect(page.getByTestId("wb-company")).toHaveValue(CODICE_INESISTENTE);
    await page.getByTestId("wb-subject").fill("Oggetto valido");
    await page.getByTestId("wb-body").fill("Corpo della segnalazione con più di dieci caratteri.");
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/v1/whistleblowing") && r.request().method() === "POST"),
      page.getByTestId("wb-submit").click(),
    ]);
    expect(res.status()).toBe(400);
    await expect(page.getByTestId("wb-error")).toBeVisible();
    await expect(page.getByTestId("wb-success")).toHaveCount(0);
    await expect(page.getByTestId("wb-tracking-code")).toHaveCount(0);
  });

  test("status check on a well-formed but nonexistent code returns not-found (no enumeration)", async ({ page }) => {
    await page.goto("/whistleblowing", { waitUntil: "networkidle", timeout: 60_000 });
    await page.getByTestId("wb-status-input").fill("WB-DOES-NOT-EXIST-0000");
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/v1/whistleblowing/status/") && r.request().method() === "GET"),
      page.getByTestId("wb-status-check").click(),
    ]);
    expect(res.status()).toBe(404);
    await expect(page.getByTestId("wb-status-error")).toBeVisible();
  });
});

test.describe("Whistleblowing — custodian console (live)", () => {
  test.use({ storageState: storageStateFor("custodian") });

  test("console renders the live reports list, or a legitimate empty state", async ({ page }) => {
    await gotoAuthenticated(page, "/whistleblowing-console");
    await expect(page.getByTestId("wb-console-page")).toBeVisible();

    const empty = page.getByTestId("wb-console-empty");
    const firstRow = page.getByTestId("wb-console-row").first();
    await expect(empty.or(firstRow)).toBeVisible({ timeout: 15_000 });
  });
});
