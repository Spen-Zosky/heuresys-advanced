/**
 * apps/web/tests/e2e/successione-tavola.spec.ts — le viste della successione (giro 3, G3-13), dati vivi.
 *
 * Il mandato HR apre la tavola e il dettaglio di un posto; la sessione di piattaforma senza tenant
 * non trova la scheda della tavola (risponderebbe 403) e parte dai bacini; chi ha una squadra vede
 * «chi mi succede». Gli attesi si leggono dalla stessa API che alimenta la pagina.
 */
import { test, expect } from "@playwright/test";
import { storageStateFor, gotoAuthenticated, API_BASE } from "./fixtures";

test.describe.configure({ retries: 1, timeout: 120_000 });

test.describe("successione — mandato HR", () => {
  test.use({ storageState: storageStateFor("hrManager") });

  test("la tavola mostra le posizioni critiche dell'API e una riga apre il dettaglio", async ({ page }) => {
    await gotoAuthenticated(page, "/succession/pools");
    await expect(page.getByTestId("successione-tavola")).toBeVisible({ timeout: 30_000 });
    const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
    const r = await page.request.get(`${API_BASE}/v1/successione/tavola`, { headers: { cookie } });
    expect(r.ok(), `GET /v1/successione/tavola: ${r.status()}`).toBeTruthy();
    const t = (await r.json()) as { summary: { critical: number }; items: unknown[] };
    expect(t.items.length).toBeGreaterThan(0);
    await expect(page.getByTestId("successione-critiche")).toContainText(String(t.summary.critical));
    await page.getByTestId("successione-apri-posto").first().click();
    await expect(page.getByTestId("successione-dettaglio").or(page.getByTestId("successione-gruppo"))).toBeVisible({ timeout: 30_000 });
  });

  test("La mia squadra porta la sezione «chi mi succede»", async ({ page }) => {
    await gotoAuthenticated(page, "/me/team");
    await expect(page.getByTestId("chi-mi-succede-mio")).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("successione — sessione di piattaforma senza tenant", () => {
  test.use({ storageState: storageStateFor("platformAdmin") });

  test("la scheda della tavola non si offre e la pagina parte dai bacini", async ({ page }) => {
    await gotoAuthenticated(page, "/succession/pools");
    await expect(page.getByTestId("career-content-pools")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("career-tab-tavola")).toHaveCount(0);
  });
});
