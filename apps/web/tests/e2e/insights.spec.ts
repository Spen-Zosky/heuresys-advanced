/**
 * apps/web/tests/e2e/insights.spec.ts
 *
 * cap③ data-mining · P1b — la pagina /insights del rischio di uscita calcolato.
 *
 * Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md): il rischio di uscita calcolato è SPENTO
 * per tutti. Il calcolo non arrivava mai ad «alto» mentre sette persone sono uscite in dodici mesi,
 * e penalizzava i livelli bassi. Prima questo caso pretendeva il conteggio, le righe, il pulsante
 * di ricalcolo e la spiegazione per caratteristica; oggi pretende il contrario: la rotta risponde
 * 410 `JUDGMENT_SWITCHED_OFF` e la pagina dice perché, senza numeri e senza tabella, anche a chi ha
 * il mandato HR. Quando il giudizio tornerà acceso dopo la prova sui dati (giro 5), la versione di
 * prima si recupera con `git show 0b33faf~1:apps/web/tests/e2e/insights.spec.ts`.
 */

import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";
import { attendiPaginaSpenta, attendiRottaSpenta } from "./spenti";

test.describe.configure({ retries: 1 });

test.describe("cap③ insights /insights — il rischio di uscita calcolato è spento", () => {
  // Attore con il mandato HR (I20): è chi prima vedeva tutto, quindi è la prova più forte che
  // il giudizio è spento per tutti e non soltanto nascosto a chi ha un mandato tecnico.
  test.use({ storageState: storageStateFor("tenantAdmin") });

  test("la pagina mostra lo stato spento RISCHIO_USCITA, senza tabella né ricalcolo", async ({ page }) => {
    await attendiRottaSpenta(page.request, "/v1/insights/flight-risk", "RISCHIO_USCITA");
    await attendiPaginaSpenta(page, "/insights", "RISCHIO_USCITA");
    await expect(page.getByTestId("insights-row")).toHaveCount(0);
    await expect(page.getByTestId("insights-recompute")).toHaveCount(0);
    await expect(page.getByTestId("insights-explain")).toHaveCount(0);
  });
});
