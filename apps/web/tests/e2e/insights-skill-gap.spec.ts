/**
 * apps/web/tests/e2e/insights-skill-gap.spec.ts
 *
 * cap③ data-mining · P2 slice C — la pagina /insights/skill-gap del punteggio di divario.
 *
 * Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md): il punteggio del divario di competenze è
 * SPENTO per tutti, perché misurava quante prove mancano e non quali competenze mancano. I due casi
 * di prima (conteggio e righe col mandato di piattaforma, che vedeva la spiegazione mascherata da
 * ADR-0032; contributi per caratteristica col mandato HR) diventano due prove dello stesso fatto,
 * una per attore: la rotta risponde 410 `JUDGMENT_SWITCHED_OFF`, la pagina dice perché e non mostra
 * né righe né spiegazione, e la scheda non si offre più dalle altre pagine della sezione.
 * La versione di prima si recupera con `git show 0b33faf~1:apps/web/tests/e2e/insights-skill-gap.spec.ts`.
 */

import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";
import { attendiPaginaSpenta, attendiRottaSpenta, attendiSchedaAssente } from "./spenti";

test.describe.configure({ retries: 1 });

test.describe("cap③ insights /insights/skill-gap — spento, col mandato di piattaforma", () => {
  test.use({ storageState: storageStateFor("platformAdmin") });

  test("la pagina mostra lo stato spento DIVARIO_COMPETENZE, senza tabella né ricalcolo", async ({ page }) => {
    await attendiRottaSpenta(page.request, "/v1/insights/skill-gap", "DIVARIO_COMPETENZE");
    await attendiPaginaSpenta(page, "/insights/skill-gap", "DIVARIO_COMPETENZE");
    await expect(page.getByTestId("skillgap-row")).toHaveCount(0);
    await expect(page.getByTestId("skillgap-recompute")).toHaveCount(0);
    await expect(page.getByTestId("skillgap-explain")).toHaveCount(0);
  });
});

/**
 * Prima: «la spiegazione, a chi la può vedere». Oggi il mandato HR (I20) prova che lo spegnimento
 * vale per tutti, non solo per chi aveva la spiegazione mascherata; e che la scheda «Divario» non
 * compare più accanto alle altre della sezione competenze.
 */
test.describe("cap③ insights /insights/skill-gap — spento anche col mandato HR", () => {
  test.use({ storageState: storageStateFor("tenantAdmin") });

  test("il mandato HR vede lo stato spento, e la scheda non si offre da /gaps", async ({ page }) => {
    await attendiPaginaSpenta(page, "/insights/skill-gap", "DIVARIO_COMPETENZE");
    await expect(page.getByTestId("skillgap-feature")).toHaveCount(0);
    await attendiSchedaAssente(page, "/gaps", "gaps-page", "/insights/skill-gap");
  });
});
