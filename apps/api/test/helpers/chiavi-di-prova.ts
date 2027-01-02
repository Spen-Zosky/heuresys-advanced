/**
 * apps/api/test/helpers/chiavi-di-prova.ts — chiavi e segreto dei cookie usa-e-getta, solo per le prove.
 *
 * Il modulo d'ambiente dell'API (`src/config/env.ts`) all'avvio pretende una coppia RS256 e un segreto dei cookie:
 * di solito arrivano dal `.env` e dai file della radice del repo. Su un banco isolato (mandato HEURESYS-AI-20261212,
 * X-03) non c'è nessuno dei due, e i segreti veri non si leggono. Qui, PRIMA che il modulo d'ambiente si carichi,
 * se e solo se manca tutto, si genera in memoria una coppia nuova e un segreto casuale: nessuna chiave esiste mai su
 * disco e nessuna chiave impostata viene sostituita.
 *
 * Agisce solo quando: la variabile manca, il file che `env.ts` leggerebbe al suo posto non esiste, e il `.env` della
 * radice non c'è (altrimenti decide lui). Nella CI e sulle macchine con le chiavi vere non fa niente. Non è importato
 * da nessun codice di `src/`.
 */
import { existsSync } from "node:fs";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const radice = process.env.HEURESYS_REPO_ROOT
  ? resolve(process.env.HEURESYS_REPO_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

if (!existsSync(resolve(radice, ".env"))) {
  const mancaPrivata = !process.env.JWT_PRIVATE_KEY && !existsSync(resolve(radice, ".secrets/jwt_private.pem"));
  const mancaPubblica = !process.env.JWT_PUBLIC_KEY && !existsSync(resolve(radice, ".secrets/jwt_public.pem"));
  if (mancaPrivata && mancaPubblica) {
    const coppia = generateKeyPairSync("rsa", {
      modulusLength: 3072,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    process.env.JWT_PRIVATE_KEY = coppia.privateKey;
    process.env.JWT_PUBLIC_KEY = coppia.publicKey;
  }
  if (!process.env.COOKIE_SECRET) process.env.COOKIE_SECRET = randomBytes(32).toString("hex");
}
