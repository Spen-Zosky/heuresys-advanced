/**
 * packages/shared/src/schemas/risoluzione.ts — GET /v1/me/quadro/:chiave/risoluzione.
 *
 * Enzo, 2026-12-02: ogni avviso non verde (e ogni spia del cockpit) deve poter essere cliccato e
 * portare a un percorso che si lancia e si COMPLETA dalla piattaforma. Il percorso è uno solo per
 * tutti: proponi (l'agente o la regola) → conferma (la persona col ruolo giusto) → esegui →
 * verifica (l'avviso si ricalcola e torna verde). Qui sta ciò che il pannello comune mostra:
 * i passi, gli elementi interessati e, quando l'API esiste già, l'azione eseguibile sul posto.
 */
import { z } from "zod";

export const PassoRisoluzioneSchema = z.object({
  codice: z.enum(["proponi", "conferma", "esegui", "verifica"]),
  titolo: z.string(),
  dettaglio: z.string(),
});
export type PassoRisoluzione = z.infer<typeof PassoRisoluzioneSchema>;

/** Un'azione che il pannello sa eseguire con un'API già esistente. */
export const AzioneRisoluzioneSchema = z.object({
  codice: z.enum(["approva", "rifiuta"]),
  etichetta: z.string(),
  metodo: z.literal("POST"),
  /** il percorso /v1/... già esistente, con l'id dell'elemento dentro */
  percorso: z.string(),
  corpo: z.record(z.string(), z.unknown()),
});

export const ElementoRisoluzioneSchema = z.object({
  id: z.string(),
  /** «Cognome, Nome» per le persone */
  etichetta: z.string(),
  contesto: z.string().nullable(),
  /** dove si apre l'elemento esatto */
  href: z.string(),
  azioni: z.array(AzioneRisoluzioneSchema),
});
export type ElementoRisoluzione = z.infer<typeof ElementoRisoluzioneSchema>;

export const RisoluzioneResponseSchema = z.object({
  chiave: z.string(),
  /** chi decide, in parole */
  chiDecide: z.string(),
  /** il percorso è completabile dal pannello (almeno un'azione eseguibile) */
  completabile: z.boolean(),
  /** se non lo è: che cosa manca, detto chiaro */
  mancante: z.string().nullable(),
  passi: z.array(PassoRisoluzioneSchema),
  elementi: z.array(ElementoRisoluzioneSchema),
  totale: z.number().int(),
});
export type RisoluzioneResponse = z.infer<typeof RisoluzioneResponseSchema>;

export const RisoluzioneParamsSchema = z.object({ chiave: z.string().min(1).max(80) });
export const RisoluzioneQuerySchema = z.object({ lingua: z.enum(["it", "en"]).optional() });
