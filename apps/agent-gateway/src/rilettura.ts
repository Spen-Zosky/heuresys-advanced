/**
 * apps/agent-gateway/src/rilettura.ts — la rilettura dal vivo dei pezzi della biblioteca che
 * vengono dai dati del tenant (ADR-0065 D3b, piano del RAG voce R4).
 *
 * Per lo scaffale TENANT l'indice è un segnalibro: il pezzo porta `livePath`, la rotta di lettura
 * della sua riga, e il testo che arriva al modello è quello che la persona legge adesso con la sua
 * sessione, con perimetro, {omissis}, 403 e secondo fattore come nelle pagine. Un pezzo che la
 * rilettura nega (NON_AUTORIZZATO), chiede la conferma del secondo fattore, o non trova più (404 o
 * altro errore) esce dal risultato: l'indice da solo non mostra mai un testo del tenant.
 *
 * I DOCUMENTI AZIENDALI (R4b). Per un pezzo di genere `documento` la rilettura è la verifica: la
 * pagina dell'area personale risponde solo se il documento è pubblicato, nella sua finestra e la
 * persona sta nel suo pubblico. Il testo resta quello del pezzo, perché porta la pagina e il
 * paragrafo del PDF che la pagina non ha; il documento intero si apre dalla sua pagina.
 */

/** Oltre questa misura la risposta viva si tronca: il modello ha già la fonte da aprire. */
export const RILETTURA_MAX = 4000;

interface Pezzo { livePath?: string | null; kind?: unknown; text?: unknown; [k: string]: unknown }

/** I generi la cui rilettura verifica l'accesso e lascia il testo del pezzo. */
export const GENERI_VERIFICATI: ReadonlySet<string> = new Set(["documento"]);

const negata = (v: unknown): boolean => {
  const esito = (v as { esito?: unknown } | null)?.esito;
  return esito === "NON_AUTORIZZATO" || esito === "CONFERMA_SECONDO_FATTORE";
};

/**
 * Rilegge i pezzi con `livePath` e sostituisce il testo dell'indice con la risposta viva. I pezzi
 * senza `livePath` (scaffale della piattaforma) restano come sono. Le riletture sono in sequenza:
 * al più otto pezzi, e ognuna passa dai limiti del giro come ogni altra lettura.
 */
export async function rileggiPezzi(risposta: unknown, leggi: (percorso: string) => Promise<unknown>): Promise<unknown> {
  const hits = (risposta as { hits?: unknown } | null)?.hits;
  if (!Array.isArray(hits)) return risposta;
  const tenuti: Pezzo[] = [];
  let tolti = 0;
  for (const h of hits as Pezzo[]) {
    if (!h.livePath) { tenuti.push(h); continue; }
    let vivo: unknown;
    try {
      vivo = await leggi(h.livePath);
    } catch {
      tolti += 1;
      continue;
    }
    if (negata(vivo)) { tolti += 1; continue; }
    if (typeof h.kind === "string" && GENERI_VERIFICATI.has(h.kind)) { tenuti.push({ ...h, riletto: true }); continue; }
    const testo = JSON.stringify(vivo);
    tenuti.push({ ...h, text: testo.length > RILETTURA_MAX ? `${testo.slice(0, RILETTURA_MAX)}…` : testo, riletto: true });
  }
  return { ...(risposta as object), hits: tenuti, ...(tolti > 0 ? { pezziTolti: tolti } : {}) };
}
