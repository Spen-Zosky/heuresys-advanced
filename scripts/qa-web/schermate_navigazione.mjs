#!/usr/bin/env node
/**
 * scripts/qa-web/schermate_navigazione.mjs — schermate della navigazione A + C in anteprima.
 *
 * Thread «Applicare la nuova navigazione a schede» (7/12/2026). Entra nell'anteprima con una
 * persona vera di RTL (la Responsabile HRMS) e fotografa le tre pagine della prova e il ritorno:
 * schede del sottogruppo, filo, scheda rapida della posizione, pagina piena con «Torna a».
 * Controlla anche ciò che non deve cambiare: nessuna pagina «non hai accesso», nessun errore in console.
 *
 * Uso (sulla VM, dalla copia dell'anteprima):
 *   RTL_PW=… node scripts/qa-web/schermate_navigazione.mjs [--base http://127.0.0.1:3023] [--out <cartella>]
 * La password si passa solo nella variabile d'ambiente: non si stampa e non si scrive.
 * Esce 1 se una pagina risponde «non hai accesso», se manca una riga di schede attesa o se
 * il ritorno non riporta indietro.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:3023");
const OUT = arg("--out", join(process.cwd(), "schermate-navigazione"));
const EMAIL = arg("--email", "valentina.conti@rtl-bank.org");
// Ruoli e permessi è del mandato tecnico (ADR-0067): la si guarda con l'amministratore del tenant.
const EMAIL_ADMIN = arg("--email-admin", "pietro.gallo@rtl-bank.org");
const PW = process.env.RTL_PW;
if (!PW) { console.error("manca RTL_PW"); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const esiti = [];
const nota = (ok, cosa) => { esiti.push({ ok, cosa }); console.log(`${ok ? "ok " : "NO "} ${cosa}`); };

const browser = await chromium.launch();
const errori = [];
let ctx, page;
async function entra(email, profilo) {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "it-IT" });
  page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errori.push(`${page.url()} ${m.text().slice(0, 200)}`); });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(PW);
  await page.getByTestId("login-submit").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });
  if (new URL(page.url()).pathname.startsWith("/scegli-profilo")) {
    const scelto = page.locator(`[data-testid^="profilo-${profilo}"]`).first();
    await (await scelto.count() ? scelto : page.locator('[data-testid^="profilo-"]').first()).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/scegli-profilo"), { timeout: 45_000 });
  }
}

async function foto(nome, rotta, attese = {}) {
  if (rotta) await page.goto(`${BASE}${rotta}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const negata = await page.getByTestId("page-no-access").count();
  nota(negata === 0, `${nome}: nessun «non hai accesso»`);
  if (attese.schede) {
    const hrefs = await page.getByTestId("section-tabs").locator("a").evaluateAll((as) => as.map((a) => (a.getAttribute("href") ?? "").split("?")[0]));
    nota(attese.schede.every((h) => hrefs.includes(h)), `${nome}: schede ${hrefs.join(" ")}`);
  }
  await page.screenshot({ path: join(OUT, `${nome}.png`), fullPage: false });
}

// 1. Ruoli e permessi: le schede sono il sottogruppo «Accessi» (amministratore del tenant, ADR-0067).
await entra(EMAIL_ADMIN, "TENANT_ADMIN");
await foto("1_ruoli_e_permessi", "/admin/roles", { schede: ["/admin/roles", "/admin/mfa-policy"] });
await entra(EMAIL, "HRMS_MANAGER");
// 2. Carriera e successione: le schede sono le voci di «Sviluppo».
await foto("2_carriera_e_successione", "/career-succession", { schede: ["/career-succession", "/talent-review"] });
// 3. Richieste di assunzione: schede della «Selezione», posizione nella scheda rapida, pagina piena con il ritorno.
await foto("3a_richieste_di_assunzione", "/recruiting/requisitions?scheda=elenco", { schede: ["/recruiting", "/recruiting/requisitions"] });
const rif = page.locator('[data-testid="requisition-row"] [data-riferimento="posizione"]').first();
if (await rif.count()) {
  await rif.click();
  await page.getByTestId("scheda-rapida").waitFor({ timeout: 15_000 });
  await foto("3b_posizione_nella_scheda_rapida", null);
  await page.getByTestId("scheda-rapida").getByRole("link", { name: /Apri la (pagina della )?posizione/ }).click();
  await page.waitForURL(/\/positions\/.+da=/, { timeout: 20_000 });
  await page.getByTestId("scheda-rapida").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
  nota(await page.getByTestId("scheda-rapida").count() === 0, "3c: la scheda rapida si chiude quando si segue il suo collegamento");
  const torna = page.getByTestId("torna-a");
  nota(await torna.count() === 1, "3c: la pagina della posizione mostra «Torna a»");
  await foto("3c_posizione_con_torna_a", null);
  await torna.click();
  await page.waitForURL(/\/recruiting\/requisitions/, { timeout: 20_000 });
  nota(true, "3d: «Torna a» riporta a Richieste di assunzione");
  await foto("3d_ritorno", null);
} else {
  nota(false, "3b: nessuna richiesta con una posizione da aprire (dato assente in anteprima)");
}
// 4. Le tre sezioni interne decise da Enzo.
await foto("4a_sezione_navigatore", "/tassonomie");
nota(page.url().includes("/skill-taxonomy?sezione=navigatore"), "4a: /tassonomie porta alla sezione Navigatore");
await foto("4b_sezione_lacune", "/gaps");
nota(page.url().includes("/skills?sezione=lacune") && (await page.getByTestId("gaps-page").count()) === 1, "4b: /gaps porta alle Lacune formative del Catalogo competenze");
await foto("4c_sezione_catalogo_kpi", "/kpis");
// 5. Il mio spazio: un collegamento verso un altro sottogruppo si apre nella finestra ampia, la barra resta.
await foto("5a_panoramica", "/me");
await page.getByTestId("me-rimando-valutazioni").getByRole("link").click();
await page.getByTestId("finestra-pagina").waitFor({ timeout: 15_000 });
await page.frameLocator('[data-testid="finestra-pagina-cornice"]').locator("[data-contenuto-pagina]").waitFor({ timeout: 30_000 });
nota(new URL(page.url()).pathname === "/me", "5b: la finestra si apre sopra la panoramica, l'indirizzo resta /me");
await foto("5b_valutazioni_nella_finestra", null);
await page.getByTestId("finestra-pagina-intera").click();
await page.waitForURL(/\/me\/performance.*da=/, { timeout: 20_000 });
nota(await page.getByTestId("torna-a").count() === 1, "5c: la pagina intera mostra «Torna a»");
await foto("5c_pagina_intera_con_torna_a", null);
await foto("5d_dati_personali_schede", "/me/profile");
nota(await page.getByTestId("profile-tab-documenti").count() === 0, "5d: niente scheda «Documenti» doppia nel profilo");
// 6. Telefono: le schede scorrono, il filo va a capo.
await page.setViewportSize({ width: 390, height: 844 });
await foto("6_telefono_carriera", "/career-succession");

await browser.close();
nota(errori.length === 0, `console senza errori (${errori.length})`);
writeFileSync(join(OUT, "esito.json"), JSON.stringify({ base: BASE, quando: new Date().toISOString(), esiti, errori }, null, 2));
process.exit(esiti.every((e) => e.ok) ? 0 : 1);
