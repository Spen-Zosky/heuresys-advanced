/**
 * apps/web/tests/e2e/pagine-mancanti-g1.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1: le quattro pagine nate
 * per le voci della barra laterale approvata (Colloqui, Offerte, Previsioni, Livelli gerarchici).
 * Login reale. Con il mandato HR (valentina.conti) ogni pagina si apre con dati veri o con il suo
 * stato vuoto, mai con un errore, e la sua voce è nel menu. Il controllo negativo: chi non ha il
 * permesso (antonio.parisi, solo area personale) non ha la voce e la guardia gli nega la pagina,
 * invece di aprirla a metà con le letture in 403.
 */
import { test, expect } from "@playwright/test";

import { storageStateFor } from "./fixtures";

const PAGINE = [
  { rotta: "/recruiting/interviews", pagina: "interviews-page", contenuto: ["interviews-table", "interviews-empty"], errore: "interviews-error" },
  { rotta: "/recruiting/offers", pagina: "offers-page", contenuto: ["offers-table", "offers-empty"], errore: "offers-error" },
  { rotta: "/analytics/predictions", pagina: "predictions-page", contenuto: ["predictions-table", "predictions-empty"], errore: "predictions-error" },
  {
    rotta: "/organization/hierarchy-levels",
    pagina: "hierarchy-levels-page",
    contenuto: ["hierarchy-levels-tile-levels", "hierarchy-levels-no-scale"],
    errore: "hierarchy-levels-error",
  },
] as const;

test.describe("pagine mancanti della barra, gruppo 1 — con il mandato HR", () => {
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

  // Navigazione A + C (7/12): le schede sono le voci del sottogruppo «Selezione esterna», e solo quelle.
  test("colloqui e offerte sono schede sorelle della selezione esterna", async ({ page }) => {
    await page.goto("/recruiting/interviews");
    await expect(page.getByTestId("section-tabs")).toBeVisible();
    await expect(page.getByTestId("section-tab-recruiting_offers")).toBeVisible();
    await expect(page.getByTestId("section-tab-recruiting_interviews")).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("section-tab-recruiting")).toHaveCount(0);
  });
});

test.describe("pagine mancanti della barra, gruppo 1 — senza permesso", () => {
  test.use({ storageState: storageStateFor("outsider") });

  for (const p of PAGINE) {
    test(`${p.rotta} non ha la voce e la guardia nega la pagina`, async ({ page }) => {
      await page.goto(p.rotta);
      await expect(page.getByTestId("page-no-access")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(`nav a[href="${p.rotta}"]`)).toHaveCount(0);
    });
  }
});
