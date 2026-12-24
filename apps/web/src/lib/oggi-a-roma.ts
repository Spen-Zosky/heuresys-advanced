/**
 * Il giorno di OGGI a Roma, come `YYYY-MM-DD`: è il calendario con cui il server decide se una delega
 * è in vigore. `new Date().toISOString().slice(0, 10)` dà il giorno UTC, che fra la mezzanotte e l'una
 * di Roma (le due d'estate) è ancora ieri.
 */
export function oggiARoma(adesso: Date = new Date()): string {
  return adesso.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
}
