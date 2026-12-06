/**
 * apps/api/src/modules/assistant-knowledge/carica-piattaforma.ts — il caricatore dello scaffale 1
 * della biblioteca dell'assistente (ADR-0065 D1, D8, D9; piano del RAG voce R2).
 *
 *   pnpm assistant-knowledge:carica            scrive nel database del .env
 *   pnpm assistant-knowledge:carica --prova    legge il corpus e dice che cosa farebbe, senza scrivere
 *
 * IL CORPUS, dal repository (si lancia dalla radice di una copia del repo):
 *   · le pagine vive del wiki (`docs/wiki/domini/*.md`, metadato `stato: vivo`)     → TECNICO
 *   · gli ADR in vigore, riconosciuti dall'indice e dal loro stato (D12)          → TECNICO
 *   · la guida del Backstage (le parti in italiano)                               → TECNICO
 *   · i concetti dell'assistente (`docs/kb/atlas/concepts-corpus.jsonl`)          → TECNICO
 * TECNICO = solo PLATFORM_ADMIN e HRMS_MANAGER (D8). Le guide d'uso per tutti non esistono ancora
 * (misura R0, registro fuori ciclo): quando arriveranno, entreranno con il pubblico TUTTI. I
 * processi di riferimento dei modelli non entrano qui: dipendono dall'industria del tenant (I21) e
 * arrivano con lo scaffale 2 (R4), legati al modello applicato.
 *
 * IL GIRO (D9). Per ogni fonte si calcola l'impronta del testo intero: se coincide con quella
 * registrata non si fa niente; se cambia, la fonte si riscrive con i suoi pezzi nella stessa
 * transazione (i pezzi vecchi escono nello stesso giro, D6). Le fonti sparite dal corpus si tolgono,
 * per elenco esplicito di id. Poi si calcolano i vettori dei soli testi che non lo hanno ancora, o
 * che lo hanno di un altro modello, rispettando i limiti di Voyage e riprendendo dopo un 429.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pool, withTransaction } from "../../db/client.js";
import { makeEmbedder, type Embedder } from "../semantic-matching/voyage-client.js";
import * as repo from "./repository.js";
import type { FonteDaCaricare } from "./repository.js";

export const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");

/** Circa 1.500 caratteri a pezzo (misura R0): abbastanza per un concetto, poco per non diluirlo. */
export const PEZZO_MAX = 1500;

// ── la divisione in pezzi ───────────────────────────────────────────────────────────

interface Sezione { titolo: string | null; testo: string }

/** Le sezioni di un markdown, per titoli `#`, `##`, `###`; il blocco di metadati in testa si toglie. */
export function sezioniMarkdown(md: string): Sezione[] {
  const corpo = md.replace(/^---\n[\s\S]*?\n---\n/, "");
  const out: Sezione[] = [];
  let titolo: string | null = null;
  let righe: string[] = [];
  const chiudi = () => {
    const testo = righe.join("\n").trim();
    if (testo) out.push({ titolo, testo });
    righe = [];
  };
  for (const r of corpo.split("\n")) {
    const m = /^(#{1,3})\s+(.*)$/.exec(r);
    if (m) {
      chiudi();
      titolo = m[2]!.trim();
    } else {
      righe.push(r);
    }
  }
  chiudi();
  return out;
}

/** Spezza un testo lungo per paragrafi, e un paragrafo troppo lungo per frasi, sotto `max`. */
export function spezza(testo: string, max = PEZZO_MAX): string[] {
  const out: string[] = [];
  let cur = "";
  const aggiungi = (p: string) => {
    if (!cur) cur = p;
    else if (cur.length + 2 + p.length <= max) cur += `\n\n${p}`;
    else { out.push(cur); cur = p; }
  };
  for (const par of testo.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    if (par.length <= max) { aggiungi(par); continue; }
    let pezzo = "";
    for (const frase of par.split(/(?<=[.;:!?])\s+/)) {
      if (pezzo && pezzo.length + 1 + frase.length > max) { aggiungi(pezzo); pezzo = ""; }
      pezzo = pezzo ? `${pezzo} ${frase}` : frase;
      while (pezzo.length > max) { aggiungi(pezzo.slice(0, max)); pezzo = pezzo.slice(max); }
    }
    if (pezzo) aggiungi(pezzo);
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * I pezzi di un documento. Ogni pezzo porta in testa il titolo del documento e della sezione: il
 * pezzo da solo («la si avvia dal menu») non dice di che cosa parla, e la ricerca lo perderebbe.
 */
export function pezziDi(titoloDoc: string, sezioni: Sezione[]): FonteDaCaricare["pezzi"] {
  const pezzi: FonteDaCaricare["pezzi"] = [];
  for (const s of sezioni) {
    const testa = s.titolo && s.titolo !== titoloDoc ? `${titoloDoc} — ${s.titolo}` : titoloDoc;
    for (const parte of spezza(s.testo)) {
      const text = `${testa}\n\n${parte}`;
      pezzi.push({ ord: pezzi.length + 1, locator: s.titolo, text, hash: sha256(text) });
    }
  }
  return pezzi;
}

function fonte(kind: string, ref: string, title: string, date: string | null, testoIntero: string, sezioni: Sezione[]): FonteDaCaricare | null {
  const pezzi = pezziDi(title, sezioni);
  if (pezzi.length === 0) return null;
  return { kind, ref, title: title.slice(0, 300), link: ref, date, hash: sha256(testoIntero), audience: "TECNICO", pezzi };
}

// ── il corpus ──────────────────────────────────────────────────────────────────────

const metadato = (md: string, nome: string): string | null => {
  const testa = /^---\n([\s\S]*?)\n---\n/.exec(md)?.[1] ?? "";
  return new RegExp(`^${nome}:\\s*(.+)$`, "m").exec(testa)?.[1]?.trim() ?? null;
};
const titoloMd = (md: string, ripiego: string): string => /^#\s+(.+)$/m.exec(md)?.[1]?.trim() ?? ripiego;
const dataIso = (s: string | null): string | null => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export function wiki(radice: string): FonteDaCaricare[] {
  const dir = join(radice, "docs/wiki/domini");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".md")).sort().flatMap((f) => {
    const md = readFileSync(join(dir, f), "utf8");
    if (metadato(md, "stato") !== "vivo") return [];
    const ref = `docs/wiki/domini/${f}`;
    const x = fonte("wiki", ref, titoloMd(md, f), dataIso(metadato(md, "aggiornato_il")), md, sezioniMarkdown(md));
    return x ? [x] : [];
  });
}

/** Lo stato di un ADR in vigore: accettato, e non superato, ritirato, proposto o respinto. */
export function adrInVigore(stato: string): boolean {
  const s = stato.toLowerCase();
  return /^(accepted|accettato)/.test(s) && !/(supersed|superat|ritirat|deprecat|propos|rejected|respint)/.test(s);
}

export function adr(radice: string): FonteDaCaricare[] {
  const indice = join(radice, "docs/architecture/ADR_INDEX.md");
  if (!existsSync(indice)) return [];
  const out: FonteDaCaricare[] = [];
  for (const riga of readFileSync(indice, "utf8").split("\n")) {
    // | [0001](adr/0001_x.md) | Titolo | Status | Descrizione | Data |
    const m = /^\|\s*\[(\d{4})\]\((adr\/[^)]+\.md)\)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*[^|]*\|\s*([^|]*)\|/.exec(riga);
    if (!m || !adrInVigore(m[4]!.trim())) continue;
    const ref = `docs/architecture/${m[2]}`;
    const p = join(radice, ref);
    if (!existsSync(p)) continue;
    const md = readFileSync(p, "utf8");
    const x = fonte("adr", ref, `ADR-${m[1]} — ${m[3]!.trim()}`, dataIso(m[5]!.trim()), md, sezioniMarkdown(md));
    if (x) out.push(x);
  }
  return out;
}

export function guidaBackstage(radice: string): FonteDaCaricare[] {
  const ref = "apps/web/src/app/(authenticated)/organization/backstage/_components/guida-testi.ts";
  const p = join(radice, ref);
  if (!existsSync(p)) return [];
  const ts = readFileSync(p, "utf8");
  // Solo la versione italiana, solo le parti di testo (le infografiche sono sorgenti mermaid).
  const it = ts.slice(ts.indexOf("GUIDA_BACKSTAGE"), ts.indexOf("\n  en:") > 0 ? ts.indexOf("\n  en:") : undefined);
  const parti = [...it.matchAll(/tipo:\s*"md",\s*testo:\s*`([\s\S]*?)`/g)].map((m) => m[1]!.replace(/\\`/g, "`"));
  const md = parti.join("\n\n");
  if (!md.trim()) return [];
  const x = fonte("guida", ref, "Guida del Backstage", null, md, sezioniMarkdown(md));
  return x ? [x] : [];
}

/**
 * I concetti dell'assistente. R3 (ADR-0065 D11 livello 1): il testo apre con la descrizione in
 * italiano del mestiere (`docs/kb/agent-concetti-descrizioni.json`) e prosegue con il testo
 * meccanico dell'atlante (`concepts-corpus.jsonl`, ADR-0033), così la stessa cosa detta con altre
 * parole trova il concetto. Sono i concetti dell'atlante più quelli della mappa delle operazioni
 * (`agent-operations.json`) che l'atlante non ha ancora.
 */
export function concetti(radice: string): FonteDaCaricare[] {
  const leggiJson = <T>(rel: string, vuoto: T): T => {
    const p = join(radice, rel);
    return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as T) : vuoto;
  };
  const descrizioni = leggiJson<{ descrizioni?: Record<string, string> }>("docs/kb/agent-concetti-descrizioni.json", {}).descrizioni ?? {};
  const mappa = Object.keys(leggiJson<{ concepts?: Record<string, unknown> }>("docs/kb/atlas/agent-operations.json", {}).concepts ?? {});
  const p = join(radice, "docs/kb/atlas/concepts-corpus.jsonl");
  const meccanico = new Map<string, string>();
  if (existsSync(p)) {
    for (const riga of readFileSync(p, "utf8").split("\n").filter(Boolean)) {
      const c = JSON.parse(riga) as { id?: string; text?: string };
      if (c.id && c.text) meccanico.set(c.id, c.text);
    }
  }
  const ids = [...new Set([...meccanico.keys(), ...mappa])].sort();
  return ids.flatMap((id) => {
    const testo = [descrizioni[id] ? `${id}: ${descrizioni[id]}` : `${id}.`, meccanico.get(id) ?? ""].filter(Boolean).join(" ");
    const x = fonte("concetto", `concetto:${id}`, `Concetto: ${id}`, null, testo, [{ titolo: null, testo }]);
    return x ? [x] : [];
  });
}

export function corpus(radice: string): FonteDaCaricare[] {
  return [...wiki(radice), ...adr(radice), ...guidaBackstage(radice), ...concetti(radice)];
}

// ── i vettori, nei limiti di Voyage ────────────────────────────────────────────────

/** Circa 8.000 token per chiamata a 3,5 caratteri per token: sta nel limite più stretto (10.000/min). */
const CARATTERI_PER_CHIAMATA = 28_000;
const attendi = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function lotti<T extends { text: string }>(testi: T[], max = CARATTERI_PER_CHIAMATA): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let n = 0;
  for (const t of testi) {
    if (cur.length > 0 && n + t.text.length > max) { out.push(cur); cur = []; n = 0; }
    cur.push(t);
    n += t.text.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** I vettori dei testi di uno scaffale (`tenantId` null = la piattaforma) che non lo hanno ancora. */
export async function vettorizza(embedder: Embedder, log: (o: object) => void, tenantId: string | null = null): Promise<number> {
  const daFare = await repo.testiDaVettorizzare(pool, embedder.modelId, tenantId);
  let fatti = 0;
  for (const lotto of lotti(daFare)) {
    let vettori: number[][] | null = null;
    for (let tentativo = 1; vettori === null; tentativo++) {
      try {
        vettori = await embedder.embed(lotto.map((t) => t.text), "document");
      } catch (e) {
        // Senza metodo di pagamento Voyage concede 3 richieste al minuto (misura R0): si aspetta e si riprende.
        if (tentativo >= 8 || !/HTTP 429/.test(String(e))) throw e;
        log({ fase: "attesa", motivo: "429", tentativo });
        await attendi(25_000);
      }
    }
    for (let i = 0; i < lotto.length; i++) await repo.scriviVettore(pool, lotto[i]!.id, vettori[i]!, embedder.modelId);
    fatti += lotto.length;
    log({ fase: "vettori", ...(tenantId ? { tenantId } : {}), fatti, totale: daFare.length });
  }
  return fatti;
}

// ── il giro ────────────────────────────────────────────────────────────────────────

/**
 * R5, rilievo a: una famiglia di fonti (ADR, wiki, guida, concetti) che in un giro perderebbe più
 * della metà delle sue fonti, con almeno cinque registrate, ferma il giro: di solito è un formato
 * cambiato che la lettura non riconosce più, non un ritiro. Un ritiro vero passa con `forza`.
 */
export function famigliaCheSparisce(esistenti: Iterable<string>, daTogliere: Iterable<string>): { kind: string; tolte: number; registrate: number } | null {
  const conta = (chiavi: Iterable<string>) => {
    const m = new Map<string, number>();
    for (const k of chiavi) { const kind = k.split("\u0000")[0]!; m.set(kind, (m.get(kind) ?? 0) + 1); }
    return m;
  };
  const registrate = conta(esistenti);
  for (const [kind, tolte] of conta(daTogliere)) {
    const n = registrate.get(kind) ?? 0;
    if (n >= 5 && tolte * 2 > n) return { kind, tolte, registrate: n };
  }
  return null;
}

export interface EsitoCarica { fonti: number; nuove: number; cambiate: number; uguali: number; tolte: number; pezzi: number; vettori: number; testiOrfaniTolti: number }

export async function carica(radice: string, opts: { prova?: boolean; forza?: boolean; embedder?: Embedder | null; log?: (o: object) => void } = {}): Promise<EsitoCarica> {
  const log = opts.log ?? ((o: object) => console.log(JSON.stringify(o)));
  const fonti = corpus(radice);
  const chiavi = new Set(fonti.map((f) => `${f.kind}\u0000${f.ref}`));
  if (chiavi.size !== fonti.length) throw new Error("corpus: due fonti con lo stesso tipo e riferimento");
  const esistenti = await repo.impronteDellaPiattaforma(pool);
  const daScrivere = fonti.filter((f) => {
    const e = esistenti.get(`${f.kind}\u0000${f.ref}`);
    return !e || e.hash !== f.hash || e.audience !== f.audience;
  });
  const sparite = [...esistenti.keys()].filter((k) => !chiavi.has(k));
  const daTogliere = sparite.map((k) => esistenti.get(k)!.id);
  const sparisce = famigliaCheSparisce(esistenti.keys(), sparite);
  if (sparisce && !opts.forza) {
    throw new Error(`giro fermato: la famiglia ${sparisce.kind} perderebbe ${sparisce.tolte} fonti su ${sparisce.registrate} (un ritiro vero passa con --forza)`);
  }
  const esito: EsitoCarica = {
    fonti: fonti.length,
    nuove: daScrivere.filter((f) => !esistenti.has(`${f.kind}\u0000${f.ref}`)).length,
    cambiate: daScrivere.filter((f) => esistenti.has(`${f.kind}\u0000${f.ref}`)).length,
    uguali: fonti.length - daScrivere.length,
    tolte: daTogliere.length,
    pezzi: fonti.reduce((n, f) => n + f.pezzi.length, 0),
    vettori: 0,
    testiOrfaniTolti: 0,
  };
  if (fonti.length === 0) throw new Error(`corpus vuoto sotto ${radice}: si lancia dalla radice di una copia del repository`);
  if (opts.prova) { log({ fase: "prova", ...esito }); return esito; }
  for (const f of daScrivere) await withTransaction((c) => repo.scriviFonte(c, f));
  await withTransaction(async (c) => {
    await repo.togliFonti(c, daTogliere);
    esito.testiOrfaniTolti = await repo.togliTestiOrfani(c);
  });
  log({ fase: "fonti", ...esito });
  // R5: il giro automatico passa `null` quando la macchina non ha la chiave, e i vettori si saltano.
  const embedder = opts.embedder === undefined ? makeEmbedder() : opts.embedder;
  if (!embedder) { log({ fase: "vettori", saltati: true }); return esito; }
  esito.vettori = await vettorizza(embedder, log);
  return esito;
}

const invocato = process.argv[1] ?? "";
if (invocato.endsWith("carica-piattaforma.ts") || invocato.endsWith("carica-piattaforma.js")) {
  const radice = process.env.HEURESYS_REPO_ROOT ?? join(process.cwd(), "../..");
  carica(radice, { prova: process.argv.includes("--prova"), forza: process.argv.includes("--forza") })
    .then((e) => { console.log(JSON.stringify({ fase: "fatto", ...e })); return pool.end(); })
    .then(() => process.exit(0))
    .catch((err: unknown) => { console.error("caricamento FALLITO:", err); void pool.end().finally(() => process.exit(1)); });
}
