/**
 * apps/web/tests/e2e/login-profilo-senza-401.spec.ts — ADR-0066 D2, il login di chi ha più profili.
 *
 * Il difetto (9/12/2026, anteprima :3023): per chi ha più profili la pagina di accesso, appena
 * ricevuto `role_selection_required`, faceva partire `GET /v1/me/permissions` e poi
 * `POST /v1/auth/refresh`, entrambi 401, prima ancora che la persona scegliesse il profilo. La
 * causa era la sonda «ho già una sessione?», che si riaccendeva col token CSRF arrivato dal login;
 * e su ogni 401 di una sessione ristretta il client tentava un rinnovo che non può riuscire.
 *
 * Qui si guarda la rete dall'apertura del login fino alla pagina iniziale: nessuna risposta 401
 * dall'API. Vale anche per chi, sul database del runner, ha un solo profilo (il login porta dritto
 * alla pagina iniziale): la stessa sonda si riaccendeva anche lì.
 *
 * Nessuno storageState: la pagina di accesso si guida da anonimi.
 */
import { test, expect, type Response } from "@playwright/test";
import { chooseProfileIfAsked, completeMfaIfChallenged, fillLoginForm, PERSONAS, passwordFor } from "./fixtures";

test.describe("ADR-0066 D2 /login — niente 401 prima del profilo attivo", () => {
  test("chi ha più profili arriva alla pagina iniziale senza nessun 401", async ({ page }) => {
    const persona = "hrManager" as const;
    const { email, expectedLandingPath } = PERSONAS[persona];

    const rifiutate: string[] = [];
    const sullaRete = (r: Response) => {
      if (r.status() !== 401) return;
      const url = new URL(r.url());
      if (url.pathname.startsWith("/api/")) rifiutate.push(`${r.request().method()} ${url.pathname}`);
    };
    page.on("response", sullaRete);

    await page.goto("/login");
    await fillLoginForm(page, email, passwordFor(email));
    await page.getByTestId("login-submit").click();
    await completeMfaIfChallenged(page, email);
    await chooseProfileIfAsked(page, persona);
    await page.waitForURL(`**${expectedLandingPath}`);
    // Le letture di sessione della pagina iniziale (identità, menu, permessi) devono essere finite.
    await page.getByTestId("nav-me").waitFor({ state: "visible", timeout: 45_000 });

    page.off("response", sullaRete);
    expect(rifiutate, "richieste rifiutate con 401 durante l'accesso").toEqual([]);
  });
});
