// Sostituto vuoto di `@aws-sdk/client-s3` per il bundle statico dello showcase (PR #787, alert Dependabot 298).
//
// unzipper >= 0.12 (arriva da exceljs, che arriva da @heuresys/ui) contiene in lib/Open/index.js un
// `require('@aws-sdk/client-s3')` dentro la funzione `Open.s3_v3`, che serve ad aprire zip su S3.
// Lo showcase non la chiama mai e il pacchetto AWS non è installato, ma `next build` (Turbopack) e webpack
// risolvono ogni require al momento della build e fallirebbero con «Module not found». next.config.js punta
// qui quel nome. Se qualcuno chiamasse davvero Open.s3_v3 dal browser, l'errore lo dice subito.
throw new Error("@aws-sdk/client-s3 non è incluso nello showcase: unzipper Open.s3_v3 non è supportato qui.");
