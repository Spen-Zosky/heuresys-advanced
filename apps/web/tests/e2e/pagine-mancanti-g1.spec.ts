/**
 * apps/web/tests/e2e/pagine-mancanti-g1.spec.ts
 *
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1: le quattro pagine nate
 * per le voci della barra laterale approvata (Colloqui, Offerte, Previsioni, Livelli gerarchici).
 * Login reale. Con il mandato HR (valentina.conti) ogni pagina si apre con dati veri o con il suo
 * stato vuoto, mai con un errore, e la sua voce è nel menu. Il controllo negativo: chi non ha il
 * permesso (antonio.parisi, solo area personale) non ha la voce e la guardia gli nega la pagina,
 * invece di aprirla a metà con le letture in 403.
 *
 * Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md): le Previsioni sono SPENTE per tutti
 * (righe importate, in gran parte scadute, senza relazione con le valutazioni vere). La pagina non
 * mostra più tabella né stato vuoto ma lo stato spento PREVISIONI, e la voce non è più nel menu
 * nemmeno per il mandato HR: il suo caso esce dal ciclo comune e prova questo. Il controllo
 * negativo resta uguale per tutte e quattro.
 */
import { test, expect } from "@playwright/test";

import { storageStateFor } from "./fixtures";
import { attendiPaginaSpenta, attendiRottaSpenta } from "./spenti";

const PAGINE = [
  { rotta: "/recruiting/interviews", pagina: "interviews-page", contenuto: ["interviews-table", "interviews-empty"], errore: "interviews-error" },
  { rotta: "/recruiting/offers", pagina: "offers-page", contenuto: ["offers-table", "offers-empty"], errore: "offers-error" },
  {
    rotta: "/organization/hierarchy-levels",
    pagina: "hierarchy-levels-page",
    contenuto: ["hierarchy-levels-tile-levels", "hierarchy-levels-no-scale"],
    errore: "hierarchy-levels-error",
  },
] as const;

const PREVISIONI = "/analytics/predictions";

test.describe("pagine mancanti della barra, gruppo 1 — con il mandato HR", () => {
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

  test(`${PREVISIONI} mostra lo stato spento PREVISIONI e non ha più la voce`, async ({ page }) => {
    await attendiRottaSpenta(page.request, "/v1/predictions", "PREVISIONI");
    await attendiPaginaSpenta(page, PREVISIONI, "PREVISIONI");
    await expect(page.getByTestId("predictions-page")).toHaveCount(0);
    await expect(page.getByTestId("predictions-table")).toHaveCount(0);
    await expect(page.getByTestId("page-no-access")).toHaveCount(0);
  });

  // Navigazione A + C (7/12): le schede sono le voci del sottogruppo «Selezione esterna», e solo quelle.
  test("colloqui e offerte sono schede sorelle della selezione esterna", async ({ page }) => {
    await page.goto("/recruiting/interviews");
    await expect(page.getByTestId("section-tabs")).toBeVisible();
    await expect(page.getByTestId("section-tab-recruiting_offers")).toBeVisible();
    await expect(page.getByTestId("section-tab-recruiting_interviews")).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("section-tab-recruiting")).toHaveCount(0);
  });
});

test.describe("pagine mancanti della barra, gruppo 1 — senza permesso", () => {
  test.use({ storageState: storageStateFor("outsider") });

  for (const rotta of [...PAGINE.map((p) => p.rotta), PREVISIONI]) {
    test(`${rotta} non ha la voce e la guardia nega la pagina`, async ({ page }) => {
      await page.goto(rotta);
      await expect(page.getByTestId("page-no-access")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(`nav a[href="${rotta}"]`)).toHaveCount(0);
    });
  }
});
