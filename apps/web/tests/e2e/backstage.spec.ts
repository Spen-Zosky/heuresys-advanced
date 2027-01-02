/**
 * apps/web/tests/e2e/backstage.spec.ts — il Backstage, l'organizzazione ghost (ADR-0063 D2, G1).
 *
 * Dati vivi, login reale del Responsabile della direzione HR di RTL (HRMS_MANAGER): l'elenco ha lo stesso numero dell'API, l'albero
 * si apre adattato e il doppio clic su un riquadro apre la scheda a cascata, la deriva coincide con
 * l'API, e la guida (i) si apre con le sue infografiche disegnate.
 */
import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.use({ storageState: storageStateFor("hrManager") });

interface G { ghostUnitId: string; sourceUnitId: string | null; name: string; level: number }

test.describe("Backstage — dati vivi", () => {
  test("elenco, albero con la scheda a cascata, deriva", async ({ page, request }) => {
    const api = await request.get("/api/v1/ghost-units");
    expect(api.ok()).toBeTruthy();
    const body = (await api.json()) as { items: G[]; total: number };
    const deriva = (await (await request.get("/api/v1/ghost-units/deriva")).json()) as { total: number };
    await page.goto("/organization/backstage");
    await expect(page.getByTestId("backstage-page")).toBeVisible();
    if (body.total === 0) {
      await expect(page.getByTestId("backstage-vuoto")).toBeVisible();
      return;
    }
    await expect(page.getByTestId("backstage")).toBeVisible();
    // Il Responsabile HRMS vede per prima la scheda Cockpit: l'albero si apre dalla sua scheda.
    await page.getByTestId("scheda-albero").click();
    // La società è l'etichetta del disegno, non un riquadro (regola degli organigrammi): il primo
    // riquadro unisce il vertice e la Direzione Generale, e il doppio clic apre il vertice ghost.
    const riquadri = page.getByTestId("backstage-albero-area").locator("g[data-unita][role=button]");
    const vertice = body.items.find((g) => g.level === 0)!;
    await riquadri.first().dblclick();
    await expect(page.getByTestId("scheda-ghost").getByRole("heading", { name: vertice.name, exact: true })).toBeVisible();
    await page.getByTestId("scheda-ghost-chiudi").click();
    await expect(page.getByTestId("scheda-ghost")).toHaveCount(0);
    // Un riquadro sotto il vertice apre la sua unità del Backstage.
    const secondo = riquadri.nth(1);
    const id = await secondo.getAttribute("data-unita");
    const unita = body.items.find((g) => g.sourceUnitId === id);
    expect(unita, `il riquadro ${id} è un'unità del Backstage`).toBeTruthy();
    await secondo.dblclick();
    await expect(page.getByTestId("scheda-ghost").getByRole("heading", { name: unita!.name, exact: true })).toBeVisible();
    await page.getByTestId("scheda-ghost-chiudi").click();

    await page.getByTestId("scheda-elenco").click();
    await expect(page.getByTestId("backstage-riga")).toHaveCount(body.total);

    await page.getByTestId("scheda-deriva").click();
    if (deriva.total === 0) await expect(page.getByTestId("backstage-deriva-vuota")).toBeVisible();
    else await expect(page.getByTestId("backstage-deriva-riga")).toHaveCount(deriva.total);
  });

  test("la guida si apre dalla (i) con le infografiche", async ({ page }) => {
    await page.goto("/organization/backstage");
    await page.getByTestId("backstage-guida-apri").click();
    const guida = page.getByTestId("backstage-guida");
    await expect(guida).toBeVisible();
    await expect(guida.getByTestId("backstage-guida-diagramma")).toHaveCount(2);
    // Visibile non basta: un SVG non valido come XML resta un'icona rotta con il testo alternativo.
    // Ogni infografica deve essere davvero disegnata, cioè caricata con una larghezza propria.
    const immagini = guida.locator("[data-testid=backstage-guida-diagramma] img");
    await expect(immagini).toHaveCount(2, { timeout: 15_000 });
    for (let i = 0; i < 2; i++) {
      await expect
        .poll(() => immagini.nth(i).evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth), { timeout: 15_000 })
        .toBeGreaterThan(0);
      // Il disegno ha linee scure su fondo trasparente: il fondo dell'immagine stessa (non del
      // contenitore) deve essere bianco, altrimenti nel tema scuro le frecce spariscono.
      expect(await immagini.nth(i).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
    }
  });
});

test.describe("Backstage — il cockpit, in prova", () => {
  test.describe("il mandato di piattaforma, che lo approva", () => {
    test.use({ storageState: storageStateFor("platformAdmin") });
    test("la vista Oggi ha gli strumenti del catalogo e i valori dell'API", async ({ page, request }) => {
      await page.goto("/organization/backstage");
      await expect(page.getByTestId("backstage")).toBeVisible();
      const tenantId = await page.getByTestId("backstage-cliente").inputValue();
      const api = await request.get(`/api/v1/cockpit/oggi?tenantId=${tenantId}`);
      expect(api.ok()).toBeTruthy();
      const body = (await api.json()) as { total: number; computedCount: number; items: { code: string; isPrimary: boolean; value: number | null }[] };
      await page.getByTestId("scheda-cockpit").click();
      await expect(page.getByTestId("cockpit")).toBeVisible();
      await expect(page.getByTestId("cockpit-prova")).toBeVisible();
      await expect(page.getByTestId("cockpit-riga")).toHaveCount(body.total);
      const principali = body.items.filter((i) => i.isPrimary);
      await expect(page.getByTestId("cockpit-strumento")).toHaveCount(principali.length);
      // Ogni strumento principale apre la sua scheda con la definizione.
      await page.getByTestId("cockpit-strumento").first().click();
      await expect(page.getByTestId("cockpit-scheda")).toBeVisible();
    });

    test("i cockpit dei ruoli: una riga per ruolo ghost, lo stato dell'API e le decisioni con la conferma", async ({ page, request }) => {
      await page.goto("/organization/backstage");
      await expect(page.getByTestId("backstage")).toBeVisible();
      const tenantId = await page.getByTestId("backstage-cliente").inputValue();
      const api = await request.get(`/api/v1/cockpit/ruoli?tenantId=${tenantId}`);
      expect(api.ok()).toBeTruthy();
      const body = (await api.json()) as { total: number; canDecide: boolean; items: { status: string }[] };
      expect(body.canDecide).toBe(true);
      await page.getByTestId("scheda-cockpit").click();
      await expect(page.getByTestId("cockpit-ruoli")).toBeVisible();
      await expect(page.getByTestId("cockpit-ruolo")).toHaveCount(body.total);
      // Le decisioni si aprono con una conferma; qui si annulla, così la prova non cambia lo stato.
      const decidibili = body.items.filter((i) => ["PROTOTIPO", "IN_PROVA", "APPROVATO"].includes(i.status)).length;
      if (decidibili > 0) {
        await page.getByTestId("cockpit-ruolo-RITIRA").first().click();
        await expect(page.getByTestId("cockpit-ruolo-conferma")).toBeVisible();
        await page.getByRole("button", { name: /Annulla|Cancel/ }).click();
        await expect(page.getByTestId("cockpit-ruolo-conferma")).toHaveCount(0);
      }
    });

    test("il cockpit di un ruolo si apre dall'elenco, con i suoi strumenti, i suoi obiettivi e «come lo vede»", async ({ page, request }) => {
      await page.goto("/organization/backstage");
      await expect(page.getByTestId("backstage")).toBeVisible();
      const tenantId = await page.getByTestId("backstage-cliente").inputValue();
      await page.getByTestId("scheda-cockpit").click();
      await expect(page.getByTestId("cockpit-ruoli")).toBeVisible();
      const apri = page.getByTestId("cockpit-ruolo-apri");
      if ((await apri.count()) === 0) return;
      const ghost = await apri.first().getAttribute("data-ghost");
      expect(ghost).toBeTruthy();
      const api = await request.get(`/api/v1/cockpit/oggi?tenantId=${tenantId}&ghost=${encodeURIComponent(ghost ?? "")}`);
      expect(api.ok()).toBeTruthy();
      const body = (await api.json()) as {
        items: unknown[]; unitKpis: { isPrimary: boolean }[];
        ghost: { scoped: boolean; holders: { userId: string }[] } | null;
      };
      await apri.first().click();
      await expect(page.getByTestId("cockpit")).toHaveAttribute("data-ghost", ghost ?? "");
      await expect(page.getByTestId("cockpit-ruolo-aperto")).toHaveCount(1);
      await expect(page.getByTestId("cockpit-riga")).toHaveCount(body.items.length);
      await expect(page.getByTestId("cockpit-obiettivo")).toHaveCount(body.unitKpis.length);
      await expect(page.getByTestId("cockpit-obiettivo-principale")).toHaveCount(body.unitKpis.filter((k) => k.isPrimary).length);
      if (body.unitKpis.length > 0) {
        await page.getByTestId("cockpit-obiettivo").first().click();
        await expect(page.getByTestId("cockpit-scheda-obiettivo")).toBeVisible();
        await page.keyboard.press("Escape");
      }
      if (body.ghost?.scoped && body.ghost.holders.length > 0) {
        const scelta = page.getByTestId("cockpit-come-lo-vede");
        await scelta.selectOption(body.ghost.holders[0]!.userId);
        await expect(page.getByTestId("cockpit-visto-da")).toBeVisible();
      }
      await page.getByTestId("cockpit-torna").click();
      await expect(page.getByTestId("cockpit")).toHaveAttribute("data-ghost", "");
    });
  });

  // Enzo, 2026-12-01: il Responsabile HRMS vede il cockpit (anche in prova); approvare, rimettere
  // in prova e ritirare restano a chi ha cockpit:approve.
  test.describe("HRMS_MANAGER, che lo legge e non lo decide", () => {
    test.use({ storageState: storageStateFor("hrManager") });
    test("vede la scheda del cockpit, senza le decisioni", async ({ page, request }) => {
      await page.goto("/organization/backstage");
      await expect(page.getByTestId("backstage")).toBeVisible();
      // Un solo tenant: niente scelta del cliente, l'API legge il tenant della persona.
      const api = await request.get("/api/v1/cockpit/ruoli");
      expect(api.ok()).toBeTruthy();
      const body = (await api.json()) as { total: number; canDecide: boolean };
      expect(body.canDecide).toBe(false);
      await page.getByTestId("scheda-cockpit").click();
      await expect(page.getByTestId("cockpit")).toBeVisible();
      await expect(page.getByTestId("cockpit-ruolo")).toHaveCount(body.total);
      await expect(page.getByTestId("cockpit-ruolo-RITIRA")).toHaveCount(0);
    });
  });
});
