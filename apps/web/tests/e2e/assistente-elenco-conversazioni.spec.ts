/**
 * apps/web/tests/e2e/assistente-elenco-conversazioni.spec.ts — l'elenco delle conversazioni
 * dell'assistente si mette in ordine (richiesta di Enzo del 2026-12-07, migrazione 000557).
 *
 * La persona (tenantAdmin) ha tre conversazioni create dall'API con la sua sessione. Nella finestra
 * dell'assistente: le sceglie con le caselle, prova «Seleziona tutto» e «Annulla selezione», ne
 * archivia due in blocco (spariscono dalle attive e compaiono fra le archiviate), ne ripristina una
 * dalla sua riga, ne elimina una con la conferma (annullare non elimina niente), e comprime e
 * riapre l'elenco. Ogni passo si rilegge dall'API. Le conversazioni rimaste si eliminano alla fine.
 *
 * La finestra dell'assistente esiste solo con NEXT_PUBLIC_ENABLE_AGENT_DEV=1: senza, la prova si salta.
 */
import { test, expect, type APIRequestContext } from "@playwright/test";
import { API_BASE, PERSONAS, storageStateFor, completeApiLogin, gotoAuthenticated } from "./fixtures";

const ASSISTENTE = process.env.NEXT_PUBLIC_ENABLE_AGENT_DEV === "1";

type Voce = { id: string; title: string; archivedAt: string | null };

async function elenco(request: APIRequestContext, archiviate: boolean): Promise<Voce[]> {
  const r = await request.get(`${API_BASE}/v1/agent-conversations${archiviate ? "?archiviate=true" : ""}`);
  expect(r.status()).toBe(200);
  return ((await r.json()) as { items: Voce[] }).items;
}

test.describe("000557 — archiviare, ripristinare ed eliminare le conversazioni", () => {
  test.use({ storageState: storageStateFor("tenantAdmin") });
  test.skip(!ASSISTENTE, "la finestra dell'assistente esiste solo con NEXT_PUBLIC_ENABLE_AGENT_DEV=1");
  test.setTimeout(120_000);

  test("caselle, azioni in blocco e singole, conferma dell'eliminazione, elenco compresso", async ({ page, request }) => {
    const { csrfToken } = await completeApiLogin(request, PERSONAS.tenantAdmin.email);
    const h = { "x-csrf-token": csrfToken };
    const marca = `e2e-elenco-${Date.now()}`;
    const ids: string[] = [];
    try {
      for (const n of [1, 2, 3]) {
        const r = await request.post(`${API_BASE}/v1/agent-conversations`, {
          headers: h,
          data: { agentCode: "assistente-hr", title: `${marca} ${n}` },
        });
        expect(r.status()).toBe(201);
        ids.push(((await r.json()) as { id: string }).id);
      }

      await gotoAuthenticated(page, "/content");
      await page.getByTestId("agente-launcher").click();
      await expect(page.getByTestId("agente-window")).toBeVisible();
      const lista = page.getByTestId("agente-attivita-list");
      const riga = (n: number) => lista.locator("li").filter({ hasText: `${marca} ${n}` });
      for (const n of [1, 2, 3]) await expect(riga(n)).toBeVisible();

      // Seleziona tutto e annulla selezione
      await page.getByTestId("agente-seleziona-tutto").click();
      await expect(page.getByTestId("agente-barra-selezione")).toBeVisible();
      await page.getByTestId("agente-barra-annulla").click();
      await expect(page.getByTestId("agente-barra-selezione")).toHaveCount(0);

      // Due in blocco: archivia
      await riga(1).getByTestId("agente-voce-scelta").click();
      await riga(2).getByTestId("agente-voce-scelta").click();
      await expect(page.getByTestId("agente-barra-selezione")).toContainText("2");
      await page.getByTestId("agente-barra-archivia").click();
      await expect(page.getByTestId("agente-gestione-ok")).toBeVisible();
      await expect(riga(1)).toHaveCount(0);
      await expect(riga(2)).toHaveCount(0);
      const archiviate = (await elenco(request, true)).map((v) => v.id);
      expect(archiviate).toEqual(expect.arrayContaining([ids[0], ids[1]]));

      // Fra le archiviate: ripristina la prima dalla sua riga
      await page.getByTestId("agente-vista-archiviate").click();
      await expect(riga(1)).toBeVisible();
      await riga(1).hover();
      await riga(1).getByTestId("agente-voce-archivia").click();
      await expect(riga(1)).toHaveCount(0);
      expect((await elenco(request, false)).map((v) => v.id)).toContain(ids[0]);

      // Elimina la seconda: annullare non elimina, confermare sì
      await riga(2).hover();
      await riga(2).getByTestId("agente-voce-elimina").click();
      await expect(page.getByTestId("agente-conferma-elimina")).toBeVisible();
      await page.getByTestId("agente-conferma-annulla").click();
      await expect(riga(2)).toBeVisible();
      await riga(2).getByTestId("agente-voce-elimina").click();
      await page.getByTestId("agente-conferma-si").click();
      await expect(riga(2)).toHaveCount(0);
      const tutte = [...(await elenco(request, false)), ...(await elenco(request, true))].map((v) => v.id);
      expect(tutte).not.toContain(ids[1]);

      // Comprimi e riapri l'elenco
      await page.getByTestId("agente-comprimi-elenco").click();
      await expect(lista).toHaveCount(0);
      await page.getByTestId("agente-espandi-elenco").click();
      await expect(page.getByTestId("agente-attivita-list")).toBeVisible();
    } finally {
      const resto = ids.filter(Boolean);
      if (resto.length > 0) {
        await request.post(`${API_BASE}/v1/agent-conversations/manage`, { headers: h, data: { azione: "ELIMINA", ids: resto } });
      }
    }
  });
});
