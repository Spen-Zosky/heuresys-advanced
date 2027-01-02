/**
 * apps/agent-gateway/src/valori-letti.ts — i valori letti nel giro, per il filtro in uscita della
 * ricerca sul web (ADR-0065 D5, piano del RAG voce R5b).
 *
 * L'API ferma da sé la domanda che contiene una persona, un'unità o il nome del tenant, un codice o
 * un importo (apps/api/src/modules/assistant-knowledge/web.ts). Ciò che solo il gateway conosce sono
 * i valori che l'assistente ha letto nel giro: un titolo di posizione, una sede, il nome di un
 * progetto. Se la domanda per il web ne contiene uno, il gateway la manda all'API marcata
 * `heldBy=VALORE_LETTO`: non esce, ma resta nel diario come tutte le altre.
 *
 * Si tengono le stringhe che possono identificare: almeno quattro caratteri, con una maiuscola o
 * una cifra (un nome, un codice, un titolo); le parole tutte minuscole sono vocabolario comune.
 */
const MINIMO = 4;
const MASSIMO = 200;
const TETTO = 20_000;

const norma = (s: string): string =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();

export class ValoriLetti {
  private readonly valori = new Set<string>();

  /** Aggiunge le stringhe di una risposta letta. */
  aggiungi(dati: unknown): void {
    const pila: unknown[] = [dati];
    const visti = new Set<object>();
    while (pila.length > 0 && this.valori.size < TETTO) {
      const v = pila.pop();
      if (typeof v === "string") {
        const t = v.trim();
        if (t.length >= MINIMO && t.length <= MASSIMO && /[\p{Lu}\p{N}]/u.test(t)) this.valori.add(norma(t));
      } else if (v && typeof v === "object" && !visti.has(v)) {
        visti.add(v);
        for (const x of Array.isArray(v) ? v : Object.values(v)) pila.push(x);
      }
    }
  }

  /** Vero se la domanda contiene, come parole intere, uno dei valori letti. */
  contiene(domanda: string): boolean {
    const d = ` ${norma(domanda).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    for (const v of this.valori) {
      const ago = v.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (ago.length >= MINIMO && d.includes(` ${ago} `)) return true;
    }
    return false;
  }

  get quanti(): number {
    return this.valori.size;
  }
}
