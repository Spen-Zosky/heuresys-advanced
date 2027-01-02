/**
 * Serializzazione delle colonne **date-only** (RD-09: `date`, non `timestamptz`).
 *
 * Il driver `pg` restituisce una colonna `date` come `Date` costruita a
 * MEZZANOTTE LOCALE del processo. Farla passare per `toISOString()` la riporta a
 * UTC e, per qualunque fuso a est di Greenwich, la sposta al **giorno
 * precedente**: il database dice `2026-07-01` e l'API risponde `2026-06-30`.
 *
 * È un difetto invisibile dove il processo gira a UTC — la VM di produzione — e
 * sistematico ovunque altrove: ogni macchina di sviluppo italiana, e qualunque
 * futuro deploy in un fuso diverso. Per questo era sopravvissuto in 17 punti di
 * 7 moduli con un commento che lo dichiarava («ignoring TZ drift») invece di
 * risolverlo.
 *
 * Una data senza orario è un fatto del CALENDARIO, non un istante: va letta e
 * scritta nel calendario locale, mai convertita in un fuso.
 *
 * Falsificabilità: `test/date-only.test.ts` costruisce il caso a fuso italiano e
 * pretende che la lettura sbagliata e quella giusta DIVERGANO — altrimenti il
 * test passerebbe anche con il difetto in piedi (come accadeva nella CI a UTC).
 */

/** La data di calendario locale di `d`, come `YYYY-MM-DD`. `null` passa. */
export function toDateOnly(d: Date | string | null | undefined): string | null {
  if (d === null || d === undefined) return null;
  if (typeof d === "string") return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const g = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${g}`;
}

/**
 * La data di OGGI nel calendario locale. Mai `new Date().toISOString()`: fra
 * mezzanotte e le 02:00 di Roma restituirebbe ieri.
 */
export function todayDateOnly(): string {
  return toDateOnly(new Date())!;
}

/**
 * La data di OGGI a Roma, come espressione SQL. È la data con cui la piattaforma scrive la
 * validità dei documenti: chi la rilegge deve usare questa e mai `CURRENT_DATE`, che segue il
 * fuso della sessione. In produzione la sessione è a UTC, e fra la mezzanotte e l'una di Roma
 * (le due d'estate) `CURRENT_DATE` è ancora ieri: un documento appena pubblicato restava
 * invisibile, e uno scaduto restava visibile.
 *
 * Falsificabilità: `test/oggi-a-roma.integration.test.ts` sposta il fuso della sessione di un
 * giorno intero, così le due date divergono a qualunque ora giri la prova.
 */
export const OGGI_A_ROMA_SQL = "(now() AT TIME ZONE 'Europe/Rome')::date";

const GIORNO_A_ROMA = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });

/** Lo stesso giorno di `OGGI_A_ROMA_SQL`, per il codice: oggi a Roma, o fra `giorni` giorni, come `YYYY-MM-DD`. */
export function oggiARoma(giorni = 0, adesso = new Date()): string {
  const d = new Date(`${GIORNO_A_ROMA.format(adesso)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + giorni);
  return d.toISOString().slice(0, 10);
}
