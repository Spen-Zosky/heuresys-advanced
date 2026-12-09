/**
 * apps/web/tests/e2e/navigazione-schede.spec.ts — navigazione A + C (Enzo, 2026-12-07).
 *
 * Le tre pagine della prova in anteprima, con il login della Responsabile HRMS:
 *  - le schede in testa sono le voci del sottogruppo della barra, con gli stessi nomi (NV-10);
 *  - una scheda non porta fuori dal sottogruppo, e la voce accesa resta fra sorelle (NV-07);
 *  - il filo dice dove si è; un collegamento verso un altro gruppo porta con sé il ritorno, e la
 *    pagina d'arrivo mostra «Torna a …», che riporta alla pagina con i suoi parametri (NV-09, NV-11).
 * Nessun dato finto: le pagine leggono l'API vera; la prova guarda solo la navigazione.
 */
import { test, expect, type Page } from "@playwright/test";
import { storageStateFor } from "./fixtures";

/** Un percorso dentro un'espressione regolare, con tutti i caratteri speciali protetti (anche «\\»). */
const perRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** Le voci della barra dentro il ramo (aperto) che contiene la voce accesa. */
async function vociDelRamoAcceso(page: Page): Promise<string[]> {
  const accesa = page.locator('nav a[data-menu-attiva]').first();
  await expect(accesa).toBeVisible();
  return accesa.evaluate((a) => {
    const lista = a.closest("ul") ?? a.parentElement?.parentElement;
    return [...(lista?.querySelectorAll(":scope > li > a") ?? [])].map((x) => x.getAttribute("href") ?? "");
  });
}

// Ruoli e permessi è del mandato tecnico (ADR-0067): la guarda l'amministratore del tenant.
const PAGINE = [
  { rotta: "/admin/roles", sorella: "/admin/mfa-policy", persona: "tenantAdmin" },
  { rotta: "/career-succession", sorella: "/talent-review", persona: "hrManager" },
  { rotta: "/recruiting/requisitions", sorella: "/recruiting", persona: "hrManager" },
] as const;

for (const p of PAGINE) {
  test.describe(`navigazione a schede — ${p.rotta}`, () => {
    test.use({ storageState: storageStateFor(p.persona) });
    test("le schede sono le voci del sottogruppo", async ({ page }) => {
      await page.goto(p.rotta);
      const schede = page.getByTestId("section-tabs");
      await expect(schede).toBeVisible({ timeout: 30_000 });
      const hrefSchede = await schede.locator("a").evaluateAll((as) => as.map((a) => (a.getAttribute("href") ?? "").split("?")[0]));
      expect(hrefSchede).toContain(p.rotta);
      expect(hrefSchede).toContain(p.sorella);
      // Ogni scheda è una voce della barra (nessuna scheda senza voce, nessun 403 possibile).
      for (const h of hrefSchede) await expect(page.locator(`nav a[href="${h}"]`).first()).toBeAttached();
      // Le schede coincidono con le voci del ramo acceso della barra.
      const voci = await vociDelRamoAcceso(page);
      expect(hrefSchede).toEqual(voci);
      await expect(page.getByTestId("filo")).toBeVisible();

      await schede.locator(`a[href="${p.sorella}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${perRegExp(p.sorella)}(\\?|$)`));
      await expect(page.getByTestId("page-no-access")).toHaveCount(0);
      await expect(page.getByTestId("section-tabs").locator(`a[href="${p.rotta}"]`)).toBeVisible();
    });
  });
}

test.describe("navigazione a schede — ritorno", () => {
  test.use({ storageState: storageStateFor("hrManager") });

  test("un collegamento verso un altro gruppo porta il ritorno, e «Torna a» riporta indietro", async ({ page }) => {
    await page.goto("/recruiting/requisitions?da=%2Fcareer-succession");
    const torna = page.getByTestId("torna-a");
    await expect(torna).toBeVisible({ timeout: 30_000 });
    await expect(torna).toHaveAttribute("href", "/career-succession");
    await torna.click();
    await expect(page).toHaveURL(/\/career-succession$/);
    await expect(page.getByTestId("torna-a")).toHaveCount(0);
  });

  test("il collegamento della scheda rapida chiude la scheda, e «Torna a» si può cliccare", async ({ page }) => {
    await page.goto("/recruiting/requisitions?scheda=elenco");
    const rif = page.locator('[data-testid="requisition-row"] [data-riferimento="posizione"]').first();
    await expect(rif).toBeVisible({ timeout: 30_000 });
    await rif.click();
    const scheda = page.getByTestId("scheda-rapida");
    await expect(scheda).toBeVisible();
    await scheda.getByRole("link", { name: /Apri la (pagina della )?posizione|Open the position/ }).click();
    await expect(page).toHaveURL(/\/positions\/.+da=/);
    // Prima del 9/12 la scheda restava aperta sopra la pagina nuova e ne prendeva i clic (A-019).
    await expect(scheda).toHaveCount(0);
    await page.getByTestId("torna-a").click();
    await expect(page).toHaveURL(/\/recruiting\/requisitions/);
  });

  test("un ritorno verso un altro sito si ignora", async ({ page }) => {
    await page.goto("/career-succession?da=https%3A%2F%2Fesempio.invalid");
    await expect(page.getByTestId("filo")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("torna-a")).toHaveCount(0);
  });
});
