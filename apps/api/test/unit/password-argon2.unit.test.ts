/**
 * Le password salvate restano valide quando cambia la libreria argon2.
 *
 * argon2 0.45.0 e 0.45.1 scrivevano i parametri dell'hash nell'ordine `m,p,t` invece di `m,t,p`,
 * l'ordine che lo standard PHC prescrive (corretto dalla 0.45.2). Gli hash già salvati con il
 * vecchio ordine devono continuare ad aprire la porta alla password giusta, e solo a quella.
 */
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../src/modules/auth/password.js";

const ORDINE_STANDARD = /^\$argon2id\$v=19\$m=65536,t=3,p=4\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/;
/** Lo stesso hash come lo scriveva la 0.45.1: cambia solo l'ordine dei parametri. */
const comePrima = (h: string) => h.replace("m=65536,t=3,p=4", "m=65536,p=4,t=3");

describe("hash delle password", () => {
  it("un hash nuovo ha i parametri nell'ordine dello standard", async () => {
    expect(await hashPassword("frase-di-prova")).toMatch(ORDINE_STANDARD);
  });

  it("un hash salvato con l'ordine vecchio accetta la password giusta e rifiuta quella sbagliata", async () => {
    const vecchio = comePrima(await hashPassword("frase-di-prova"));
    expect(vecchio).toContain("$m=65536,p=4,t=3$");
    expect(await verifyPassword(vecchio, "frase-di-prova")).toEqual({ ok: true, needsRehash: false });
    expect(await verifyPassword(vecchio, "frase-sbagliata")).toEqual({ ok: false, needsRehash: false });
  });
});
