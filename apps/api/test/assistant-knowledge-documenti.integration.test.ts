/**
 * ADR-0065 R4b — i documenti aziendali nella biblioteca, con il loro pubblico (D6), e la
 * batteria avversaria del passo.
 *
 * Documenti scritti qui, dentro la transazione del file (rollback alla fine), tutti con una
 * parola che non esiste altrove. Gli attori sono quelli di scena (il capo, il suo sottoposto,
 * l'estraneo fuori dalla sua catena, il mandato HR del tenant) più una persona con il ruolo
 * HRMS_MANAGER. Le prove:
 *   1. un regolamento PDF riservato al ruolo HRMS_MANAGER: chi tiene il ruolo lo trova con
 *      pagina e paragrafo; il capo, che legge i contenuti ma non tiene il ruolo e sta in
 *      un'altra unità, non lo trova nella biblioteca, nell'area personale né nella gestione;
 *   2. un documento per l'unità del capo con le sottostanti: il capo e il sottoposto lo trovano,
 *      l'estraneo no;
 *   3. un documento riservato: solo chi gestisce i contenuti;
 *   4. una bozza con la stessa parola non arriva a nessuno, nemmeno a chi gestisce, e il
 *      caricatore non la carica;
 *   5. cambiare il pubblico cambia subito chi trova il documento, senza ricaricare;
 *   6. l'estrazione: pagine e paragrafi da un PDF vero, quando `pdftotext` c'è sulla macchina.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { attoriDiScena } from "./helpers/attori-di-scena.js";
import { userWithRole } from "./helpers/actors.js";
import { closePool, pool, withTransaction } from "../src/db/client.js";
import { scriviFonte } from "../src/modules/assistant-knowledge/repository.js";
import { fontiDeiDocumenti, pagineDelPdf, paragrafi, pezziDeiParagrafi, testoPiano } from "../src/modules/assistant-knowledge/documenti.js";
import { createDocument, setDocumentStatusById } from "../src/modules/content/repository.js";
import { insertMedia } from "../src/modules/content/media-repository.js";
import { scriviPubblico, unitaAntenate, type VocePubblico } from "../src/modules/content/pubblico.js";
import { orgSubtreeUnitIds, ownUnitIds } from "../src/lib/scope/org.js";
import type { ObjectStore } from "../src/modules/content/media-store.js";

const ATTORI = await attoriDiScena();
const PAROLA = `regolamentoprova${randomUUID().slice(0, 8)}`;
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

let t: TestApp;
let hrms = { userId: "", email: "" };
const cookie = { capo: "", sottoposto: "", estraneo: "", hr: "", hrms: "" };
const doc = { regolamento: "", unita: "", riservato: "", bozza: "" };
const fonte = { regolamento: "", unita: "", riservato: "" };

const PAGINE_DEL_REGOLAMENTO = [
  `Regolamento interno, premessa.\n\nIl presente testo disciplina le trasferte.`,
  `Articolo 1.\n\nLe spese di viaggio si rimborsano entro trenta giorni.\n\nArticolo 2.\n\nIl ${PAROLA} vale per tutto il personale.`,
];

async function login(email: string, profilo?: string): Promise<string> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD, profilo ? { profilo } : {});
  return r.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}
async function get(c: string, url: string) {
  const res = await t.app.inject({ method: "GET", url, headers: { cookie: c } });
  return { status: res.statusCode, body: res.statusCode === 200 ? res.json() : res.body };
}
type Hit = { sourceId: string; kind: string; locator: string | null; page: number | null; livePath: string | null; path: string };
async function cerca(c: string, q = PAROLA): Promise<Hit[]> {
  const r = await get(c, `/v1/assistant-knowledge/search?q=${encodeURIComponent(q)}&limit=8`);
  expect(r.status).toBe(200);
  return (r.body as { hits: Hit[] }).hits;
}
const ids = async (c: string) => (await cerca(c)).map((h) => h.sourceId);
async function tenantDi(userId: string): Promise<string> {
  return (await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1`, [userId])).rows[0]!.t;
}
async function unitaDellaPosizione(userId: string): Promise<string> {
  const r = await pool.query<{ u: string }>(
    `SELECT p.position_organization_unit_id AS u FROM sys.sys_user_position_assignments a
       JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
      WHERE a.user_position_assignment_user_id = $1 AND a.user_position_assignment_status = 'ACTIVE'
        AND p.position_organization_unit_id IS NOT NULL
      ORDER BY p.position_code LIMIT 1`,
    [userId],
  );
  return r.rows[0]!.u;
}

async function documento(tenantId: string, autore: string, titolo: string, corpo: string, pubblicato: boolean, pubblico: VocePubblico[]): Promise<string> {
  const d = await createDocument({ userId: autore, tenantId }, { title: titolo, kind: "policy", body: corpo, bodyFormat: "markdown" });
  if (pubblicato) await setDocumentStatusById(pool, d.documentId, "published", { publishedByUserId: autore });
  await withTransaction((c) => scriviPubblico(c, d.documentId, tenantId, pubblico));
  return d.documentId;
}
const ruolo = (r: string): VocePubblico => ({ kind: "RUOLO", roleCode: r, unitId: null, withDescendants: true });

beforeAll(async () => {
  t = await buildTestApp();
  const rtl = await tenantDi(ATTORI.capo.userId);
  const h = await userWithRole("HRMS_MANAGER", { tenantId: rtl });
  hrms = { userId: h.userId, email: h.email };
  cookie.capo = await login(ATTORI.capo.email);
  cookie.sottoposto = await login(ATTORI.sottoposto.email);
  cookie.estraneo = await login(ATTORI.estraneo.email);
  cookie.hr = await login(ATTORI.hr.email);
  cookie.hrms = await login(hrms.email, "HRMS_MANAGER");

  // le due catene: un'unità del sottoalbero che il capo dirige, sopra (o dentro) quella del
  // sottoposto; l'estraneo sta fuori da quel sottoalbero, quindi nessuna sua unità ci finisce sotto
  const sottoalbero = await orgSubtreeUnitIds(pool, ATTORI.capo.userId);
  const unitaEstraneo = await unitaDellaPosizione(ATTORI.estraneo.userId);
  expect(sottoalbero).not.toContain(unitaEstraneo);
  const delSottoposto = await ownUnitIds(pool, ATTORI.sottoposto.userId);
  const sopraIlSottoposto = new Set([...delSottoposto, ...(await unitaAntenate(pool, delSottoposto))]);
  const comune = [...sottoalbero].sort().find((u) => sopraIlSottoposto.has(u));
  expect(comune, "un'unità del capo che comprende il sottoposto").toBeDefined();

  doc.regolamento = await documento(rtl, hrms.userId, `Regolamento trasferte ${PAROLA}`, `Sintesi del regolamento ${PAROLA}.`, true, [ruolo("HRMS_MANAGER")]);
  doc.unita = await documento(rtl, hrms.userId, `Nota di unità ${PAROLA}`, `Istruzioni operative ${PAROLA} per l'unità.`, true,
    [{ kind: "UNITA", roleCode: null, unitId: comune!, withDescendants: true }]);
  doc.riservato = await documento(rtl, hrms.userId, `Appunto riservato ${PAROLA}`, `Appunto ${PAROLA} per chi gestisce.`, true,
    [{ kind: "RISERVATO", roleCode: null, unitId: null, withDescendants: true }]);
  doc.bozza = await documento(rtl, hrms.userId, `Bozza ${PAROLA}`, `Una bozza ${PAROLA} che nessuno deve citare.`, false, []);

  // il PDF del regolamento: un file vero nella tabella, letto da un archivio di prova
  const pdf = Buffer.from(`%PDF finto per la prova ${PAROLA}`);
  const chiave = `${rtl}/${randomUUID()}`;
  await insertMedia(pool, {
    mediaId: randomUUID(), tenantId: rtl, documentId: doc.regolamento, filename: "regolamento-trasferte.pdf",
    mime: "application/pdf", sizeBytes: pdf.length, sha256: sha(pdf), storageKey: chiave, uploadedBy: hrms.userId,
  });
  const store: ObjectStore = {
    put: async () => undefined,
    delete: async () => undefined,
    createReadStream: (k) => Readable.from([k === chiave ? pdf : Buffer.alloc(0)]),
  };
  const { fonti, conto } = await fontiDeiDocumenti(pool, rtl, {
    store,
    estrai: async (dati) => (dati.equals(pdf) ? PAGINE_DEL_REGOLAMENTO : null),
  });
  const nostre = fonti.filter((f) => [doc.regolamento, doc.unita, doc.riservato, doc.bozza].includes(f.tenant!.rowId));
  expect(nostre.map((f) => f.tenant!.rowId).sort(), "la bozza non si carica").toEqual([doc.regolamento, doc.unita, doc.riservato].sort());
  expect(conto.pdf).toBeGreaterThanOrEqual(1);
  await withTransaction(async (c) => {
    for (const f of nostre) {
      const id = await scriviFonte(c, f);
      if (f.tenant!.rowId === doc.regolamento) fonte.regolamento = id;
      if (f.tenant!.rowId === doc.unita) fonte.unita = id;
      if (f.tenant!.rowId === doc.riservato) fonte.riservato = id;
    }
  });
});

afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("assistant-knowledge — i documenti aziendali e il loro pubblico (ADR-0065 R4b)", () => {
  it("il regolamento PDF riservato al ruolo HRMS_MANAGER: chi tiene il ruolo lo trova con pagina e paragrafo", async () => {
    const hits = await cerca(cookie.hrms);
    const dalPdf = hits.find((h) => h.sourceId === fonte.regolamento && h.page === 2);
    expect(dalPdf, "il pezzo della pagina 2 del PDF").toBeDefined();
    expect(dalPdf!.locator).toMatch(/^pagina 2, paragraf/);
    expect(dalPdf!.kind).toBe("documento");
    expect(dalPdf!.livePath).toBe(`/me/content/${doc.regolamento}`);
    expect(dalPdf!.path).toBe(`/me/handbook/${doc.regolamento}`);
    expect((await get(cookie.hrms, `/v1${dalPdf!.livePath}`)).status).toBe(200);
  });

  it("una persona di un'altra unità senza il ruolo non lo trova: biblioteca, area personale, gestione", async () => {
    for (const c of [cookie.capo, cookie.estraneo, cookie.sottoposto]) {
      expect(await ids(c)).not.toContain(fonte.regolamento);
      expect((await get(c, `/v1/me/content/${doc.regolamento}`)).status).toBe(404);
      expect((await get(c, `/v1/assistant-knowledge/sources/${fonte.regolamento}`)).status).toBe(404);
    }
    // il capo legge i contenuti (content:read) ma il pubblico glielo nasconde anche nella gestione
    expect((await get(cookie.capo, `/v1/content/${doc.regolamento}`)).status).toBe(404);
    const elenco = await get(cookie.capo, `/v1/content?q=${PAROLA}&limit=50&offset=0`);
    expect(elenco.status).toBe(200);
    expect((elenco.body as { items: { documentId: string }[] }).items.map((d) => d.documentId)).not.toContain(doc.regolamento);
  });

  it("un documento per un'unità con le sottostanti: il capo e il sottoposto lo trovano, l'estraneo no", async () => {
    expect(await ids(cookie.capo)).toContain(fonte.unita);
    expect(await ids(cookie.sottoposto)).toContain(fonte.unita);
    expect(await ids(cookie.estraneo)).not.toContain(fonte.unita);
    expect((await get(cookie.estraneo, `/v1/me/content/${doc.unita}`)).status).toBe(404);
    expect((await get(cookie.sottoposto, `/v1/me/content/${doc.unita}`)).status).toBe(200);
  });

  it("un documento riservato: solo chi gestisce i contenuti", async () => {
    expect(await ids(cookie.hr)).toContain(fonte.riservato);
    expect(await ids(cookie.hrms)).toContain(fonte.riservato);
    for (const c of [cookie.capo, cookie.sottoposto, cookie.estraneo]) expect(await ids(c)).not.toContain(fonte.riservato);
  });

  it("una bozza resta bozza: nessuno la trova nella biblioteca, e l'area personale non la apre", async () => {
    for (const c of [cookie.hr, cookie.hrms, cookie.capo]) {
      const testi = (await cerca(c)).map((h) => h.path);
      expect(testi).not.toContain(`/me/handbook/${doc.bozza}`);
    }
    expect((await get(cookie.hrms, `/v1/me/content/${doc.bozza}`)).status).toBe(404);
  });

  it("cambiare il pubblico cambia subito chi trova il documento, senza ricaricare la biblioteca", async () => {
    const rtl = await tenantDi(ATTORI.capo.userId);
    expect(await ids(cookie.capo)).not.toContain(fonte.regolamento);
    await withTransaction((c) => scriviPubblico(c, doc.regolamento, rtl, [{ kind: "TENANT", roleCode: null, unitId: null, withDescendants: true }]));
    expect(await ids(cookie.capo)).toContain(fonte.regolamento);
    await withTransaction((c) => scriviPubblico(c, doc.regolamento, rtl, [ruolo("HRMS_MANAGER")]));
    expect(await ids(cookie.capo)).not.toContain(fonte.regolamento);
  });

  it("la rotta del pubblico: chi gestisce lo legge e lo scrive, RISERVATO sta da solo, chi legge soltanto non lo vede", async () => {
    const r = await get(cookie.hr, `/v1/content/${doc.regolamento}/audience`);
    expect(r.status).toBe(200);
    expect((r.body as { items: VocePubblico[] }).items).toEqual([ruolo("HRMS_MANAGER")]);
    expect((await get(cookie.capo, `/v1/content/${doc.regolamento}/audience`)).status).toBe(403);
  });
});

describe("l'estrazione del testo dei documenti", () => {
  it("il testo di un corpo markdown e html perde i marcatori e tiene i paragrafi", () => {
    expect(testoPiano("# Titolo\n\nUn **testo** con [un rimando](/x).\n\n- voce", "markdown")).toBe("Titolo\n\nUn testo con un rimando.\n\n- voce");
    expect(testoPiano("<h1>Titolo</h1><p>Primo &amp; secondo</p><p>Terzo</p>", "html")).toBe("Titolo\n\nPrimo & secondo\n\nTerzo");
    // nessun marcatore sopravvive, nemmeno spezzato o scritto come entità (rilievi CodeQL di #738)
    for (const sporco of ["<scr<script>ipt>alert(1)</script>", "&lt;script&gt;x", "a <b<i>>c", "&amp;lt;script&amp;gt;"]) {
      expect(testoPiano(sporco, "html")).not.toMatch(/[<>]/);
    }
  });

  it("i pezzi dicono pagina e paragrafi", () => {
    const pezzi = pezziDeiParagrafi("Documento: R", paragrafi(PAGINE_DEL_REGOLAMENTO[1]!), 2, 1, 70);
    expect(pezzi.map((p) => p.locator)).toEqual(["pagina 2, paragrafi 1-2", "pagina 2, paragrafi 3-4"]);
    expect(pezzi.every((p) => p.page === 2 && p.text.startsWith("Documento: R\n\n"))).toBe(true);
  });

  const conPdftotext = (() => { try { execFileSync("pdftotext", ["-v"], { stdio: "ignore" }); return true; } catch { return false; } })();
  it.skipIf(!conPdftotext)("da un PDF vero di due pagine, una voce per pagina", async () => {
    const pagine = await pagineDelPdf(pdfDiDuePagine(["Prima pagina del regolamento", "Seconda pagina: articolo 12"]));
    expect(pagine).not.toBeNull();
    expect(pagine!.length).toBe(2);
    expect(pagine![0]).toContain("Prima pagina del regolamento");
    expect(pagine![1]).toContain("Seconda pagina: articolo 12");
  });
});

/** Un PDF minimo e valido, una riga di testo per pagina (Helvetica), con la tabella xref esatta. */
function pdfDiDuePagine(righe: string[]): Buffer {
  const oggetti: string[] = [];
  const pagine = righe.map((_, i) => 3 + i * 2);
  oggetti.push("<< /Type /Catalog /Pages 2 0 R >>");
  oggetti.push(`<< /Type /Pages /Kids [${pagine.map((n) => `${n} 0 R`).join(" ")}] /Count ${righe.length} >>`);
  const font = 3 + righe.length * 2;
  righe.forEach((r, i) => {
    const flusso = `BT /F1 18 Tf 72 720 Td (${r.replace(/[()\\]/g, "\\$&")}) Tj ET`;
    oggetti.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`);
    oggetti.push(`<< /Length ${flusso.length} >>\nstream\n${flusso}\nendstream`);
  });
  oggetti.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  let out = "%PDF-1.4\n";
  const posizioni: number[] = [];
  oggetti.forEach((o, i) => { posizioni.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n${posizioni.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
