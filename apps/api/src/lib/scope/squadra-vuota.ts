/**
 * apps/api/src/lib/scope/squadra-vuota.ts
 *
 * Il perimetro di squadra vuoto non è «tutta la banca».
 *
 * I lettori di analisi e Panoramica filtrano per squadra con `if (teamPositionIds.length > 0)`:
 * con l'elenco vuoto il filtro non si applicava e un capo che non dirige nessuna unità riceveva
 * i numeri dell'intero tenant come se fossero della sua squadra. Il giro 1 del ragionamento lo ha
 * corretto per i soli KPI (G1-10); il giro 2 (13/12/2026) lo corregge per tutta la classe, qui:
 * un perimetro di squadra vuoto diventa un elenco che non corrisponde a nessuna posizione, così
 * ogni filtro esistente si applica e conta zero.
 */

/** Un identificativo che nessuna posizione ha: il filtro si applica e non trova niente. */
export const NESSUNA_POSIZIONE = "00000000-0000-0000-0000-000000000000";

export function perimetroDiSquadra(diSquadra: boolean, posizioni: string[]): string[] {
  return diSquadra && posizioni.length === 0 ? [NESSUNA_POSIZIONE] : posizioni;
}
