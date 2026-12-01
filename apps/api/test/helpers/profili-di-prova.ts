/**
 * apps/api/test/helpers/profili-di-prova.ts — ADR-0066, un profilo alla volta, nelle prove.
 *
 * Chi ha più ruoli, dopo il login, deve scegliere il profilo: la sessione porta solo quello e
 * USER. Le prove impersonano persone vere, e alcune di loro hanno più ruoli; `loginRaw` sceglie il
 * profilo così, in quest'ordine:
 *   1. quello passato esplicitamente (`loginRaw(app, email, undefined, { profilo })`);
 *   2. il ruolo per cui la prova ha cercato la persona (`userWithRole(ruolo)` lo ricorda qui);
 *   3. il profilo predefinito della persona, scritto sotto.
 * Senza nessuno dei tre la prova si ferma e dice quali profili la persona ha: la scelta non si
 * indovina, come nel prodotto.
 *
 * Il profilo predefinito è il ruolo funzionale per cui la persona compare nelle prove (misurato
 * in produzione il 2026-12-01: 9 utenze con più di un ruolo oltre USER). Non è «il più ampio»:
 * è quello che le prove scritte prima di ADR-0066 intendevano esercitare con quella persona.
 */

export const PROFILO_PREDEFINITO: Readonly<Record<string, string>> = {
  "valentina.conti@rtl-bank.org": "HRMS_MANAGER",
  "maria.colombo@rtl-bank.org": "PEOPLE_MANAGER",
  "beatrice.russo@rtl-bank.org": "RECRUITER",
  "luca.bianchi@rtl-bank.org": "PROCESS_OWNER",
  "marco.bruno@rtl-bank.org": "DATA_STEWARD",
  "paolo.barbieri@rtl-bank.org": "BLUEPRINT_MANAGER",
  "alice.costa@rtl-bank.org": "SECURITY_ADMIN",
  "andrea.martino@rtl-bank.org": "WHISTLEBLOWING_CUSTODIAN",
  "enzo.spenuso@heuresys.com": "PLATFORM_ADMIN",
};

const intenzione = new Map<string, string>();

/** `userWithRole` registra il ruolo per cui ha scelto la persona. */
export function ricordaProfilo(email: string, ruolo: string): void {
  intenzione.set(email.toLowerCase(), ruolo);
}

/** Il profilo con cui la prova vuole la persona, se lo si sa. */
export function profiloPer(email: string): string | undefined {
  const k = email.toLowerCase();
  return intenzione.get(k) ?? PROFILO_PREDEFINITO[k];
}
