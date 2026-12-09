#!/usr/bin/env node
/**
 * scripts/qa-web/schermate_mia_posizione.mjs — prova dal vivo di «La mia posizione» (/me/org-chart).
 *
 * Thread «Rifare la pagina La mia posizione» (bozza C, Enzo 7/12/2026). Per ogni persona indicata entra
 * nell'anteprima, apre /me/org-chart e controlla che la pagina mostri solo la propria catena: una e una
 * sola unità propria in fondo alla catena delle unità, una e una sola posizione propria in fondo alla linea
 * di riporto, al più sei anelli di unità, nessun «non hai accesso», nessun rimando all'organigramma del
 * cliente; poi il doppio clic sulla propria unità apre la scheda. Fa una schermata per persona.
 *
 * Uso (sulla VM):
 *   RTL_PW=… node scripts/qa-web/schermate_mia_posizione.mjs --email a@x --email b@y [--base http://127.0.0.1:3023] [--out <cartella>]
 * La password si passa solo nella variabile d'ambiente: non si stampa e non si scrive.
 * Esce 1 se un controllo fallisce, 2 se mancano la password o le persone.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const tutti = (n) => process.argv.flatMap((a, i) => (a === n && process.argv[i + 1] ? [process.argv[i + 1]] : []));
const BASE = tutti("--base")[0] ?? "http://127.0.0.1:3023";
const OUT = tutti("--out")[0] ?? join(process.cwd(), "schermate-mia-posizione");
const PERSONE = tutti("--email");
const PW = process.env.RTL_PW;
if (!PW || !PERSONE.length) { console.error("servono RTL_PW e almeno un --email"); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const esiti = [];
const nota = (ok, cosa) => { esiti.push({ ok, cosa }); console.log(`${ok ? "ok " : "NO "} ${cosa}`); };
const browser = await chromium.launch();

for (const email of PERSONE) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "it-IT" });
  const page = await ctx.newPage();
  const errori = [];
  page.on("console", (m) => { if (m.type() === "error") errori.push(m.text().slice(0, 200)); });
  const chi = email.split("@")[0];
  try {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await page.getByTestId("login-email").fill(email);
    await page.getByTestId("login-password").fill(PW);
    await page.getByTestId("login-submit").click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });
    if (new URL(page.url()).pathname.startsWith("/scegli-profilo")) {
      await page.locator('[data-testid^="profilo-"]').first().click();
      await page.waitForURL((u) => !u.pathname.startsWith("/scegli-profilo"), { timeout: 45_000 });
    }
    await page.goto(`${BASE}/me/org-chart`, { waitUntil: "networkidle" });
    nota(new URL(page.url()).pathname === "/me/org-chart", `${chi}: resta su /me/org-chart (${new URL(page.url()).pathname})`);
    nota((await page.getByTestId("page-no-access").count()) === 0, `${chi}: nessun «non hai accesso»`);
    nota((await page.getByTestId("org-chart-page").count()) === 0, `${chi}: non è l'organigramma del cliente`);
    const vuoto = await page.getByTestId("mia-posizione-vuoto").count();
    if (vuoto) {
      nota(false, `${chi}: nessuna posizione attiva (stato vuoto): scegliere una persona con una posizione`);
    } else {
      await page.locator("[data-mia-unita]").first().waitFor({ timeout: 20_000 });
      const unita = await page.locator("[data-anello-unita] title").allTextContents();
      const riporti = await page.locator("[data-anello-posizione] title").allTextContents();
      nota((await page.locator("[data-mia-unita]").count()) === 1, `${chi}: una sola unità propria`);
      nota((await page.locator("[data-mia-posizione]").count()) === 1, `${chi}: una sola posizione propria`);
      nota(unita.length >= 1 && unita.length <= 6, `${chi}: catena delle unità di ${unita.length} anelli: ${unita.join(" > ")}`);
      nota(riporti.length >= 1, `${chi}: linea di riporto di ${riporti.length} posizioni: ${riporti.join(" > ")}`);
      const sintesi = (await page.getByTestId("mia-posizione-sintesi").innerText()).replace(/\s+/g, " ");
      console.log(`   sintesi: ${sintesi}`);
      await page.screenshot({ path: join(OUT, `${chi}.png`) });
      await page.locator("[data-mia-unita]").first().dblclick();
      const scheda = page.getByRole("dialog");
      nota(await scheda.isVisible({ timeout: 10_000 }).catch(() => false), `${chi}: il doppio clic sulla propria unità apre la scheda`);
      await page.screenshot({ path: join(OUT, `${chi}_scheda.png`) });
    }
    nota(errori.length === 0, `${chi}: nessun errore in console${errori.length ? `: ${errori.join(" | ")}` : ""}`);
  } catch (e) {
    nota(false, `${chi}: ${String(e).slice(0, 300)}`);
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, "esiti.json"), JSON.stringify({ base: BASE, quando: new Date().toISOString(), esiti }, null, 2));
const rossi = esiti.filter((x) => !x.ok).length;
console.log(rossi ? `ROSSO: ${rossi} controlli falliti` : `VERDE: ${esiti.length} controlli`);
process.exit(rossi ? 1 : 0);
