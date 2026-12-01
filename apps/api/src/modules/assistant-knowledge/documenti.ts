/**
 * apps/api/src/modules/assistant-knowledge/documenti.ts — i documenti aziendali nello scaffale 2
 * della biblioteca dell'assistente (ADR-0065 D1, D6; piano del RAG voce R4b).
 *
 * CHE COSA ENTRA. I documenti del modulo `content` PUBBLICATI e nella loro finestra di validità
 * (le bozze e i documenti in revisione restano fuori: una bozza non si cita), con il testo del
 * documento e quello dei suoi PDF allegati. Il permesso della fonte è `me:content:read`, quello
 * dell'area personale che legge i documenti pubblicati: ce l'hanno tutti i ruoli, e il pubblico
 * del documento (TENANT, RUOLO, UNITA, RISERVATO) lo applica il filtro con la stessa regola delle
 * pagine (`content/pubblico.ts`), al momento della ricerca: cambiare il pubblico di un documento
 * cambia subito chi lo trova, senza aspettare il caricatore.
 *
 * L'ESTRAZIONE È LOCALE. Il testo di un PDF lo estrae `pdftotext` (poppler) sulla macchina che
 * carica, pagina per pagina: niente esce verso servizi esterni. Senza `pdftotext` il PDF si salta
 * e lo si conta, il resto del documento entra lo stesso. Un PDF fatto di sole immagini non ha
 * testo: si conta come «senza testo», l'OCR non è in questo passo.
 *
 * LA CITAZIONE. Ogni pezzo porta dove sta: «pagina 3, paragrafi 2-4» per un PDF, «paragrafi
 * 1-3» per il testo del documento. La rilettura dal vivo passa da `/me/content/<id>`, che applica
 * pubblico, stato e finestra come la pagina.
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { env } from "../../config/env.js";
import { LocalDiskStore, type ObjectStore } from "../content/media-store.js";
import type { FonteDaCaricare } from "./repository.js";
import { sha256, PEZZO_MAX } from "./carica-piattaforma.js";

type Db = { query: <R extends object = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }> };

const eseguiFile = promisify(execFile);

/** Il pezzo che si carica, con la pagina del PDF quando c'è. */
export type Pezzo = FonteDaCaricare["pezzi"][number];

const BLOCCHI = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "tr", "section", "article", "blockquote"]);
const ENTITA: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', "#39": "'" };

/**
 * Il testo di un corpo html, letto carattere per carattere e non con sostituzioni: il testo va
 * all'indice e al modello, mai in una pagina. Tutto ciò che sta fra «<» e «>» si salta (un «<»
 * senza chiusura chiude il testo), il corpo di script e style si salta fino alla sua chiusura,
 * le chiusure dei blocchi diventano righe vuote, le entità si sciolgono in un passo solo e
 * nessun «<» o «>» arriva all'uscita, nemmeno da un'entità.
 */
function testoDellHtml(html: string): string {
  const out: string[] = [];
  const basso = html.toLowerCase();
  let i = 0;
  while (i < html.length) {
    const c = html[i]!;
    if (c === "<") {
      const fine = html.indexOf(">", i + 1);
      if (fine < 0) break;
      const nome = (/^\/?\s*([a-z0-9]+)/.exec(basso.slice(i + 1, fine)) ?? [])[1] ?? "";
      const chiusura = basso[i + 1] === "/";
      i = fine + 1;
      if (!chiusura && (nome === "script" || nome === "style")) {
        const fineCorpo = basso.indexOf(`</${nome}`, i);
        if (fineCorpo < 0) break;
        const fineTag = html.indexOf(">", fineCorpo);
        i = fineTag < 0 ? html.length : fineTag + 1;
      } else if (nome === "br") out.push("\n");
      else if (chiusura && BLOCCHI.has(nome)) out.push("\n\n");
      continue;
    }
    if (c === "&") {
      const m = /^&(nbsp|amp|lt|gt|quot|#39);/.exec(html.slice(i, i + 6));
      if (m) {
        out.push(ENTITA[m[1]!] ?? "");
        i += m[0].length;
        continue;
      }
    }
    if (c !== ">") out.push(c);
    i += 1;
  }
  return out.join("");
}

/** Il testo leggibile di un corpo markdown o html: niente marcatori, paragrafi separati da righe vuote. */
export function testoPiano(corpo: string, formato: string): string {
  let t = corpo.replace(/\r\n?/g, "\n");
  if (formato === "html") {
    t = testoDellHtml(t);
  } else {
    t = t
      .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*/g, ""))
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s{0,3}>\s?/gm, "")
      .replace(/(\*\*|__|\*|_|`)/g, "");
  }
  return t.split(/\n\s*\n/).map((p) => p.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n\n");
}

/** I paragrafi di un testo: separati da righe vuote; quelli di una riga sola si tengono. */
export const paragrafi = (testo: string): string[] => testo.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);

const dove = (pagina: number | null, da: number, a: number): string => {
  const par = da === a ? `paragrafo ${da}` : `paragrafi ${da}-${a}`;
  return pagina === null ? par : `pagina ${pagina}, ${par}`;
};

/**
 * Raggruppa i paragrafi in pezzi fino a `max` caratteri, tenendo il conto di quali paragrafi
 * ognuno contiene. Un paragrafo più lungo di `max` si spezza per frasi e resta un paragrafo solo.
 */
export function pezziDeiParagrafi(titolo: string, pars: string[], pagina: number | null, ordIniziale: number, max = PEZZO_MAX): Pezzo[] {
  const out: Pezzo[] = [];
  let cur: string[] = [];
  let da = 0;
  let a = 0;
  const chiudi = () => {
    if (cur.length === 0) return;
    const text = `${titolo}\n\n${cur.join("\n\n")}`;
    out.push({ ord: ordIniziale + out.length, locator: dove(pagina, da, a), page: pagina, text, hash: sha256(text) });
    cur = [];
  };
  pars.forEach((p, i) => {
    const n = i + 1;
    const parti = p.length <= max ? [p] : (p.match(new RegExp(`[\\s\\S]{1,${max}}(?=\\s|$)`, "g")) ?? [p]).map((x) => x.trim()).filter(Boolean);
    for (const parte of parti) {
      const lungo = cur.reduce((s, x) => s + x.length + 2, 0);
      if (cur.length > 0 && lungo + parte.length > max) chiudi();
      if (cur.length === 0) da = n;
      cur.push(parte);
      a = n;
    }
  });
  chiudi();
  return out;
}

/** Il testo di un PDF, una voce per pagina (pdftotext separa le pagine con il salto pagina). */
export async function pagineDelPdf(dati: Buffer): Promise<string[] | null> {
  const dir = await mkdtemp(join(tmpdir(), "hrx-pdf-"));
  try {
    const file = join(dir, "documento.pdf");
    await writeFile(file, dati);
    const { stdout } = await eseguiFile("pdftotext", ["-enc", "UTF-8", "-q", file, "-"], { maxBuffer: 64 * 1024 * 1024 });
    const pagine = stdout.split("\f");
    if (pagine.length > 1 && pagine[pagine.length - 1]!.trim() === "") pagine.pop();
    return pagine;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function leggiTutto(store: ObjectStore, key: string): Promise<Buffer> {
  const parti: Buffer[] = [];
  for await (const c of store.createReadStream(key)) parti.push(Buffer.isBuffer(c) ? c : Buffer.from(c as string));
  return Buffer.concat(parti);
}

export interface ContoDocumenti { documenti: number; pdf: number; pdfSenzaEstrattore: number; pdfSenzaTesto: number; pdfIlleggibili: number }

export interface OpzioniDocumenti {
  store?: ObjectStore;
  /** per le prove: un estrattore al posto di pdftotext */
  estrai?: (dati: Buffer) => Promise<string[] | null>;
}

/** Le fonti dei documenti pubblicati di un tenant, con il conto di ciò che si è saltato. */
export async function fontiDeiDocumenti(db: Db, tenantId: string, opts: OpzioniDocumenti = {}): Promise<{ fonti: FonteDaCaricare[]; conto: ContoDocumenti }> {
  const store = opts.store ?? new LocalDiskStore(env.MEDIA_STORAGE_DIR);
  const estrai = opts.estrai ?? pagineDelPdf;
  const conto: ContoDocumenti = { documenti: 0, pdf: 0, pdfSenzaEstrattore: 0, pdfSenzaTesto: 0, pdfIlleggibili: 0 };
  const { rows: docs } = await db.query<{ id: string; title: string; body: string | null; format: string; kind: string; data: string | null }>(
    `SELECT document_id AS id, document_title AS title, document_body AS body, document_body_format AS format,
            document_kind AS kind, to_char(COALESCE(document_published_at, updated_at), 'YYYY-MM-DD') AS data
       FROM sys.sys_content_documents
      WHERE document_tenant_id = $1 AND document_status = 'published'
        AND (document_effective_date IS NULL OR document_effective_date <= CURRENT_DATE)
        AND (document_expires_date IS NULL OR document_expires_date >= CURRENT_DATE)
      ORDER BY document_id`,
    [tenantId],
  );
  const { rows: media } = docs.length === 0 ? { rows: [] } : await db.query<{ doc: string; key: string; nome: string; sha: string }>(
    `SELECT media_document_id::text AS doc, media_storage_key AS key, media_filename AS nome, media_sha256 AS sha
       FROM sys.sys_content_media
      WHERE media_tenant_id = $1 AND media_mime = 'application/pdf' AND media_document_id = ANY($2::uuid[])
      ORDER BY media_document_id, media_filename, media_id`,
    [tenantId, docs.map((d) => d.id)],
  );
  const fonti: FonteDaCaricare[] = [];
  for (const d of docs) {
    conto.documenti += 1;
    const titolo = `Documento: ${d.title}`;
    const pezzi: Pezzo[] = [];
    const impronte: string[] = [d.title];
    if (d.body && d.body.trim()) {
      const testo = testoPiano(d.body, d.format);
      impronte.push(testo);
      pezzi.push(...pezziDeiParagrafi(titolo, paragrafi(testo), null, 1));
    }
    for (const m of media.filter((x) => x.doc === d.id)) {
      conto.pdf += 1;
      let pagine: string[] | null;
      try {
        pagine = await estrai(await leggiTutto(store, m.key));
      } catch {
        conto.pdfIlleggibili += 1;
        continue;
      }
      if (pagine === null) { conto.pdfSenzaEstrattore += 1; continue; }
      if (!pagine.some((p) => p.trim())) { conto.pdfSenzaTesto += 1; continue; }
      impronte.push(`${m.nome}:${m.sha}`);
      const titoloFile = `${titolo} — ${m.nome}`;
      pagine.forEach((p, i) => pezzi.push(...pezziDeiParagrafi(titoloFile, paragrafi(p), i + 1, pezzi.length + 1)));
    }
    if (pezzi.length === 0) pezzi.push({ ord: 1, locator: null, page: null, text: titolo, hash: sha256(titolo) });
    fonti.push({
      kind: "documento", ref: `sys_content_documents:${d.id}`, title: titolo.slice(0, 300), link: `/me/handbook/${d.id}`, date: d.data,
      hash: sha256(impronte.join("\u0000")), audience: "DOCUMENTO", pezzi,
      tenant: { tenantId, table: "sys_content_documents", rowId: d.id, permission: "me:content:read", unitId: null },
    });
  }
  return { fonti, conto };
}
