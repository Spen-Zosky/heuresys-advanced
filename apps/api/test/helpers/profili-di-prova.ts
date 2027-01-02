/**
 * apps/api/test/helpers/profili-di-prova.ts — ADR-0066, un profilo alla volta, nelle prove.
 *
 * Chi ha più ruoli, dopo il login, deve scegliere il profilo: la sessione porta solo quello e
 * USER. Le prove impersonano persone vere, e alcune di loro hanno più ruoli; `loginRaw` sceglie il
 * profilo così, in quest'ordine:
 *   1. quello passato esplicitamente (`loginRaw(app, email, undefined, { profilo })`);
 *   2. il ruolo per cui la prova ha cercato la persona (`userWithRole(ruolo)` lo ricorda qui);
 *   3. il ruolo che `db/scripts/ruoli-dei-test.json` concede alla persona sul database di
 *      collaudo: quella concessione esiste proprio perché le prove la usano;
 *   4. il profilo predefinito della persona, scritto sotto.
 * Senza nessuno dei tre la prova si ferma e dice quali profili la persona ha: la scelta non si
 * indovina, come nel prodotto.
 *
 * Il profilo predefinito è il ruolo funzionale per cui la persona compare nelle prove (misurato
 * in produzione il 2026-12-01: 9 utenze con più di un ruolo oltre USER). Non è «il più ampio»:
 * è quello che le prove scritte prima di ADR-0066 intendevano esercitare con quella persona.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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

const RUOLI_DEI_TEST: Readonly<Record<string, string>> = (() => {
  try {
    const qui = dirname(fileURLToPath(import.meta.url));
    const file = join(qui, "..", "..", "..", "..", "db", "scripts", "ruoli-dei-test.json");
    const j = JSON.parse(readFileSync(file, "utf-8")) as { concessioni?: Array<{ email: string; ruolo: string }> };
    const out: Record<string, string> = {};
    for (const c of j.concessioni ?? []) out[c.email.toLowerCase()] ??= c.ruolo;
    return out;
  } catch {
    return {};
  }
})();

const intenzione = new Map<string, string>();

/**
 * `userWithRole` registra il ruolo per cui ha scelto la persona. L'intenzione è per persona: se
 * la stessa persona servisse a una prova per due ruoli diversi, il secondo login entrerebbe con il
 * profilo sbagliato e risponderebbe con 403 difficili da leggere. Per questo `userWithRole` evita
 * le persone già prese per un altro ruolo, e qui un conflitto rimasto si dichiara nel log.
 */
export function ricordaProfilo(email: string, ruolo: string): void {
  const k = email.toLowerCase();
  const prima = intenzione.get(k);
  if (prima && prima !== ruolo) {
    // Non si ferma la prova: può darsi che usi solo uno dei due attori. Lo si dice, perché un 403
    // che ne segue nasce da qui.
    console.warn(
      `ADR-0066: ${email} serve alla prova sia come ${prima} sia come ${ruolo}, ma una sessione ` +
        `porta un profilo solo: entrerà come ${ruolo}. Se serve l'altro, passa il profilo a loginRaw.`,
    );
  }
  intenzione.set(k, ruolo);
}

/** Le persone già prese per un ruolo diverso da `ruolo`: `userWithRole` le evita. */
export function presePerAltriRuoli(ruolo: string): string[] {
  return [...intenzione.entries()].filter(([, r]) => r !== ruolo).map(([e]) => e);
}

/** Registra un profilo solo se la prova non ne ha già intenzione per la persona. */
export function ricordaProfiloSeLibero(email: string, ruolo: string): void {
  if (!intenzione.has(email.toLowerCase())) intenzione.set(email.toLowerCase(), ruolo);
}

/** Il profilo con cui la prova vuole la persona, se lo si sa. */
export function profiloPer(email: string): string | undefined {
  const k = email.toLowerCase();
  return intenzione.get(k) ?? RUOLI_DEI_TEST[k] ?? PROFILO_PREDEFINITO[k];
}
