/**
 * apps/web/tests/e2e/me-matching-ricerca.spec.ts
 *
 * Il mio spazio (Enzo, 7/12/2026, scelta 1B «Cercare solo fra le mie»): in Occupazioni
 * compatibili la ricerca libera non interroga più il catalogo ESCO (una chiamata a pagamento
 * per ogni ricerca) ma filtra le occupazioni, posizioni e ruoli compatibili con la persona,
 * già caricati nella pagina. Ogni riga trovata contiene il testo cercato.
 */
import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

const piano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

test.describe("Occupazioni compatibili: ricerca solo fra le mie", () => {
  test.use({ storageState: storageStateFor("employee") });

  test("cerca fra le compatibilità della persona, senza il catalogo", async ({ page }) => {
    await page.goto("/me/matching");
    await expect(page.getByTestId("me-matching-ricerca")).toBeVisible();
    await expect(page.getByTestId("semantic-search")).toHaveCount(0);

    await page.getByTestId("me-matching-ricerca-input").fill("an");
    await page.getByTestId("me-matching-ricerca-cerca").click();

    const righe = page.getByTestId("me-matching-ricerca-riga");
    const vuoto = page.getByTestId("me-matching-ricerca-vuoto");
    await expect(righe.first().or(vuoto)).toBeVisible({ timeout: 15_000 });
    for (const testo of await righe.allInnerTexts()) {
      expect(piano(testo)).toContain("an");
    }
  });
});
