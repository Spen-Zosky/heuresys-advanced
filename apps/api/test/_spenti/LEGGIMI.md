# Prove dei giudizi spenti

Qui stanno le prove d'integrazione dei giudizi che dall'8/12/2026 sono **spenti per tutti**
(decisione di Enzo, piano `docs/piani/ragionamento-piattaforma_20261208/GIRO1.md`): rischio di
uscita calcolato, prontezza calcolata, divario di competenze, previsioni di prestazione, e il
ricalcolo notturno che li produceva.

- L'elenco dei giudizi spenti è uno solo: `GIUDIZI_SPENTI` in
  `packages/shared/src/schemas/giudizi-spenti.ts`. Le rotte rispondono 410
  `JUDGMENT_SWITCHED_OFF`, e lo prova `../giudizi-spenti.integration.test.ts`.
- Questi file **non girano**: `vitest.config.ts` esclude `test/_spenti/**`. Restano compilati
  da `pnpm typecheck:test`, così non invecchiano in silenzio.
- **Quando tornano.** Un giudizio si riaccende solo dopo la prova sui dati (giro 5 del piano):
  si toglie la sua riga da `GIUDIZI_SPENTI`, si riportano qui sopra i suoi file con `git mv`
  (correggendo i percorsi degli import) e si aggiornano i casi di `giudizi-spenti`. Quando la
  cartella è vuota, si toglie anche l'esclusione da `vitest.config.ts`.

File e giudizio:

| file | giudizio |
|---|---|
| `insights.integration.test.ts`, `insights-recompute-cli.integration.test.ts` | rischio di uscita (e i tre ricalcoli) |
| `insights-p2.integration.test.ts` | prontezza calcolata, divario di competenze |
| `insights-mask.integration.test.ts`, `insights-scope.integration.test.ts` | i tre giudizi degli insight |
| `predictions*.integration.test.ts` | previsioni |
