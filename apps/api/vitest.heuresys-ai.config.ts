/**
 * apps/api/vitest.heuresys-ai.config.ts — le prove del mandato HEURESYS-AI-20261212 sul banco isolato (X-03).
 *
 * Parte dalla configurazione della suite (`vitest.config.ts`) e cambia tre cose: gira solo le prove `heuresys-ai-*`;
 * nessun globalSetup (lucchetto e censimento della suite intera); il setup non carica i segreti TOTP delle fixture
 * E2E e mette chiavi usa-e-getta create in memoria (`test/helpers/chiavi-di-prova.ts`). Il database lo dice
 * l'ambiente della riga di comando: sul banco `POSTGRES_HOST=/var/run/postgresql POSTGRES_PORT=5436
 * POSTGRES_USER=ubuntu POSTGRES_DB=heuresys_banco_ai_<N>`.
 *
 *   pnpm exec vitest run -c vitest.heuresys-ai.config.ts
 */
import { defineConfig } from "vitest/config";
import base from "./vitest.config.js";

// Niente mergeConfig: concatenerebbe gli elenchi (include, setupFiles) con quelli della suite.
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["test/heuresys-ai-*.integration.test.ts"],
    // la suite le esclude (vitest.config.ts): qui si torna all'esclusione di base, senza quella voce
    exclude: ["test/unit/**", "**/node_modules/**"],
    globalSetup: [],
    setupFiles: ["./test/helpers/chiavi-di-prova.ts", "./test/helpers/setup-banco-ai.ts"],
  },
});
