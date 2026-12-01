/**
 * apps/web/tests/e2e/pagine-mancanti-g3.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3: le sei pagine nate per le
 * voci della barra laterale approvata (Inserimento, Cambi di ruolo, Uscite, Candidature interne,
 * Mobilità interna, Pianificazione dell'organico) e Accessi degli agenti. Login reale. Con il mandato HR ogni pagina si
 * apre con dati veri o con il suo stato vuoto, mai con un errore, e la sua voce è nel menu; cambiare
 * il periodo rilegge i dati. Il controllo negativo: chi lavora solo nell'area personale non ha le
 * voci e la guardia gli nega le pagine.
 */
import { test, expect } from "@playwright/test";

import { storageStateFor } from "./fixtures";

const PAGINE = [
  { rotta: "/lifecycle/onboarding", pagina: "lifecycle-onboarding-page", contenuto: ["lifecycle-onboarding-table", "lifecycle-onboarding-empty"], errore: "lifecycle-onboarding-error" },
  { rotta: "/lifecycle/changes", pagina: "lifecycle-changes-page", contenuto: ["lifecycle-changes-table", "lifecycle-changes-empty"], errore: "lifecycle-changes-error" },
  { rotta: "/lifecycle/offboarding", pagina: "lifecycle-offboarding-page", contenuto: ["lifecycle-offboarding-table", "lifecycle-offboarding-empty"], errore: "lifecycle-offboarding-error" },
  { rotta: "/recruiting/internal-candidates", pagina: "internal-candidates-page", contenuto: ["internal-applications-table", "internal-applications-empty", "internal-candidates-table", "internal-candidates-empty"], errore: "internal-candidates-error" },
  { rotta: "/recruiting/internal-mobility", pagina: "internal-mobility-page", contenuto: ["internal-mobility-table", "internal-mobility-empty"], errore: "internal-mobility-error" },
  { rotta: "/agents/tokens", pagina: "agent-access-page", contenuto: ["agent-access-people", "agent-access-empty"], errore: "agent-access-error" },
  { rotta: "/analytics/workforce-planning", pagina: "workforce-planning-page", contenuto: ["workforce-planning-table", "workforce-planning-empty"], errore: "workforce-planning-error" },
] as const;

test.describe("pagine mancanti della barra, gruppo 3 — con il mandato HR", () => {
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

  test("il piano dell'organico ha una riga per unità e il periodo più lungo rilegge i movimenti", async ({ page }) => {
    await page.goto("/analytics/workforce-planning");
    // RTL ha un organigramma popolato: il mandato HR vede le sue unità attive.
    await expect(page.getByTestId("workforce-planning-row").first()).toBeVisible({ timeout: 30_000 });
    const risposta = page.waitForResponse((r) => r.url().includes("/v1/lifecycle/plan?months=36") && r.status() === 200);
    await page.getByTestId("workforce-planning-window").selectOption("36");
    await risposta;
    await expect(page.getByTestId("workforce-planning-row").first()).toBeVisible();
  });
});

test.describe("pagine mancanti della barra, gruppo 3 — senza permesso", () => {
  test.use({ storageState: storageStateFor("outsider") });

  for (const rotta of ["/lifecycle/changes", "/recruiting/internal-candidates"] as const) {
    test(`${rotta} non ha la voce e la guardia nega la pagina`, async ({ page }) => {
      await page.goto(rotta);
      await expect(page.getByTestId("page-no-access")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(`nav a[href="${rotta}"]`)).toHaveCount(0);
    });
  }
});
