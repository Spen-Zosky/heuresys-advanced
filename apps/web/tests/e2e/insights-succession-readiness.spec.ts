/**
 * apps/web/tests/e2e/insights-succession-readiness.spec.ts
 *
 * cap③ data-mining · P2 slice B — la pagina /insights/succession-readiness della prontezza calcolata.
 *
 * Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md): la prontezza calcolata è SPENTA per
 * tutti. Era una somiglianza, diceva «pronto» a quasi tutti e indicava posti inferiori a chi guida
 * una struttura. Restano le tavole di successione dichiarate dalle persone (/career-succession). I
 * due casi di prima diventano due prove dello stesso fatto, una per attore: la rotta risponde 410
 * `JUDGMENT_SWITCHED_OFF`, la pagina dice perché senza righe né spiegazione, e la scheda non si
 * offre più dalla pagina della carriera.
 * La versione di prima si recupera con
 * `git show 0b33faf~1:apps/web/tests/e2e/insights-succession-readiness.spec.ts`.
 */

import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";
import { attendiPaginaSpenta, attendiRottaSpenta, attendiSchedaAssente } from "./spenti";

test.describe.configure({ retries: 1 });

test.describe("cap③ insights /insights/succession-readiness — spenta, col mandato di piattaforma", () => {
  test.use({ storageState: storageStateFor("platformAdmin") });

  test("la pagina mostra lo stato spento PRONTEZZA_CALCOLATA, senza tabella né ricalcolo", async ({ page }) => {
    await attendiRottaSpenta(page.request, "/v1/insights/succession-readiness", "PRONTEZZA_CALCOLATA");
    await attendiPaginaSpenta(page, "/insights/succession-readiness", "PRONTEZZA_CALCOLATA");
    await expect(page.getByTestId("readiness-row")).toHaveCount(0);
    await expect(page.getByTestId("readiness-recompute")).toHaveCount(0);
    await expect(page.getByTestId("readiness-explain")).toHaveCount(0);
  });
});

/** Prima: «la spiegazione, a chi la può vedere». Oggi il mandato HR (I20) prova che lo
 *  spegnimento vale per tutti, e che la scheda non compare più accanto a /career-succession. */
test.describe("cap③ insights /insights/succession-readiness — spenta anche col mandato HR", () => {
  test.use({ storageState: storageStateFor("tenantAdmin") });

  test("il mandato HR vede lo stato spento, e la scheda non si offre da /career-succession", async ({ page }) => {
    await attendiPaginaSpenta(page, "/insights/succession-readiness", "PRONTEZZA_CALCOLATA");
    await expect(page.getByTestId("readiness-feature")).toHaveCount(0);
    await attendiSchedaAssente(page, "/career-succession", "career-page", "/insights/succession-readiness");
  });
});
