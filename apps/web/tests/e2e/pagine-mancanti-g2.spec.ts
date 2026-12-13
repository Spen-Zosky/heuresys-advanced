/**
 * apps/web/tests/e2e/pagine-mancanti-g2.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2: le otto pagine nate per le
 * voci della barra laterale approvata (Filiali e sedi, Team, Scenari what-if, Percorsi formativi,
 * Abbinamento interno, Segnalazioni e Conversazioni degli agenti, Notifiche). Login reale. Con il
 * mandato HR (valentina.conti) ogni pagina si apre con dati veri o con il suo stato vuoto, mai con
 * un errore, e la sua voce è nel menu. Il controllo negativo: chi lavora solo nell'area personale
 * (antonio.parisi) non ha le voci degli scenari e dell'abbinamento, e la guardia gli nega le pagine.
 */
import { test, expect } from "@playwright/test";
import { attendiPaginaSpenta } from "./spenti";

import { storageStateFor } from "./fixtures";

const PAGINE = [
  { rotta: "/organization/branches", pagina: "branches-page", contenuto: ["branches-table", "branches-empty"], errore: "branches-error" },
  { rotta: "/organization/teams", pagina: "teams-page", contenuto: ["teams-table", "teams-empty", "teams-filtered-empty"], errore: "teams-error" },
  { rotta: "/scenarios", pagina: "scenarios-page", contenuto: ["scenarios-table", "scenarios-empty"], errore: "scenarios-error" },
  { rotta: "/learning/paths", pagina: "learning-paths-page", contenuto: ["learning-paths-panel"], errore: "learning-paths-denied" },
  { rotta: "/agents/signals", pagina: "agent-signals-page", contenuto: ["agent-signals-table", "agent-signals-empty"], errore: "agent-signals-error" },
  { rotta: "/agents/conversations", pagina: "agent-conversations-page", contenuto: ["agent-conversations-table", "agent-conversations-empty"], errore: "agent-conversations-error" },
  { rotta: "/me/notifications", pagina: "me-notifications-page", contenuto: ["me-notification-preferences"], errore: "me-notifications-denied" },
] as const;

test.describe("pagine mancanti della barra, gruppo 2 — con il mandato HR", () => {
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

  // Giro 1, voce G1-18 (giro1/ESITO.md): l'abbinamento interno mostrava a chi guida una struttura
  // posti sotto il suo; è spento fino al giro 3 e la pagina dice perché.
  test("/recruiting/matching è spenta e dice perché", async ({ page }) => {
    await attendiPaginaSpenta(page, "/recruiting/matching", "COMPATIBILI_DI_ALTRI");
  });

  test("un team si apre e mostra i suoi componenti", async ({ page }) => {
    await page.goto("/organization/teams");
    // RTL ha i team derivati dalla struttura (WS-4 R1b): il mandato HR li vede tutti.
    const apri = page.getByTestId("team-row-open").first();
    await expect(apri).toBeVisible({ timeout: 30_000 });
    await apri.click();
    await expect(page.getByTestId("team-members").or(page.getByText(/non ha componenti|has no members/))).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("pagine mancanti della barra, gruppo 2 — senza permesso", () => {
  test.use({ storageState: storageStateFor("outsider") });

  for (const rotta of ["/scenarios"] as const) {
    test(`${rotta} non ha la voce e la guardia nega la pagina`, async ({ page }) => {
      await page.goto(rotta);
      await expect(page.getByTestId("page-no-access")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(`nav a[href="${rotta}"]`)).toHaveCount(0);
    });
  }
});
