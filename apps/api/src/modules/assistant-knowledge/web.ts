/**
 * apps/api/src/modules/assistant-knowledge/web.ts — la ricerca sul web dell'assistente (ADR-0065 D5,
 * piano del RAG voce R5b). Il filtro in uscita è una funzione pura; chi cerca è iniettabile.
 *
 * L'INTERRUTTORE È SPENTO PER DIFETTO, PER TUTTI. Una domanda che esce verso un servizio esterno è
 * un invio fuori dalla piattaforma: lo strumento esiste nel codice, ma risponde SPENTA finché il
 * tenant non l'ha acceso con una decisione firmata da una persona (`assistant_setting_decided_by`).
 * La riga che la migrazione 000546 scrive per RTL (accesa, senza firma) quindi NON accende niente:
 * accenderla è una scelta di Enzo, che si registra con il suo nome. E senza un fornitore
 * configurato su questa macchina (`RESEARCH_GATEWAY_URL` e `RESEARCH_GATEWAY_TOKEN`) la risposta
 * è NON_CONFIGURATA: nessuna chiamata parte.
 *
 * IL FILTRO IN USCITA. Prima che la domanda esca si cerca dentro di essa ciò che appartiene al
 * tenant, e se c'è la domanda non esce (BLOCCATA, con le sole categorie, mai i valori):
 *   - PERSONA: nome e cognome della stessa persona, in qualunque forma; oppure un nome o un
 *     cognome del tenant scritto con la maiuscola dentro la frase («e Serra?»). Un cognome che è
 *     anche una parola comune, scritto in minuscolo e da solo («i conti correnti»), passa: è la
 *     parola, non la persona;
 *   - UNITA: il nome di un'unità organizzativa del tenant scritto come lo scrive il tenant;
 *   - TENANT: il nome del tenant, in qualunque forma;
 *   - POSTA, CODICE (codice fiscale, IBAN, sigle con lettere e cifre), NUMERO (importi, numeri
 *     di cinque cifre o più, telefoni): le cifre che identificano. Restano gli anni e i numeri
 *     brevi delle norme («legge 104», «art. 18»);
 *   - VALORE_LETTO: lo aggiunge il gateway, che conosce i valori letti nella conversazione.
 *
 * I RISULTATI sono marcati ESTERNA, con link e data, e solo `https`: il modello li cita come fonte
 * esterna, mai come dato del tenant. Ogni ricerca, anche spenta o bloccata, lascia una riga nel
 * diario del cancello (`audit.agent_gateway_decisions`, strumento `assistant_web_search`).
 */
import type { KnowledgeWebHit } from "@heuresys/shared";
import { chiave, paroleDeiNomi } from "./domande.js";

export type MotivoBlocco = "PERSONA" | "UNITA" | "TENANT" | "POSTA" | "CODICE" | "NUMERO";

export interface DatiDelTenant {
  /** Coppie nome, cognome delle persone del tenant. */
  persone: ReadonlyArray<{ nome: string | null; cognome: string | null }>;
  /** Nomi delle unità organizzative, come il tenant li scrive. */
  unita: readonly string[];
  /** Nomi e codice del tenant. */
  tenant: readonly string[];
}

const PAROLA = /[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu;

function parole(testo: string): string[] {
  return testo.match(PAROLA) ?? [];
}

/** Vero se `frase` (già in forma `chiave`, parole separate da spazi) contiene la sequenza `ago`. */
function contieneSequenza(frase: string[], ago: string[]): boolean {
  if (ago.length === 0 || ago.length > frase.length) return false;
  for (let i = 0; i + ago.length <= frase.length; i++) {
    if (ago.every((p, j) => frase[i + j] === p)) return true;
  }
  return false;
}

const CODICE_FISCALE = /^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/iu;
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/iu;
/** Una parola con lettere e cifre insieme (POS-123, RTL001, A12B): un codice, non una parola. */
const SIGLA_CON_CIFRE = /^(?=.*\p{L})(?=.*\p{N})[\p{L}\p{N}._-]{3,}$/u;
const VALUTA = new Set(["euro", "eur", "k€", "mila", "milioni", "€", "$", "£"]);

const APERTURE = new Set(["(", "«", '"', "'", "“"]);
const CHIUSURE = new Set([")", "»", '"', "'", "”", ",", ";", ":", "!", "?"]);
/** Toglie le virgolette e la punteggiatura ai bordi di un pezzo, senza espressioni (CodeQL). */
function senzaPunteggiatura(p: string): string {
  let i = 0;
  let j = p.length;
  while (i < j && APERTURE.has(p[i]!)) i++;
  while (j > i && CHIUSURE.has(p[j - 1]!)) j--;
  return p.slice(i, j);
}

/**
 * Le cifre che identificano, con controlli a pezzi e non con espressioni lunghe sulla domanda
 * intera (CodeQL: un'espressione che torna indietro su un testo dell'utente può costare troppo).
 */
function cifreCheIdentificano(pezzi: readonly string[]): { posta: boolean; codice: boolean; numero: boolean } {
  let posta = false;
  let codice = false;
  let numero = false;
  pezzi.forEach((grezzo, i) => {
    const p = senzaPunteggiatura(grezzo);
    const chiocciola = p.indexOf("@");
    if (chiocciola > 0 && p.indexOf(".", chiocciola + 2) > chiocciola) posta = true;
    if (CODICE_FISCALE.test(p) || IBAN.test(p) || SIGLA_CON_CIFRE.test(p.replace(/\.$/u, ""))) codice = true;
    const soloCifre = p.replace(/[.,]/gu, "");
    const quante = soloCifre.length;
    if (quante > 0 && /^\d+$/u.test(soloCifre)) {
      // 2.500, 12,500.00, 10000: un importo o un numero che identifica; 1992 e 104 restano
      if (quante >= 5 || (quante >= 4 && soloCifre !== p)) numero = true;
      const vicini = [pezzi[i - 1], pezzi[i + 1]].map((x) => (x ?? "").toLowerCase());
      if (vicini.some((x) => VALUTA.has(x))) numero = true;
    }
    if (/[€$£]/u.test(p) && /\d/u.test(p)) numero = true;
  });
  // un telefono: sette cifre e più divise da spazi o trattini (333 1234567, +39 02-1234-5678)
  let corsa = 0;
  for (const p of pezzi) {
    const c = p.replace(/[+\-()]/gu, "");
    if (c.length > 0 && /^\d+$/u.test(c)) {
      corsa += c.length;
      if (corsa >= 7) numero = true;
    } else corsa = 0;
  }
  return { posta, codice, numero };
}

/**
 * Il filtro in uscita: le categorie dei dati del tenant trovati nella domanda. Vuoto = può uscire.
 */
export function filtroInUscita(domanda: string, dati: DatiDelTenant): MotivoBlocco[] {
  const motivi = new Set<MotivoBlocco>();
  const testo = domanda.replace(/[\p{C}]/gu, " ");
  const grezze = parole(testo);
  const chiavi = grezze.map(chiave);

  const cifre = cifreCheIdentificano(testo.split(/\s+/u).filter(Boolean));
  if (cifre.posta) motivi.add("POSTA");
  if (cifre.codice) motivi.add("CODICE");
  if (cifre.numero) motivi.add("NUMERO");

  // PERSONA — nome e cognome della stessa persona, ovunque e in qualunque forma
  const presenti = new Set(chiavi.flatMap((k) => k.split(/['’.-]+/u)).filter(Boolean));
  for (const p of dati.persone) {
    const n = paroleDeiNomi([p.nome]);
    const c = paroleDeiNomi([p.cognome]);
    if (n.size > 0 && c.size > 0 && [...n].some((x) => presenti.has(x)) && [...c].some((x) => presenti.has(x))) {
      motivi.add("PERSONA");
      break;
    }
  }
  // PERSONA — un nome o un cognome del tenant scritto con la maiuscola dentro la frase
  if (!motivi.has("PERSONA")) {
    const nomi = paroleDeiNomi(dati.persone.flatMap((p) => [p.nome, p.cognome]));
    const inizioFrase = new Set<number>([0]);
    // dopo un punto, un punto di domanda o esclamativo la maiuscola è d'obbligo, non un nome
    let indice = 0;
    for (const m of testo.matchAll(PAROLA)) {
      const prima = testo.slice(0, m.index ?? 0).trimEnd();
      if (/[.?!:;]$/u.test(prima)) inizioFrase.add(indice);
      indice++;
    }
    grezze.forEach((p, i) => {
      if (inizioFrase.has(i) || !/^\p{Lu}/u.test(p)) return;
      const pezzi = chiave(p).split(/['’.-]+/u).filter(Boolean);
      if (pezzi.some((x) => nomi.has(x))) motivi.add("PERSONA");
    });
  }

  // UNITA — il nome di un'unità come lo scrive il tenant (in minuscolo è la parola comune)
  const parolePreciseDellaDomanda = grezze.map((p) => p.normalize("NFC"));
  for (const u of dati.unita) {
    const ago = parole(u).map((p) => p.normalize("NFC"));
    if (ago.length === 0) continue;
    // un'unità di una sola parola in minuscolo («vendite») è una parola comune: conta solo con la maiuscola
    if (ago.length === 1 && !/\p{Lu}/u.test(ago[0]!)) continue;
    if (contieneSequenza(parolePreciseDellaDomanda, ago)) {
      motivi.add("UNITA");
      break;
    }
  }

  // TENANT — il suo nome o il suo codice, in qualunque forma
  for (const t of dati.tenant) {
    const ago = parole(t).map(chiave);
    if (ago.length > 0 && contieneSequenza(chiavi, ago)) {
      motivi.add("TENANT");
      break;
    }
  }

  const ordine: MotivoBlocco[] = ["PERSONA", "UNITA", "TENANT", "POSTA", "CODICE", "NUMERO"];
  return ordine.filter((m) => motivi.has(m));
}

// ── chi cerca ──────────────────────────────────────────────────────────────────────────────────

export interface RisultatoGrezzo {
  title?: unknown;
  url?: unknown;
  snippet?: unknown;
  publishedAt?: unknown;
}

/** Chi porta la domanda sul web. Le prove ne iniettano uno finto: nessuna chiamata vera parte. */
export interface CercatoreWeb {
  cerca(domanda: string): Promise<RisultatoGrezzo[]>;
}

export class CercatoreNonRiuscito extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CercatoreNonRiuscito";
  }
}

export const RISULTATI_MASSIMI = 6;

/** I risultati che si possono mostrare: solo https, testi tagliati, marcati ESTERNA. */
export function risultatiEsterni(grezzi: readonly RisultatoGrezzo[]): KnowledgeWebHit[] {
  const visti = new Set<string>();
  const out: KnowledgeWebHit[] = [];
  for (const r of grezzi) {
    if (typeof r.url !== "string") continue;
    let url: URL;
    try {
      url = new URL(r.url);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" || visti.has(url.href)) continue;
    visti.add(url.href);
    const data = typeof r.publishedAt === "string" && /^\d{4}-\d{2}-\d{2}/u.test(r.publishedAt) ? r.publishedAt.slice(0, 10) : null;
    out.push({
      origin: "ESTERNA",
      title: (typeof r.title === "string" && r.title.trim() ? r.title.trim() : url.hostname).slice(0, 200),
      url: url.href,
      snippet: (typeof r.snippet === "string" ? r.snippet.trim() : "").slice(0, 600),
      publishedAt: data,
    });
    if (out.length >= RISULTATI_MASSIMI) break;
  }
  return out;
}

/**
 * Chi cerca su questa macchina: il gateway degli agenti (`POST /web/search`, lo stesso segreto
 * della ricerca di #132), che cerca con l'abbonamento. Null se non è configurato.
 */
export function cercatoreDaAmbiente(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): CercatoreWeb | null {
  const url = env.RESEARCH_GATEWAY_URL;
  const token = env.RESEARCH_GATEWAY_TOKEN;
  if (!url || !token) return null;
  return {
    async cerca(domanda: string): Promise<RisultatoGrezzo[]> {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 90_000);
      try {
        const res = await fetchImpl(`${url.replace(/\/$/u, "")}/web/search`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-research-token": token },
          body: JSON.stringify({ domanda, massimo: RISULTATI_MASSIMI }),
          signal: ctrl.signal,
        });
        const testo = await res.text();
        if (!res.ok) throw new CercatoreNonRiuscito(`il gateway ha risposto ${res.status}`);
        const corpo = JSON.parse(testo) as { risultati?: unknown };
        return Array.isArray(corpo.risultati) ? (corpo.risultati as RisultatoGrezzo[]) : [];
      } catch (e) {
        if (e instanceof CercatoreNonRiuscito) throw e;
        throw new CercatoreNonRiuscito(e instanceof Error && e.name === "AbortError" ? "nessuna risposta entro 90 s" : "la chiamata al gateway non è riuscita");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
