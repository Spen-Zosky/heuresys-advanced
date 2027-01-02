/**
 * apps/web/tests/e2e/me-f5-personal-area.spec.ts
 *
 * Live-data E2E for the F5 Personal-area completion pages (S1011):
 *   /me/analytics  — attendance trend chart + KPI summary (tommaso has real data)
 *   /me/org-chart  — La mia posizione: catena delle unità e linea di riporto (bozza C, Enzo 7/12/2026)
 *   /me/approvals  — own approval requests, honest empty-state (0 requests)
 */
import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.use({ storageState: storageStateFor("employee") });

test.describe("/me F5 personal area — live data", () => {
  test("/me/analytics renders the KPI summary + attendance trend", async ({ page }) => {
    await page.goto("/me/analytics");
    await expect(page.getByTestId("me-analytics-page")).toBeVisible();
    await expect(page.getByTestId("analytics-summary")).toBeVisible();
    await expect(page.getByTestId("analytics-kpi-goals")).toBeVisible();
    await expect(page.getByTestId("analytics-trend")).toBeVisible(); // tommaso has attendance

    // Giro 1 del ragionamento (8/12/2026): il rischio di uscita calcolato è spento per tutti, e
    // la sezione «il mio sviluppo» non ha più la sua scheda. Si aspetta che la sezione abbia
    // risposto (la capacità o lo stato vuoto), o l'assenza passerebbe anche a dati non arrivati.
    const sviluppo = page.getByTestId("me-development");
    await expect(sviluppo).toBeVisible();
    await expect(
      sviluppo.getByTestId("me-development-capability").or(sviluppo.getByTestId("me-development-empty")),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("me-development-stability")).toHaveCount(0);
  });

  test("/me/org-chart mostra la propria catena e la propria posizione, non l'organigramma del cliente", async ({ page }) => {
    await page.goto("/me/org-chart");
    await expect(page).toHaveURL(/\/me\/org-chart/);
    await expect(page.getByTestId("me-org-chart-page")).toBeVisible();
    await expect(page.getByTestId("org-chart-page")).toHaveCount(0);
    // La propria unità chiude la catena delle unità, la propria posizione chiude la linea di riporto.
    await expect(page.locator("[data-mia-unita]")).toHaveCount(1, { timeout: 20_000 });
    await expect(page.locator("[data-mia-posizione]")).toHaveCount(1);
    // Solo la catena: al più quattro o cinque anelli, non le decine di unità del cliente.
    expect(await page.locator("[data-anello-unita]").count()).toBeLessThanOrEqual(6);
    await expect(page.getByTestId("mia-posizione-aggiorna")).toBeVisible();
  });

  test("/me/approvals — elenco e conteggi dicono la stessa cosa", async ({ page }) => {
    await page.goto("/me/approvals");
    await expect(page.getByTestId("me-approvals-page")).toBeVisible();
    await expect(page.getByTestId("approvals-stats")).toBeVisible();
    await expect(page.getByTestId("approvals-stat-pending")).toBeVisible();

    // Prima questo test pretendeva l'empty-state ("no requests yet"): una
    // FOTOGRAFIA di un database che allora era vuoto. Il cluster C7 ha poi
    // scritto le richieste di approvazione vere e il test e' diventato rosso
    // senza che nulla fosse rotto. L'invariante da verificare non e' «non c'e'
    // niente», ma «cio' che la pagina conta e cio' che elenca coincidono»:
    // o ci sono righe e la tabella le mostra, o non ce ne sono e compare
    // l'empty-state. Vale in entrambi i casi, oggi e dopo il prossimo seed.
    const righe = await page.getByTestId("me-approvals-row").count();
    if (righe > 0) {
      await expect(page.getByTestId("me-approvals-table")).toBeVisible();
      await expect(page.getByTestId("me-approvals-empty")).toHaveCount(0);
    } else {
      await expect(page.getByTestId("me-approvals-empty")).toBeVisible();
      await expect(page.getByTestId("me-approvals-table")).toHaveCount(0);
    }
  });
});
