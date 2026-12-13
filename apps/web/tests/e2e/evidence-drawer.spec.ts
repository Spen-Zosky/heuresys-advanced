/**
 * apps/web/tests/e2e/evidence-drawer.spec.ts — #27 (S1018).
 *
 * Il cassetto delle prove si apriva da un punteggio di divario di competenze, l'unica pagina che
 * lo usa (/insights/skill-gap). Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md): quel punteggio è SPENTO per tutti, quindi
 * la porta del cassetto non c'è più. Il caso prova che, con il capo (MANAGER) che prima lo apriva,
 * la pagina mostra lo stato spento e nessun punteggio da cui aprire le prove. Quando il giudizio
 * tornerà acceso dopo la prova sui dati, la versione di prima si recupera con
 * `git show 0b33faf~1:apps/web/tests/e2e/evidence-drawer.spec.ts`.
 */
import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";
import { attendiPaginaSpenta } from "./spenti";

test.describe("evidence drawer (#27)", () => {
  test.use({ storageState: storageStateFor("manager") });

  test("senza il punteggio di divario, spento, il cassetto delle prove non si apre da /insights/skill-gap", async ({ page }) => {
    await attendiPaginaSpenta(page, "/insights/skill-gap", "DIVARIO_COMPETENZE");
    await expect(page.getByTestId("skillgap-row-select")).toHaveCount(0);
    await expect(page.getByTestId("skillgap-evidence-open")).toHaveCount(0);
    await expect(page.getByTestId("evidence-drawer")).toHaveCount(0);
  });
});
