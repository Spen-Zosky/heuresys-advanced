/**
 * apps/agent-gateway/src/strada-del-giro.ts — da quale strada è arrivata la risposta di un giro
 * (ADR-0065 D11 livello 4, piano del RAG voce R3b).
 *
 * Alla fine di ogni giro il gateway registra nell'API una riga: CONCETTO se l'assistente ha letto
 * dati del tenant (anche negati: il dato c'è, la persona non può vederlo), BIBLIOTECA se ha
 * risposto solo con pezzi della biblioteca, WEB se ha risposto solo con risultati della ricerca sul
 * web (voce R5b), NON_COPERTA se non ha trovato niente. Le fonti interne vengono prima: un giro che
 * ha letto dati o biblioteca e anche il web resta CONCETTO o BIBLIOTECA. Le domande NON_COPERTA, rese
 * generiche dall'API, alimentano le proposte settimanali.
 *
 * Il catalogo dei concetti (`{catalogo:true}`) non conta: consultare la mappa non è rispondere.
 */
export type Strada = "CONCETTO" | "BIBLIOTECA" | "WEB" | "NON_COPERTA";

const BIBLIOTECA = "/assistant-knowledge/search";
const WEB = "/assistant-knowledge/web";

export class StradaDelGiro {
  private dati = 0;
  private biblioteca = 0;
  private web = 0;

  /** Una lettura riuscita o negata del giro, con il percorso chiamato e la risposta (se c'è). */
  lettura(percorso: string, risposta: unknown, negata = false): void {
    const senzaQuery = percorso.split("?")[0] ?? percorso;
    if (senzaQuery === BIBLIOTECA) {
      const hits = (risposta as { hits?: unknown } | null)?.hits;
      if (!negata && Array.isArray(hits) && hits.length > 0) this.biblioteca += 1;
      return;
    }
    if (senzaQuery === WEB) {
      const r = risposta as { status?: unknown; hits?: unknown } | null;
      if (!negata && r?.status === "ESEGUITA" && Array.isArray(r.hits) && r.hits.length > 0) this.web += 1;
      return;
    }
    if (senzaQuery.startsWith("/assistant-knowledge/")) return;
    this.dati += 1;
  }

  strada(): Strada {
    if (this.dati > 0) return "CONCETTO";
    if (this.biblioteca > 0) return "BIBLIOTECA";
    if (this.web > 0) return "WEB";
    return "NON_COPERTA";
  }
}
