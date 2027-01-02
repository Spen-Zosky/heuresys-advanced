/**
 * apps/web/tests/e2e/pagine-mancanti-g4.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4 (senza tabelle nuove): Turni e orari,
 * Cicli di revisione salariale, Formazione obbligatoria. Login reale. Con il mandato HR ogni pagina si apre con
 * dati veri o con il suo stato vuoto, mai con un errore, e la sua voce è nel menu; cambiare la vista o il periodo
 * rilegge i dati. Il controllo negativo: chi lavora solo nell'area personale non ha la voce dei cicli salariali e
 * la guardia gli nega la pagina.
 */
import { test, expect } from "@playwright/test";

import { storageStateFor } from "./fixtures";

const PAGINE = [
  { rotta: "/shifts", pagina: "shifts-page", contenuto: ["shifts-people", "shifts-empty"], errore: "shifts-error" },
  { rotta: "/compensation/merit-cycles", pagina: "merit-cycles-page", contenuto: ["merit-cycles-table", "merit-cycles-empty"], errore: "merit-cycles-error" },
  { rotta: "/learning/mandatory", pagina: "mandatory-training-page", contenuto: ["mandatory-training-table", "mandatory-training-empty"], errore: "mandatory-training-error" },
] as const;

test.describe("pagine mancanti della barra, gruppo 4 — con il mandato HR", () => {
  test.use({ storageState: storageStateFor("hrManager") });

  for (const p of PAGINE) {
    test(`${p.rotta} si apre con dati veri o con lo stato vuoto`, async ({ page }) => {
      await page.goto(p.rotta);
      await expect(page.getByTestId(p.pagina)).toBeVisible();
      const contenuto = page.locator(p.contenuto.map((id) => `[data-testid="${id}"]`).join(", "));
      await expect(contenuto.first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId(p.errore)).toHaveCount(0);
      await expect(page.getByTestId("page-no-access")).toHaveCount(0);
      await expect(page.locator(`a[href="${p.rotta}"]`).first()).toBeAttached();
    });
  }

  test("i turni: il periodo più lungo rilegge le presenze", async ({ page }) => {
    await page.goto("/shifts");
    await expect(page.locator('[data-testid="shifts-people"], [data-testid="shifts-empty"]').first()).toBeVisible({ timeout: 30_000 });
    const risposta = page.waitForResponse((r) => r.url().includes("/v1/shifts?months=12") && r.status() === 200);
    await page.getByTestId("shifts-window").selectOption("12");
    const corpo = (await (await risposta).json()) as { people: unknown[] };
    if (corpo.people.length > 0) {
      await expect(page.getByTestId("shifts-person-row").first()).toBeVisible({ timeout: 15_000 });
    } else {
      await expect(page.getByTestId("shifts-empty")).toBeVisible({ timeout: 15_000 });
    }
  });

  test("la formazione obbligatoria: la vista di tutte rilegge le assegnazioni", async ({ page }) => {
    await page.goto("/learning/mandatory");
    await expect(page.getByTestId("mandatory-training-stats")).toBeVisible({ timeout: 30_000 });
    const risposta = page.waitForResponse((r) => r.url().includes("/v1/mandatory-training?view=all") && r.status() === 200);
    await page.getByTestId("mandatory-training-view").selectOption("all");
    const corpo = (await (await risposta).json()) as { items: unknown[] };
    // Il database della prova può non avere assegnazioni obbligatorie: allora la pagina mostra lo stato vuoto.
    if (corpo.items.length > 0) {
      await expect(page.getByTestId("mandatory-training-row")).toHaveCount(corpo.items.length, { timeout: 15_000 });
    } else {
      await expect(page.getByTestId("mandatory-training-empty")).toBeVisible({ timeout: 15_000 });
    }
  });
});

test.describe("pagine mancanti della barra, gruppo 4 — senza permesso", () => {
  test.use({ storageState: storageStateFor("outsider") });

  test("/compensation/merit-cycles non ha la voce e la guardia nega la pagina", async ({ page }) => {
    await page.goto("/compensation/merit-cycles");
    await expect(page.getByTestId("page-no-access")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(`nav a[href="/compensation/merit-cycles"]`)).toHaveCount(0);
  });
});
