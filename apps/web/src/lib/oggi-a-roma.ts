/**
 * Il giorno di OGGI a Roma, come `YYYY-MM-DD`: è il calendario con cui il server decide se una delega
 * è in vigore. `new Date().toISOString().slice(0, 10)` dà il giorno UTC, che fra la mezzanotte e l'una
 * di Roma (le due d'estate) è ancora ieri.
 */
export function oggiARoma(adesso: Date = new Date()): string {
  return adesso.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
}

/** `giorno` più `giorni` di calendario: sommare le ore all'istante sbaglierebbe di uno al cambio dell'ora. */
export function piuGiorni(giorno: string, giorni: number): string {
  const d = new Date(`${giorno}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + giorni);
  return d.toISOString().slice(0, 10);
}
