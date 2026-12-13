/**
 * apps/web/tests/e2e/interfacce-intelligenti.spec.ts
 *
 * Il controllo automatico del repertorio interfacce (docs/kb/xtras/INTERFACCE_INTELLIGENTI.md,
 * regole di Enzo del 10/11/2026). Apre le pagine con tabelle come persona con mandato HR di RTL (HRMS_MANAGER) o, per le pagine tecniche che il mandato HR non vede, come amministrazione del tenant o della piattaforma, e misura le
 * regole che una macchina sa vedere (vedi `interfacce-intelligenti.regole.ts`: R3, R4, R5).
 *
 * È un CRICCHETTO, non una fotografia. `interfacce-intelligenti.debiti.json` elenca, pagina per
 * pagina, i rilievi già noti: sono il lavoro dei blocchi di revisione ancora aperti. Il caso
 * diventa rosso quando una pagina mostra un rilievo che non è nel registro: un difetto nuovo, o
 * una pagina nuova nata senza le regole. Quando un rilievo del registro non si vede più, il caso
 * lo annota («debito-pagato») e il blocco che ha corretto la pagina accorcia il registro nella
 * stessa PR: non è rosso perché i dati del banco possono non contenere il valore che lo mostrava.
 * Il registro quindi può solo accorciarsi. Una pagina nuova con tabelle si aggiunge a PAGINE
 * con il registro vuoto: nasce già con le regole.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { storageStateFor } from "./fixtures";
import { misuraPagina } from "./interfacce-intelligenti.regole";

/** In ordine: il mandato HR prima, poi le amministrazioni tecniche (vedi il caso sotto). */
const PERSONE_DEL_CONTROLLO = ["hrManager", "tenantAdmin", "platformAdmin"] as const;

const DEBITI: Record<string, string[]> = JSON.parse(
  readFileSync(join(__dirname, "interfacce-intelligenti.debiti.json"), "utf8"),
).pagine;

const PAGINE = Object.keys(DEBITI);

test.describe("Repertorio interfacce intelligenti (R3, R4, R5) — cricchetto", () => {
  for (const route of PAGINE) {
    test(`${route} rispetta le regole o dichiara il suo debito`, async ({ browser }) => {
      // La pagina si misura con la prima persona del controllo che la vede: il mandato HR per le
      // pagine di contenuto, l'amministrazione del tenant o della piattaforma per quelle tecniche
      // (ADR-0067: TENANT_ADMIN è un mandato tecnico, HRMS_MANAGER non vede le pagine tecniche).
      let page: Page | null = null;
      const negate: string[] = [];
      for (const persona of PERSONE_DEL_CONTROLLO) {
        const ctx = await browser.newContext({ storageState: storageStateFor(persona) });
        const p = await ctx.newPage();
        await p.goto(route);
        expect(new URL(p.url()).pathname, `sessione morta (${persona}): chiesta ${route}`).toBe(route);
        // Si aspetta il contenuto, non la rete: una tabella con almeno una riga, o lo stato vuoto.
        // Una pagina di un giudizio spento (giro 1 del ragionamento, 8/12/2026: /analytics/predictions)
        // non ha tabelle: il suo contenuto è lo stato spento, e lo si aspetta come gli altri.
        await p
          .waitForFunction(
            () =>
              document.querySelector("main tbody tr") != null ||
              document.querySelector("[data-testid='page-no-access']") != null ||
              document.querySelector("[data-testid='pagina-spenta']") != null ||
              document.querySelector("[data-testid$='-empty']") != null,
            undefined,
            { timeout: 30_000 },
          )
          .catch(() => {});
        if ((await p.getByTestId("page-no-access").count()) === 0) {
          page = p;
          break;
        }
        negate.push(persona);
        await ctx.close();
      }
      // Una pagina negata a tutti non si misura: senza questo il caso passerebbe verde senza aver visto niente.
      expect(page, `${route}: nessuna persona del controllo ha accesso (${negate.join(", ")})`).not.toBeNull();
      if (!page) return;
      const misura = await page.evaluate(misuraPagina);
      const attesi = new Set(DEBITI[route] ?? []);
      const nuovi = misura.rilievi.filter((r) => !attesi.has(r));
      expect(
        nuovi,
        `${route}: rilievi nuovi ${JSON.stringify(nuovi)} (registro ${JSON.stringify([...attesi])}). ` +
          `Dettagli: ${misura.dettagli.join(" | ")}. Si corregge la pagina, non si allunga il registro.`,
      ).toEqual([]);
      const pagati = [...attesi].filter((r) => !misura.rilievi.includes(r as never));
      if (pagati.length > 0) {
        // Il debito è sparito: il blocco che ha corretto la pagina lo toglie dal registro.
        test.info().annotations.push({
          type: "debito-pagato",
          description: `${route}: ${pagati.join(", ")} non si vede più, togliere dal registro`,
        });
      }
      await page.context().close();
    });
  }
});
