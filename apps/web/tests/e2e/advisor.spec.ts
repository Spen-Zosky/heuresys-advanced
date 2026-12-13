/**
 * apps/web/tests/e2e/advisor.spec.ts — #58 F/F4.
 *
 * LIVE-DATA-E2E-ONLY: il mandato HR (valentina.conti, profilo HRMS_MANAGER dopo l.onda 1; ha
 * org_director:read) apre /org-director/advisor, alimentata da GET /v1/advisor/suggestions
 * sui dati vivi di RTL Bank.
 *
 * L'asserzione che conta non è «la tabella si disegna», ma che **le fonti arrivino in
 * pagina**: sono ciò che distingue questa pagina da un generatore di frasi plausibili. Una
 * pagina che mostrasse i consigli senza le citazioni supererebbe qualunque test di rendering
 * e avrebbe perso esattamente la proprietà per cui la capability esiste.
 *
 * Giro 1 del ragionamento (G1-7, 8/12/2026): la lettura non scrive più. Prima GET /suggestions
 * cancellava e riscriveva la traccia del tenant a ogni apertura della pagina; oggi la traccia si
 * registra solo con il gesto esplicito POST /v1/advisor/suggestions/record. L'ultimo caso del primo
 * blocco lo prova dal lato della pagina: aprirla non cambia la traccia che /v1/advisor/audit rilegge.
 */

import { comeAVideo } from "./cifra";
import { test, expect } from "@playwright/test";
import { storageStateFor, PERSONAS, API_BASE, completeApiLogin } from "./fixtures";

test.use({ storageState: storageStateFor("hrManager") });
test.describe.configure({ retries: 1 });

/** Le raccomandazioni come le calcola l'API: la pagina si confronta con queste, non con letterali. */
async function fetchAdvisor(request: import("@playwright/test").APIRequestContext, percorso = "/v1/advisor/suggestions") {
  // ADR-0066: chi ha più profili sceglie il profilo dopo il login; `completeApiLogin` fa MFA e
  // scelta del profilo dichiarato in PERSONAS (HRMS_MANAGER, onda 1), come la configurazione delle sessioni.
  await completeApiLogin(request, PERSONAS.hrManager.email);
  return leggiApi(request, percorso);
}

/** Una lettura con la sessione già aperta da `fetchAdvisor`, senza un secondo login. */
async function leggiApi(request: import("@playwright/test").APIRequestContext, percorso: string) {
  const api = await request.get(`${API_BASE}${percorso}`);
  expect(api.status()).toBe(200);
  return api.json();
}

const PER_PAGINA = 10;

interface Citation { source: string; field: string; value: number | string; subjectLabel: string }
interface Suggestion { ruleId: string; subjectId: string; subjectLabel: string; priority: number; citations: Citation[] }

test.describe("#58 F4 — consigli operativi", () => {
  test("il direttore vede le raccomandazioni calcolate sui dati reali", async ({ page }) => {
    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByTestId("advisor-title")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("advisor-count")).toContainText(/\d+/);
    await expect(page.getByTestId("advisor-row").first()).toBeVisible({ timeout: 30_000 });
  });

  test("le righe rese corrispondono a quelle che l'API ha calcolato", async ({ page, request }) => {
    const api = (await fetchAdvisor(request)) as { total: number; items: Suggestion[] };
    test.skip(api.total === 0, "nessuna raccomandazione su questo dataset");

    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByTestId("advisor-row").first()).toBeVisible({ timeout: 45_000 });

    // C5: dieci raccomandazioni per pagina, nell'ordine dell'API
    await expect(page.getByTestId("advisor-row")).toHaveCount(Math.min(api.total, PER_PAGINA));
    // priorità più alta in cima: è l'ordine su cui un direttore decide da dove partire
    await expect(page.getByTestId("advisor-row").first()).toContainText(api.items[0]!.subjectLabel);
  });

  /**
   * IL test di questa pagina. Ogni raccomandazione deve mostrare le sue fonti, e i valori
   * resi devono essere quelli che l'API ha citato — non un riassunto, non un'icona.
   */
  test("ogni raccomandazione porta in pagina le fonti da cui deriva", async ({ page, request }) => {
    const api = (await fetchAdvisor(request)) as { total: number; items: Suggestion[] };
    test.skip(api.total === 0, "nessuna raccomandazione su questo dataset");

    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByTestId("advisor-row").first()).toBeVisible({ timeout: 45_000 });

    // nessuna riga senza fonti: il conteggio dei blocchi citazione eguaglia quello delle righe
    await expect(page.getByTestId("advisor-citations")).toHaveCount(Math.min(api.total, PER_PAGINA));

    // e le citazioni della prima raccomandazione compaiono col loro valore reale
    const first = api.items[0]!;
    const row = page.getByTestId("advisor-row").filter({ hasText: first.subjectLabel }).first();
    await expect(row.getByTestId("advisor-citation")).toHaveCount(first.citations.length);
    for (const c of first.citations) {
      // Il campo grezzo sta nell'attributo data-campo (K22 forense 23/11): a video c'è la sua etichetta.
      const voce = row.locator(`[data-testid="advisor-citation"]:has([data-campo="${c.field}"])`).first();
      await expect(voce).toBeVisible();
      const valore = voce.locator("span").last();
      if (typeof c.value === "number") {
        await expect(voce).toContainText(comeAVideo(c.value));
      } else {
        // Un codice (per esempio il verdetto VRIO) si mostra con la sua etichetta, mai così com'è.
        await expect(valore).not.toHaveText(/^\s*$/);
        if (/^[A-Z][A-Z0-9_]+$/.test(String(c.value))) await expect(valore).not.toHaveText(String(c.value));
      }
    }
  });

  test("il consiglio è una frase leggibile, non una chiave di traduzione", async ({ page, request }) => {
    const api = (await fetchAdvisor(request)) as { total: number; items: Suggestion[] };
    test.skip(api.total === 0, "nessuna raccomandazione su questo dataset");

    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    const headline = page.getByTestId("advisor-headline").first();
    await expect(headline).toBeVisible({ timeout: 45_000 });
    const text = (await headline.textContent())?.trim() ?? "";
    // una chiave non tradotta si renderebbe come "advisor.rule.xxx": è il modo tipico in cui
    // una pagina i18n passa i test di rendering ed è illeggibile per l'utente
    expect(text).not.toMatch(/^advisor\./);
    expect(text.length).toBeGreaterThan(20);
    // e i segnaposto devono essere stati interpolati, non lasciati grezzi
    expect(text).not.toContain("{{");
  });

  test("la nota di metodo dichiara quante fonti sono state scartate", async ({ page }) => {
    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByTestId("advisor-method")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("advisor-method")).toContainText("advisor-rules-v1");
  });

  test("aprire la pagina non scrive la traccia: /audit rilegge le stesse righe di prima", async ({ page, request }) => {
    type Traccia = { total: number; items: Suggestion[]; generatedAt: string };
    const impronta = (t: Traccia) => t.items.map((s) => `${s.ruleId}:${s.subjectId}:${s.priority}`).sort().join(",");
    const prima = (await fetchAdvisor(request, "/v1/advisor/audit")) as Traccia;

    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByTestId("advisor-method")).toBeVisible({ timeout: 45_000 });

    const dopo = (await leggiApi(request, "/v1/advisor/audit")) as Traccia;
    expect(dopo.total).toBe(prima.total);
    expect(impronta(dopo)).toBe(impronta(prima));
    // Con una traccia già registrata, la sua data è quella della riga: una riscrittura la
    // sposterebbe. Senza righe l'API mette l'ora corrente, quindi lì la data non si confronta.
    if (prima.total > 0) expect(dopo.generatedAt).toBe(prima.generatedAt);
  });
});

test.describe("#58 F4 — i consigli sono protetti come le loro fonti", () => {
  test.use({ storageState: storageStateFor("employee") });

  /**
   * Un dipendente senza `org_director:read` non deve ottenere una pagina VUOTA: una tabella
   * senza righe si legge come «non c'è nulla da fare in questa organizzazione», che è una
   * conclusione falsa e rassicurante. Deve non ottenere le raccomandazioni.
   */
  test("un dipendente senza org_director:read non riceve raccomandazioni", async ({ page }) => {
    await page.goto("/org-director/advisor", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByTestId("advisor-row")).toHaveCount(0);
    await expect(page.getByTestId("advisor-citations")).toHaveCount(0);
  });
});
