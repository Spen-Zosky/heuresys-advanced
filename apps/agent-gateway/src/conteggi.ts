/**
 * I conteggi per sottoinsieme li fa il sistema, non il modello (difetto del 2026-11-28: l'assistente
 * scrisse «10 posizioni critiche» su una lettura con 21 righe, di cui 11 critiche e 10 non critiche, e
 * contraddisse da sé la propria tabella). Su una lettura con un elenco `items`, per ogni campo vero/falso
 * presente in tutte le righe il gateway aggiunge quante righe sono vere e quante false, sulle righe
 * effettivamente lette. Non cambia le righe e non tocca i campi mascherati ({omissis}): un campo che in
 * qualche riga non è vero o falso non si conta.
 *
 * Allo stesso modo si contano i campi a scelta (orizzonte di prontezza, stato, criticità): in inglese
 * l'assistente scrisse «6 pronti ora, 3 a sei mesi, 7 a un anno, 6 a due anni» su 22 candidati che nel
 * database, e nella sua stessa tabella, erano 5, 3, 7 e 7.
 */

type Riga = Record<string, unknown>;

export interface ConteggiBooleani {
  suRighe: number;
  perCampo: Record<string, { true: number; false: number }>;
  /** per ogni campo a scelta, quante righe per ciascun valore («(assente)» per i vuoti) */
  perValore?: Record<string, Record<string, number>>;
  nota: string;
}

const MAX_CAMPI = 12;
const MAX_VALORI = 12;
/** Un valore a scelta della piattaforma: maiuscole, cifre e trattini bassi (READY_NOW, CANDIDATE). */
const SCELTA = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;
/** Campi scritti in maiuscolo che non sono una scelta: codici, identificativi, valute. */
const NON_SCELTA = /(code|codice|id|currency|valuta|sigla)$/i;

function contaScelte(righe: Riga[]): Record<string, Record<string, number>> {
  const perValore: Record<string, Record<string, number>> = {};
  const campi = new Set(righe.flatMap((r) => Object.keys(r)));
  for (const campo of campi) {
    if (NON_SCELTA.test(campo)) continue;
    const valori = righe.map((r) => r[campo] ?? null);
    if (!valori.every((v) => v === null || (typeof v === "string" && SCELTA.test(v)))) continue;
    const conta = new Map<string, number>();
    for (const v of valori) {
      const chiave = (v as string | null) ?? "(assente)";
      conta.set(chiave, (conta.get(chiave) ?? 0) + 1);
    }
    if (valori.every((v) => v === null) || conta.size > MAX_VALORI) continue;
    perValore[campo] = Object.fromEntries(conta);
    if (Object.keys(perValore).length >= MAX_CAMPI) break;
  }
  return perValore;
}

export function contaBooleani(dati: unknown): ConteggiBooleani | null {
  if (!dati || typeof dati !== "object") return null;
  const righe = (dati as Record<string, unknown>)["items"];
  if (!Array.isArray(righe) || righe.length < 2) return null;
  if (!righe.every((r) => r && typeof r === "object" && !Array.isArray(r))) return null;
  const prima = righe[0] as Riga;
  const perCampo: Record<string, { true: number; false: number }> = {};
  for (const campo of Object.keys(prima)) {
    if (typeof prima[campo] !== "boolean") continue;
    if (!righe.every((r) => typeof (r as Riga)[campo] === "boolean")) continue;
    const vere = righe.filter((r) => (r as Riga)[campo] === true).length;
    perCampo[campo] = { true: vere, false: righe.length - vere };
    if (Object.keys(perCampo).length >= MAX_CAMPI) break;
  }
  const perValore = contaScelte(righe as Riga[]);
  const haScelte = Object.keys(perValore).length > 0;
  if (Object.keys(perCampo).length === 0 && !haScelte) return null;
  const total = (dati as Record<string, unknown>)["total"];
  const parziale = typeof total === "number" && total > righe.length;
  return {
    suRighe: righe.length,
    perCampo,
    ...(haScelte ? { perValore } : {}),
    nota: "conteggi fatti dal sistema sulle righe lette: per quanti sono veri o falsi, e per le ripartizioni per valore (perValore), usa questi numeri, non contare a mente" +
      (parziale ? `. Attenzione: riguardano solo le ${righe.length} righe di questa pagina su ${total}: per la ripartizione completa leggi tutte le pagine e somma` : ""),
  };
}
