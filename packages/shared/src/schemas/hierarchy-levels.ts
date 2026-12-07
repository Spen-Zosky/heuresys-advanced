/**
 * packages/shared/src/schemas/hierarchy-levels.ts
 *
 * Il principio gerarchia-livelli (#265): chi sta sopra non ha mai un livello contrattuale inferiore a chi sta sotto.
 * Qui vive solo la FORMA dell'avviso: la regola sta in apps/api/src/modules/hierarchy-levels/logic.ts.
 * È un avviso con motivazione scritta, non un blocco. Non porta dati personali: nomina i posti, non le persone.
 */

import { z } from "zod";

export const AvvisoGerarchiaSchema = z.object({
  unitaId: z.string(),
  unitaNome: z.string(),
  responsabileId: z.string(),
  responsabileLivello: z.string(),
  sottopostoId: z.string(),
  sottopostoPosto: z.string(),
  sottopostoLivello: z.string(),
  motivazione: z.string(),
});
export type AvvisoGerarchia = z.infer<typeof AvvisoGerarchiaSchema>;

export const LivelloNonValutabileSchema = z.object({
  id: z.string(),
  posto: z.string(),
  livello: z.string().nullable(),
  ragione: z.enum(["LIVELLO_ASSENTE", "LIVELLO_FUORI_SCALA"]),
});
export type LivelloNonValutabile = z.infer<typeof LivelloNonValutabileSchema>;

/**
 * Da dove viene l'ordine dei livelli: dal contratto collettivo caricato in un modello. ATTIVAZIONI = i modelli che il tenant ha
 * attivi; CORSA = il modello più recente caricato per il tenant (registro delle corse), usato solo quando i modelli attivi non
 * portano il contratto; ASSENTE = nessun contratto caricato, nulla da dire.
 */
export const SCALA_FONTE_VALUES = ["MODELLO", "ATTIVAZIONI", "CORSA", "ASSENTE"] as const;

export const HierarchyLevelsCheckQuerySchema = z.object({
  /** Un modello (versione di variante) non ancora attivato: se manca, si controlla l'organigramma del tenant. */
  modelVersionId: z.uuid().optional(),
});
export type HierarchyLevelsCheckQuery = z.infer<typeof HierarchyLevelsCheckQuerySchema>;

/** Un livello della scala come il contratto collettivo lo chiama: il codice resta per i confronti, a video va il nome. */
export const LivelloDellaScalaSchema = z.object({
  codice: z.string(),
  nome: z.string().nullable(),
  minimoAnnuo: z.number().nullable(),
});
export type LivelloDellaScala = z.infer<typeof LivelloDellaScalaSchema>;

export const HierarchyLevelsCheckResponseSchema = z.object({
  oggetto: z.enum(["MODELLO", "TENANT"]),
  scala: z.object({
    fonte: z.enum(SCALA_FONTE_VALUES),
    livelli: z.array(z.string()),
    /** Gli stessi livelli di `livelli`, nello stesso ordine, con nome e minimo annuo (pagina Livelli gerarchici). */
    dettagli: z.array(LivelloDellaScalaSchema),
  }),
  unitaControllate: z.number().int(),
  avvisi: z.array(AvvisoGerarchiaSchema),
  nonValutabili: z.array(LivelloNonValutabileSchema),
  /**
   * [collaudo B, P1.7] Sull'organigramma del tenant: quante righe (avvisi più non valutabili) esistono
   * fuori dalla catena di chi guarda e non gli si mostrano, perché nominano persone con il loro livello.
   * 0 per il mandato HR, il DPO e la piattaforma; assente sul controllo di un modello.
   */
  fuoriPerimetro: z.number().int().optional(),
});
export type HierarchyLevelsCheckResponse = z.infer<typeof HierarchyLevelsCheckResponseSchema>;
