/**
 * apps/web/tests/e2e/me-career-tabs.spec.ts
 *
 * Live-data E2E for /me/career sub-tab IA (S1011 F3b): Obiettivi | Percorsi |
 * Rischio & Successione. Employee persona (tommaso.fiore) has real seeded data
 * in the first two: 4 goals (backfilled mig 000166) and a PRIMARY position with career
 * paths.
 *
 * La terza scheda (Rischio & Successione) dal giro 1 del ragionamento (decisione di Enzo
 * dell'8/12/2026, piano docs/piani/ragionamento-piattaforma_20261208/GIRO1.md) mostra i due
 * giudizi spenti invece dei punteggi: il rischio di uscita calcolato e la prontezza calcolata sono
 * spenti per tutti, anche per la persona stessa.
 */

import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.use({ storageState: storageStateFor("employee") });

test.describe("/me/career sub-tabs — live data (F3b)", () => {
  test("renders the 3 sub-tabs: real data in the first two, the switched-off judgments in the third", async ({ page }) => {
    await page.goto("/me/career");
    await expect(page.getByTestId("me-career-page")).toBeVisible();

    // the three tabs are present
    await expect(page.getByTestId("career-tab-obiettivi")).toBeVisible();
    await expect(page.getByTestId("career-tab-percorsi")).toBeVisible();
    await expect(page.getByTestId("career-tab-rischio")).toBeVisible();

    // Obiettivi (default) — tommaso has real goals
    await expect(page.getByTestId("career-goals")).toBeVisible();
    await expect(page.getByTestId("career-goal-primary")).toBeVisible();

    // Percorsi — derived from the PRIMARY position
    await page.getByTestId("career-tab-percorsi").click();
    await expect(page.getByTestId("career-paths")).toBeVisible();
    await expect(page.getByTestId("career-paths-from")).toBeVisible();

    // Rischio & Successione — giro 1: i due giudizi sono spenti e la scheda dice perché.
    // Prima qui si pretendevano la fascia del rischio di uscita e i punteggi di successione;
    // oggi /v1/me/risk risponde 410 e la scheda mostra i due stati spenti, senza numeri.
    await page.getByTestId("career-tab-rischio").click();
    const rischio = page.getByTestId("career-risk");
    await expect(rischio).toBeVisible();
    const uscita = rischio.getByTestId("career-flight-risk-spento");
    const prontezza = rischio.getByTestId("career-readiness-spento");
    await expect(uscita).toHaveAttribute("data-giudizio", "RISCHIO_USCITA");
    await expect(uscita).toHaveAttribute("data-stato", "spento");
    await expect(uscita.locator("h2")).toContainText(/spent/i);
    await expect(prontezza).toHaveAttribute("data-giudizio", "PRONTEZZA_CALCOLATA");
    await expect(prontezza).toHaveAttribute("data-stato", "spento");
    await expect(prontezza.locator("h2")).toContainText(/spent/i);
    await expect(rischio).not.toContainText("giudizioSpento.");
    // nessun numero e nessuna fascia: i testid della versione con i punteggi non ci sono più
    await expect(page.getByTestId("career-flight-risk")).toHaveCount(0);
    await expect(page.getByTestId("career-flight-band")).toHaveCount(0);
    await expect(page.getByTestId("career-flight-value")).toHaveCount(0);
    await expect(page.getByTestId("career-succession")).toHaveCount(0);
    await expect(page.getByTestId("career-risk-error")).toHaveCount(0);
  });
});
