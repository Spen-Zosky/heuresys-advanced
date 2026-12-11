/**
 * apps/web/tests/e2e/spenti.ts — le prove comuni dei giudizi SPENTI.
 *
 * Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md): rischio di uscita calcolato, prontezza
 * calcolata, previsioni, divario di competenze, occupazioni compatibili e compatibilità di un'altra
 * persona (voce G1-18) sono spenti per tutti
 * (`GIUDIZI_SPENTI` di @heuresys/shared). Le rotte API rispondono 410 `JUDGMENT_SWITCHED_OFF`; le
 * pagine che esistevano solo per quei giudizi mostrano `pagina-spenta` con lo `stato-spento` del
 * giudizio, e nessuna tabella; la barra laterale e le schede di sezione non le offrono più.
 *
 * Gli identificativi si scrivono qui come stringhe e non si importano da @heuresys/shared: la prova
 * deve accorgersi se la fonte unica cambia nome a un giudizio senza che la pagina segua.
 */
import { expect, type APIRequestContext, type Page } from "@playwright/test";

export type GiudizioSpento =
  | "RISCHIO_USCITA"
  | "PRONTEZZA_CALCOLATA"
  | "PREVISIONI"
  | "DIVARIO_COMPETENZE"
  | "OCCUPAZIONI_COMPATIBILI"
  | "COMPATIBILI_DI_ALTRI";

/** La rotta API del giudizio risponde 410 con il codice e il giudizio giusti (attraverso il proxy `/api`). */
export async function attendiRottaSpenta(request: APIRequestContext, percorso: string, giudizio: GiudizioSpento): Promise<void> {
  const r = await request.get(`/api${percorso}`);
  expect(r.status(), `${percorso} deve rispondere 410: il giudizio ${giudizio} è spento`).toBe(410);
  const b = (await r.json()) as { error?: { code?: string; details?: { spento?: string } } };
  expect(b.error?.code).toBe("JUDGMENT_SWITCHED_OFF");
  expect(b.error?.details?.spento).toBe(giudizio);
}

/**
 * La pagina mostra lo stato spento del giudizio, con il titolo e il motivo, e nessun dato: niente
 * tabella, niente righe, niente pulsante di ricalcolo. La voce non sta nella barra laterale.
 */
export async function attendiPaginaSpenta(page: Page, rotta: string, giudizio: GiudizioSpento): Promise<void> {
  await page.goto(rotta, { waitUntil: "domcontentloaded", timeout: 60_000 });
  expect(new URL(page.url()).pathname, `sessione morta: chiesta ${rotta}`).toBe(rotta);
  const pagina = page.getByTestId("pagina-spenta");
  await expect(pagina).toBeVisible({ timeout: 45_000 });
  const stato = pagina.getByTestId("stato-spento");
  await expect(stato).toHaveAttribute("data-giudizio", giudizio);
  await expect(stato).toHaveAttribute("data-stato", "spento");
  // Il titolo del giudizio è un h1 e dice «spento» o «spente»: la chiave tradotta, non il suo nome.
  await expect(stato.locator("h1")).toContainText(/spent[oae]/i);
  await expect(stato).not.toContainText("giudizioSpento.");
  await expect(page.locator("main table")).toHaveCount(0);
  // La barra laterale non offre la voce. Le schede di sezione sono escluse di proposito: la scheda
  // su cui si è resta visibile anche se spenta (section-tabs.tsx), e sparisce dalle altre pagine.
  // Si aspetta che la barra abbia le sue voci, o «nessuna voce» passerebbe anche a barra vuota.
  const barra = page.locator('nav:not([data-testid="section-tabs"])');
  await expect(barra.locator("a[href]").first()).toBeAttached({ timeout: 30_000 });
  await expect(barra.locator(`a[href="${rotta}"]`)).toHaveCount(0);
}

/** Su un'altra pagina della stessa sezione la scheda del giudizio spento non c'è. */
export async function attendiSchedaAssente(page: Page, rottaVicina: string, paginaVicina: string, rottaSpenta: string): Promise<void> {
  await page.goto(rottaVicina, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await expect(page.getByTestId(paginaVicina)).toBeVisible({ timeout: 45_000 });
  // La scheda spenta è tolta senza aspettare i permessi (PAGINE_SPENTE è statico): se ci fosse,
  // ci sarebbe già a pagina aperta.
  await expect(page.locator(`[data-testid="section-tabs"] a[href="${rottaSpenta}"]`)).toHaveCount(0);
}
