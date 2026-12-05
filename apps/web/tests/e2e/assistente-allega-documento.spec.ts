/**
 * apps/web/tests/e2e/assistente-allega-documento.spec.ts — piano del RAG voce R4b-2 (ADR-0065 D6).
 *
 * Un documento portato all'assistente: la persona (federica, che crea e modifica i contenuti)
 * sceglie un PDF dalla finestra dell'assistente, vede la scheda di conferma, annulla una prima
 * volta (niente viene creato), poi conferma. La pagina crea una bozza vera e le allega il file
 * con la sessione della persona; la prova rilegge la bozza dall'API: è `draft`, porta il PDF, e la
 * rotta del testo ne restituisce le pagine (o `extracted: false` se la macchina non ha pdftotext).
 * La risposta dell'assistente non si aspetta: dipende dal gateway e dal modello, e la bozza resta
 * bozza qualunque cosa risponda. La bozza si cancella alla fine.
 *
 * La finestra dell'assistente esiste solo con NEXT_PUBLIC_ENABLE_AGENT_DEV=1: senza, la prova si salta.
 */
import { test, expect } from "@playwright/test";
import { API_BASE, PERSONAS, storageStateFor, completeApiLogin, gotoAuthenticated } from "./fixtures";

const ASSISTENTE = process.env.NEXT_PUBLIC_ENABLE_AGENT_DEV === "1";

/** Un PDF minimo di una pagina con una riga di testo, costruito sul posto con gli offset giusti. */
function pdfMinimo(riga: string): Buffer {
  const flusso = `BT /F1 12 Tf 72 720 Td (${riga.replace(/[()\\]/g, "\\$&")}) Tj ET`;
  const oggetti = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${flusso.length} >>\nstream\n${flusso}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let corpo = "%PDF-1.4\n";
  const posizioni: number[] = [];
  oggetti.forEach((o, i) => {
    posizioni.push(corpo.length);
    corpo += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = corpo.length;
  corpo += `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n`;
  for (const p of posizioni) corpo += `${String(p).padStart(10, "0")} 00000 n \n`;
  corpo += `trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(corpo, "latin1");
}

test.describe("R4b-2 — un documento portato all'assistente resta bozza", () => {
  test.use({ storageState: storageStateFor("tenantAdmin") });
  test.skip(!ASSISTENTE, "la finestra dell'assistente esiste solo con NEXT_PUBLIC_ENABLE_AGENT_DEV=1");
  test.setTimeout(120_000);

  test("annulla non crea niente; conferma crea una bozza con il PDF allegato", async ({ page, request }) => {
    const { csrfToken } = await completeApiLogin(request, PERSONAS.tenantAdmin.email);
    const nome = `e2e-allega-${Date.now()}.pdf`;
    const file = { name: nome, mimeType: "application/pdf", buffer: pdfMinimo("Articolo 1. Regola di prova per la bozza.") };
    let documentId: string | null = null;

    try {
      await gotoAuthenticated(page, "/content");
      await page.getByTestId("agente-launcher").click();
      await expect(page.getByTestId("agente-window")).toBeVisible();

      // Annulla: la scheda si chiude e nessuna chiamata di creazione parte.
      let creazioni = 0;
      page.on("request", (r) => {
        if (r.method() === "POST" && /\/v1\/content$/.test(new URL(r.url()).pathname)) creazioni += 1;
      });
      await page.getByTestId("agente-allega-file").setInputFiles(file);
      await expect(page.getByTestId("agente-allega-scheda")).toContainText(nome);
      await page.getByTestId("agente-allega-scheda").getByRole("button", { name: /annulla|cancel/i }).click();
      await expect(page.getByTestId("agente-allega-scheda")).toHaveCount(0);
      expect(creazioni).toBe(0);

      // Conferma: la bozza nasce e il file le si allega, con la sessione della persona.
      await page.getByTestId("agente-allega-file").setInputFiles(file);
      const [creata, caricato] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && /\/v1\/content$/.test(new URL(r.url()).pathname)),
        page.waitForResponse((r) => r.request().method() === "POST" && /\/v1\/content\/[^/]+\/media$/.test(new URL(r.url()).pathname)),
        page.getByTestId("agente-allega-conferma").click(),
      ]);
      expect(creata.status()).toBe(200);
      expect(caricato.status()).toBe(201);
      documentId = ((await creata.json()) as { documentId: string }).documentId;
      const mediaId = ((await caricato.json()) as { mediaId: string }).mediaId;
      await expect(page.getByTestId("agente-allega-scheda")).toHaveCount(0);

      // Riletta dall'API: è una bozza, porta il PDF, e il testo si legge.
      const doc = await request.get(`${API_BASE}/v1/content/${documentId}`);
      expect(doc.status()).toBe(200);
      expect(((await doc.json()) as { status: string }).status).toBe("draft");
      const media = await request.get(`${API_BASE}/v1/content/${documentId}/media`);
      const elenco = (await media.json()) as { items: { filename: string }[] };
      expect(elenco.items.map((m) => m.filename)).toContain(nome);
      const testo = await request.get(`${API_BASE}/v1/content/media/${mediaId}/text`);
      expect(testo.status()).toBe(200);
      const t = (await testo.json()) as { extracted: boolean; pages: string[] };
      if (t.extracted) expect(t.pages.join(" ")).toContain("Articolo 1");
    } finally {
      if (documentId) await request.delete(`${API_BASE}/v1/content/${documentId}`, { headers: { "x-csrf-token": csrfToken } });
    }
  });
});
