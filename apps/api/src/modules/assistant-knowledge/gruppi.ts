/**
 * apps/api/src/modules/assistant-knowledge/gruppi.ts — come si raggruppano le domande non coperte
 * di una settimana e che cosa propone ogni gruppo (piano del RAG voce R3b). Funzioni pure: le usa
 * `proposte-settimanali.ts`, e le prove le esercitano senza database.
 */
import { chiave } from "./domande.js";

const SOGLIA_SOMIGLIANZA = 0.5;

/** Parole che non distinguono una domanda da un'altra. */
const VUOTE = new Set([
  "della", "delle", "degli", "dello", "dell", "nella", "nelle", "negli", "nello", "sulla", "sulle", "sugli",
  "dalla", "dalle", "dagli", "alla", "alle", "agli", "allo", "come", "cosa", "sono", "quale", "quali", "quanti",
  "quante", "quanto", "quanta", "perche", "quando", "dove", "questo", "questa", "questi", "queste", "anche",
  "ogni", "tutti", "tutte", "hanno", "fatto", "fare", "essere", "mostra", "mostrami", "dammi", "elenco",
]);

/** Le radici di una domanda: le parole lunghe almeno 4 lettere, ridotte alle prime 6. */
export function radici(domanda: string): Set<string> {
  return new Set(
    domanda.split(/\s+/u).map(chiave).map((p) => p.replace(/[^a-z]/gu, ""))
      .filter((p) => p.length >= 4 && !VUOTE.has(p)).map((p) => p.slice(0, 6)),
  );
}

const somiglianza = (a: Set<string>, b: Set<string>): number => {
  let comuni = 0;
  for (const x of a) if (b.has(x)) comuni++;
  const unione = a.size + b.size - comuni;
  return unione === 0 ? 0 : comuni / unione;
};

export interface Gruppo { domande: { question: string; tenant_id: string }[]; radici: Map<string, number> }

/** Raggruppa le domande: ognuna va nel primo gruppo abbastanza simile al suo capostipite. */
export function raggruppa(domande: readonly { question: string; tenant_id: string }[]): Gruppo[] {
  const gruppi: { capo: Set<string>; g: Gruppo }[] = [];
  for (const d of domande) {
    const r = radici(d.question);
    if (r.size === 0) continue;
    const dove = gruppi.find((x) => somiglianza(x.capo, r) >= SOGLIA_SOMIGLIANZA);
    const g = dove?.g ?? { domande: [], radici: new Map<string, number>() };
    if (!dove) gruppi.push({ capo: r, g });
    g.domande.push(d);
    for (const x of r) g.radici.set(x, (g.radici.get(x) ?? 0) + 1);
  }
  return gruppi.map((x) => x.g);
}

/** Le parole che rappresentano il gruppo: le più frequenti, nella forma in cui compaiono. */
export function termini(g: Gruppo, max = 6): string {
  const scelte = [...g.radici.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([r]) => r);
  const parole = scelte.map((r) => {
    for (const d of g.domande) {
      const p = d.question.split(/\s+/u).find((w) => chiave(w).replace(/[^a-z]/gu, "").startsWith(r));
      if (p) return p.toLowerCase();
    }
    return r;
  });
  return [...new Set(parole)].join(" ");
}

const COME_SI_FA = /^(come|cosa|che cosa|perche|perché|quando|qual è la regola|quale regola|qual e la regola|cosa significa|che significa|procedura)\b/u;

export function tipoDelGruppo(g: Gruppo, concettoPerSignificato: string | null): { kind: "SINONIMO" | "CONCETTO" | "DOCUMENTO"; conceptId: string | null } {
  if (concettoPerSignificato) return { kind: "SINONIMO", conceptId: concettoPerSignificato };
  const comeSiFa = g.domande.filter((d) => COME_SI_FA.test(d.question)).length;
  return comeSiFa * 2 >= g.domande.length ? { kind: "DOCUMENTO", conceptId: null } : { kind: "CONCETTO", conceptId: null };
}
