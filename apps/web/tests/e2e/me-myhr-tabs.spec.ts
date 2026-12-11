/**
 * apps/web/tests/e2e/me-myhr-tabs.spec.ts
 *
 * S1010 F3a — the My HR (/me) sub-tab IA: Riepilogo | Presenze | Storia.
 * Navigazione A + C (7/12/2026, 2C): «Prestazione» ripeteva la voce «Le mie valutazioni» ed è tolta;
 * il rimando apre quella pagina nella finestra ampia, senza muovere la barra.
 * Performance + Presenze are read-only consultation of data already in the DB
 * (sys_performance_reviews / sys_attendance / sys_time_off_balances, from the
 * rebuild). LIVE assertions for the employee persona (tommaso.fiore). No mocks.
 */

import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.use({ storageState: storageStateFor("employee") });

test.describe("/me (My HR) sub-tabs — live data", () => {
  test("Riepilogo default, then Presenze, and the reviews open in the window", async ({ page }) => {
    await page.goto("/me");
    await expect(page.getByTestId("me-page")).toBeVisible();
    // default tab = Riepilogo (the original landing content)
    await expect(page.getByTestId("myhr-summary")).toBeVisible();
    await expect(page.getByTestId("me-greeting")).toBeVisible();

    // Presenze sub-tab — leave balances + recent attendance
    await page.getByTestId("myhr-tab-presenze").click();
    await expect(page.getByTestId("myhr-attendance")).toBeVisible();
    await expect(page.getByTestId("att-balances")).toBeVisible();
    await expect(page.getByTestId("myhr-tab-performance")).toHaveCount(0);

    // Le valutazioni: un altro sottogruppo, quindi la finestra ampia; la pagina sotto resta /me.
    await page.getByTestId("me-rimando-valutazioni").getByRole("link").click();
    await expect(page.getByTestId("finestra-pagina")).toBeVisible();
    await expect(page).toHaveURL(/\/me(\?|$)/);
    const cornice = page.frameLocator('[data-testid="finestra-pagina-cornice"]');
    await expect(cornice.locator("[data-contenuto-pagina]")).toBeVisible();
  });
});
