/**
 * apps/web/tests/e2e/me-pages.spec.ts
 *
 * Live-data E2E for all 10 ESS pages under /me/* — each page calls a real
 * /v1/me/* endpoint and asserts the response renders. Uses storageState
 * for the employee persona (tommaso.fiore, USER role, primary assignment to a
 * real POS-* position in RTL_BANK tenant — rebuilt from legacy).
 */

import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.use({ storageState: storageStateFor("employee") });

test.describe("MVP-2a ESS pages — live data", () => {
  test("/me/profile loads + saves a no-op PATCH", async ({ page }) => {
    await page.goto("/me/profile");
    await expect(page.getByTestId("me-profile-page")).toBeVisible();
    await expect(page.getByTestId("me-profile-email")).toContainText("tommaso.fiore@rtl-bank.org");
    await expect(page.getByTestId("profile-displayName")).toBeVisible();

    // Trigger a mutation by touching the displayName field (toggle a suffix)
    const dn = page.getByTestId("profile-displayName");
    const initial = await dn.inputValue();
    await dn.fill(`${initial}`);
    // Force submit by appending and removing a char so isDirty becomes true.
    await dn.fill(`${initial} `);
    await dn.fill(initial);
    // displayName equals initial — isDirty resolves to false; skip submit.
    // Test that GET works (form rendered) and PATCH endpoint exists by hitting:
    const patchResp = await page.request.patch("/api/v1/me/profile", {
      headers: { "x-csrf-token": await page.evaluate(() => {
        const m = document.cookie.match(/(?:^|; )hrx_csrf=([^;]*)/);
        return m && m[1] ? decodeURIComponent(m[1]) : "";
      })},
      data: { displayName: initial },
    });
    expect(patchResp.status()).toBe(200);
  });

  test("/me/positions shows the employee's real primary assignment", async ({ page }) => {
    await page.goto("/me/positions");
    await expect(page.getByTestId("me-positions-page")).toBeVisible();
    await expect(page.getByTestId("me-positions-count")).toContainText(/\d+\s+assegnazioni/);
    const rows = page.getByTestId("me-position-row");
    await expect(rows.first()).toBeVisible();
    // R2/C1 (D2-10): il codice della posizione non è più la prima colonna, sta nel dettaglio della
    // riga. La riga si confronta con ciò che l'API restituisce, non con un letterale: il primo titolo.
    const api = (await (await page.request.get("/api/v1/me/positions")).json()) as { items: { positionTitle: string }[] };
    expect(api.items.length).toBeGreaterThan(0);
    await expect(rows.first()).toContainText(api.items[0]!.positionTitle);
  });

  test("/me/skills renders (empty state OK if no evidence yet)", async ({ page }) => {
    await page.goto("/me/skills");
    await expect(page.getByTestId("me-skills-page")).toBeVisible();
    // #46 D1: the count badge now counts POSSESSION rows (sys_user_skills), not evidence
    await expect(page.getByTestId("me-skills-count")).toContainText(/\d+\s+skill/);
  });

  test("/me/learning renders (empty or with rows)", async ({ page }) => {
    await page.goto("/me/learning");
    await expect(page.getByTestId("me-learning-page")).toBeVisible();
    await expect(page.getByTestId("me-learning-count")).toContainText(/\d+\s+assegnazioni/);

    // La pagina mostrava quattro colonne su cinque vuote perche' leggeva campi
    // che l'API non ha mai restituito, e nessuno se ne accorgeva: asserire solo
    // "la pagina si vede" non prova che ci sia scritto qualcosa. Qui si pretende
    // che la prima riga porti davvero un NOME di corso e una data di iscrizione.
    const righe = page.getByTestId("me-learning-row");
    if ((await righe.count()) > 0) {
      const prima = righe.first();
      await expect(prima.locator("td").first()).not.toHaveText(/^\s*(—)?\s*$/);
      // F-1 (L6): la data e' nella forma della lingua (gg/mm/aaaa), non piu' ISO.
      await expect(prima.locator("td").nth(3)).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
    }
  });

  test("/me/gaps renders", async ({ page }) => {
    await page.goto("/me/gaps");
    await expect(page.getByTestId("me-gaps-page")).toBeVisible();
    await expect(page.getByTestId("me-gaps-count")).toContainText(/\d+\s+apert[oi]/);
  });

  test("/me/kpis renders", async ({ page }) => {
    await page.goto("/me/kpis");
    await expect(page.getByTestId("me-kpis-page")).toBeVisible();
    await expect(page.getByTestId("me-kpis-count")).toContainText(/\d+\s+obiettiv[oi]/);
  });

  test("/me/career renders", async ({ page }) => {
    await page.goto("/me/career");
    await expect(page.getByTestId("me-career-page")).toBeVisible();
    // S1011 F3b turned the page into sub-tabs (no count badge since then) —
    // assert the current contract: the Obiettivi tab renders real goal data.
    await expect(page.getByTestId("career-tab-obiettivi")).toBeVisible();
    await expect(page.getByTestId("career-goal-status")).toBeVisible({ timeout: 15_000 });
  });

  test("/me/certifications renders", async ({ page }) => {
    await page.goto("/me/certifications");
    await expect(page.getByTestId("me-certifications-page")).toBeVisible();
    await expect(page.getByTestId("me-certifications-count")).toContainText(/\d+\s+certificazioni/);
  });

  test("/me/documents renders (live-list, may be empty)", async ({ page }) => {
    await page.goto("/me/documents");
    await expect(page.getByTestId("me-documents-page")).toBeVisible();
    await expect(page.getByTestId("me-documents-count")).toContainText(/\d+\s+documenti/);
  });

  test("/me/inbox renders", async ({ page }) => {
    await page.goto("/me/inbox");
    await expect(page.getByTestId("me-inbox-page")).toBeVisible();
    await expect(page.getByTestId("me-inbox-count")).toContainText(/\d+\s+notifiche/);
  });

  test("/me/matching: occupazioni spente, posizioni e ruoli dal vivo", async ({ page }) => {
    // Giro 1 del ragionamento (8/12/2026, scelta B di Enzo): le occupazioni del catalogo europeo
    // non sono più una proposta di carriera. Prima qui si pretendevano il conteggio delle
    // occupazioni e le righe con l'affinità; oggi la rotta risponde 410 e la sezione mostra lo
    // stato spento OCCUPAZIONI_COMPATIBILI, senza conteggio né righe.
    const occ = await page.request.get("/api/v1/matching/me/occupations");
    expect(occ.status()).toBe(410);
    expect(((await occ.json()) as { error?: { code?: string } }).error?.code).toBe("JUDGMENT_SWITCHED_OFF");

    await page.goto("/me/matching");
    await expect(page.getByTestId("me-matching-page")).toBeVisible();
    await expect(page.getByTestId("me-matching-title")).toBeVisible();
    const spento = page.locator('[data-testid="stato-spento"][data-giudizio="OCCUPAZIONI_COMPATIBILI"]');
    await expect(spento).toBeVisible();
    await expect(spento).not.toContainText("giudizioSpento.");
    await expect(page.getByTestId("me-matching-count")).toHaveCount(0);
    await expect(page.getByTestId("me-match-row")).toHaveCount(0);
    await expect(page.getByTestId("me-matching-empty")).toHaveCount(0);

    // AI ②·Fase 3: the positions panel is fed by GET /v1/matching/me/positions.
    // tommaso's profile + RTL_BANK positions (all have a job_role embedding) → live matches.
    await expect(page.getByTestId("me-matching-positions")).toBeVisible();
    const posRows = page.getByTestId("me-position-row");
    await expect(posRows.first()).toBeVisible();
    await expect(posRows.first()).toContainText(/%/);

    // AI ②·Fase 2: the job-roles panel is fed by GET /v1/matching/me/job-roles.
    // tommaso's profile is cosine-ranked vs the live sys_job_role_embeddings catalog → live matches.
    await expect(page.getByTestId("me-matching-job-roles")).toBeVisible();
    const roleRows = page.getByTestId("me-job-role-row");
    await expect(roleRows.first()).toBeVisible();
    await expect(roleRows.first()).toContainText(/%/);
  });
});
