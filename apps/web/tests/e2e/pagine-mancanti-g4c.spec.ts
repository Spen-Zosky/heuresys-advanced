/**
 * apps/web/tests/e2e/pagine-mancanti-g4c.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4c: Welfare e benefit. Login reale. Con il
 * mandato HR la pagina si apre con il catalogo vero o con il suo stato vuoto, mai con un errore, e la sua voce è
 * nel menu; il filtro delle adesioni lavora sui dati letti. Il controllo negativo: chi lavora solo nell'area
 * personale non ha la voce e la guardia gli nega la pagina.
 */
import { test, expect } from "@playwright/test";

import { storageStateFor } from "./fixtures";

test.describe("pagine mancanti della barra, gruppo 4c — con il mandato HR", () => {
  test.use({ storageState: storageStateFor("hrManager") });

  test("/compensation/benefits si apre con il catalogo vero o con lo stato vuoto", async ({ page }) => {
    const risposta = page.waitForResponse((r) => r.url().includes("/v1/compensation/benefits") && r.status() === 200);
    await page.goto("/compensation/benefits");
    await expect(page.getByTestId("benefits-page")).toBeVisible();
    const corpo = (await (await risposta).json()) as { plans: unknown[]; enrollments: { status: string }[] };
    if (corpo.plans.length === 0) {
      await expect(page.getByTestId("benefits-empty")).toBeVisible({ timeout: 30_000 });
    } else {
      await expect(page.getByTestId("benefits-plan-row")).toHaveCount(corpo.plans.length, { timeout: 30_000 });
      await page.getByTestId("scheda-adesioni").click();
      const attive = corpo.enrollments.filter((e) => e.status === "ATTIVA").length;
      if (attive > 0) await expect(page.getByTestId("benefits-enrollment-row")).toHaveCount(attive, { timeout: 15_000 });
      await page.getByTestId("benefits-filter-status").selectOption("");
      if (corpo.enrollments.length > 0) await expect(page.getByTestId("benefits-enrollment-row")).toHaveCount(corpo.enrollments.length, { timeout: 15_000 });
    }
    await expect(page.getByTestId("benefits-error")).toHaveCount(0);
    await expect(page.getByTestId("page-no-access")).toHaveCount(0);
    await expect(page.locator('a[href="/compensation/benefits"]').first()).toBeAttached();
  });
});

test.describe("pagine mancanti della barra, gruppo 4c — senza permesso", () => {
  test.use({ storageState: storageStateFor("outsider") });

  test("/compensation/benefits non ha la voce e la guardia nega la pagina", async ({ page }) => {
    await page.goto("/compensation/benefits");
    await expect(page.getByTestId("page-no-access")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(`nav a[href="/compensation/benefits"]`)).toHaveCount(0);
  });
});
