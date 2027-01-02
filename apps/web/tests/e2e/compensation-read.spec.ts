/**
 * apps/web/tests/e2e/compensation-read.spec.ts — A/L7 (#32).
 * The six comp & reward read panels added to /compensation-intelligence, live over
 * /v1/compensation/{variable-pay,recommendations,bonus-pools,objective-reward-rules,
 * position-economic-weight,handoff-records}. PLATFORM_ADMIN (holds compensation_intelligence:read).
 * Org-scoping is proven at the API level by the integration suite; this asserts live render.
 */
import { test, expect } from "@playwright/test";
import { storageStateFor } from "./fixtures";

test.describe("compensation intelligence — comp & reward read panels (#32 A/L7)", () => {
  // ⚠ ATTORE CAMBIATO IL 2026-08-19 (#211 F3, famiglia ② del triage), e non e' un aggiustamento
  // di comodo: era `platformAdmin`, e con lui questi casi NON POSSONO passare — ne' devono.
  //
  // ADR-0032 (Enzo, 2026-08-04) dice che `PLATFORM_ADMIN` e' un mandato **tecnico**, non HR:
  // `COMPENSATION` ed `EVALUATION` gli arrivano **mascherati**. Il pannello del calcolo resta
  // quindi su «Caricamento…» e i testid del conto non compaiono. I test erano rimasti indietro
  // rispetto a quella decisione di due settimane, e il loro rosso accusava il prodotto di un
  // difetto che era invece il rispetto di una regola.
  //
  // Chi prova il CONTENUTO di un calcolo economico deve avere il mandato per vederlo:
  // `hrManager` (HRMS_MANAGER) e' il mandato HR per I20 (ADR-0067, 000560). Che al mandato tecnico i valori
  // restino trattenuti e' una prova a se', qui sotto — perche' quella e' la regola, non un
  // caso da evitare.
  test.use({ storageState: storageStateFor("hrManager") });

  test("renders the six dormant-data read panels over the live compensation tables", async ({ page }) => {
    await page.goto("/compensation-intelligence");
    await expect(page.getByTestId("compensation-page")).toBeVisible({ timeout: 30_000 });

    // C5 del piano interfaccia sistematica: un pannello per scheda, la scheda nell'indirizzo.
    for (const [scheda, panel] of [
      ["variabile", "comp-variable-pay-panel"], ["raccomandazioni", "comp-recommendation-panel"],
      ["fondi", "comp-bonus-pool-panel"], ["regole", "comp-objective-rule-panel"],
      ["pesi", "comp-position-weight-panel"], ["paghe", "comp-handoff-panel"],
    ] as const) {
      await page.goto(`/compensation-intelligence?scheda=${scheda}`);
      await expect(page.getByTestId(panel)).toBeVisible({ timeout: 20_000 });
    }

    // Live rows from populated tables: variable-pay + recommendations.
    await page.goto("/compensation-intelligence?scheda=variabile");
    await expect(page.getByTestId("comp-variable-pay-row").first()).toBeVisible({ timeout: 20_000 });
    await page.goto("/compensation-intelligence?scheda=raccomandazioni");
    await expect(page.getByTestId("comp-recommendation-row").first()).toBeVisible({ timeout: 20_000 });
  });

  /**
   * #37 (B2) — il pannello che spiega come si arriva al premio.
   *
   * L'importo da solo non dice se il premio sia erogabile: la valutazione mostra
   * la curva applicata, i cancelli e il fattore finale. Tutto viene dall'API su
   * un calcolo REALE del tenant, non da un esempio costruito.
   */
  test("the evaluation panel explains a real calculation", async ({ page }) => {
    await page.goto("/compensation-intelligence?scheda=variabile");
    await expect(page.getByTestId("comp-variable-pay-row").first()).toBeVisible({ timeout: 30_000 });

    await page.getByTestId("comp-evaluate-button").first().click();
    const panel = page.getByTestId("comp-evaluation-panel");
    await expect(panel).toBeVisible({ timeout: 20_000 });

    // Il periodo e l'importo in archivio arrivano dal calcolo vero.
    await expect(panel).toContainText(/\d{2}\/\d{2}\/\d{4}\s+→\s+\d{2}\/\d{2}\/\d{4}/);

    // Il verdetto sui cancelli c'e' sempre: o li elenca, o dice che non ce ne sono.
    await expect(page.getByTestId("comp-evaluation-gates")).toBeVisible();

    // Delle due l'una, e il pannello deve dire quale: o il calcolo dichiara una
    // curva e allora si vede la spiegazione del conto, o e' una riga importata
    // senza curva e allora il motivo va detto in chiaro. Un pannello che non
    // mostra ne' l'uno ne' l'altro fa fallire questa prova.
    const curva = page.getByTestId("comp-evaluation-curve");
    const nonValutabile = page.getByTestId("comp-evaluation-not-evaluable");
    const haCurva = await curva.count();
    if (haCurva > 0) {
      await expect(curva).toContainText(/Curva applicata:/);
      // la spiegazione del motore, non un'etichetta generica
      await expect(curva).toContainText(/raggiungimento/);
      await expect(page.getByTestId("comp-evaluation-final")).toContainText(/\d/);
    } else {
      await expect(nonValutabile).toBeVisible();
      await expect(nonValutabile).not.toBeEmpty();
    }

    await page.getByTestId("comp-evaluation-close").click();
    await expect(panel).toBeHidden();
  });


  /**
   * Il test precedente accetta entrambi i casi, perche' non decide l'ordine
   * delle righe. Questo invece CERCA un calcolo che dichiara una curva e
   * pretende di vederne il conto: se nessuna riga della prima pagina lo ha, il
   * test fallisce dicendo che la premessa non regge piu' — invece di passare
   * senza aver verificato nulla.
   */
  test("at least one real calculation shows the full payout reasoning", async ({ page }) => {
    await page.goto("/compensation-intelligence?scheda=variabile");
    await expect(page.getByTestId("comp-variable-pay-row").first()).toBeVisible({ timeout: 30_000 });

    const buttons = page.getByTestId("comp-evaluate-button");
    const n = await buttons.count();
    expect(n).toBeGreaterThan(0);

    let trovato = false;
    for (let i = 0; i < n && !trovato; i++) {
      await buttons.nth(i).click();
      await expect(page.getByTestId("comp-evaluation-panel")).toBeVisible({ timeout: 20_000 });
      // Il pannello e' visibile anche mentre carica: il verdetto sui cancelli
      // compare solo CON i dati, quindi e' il segnale che la risposta e'
      // arrivata. Senza questa attesa si leggerebbe un pannello vuoto e si
      // concluderebbe, a torto, che il calcolo non ha una curva.
      await expect(page.getByTestId("comp-evaluation-gates")).toBeVisible({ timeout: 20_000 });
      if ((await page.getByTestId("comp-evaluation-curve").count()) > 0) {
        const curva = page.getByTestId("comp-evaluation-curve");
        // La spiegazione del motore, con i parametri veri della curva.
        await expect(curva).toContainText(/Curva applicata:/);
        await expect(curva).toContainText(/raggiungimento\s+[\d.]+/);
        // e un fattore finale numerico
        await expect(page.getByTestId("comp-evaluation-final")).toContainText(/[\d.]+/);
        trovato = true;
      }
      await page.getByTestId("comp-evaluation-close").click();
    }
    expect(
      trovato,
      "Nessuno dei calcoli visibili dichiara una curva: la premessa del test non regge piu'",
    ).toBe(true);
  });

});

test.describe("ADR-0032 sul frontend: al mandato tecnico i valori economici non arrivano", () => {
  test.use({ storageState: storageStateFor("platformAdmin") });

  test("il pannello del calcolo non espone il conto a chi ha un mandato solo tecnico", async ({
    page,
  }) => {
    // Il complemento del caso sopra, e la ragione per cui il cambio di attore non e' una
    // scorciatoia: la stessa pagina, con lo stesso percorso, non deve consegnare i valori a
    // `PLATFORM_ADMIN`. Se un giorno li consegnasse, questo caso diventa rosso — ed e'
    // esattamente il rosso che si vuole vedere.
    await page.goto("/compensation-intelligence?scheda=variabile");
    await expect(page.getByTestId("comp-variable-pay-row").first()).toBeVisible({ timeout: 30_000 });

    await page.getByTestId("comp-evaluate-button").first().click();
    await expect(page.getByTestId("comp-evaluation-panel")).toBeVisible({ timeout: 20_000 });

    // ⚠ QUESTO CASO PRETENDEVA `comp-evaluation-gates` A ZERO, E CONTRADDICEVA LA DECISIONE
    // CHE DICHIARA DI PRESIDIARE (corretto S1088). ADR-0032 / #124 D3 dice l'opposto: al
    // mandato solo tecnico **restano** il ragionamento dei cancelli (categoriale, già
    // esposto da `/distribution`) e la curva citata; spariscono **i numeri**. Misurato sulla
    // risposta reale: `masked` porta `attainment, curveExplanation, curveFactor,
    // finalFactor, recordedAmountEur`, e i cancelli arrivano — 7 voci, decisione e
    // spiegazione presenti. Il caso misurava quindi la cosa sbagliata, e restava verde solo
    // perché la pagina si rompeva prima di arrivarci.
    //
    // 1. I CANCELLI CI SONO — e questa asserzione è ciò che rende il caso capace di fallire
    //    nel verso opposto: se un giorno il mascheramento si allargasse fino a togliere il
    //    ragionamento, qui diventerebbe rosso invece di passare in silenzio.
    await expect(page.getByTestId("comp-evaluation-gates")).toBeVisible();

    // 2. I NUMERI NO. `finalFactor` è mascherato, quindi la riga che lo mostra non esiste.
    await expect(page.getByTestId("comp-evaluation-final")).toHaveCount(0);

    // 3. E LA PAGINA NON DEVE ROMPERSI. È il guasto vero che questo caso ha scoperto: il
    //    pannello leggeva `finalFactor !== null` su un campo **assente** — `undefined !==
    //    null` è vero — e `.toFixed(4)` faceva scattare l'error boundary, cancellando
    //    l'intera sezione. Senza un'asserzione esplicita quel guasto tornerebbe invisibile,
    //    perché un pannello che non si apre e un pannello vuoto si somigliano.
    await expect(page.getByTestId("comp-evaluation-close")).toBeVisible();
  });
});
