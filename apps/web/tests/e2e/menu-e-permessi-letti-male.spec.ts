/**
 * apps/web/tests/e2e/menu-e-permessi-letti-male.spec.ts
 *
 * Dopo l'accesso il menu, o i pulsanti che dipendono dai permessi, a volte mancavano (27/12/2026):
 * una risposta 200 col corpo interrotto valeva `null`, restava nella copia di sessione come dato
 * fresco e la pagina non diceva niente. Qui si prova dal browser che una lettura interrotta si
 * ripete, che una copia vuota non si riusa, e che un guasto che resta si dice, con «Riprova».
 */
import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.use({ storageState: storageStateFor("hrManager") });

const VOCI_DEL_MENU = "aside a[href^='/']";
const GUASTO = {
  status: 503,
  contentType: "application/json",
  body: '{"error":{"code":"UNAVAILABLE","message":"x"}}',
};

test("una lettura del menu interrotta a metà si ripete, e il menu c'è", async ({ page }) => {
  let letture = 0;
  await page.route("**/api/v1/me/interfaces", async (route) => {
    letture += 1;
    if (letture > 1) return route.continue();
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"perspectives":[' });
  });
  await page.goto("/approvals");
  await expect(page.locator(VOCI_DEL_MENU).first()).toBeVisible({ timeout: 30_000 });
  expect(letture).toBeGreaterThan(1);
});

test("una copia di sessione senza dato non si riusa: menu e permessi si rileggono", async ({ page }) => {
  await page.addInitScript(() => {
    for (const chiave of ["me-interfaces", "me-permissions"]) {
      sessionStorage.setItem(`hrx-sessione:${chiave}`, JSON.stringify({ data: null, savedAt: Date.now() }));
    }
  });
  const permessi = page.waitForResponse((r) => r.url().endsWith("/api/v1/me/permissions"));
  await page.goto("/approvals");
  await expect(page.locator(VOCI_DEL_MENU).first()).toBeVisible({ timeout: 30_000 });
  expect((await permessi).status()).toBe(200);
});

test("permessi che non si leggono: la pagina lo dice, e «Riprova» li rimette", async ({ page }) => {
  let guasto = true;
  await page.route("**/api/v1/me/permissions", (route) => (guasto ? route.fulfill(GUASTO) : route.continue()));
  await page.goto("/approvals");
  const avviso = page.getByTestId("permessi-non-letti");
  await expect(avviso).toBeVisible({ timeout: 30_000 });
  guasto = false;
  await avviso.getByRole("button").click();
  await expect(avviso).toBeHidden({ timeout: 30_000 });
});

test("menu che non si legge: la pagina lo dice, e «Riprova» lo rimette", async ({ page }) => {
  let guasto = true;
  await page.route("**/api/v1/me/interfaces", (route) => (guasto ? route.fulfill(GUASTO) : route.continue()));
  await page.goto("/approvals");
  const errore = page.getByTestId("app-error");
  await expect(errore).toBeVisible({ timeout: 30_000 });
  guasto = false;
  await errore.getByRole("button").click();
  await expect(page.locator(VOCI_DEL_MENU).first()).toBeVisible({ timeout: 30_000 });
});
