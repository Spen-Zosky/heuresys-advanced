/**
 * apps/api/src/modules/content/testo-pdf.ts — il testo di un PDF, pagina per pagina, estratto sulla
 * macchina con `pdftotext` (poppler): niente esce verso servizi esterni. Lo usano il caricatore della
 * biblioteca dell'assistente (R4b-1) e la lettura del testo di un file allegato (R4b-2).
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ObjectStore } from "./media-store.js";

const eseguiFile = promisify(execFile);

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

/** Tutto il contenuto di un oggetto dell'archivio dei file. */
export async function leggiTutto(store: ObjectStore, key: string): Promise<Buffer> {
  const parti: Buffer[] = [];
  for await (const c of store.createReadStream(key)) parti.push(Buffer.isBuffer(c) ? c : Buffer.from(c as string));
  return Buffer.concat(parti);
}
