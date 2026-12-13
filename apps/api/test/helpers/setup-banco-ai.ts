/**
 * apps/api/test/helpers/setup-banco-ai.ts — setup delle prove sul banco isolato HEURESYS-AI (`vitest.heuresys-ai.config.ts`).
 *
 * Come `setup.ts` per l'isolamento: ogni file gira in UNA transazione annullata alla fine (D-52), quindi sul banco
 * non resta niente. Non carica i segreti TOTP delle fixture E2E (`mfa-fixture-secrets.ts`): le prove del banco non
 * fanno login e la chiave che li decifra non c'è, né deve esserci. Le chiavi dell'API le mette `chiavi-di-prova.ts`,
 * che gira prima.
 */
import { beforeAll, afterAll } from "vitest";

const { beginFileTx, endFileTx } = await import("./tx-isolation.js");
beforeAll(async () => {
  await beginFileTx();
});
afterAll(async () => {
  await endFileTx();
});
