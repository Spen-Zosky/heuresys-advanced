/**
 * apps/web/tests/e2e/pagine-mancanti-g4b.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4b: Le mie richieste. Login reale. La
 * pagina si apre con l'elenco o con lo stato vuoto, e la sua voce è nel menu; una nota spese inviata dalla
 * persona compare nell'elenco «In attesa», con chi deve decidere. Il database della prova è usa e getta.
 */
import { test, expect } from "@playwright/test";

import { storageStateFor } from "./fixtures";

test.describe("Le mie richieste", () => {
  test.use({ storageState: storageStateFor("employee") });

  test("si apre con le richieste o con lo stato vuoto, e la voce è nel menu", async ({ page }) => {
    await page.goto("/me/requests");
    await expect(page.getByTestId("me-requests-page")).toBeVisible();
    await expect(page.locator('[data-testid="me-requests-table"], [data-testid="me-requests-empty"]').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("me-requests-error")).toHaveCount(0);
    await expect(page.getByTestId("page-no-access")).toHaveCount(0);
    await expect(page.locator('a[href="/me/requests"]').first()).toBeAttached();
  });

  test("una nota spese inviata compare nell'elenco in attesa", async ({ page }) => {
    await page.goto("/me/requests?scheda=nuova");
    await expect(page.getByTestId("me-requests-form")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("me-requests-kind").selectOption("NOTA_SPESE");
    await page.getByTestId("me-requests-category").selectOption("TRASPORTO");
    await page.getByTestId("me-requests-amount").fill("18,40");
    await page.getByTestId("me-requests-text").fill("Taxi per la riunione in sede centrale");
    const risposta = page.waitForResponse((r) => r.url().endsWith("/v1/me/requests") && r.request().method() === "POST");
    await page.getByTestId("me-requests-submit").click();
    expect((await risposta).status()).toBe(200);
    await expect(page.getByTestId("me-requests-success")).toBeVisible();
    await page.goto("/me/requests");
    await expect(page.getByTestId("me-requests-row").filter({ hasText: "18,40" }).first()).toBeVisible({ timeout: 30_000 });
  });
});
