/**
 * Giro 3 del ragionamento, voce G3-13: le viste della successione (domanda D07), scelte da Enzo il
 * 14/12/2026 sulle bozze (`docs/piani/ragionamento-piattaforma_20261208/GIRO3.md`).
 *
 * Le due viste dicono solo quanti candidati coprono un posto e con quale prontezza: nessun nome di
 * candidato. La prontezza è quella dichiarata dalla Direzione Risorse Umane nei piani di
 * successione; quella calcolata resta spenta (PRONTEZZA_CALCOLATA) fino al confronto cieco.
 *
 * Criticità: `REGISTRO` è la posizione iscritta nel registro delle posizioni critiche
 * (`lib/posizioni-critiche.ts`); gli altri valori sono il grado dell'anagrafica, che si conta a parte.
 */
import { z } from "zod";

const Data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const CriticitaSuccessioneSchema = z.enum(["REGISTRO", "CRITICAL", "HIGH", "MEDIUM", "LOW"]);
export type CriticitaSuccessione = z.infer<typeof CriticitaSuccessioneSchema>;

/** Quanti candidati coprono un posto, per prontezza dichiarata. */
export const CoperturaSchema = z.object({
  candidates: z.number().int().min(0),
  readyNow: z.number().int().min(0),
  /** Pronti entro un anno, esclusi quelli pronti ora (6 mesi e un anno). */
  withinYear: z.number().int().min(0),
  /** Pronti entro due anni. */
  withinTwoYears: z.number().int().min(0),
  /** Esiste un piano di successione non archiviato per il posto. */
  hasPlan: z.boolean(),
  /** Data dell'ultimo aggiornamento dei candidati del posto; null se non ce ne sono. */
  updatedOn: Data.nullable(),
});
export type Copertura = z.infer<typeof CoperturaSchema>;

/** Una riga della tavola della successione. */
export const RigaTavolaSchema = CoperturaSchema.extend({
  positionId: z.uuid(),
  positionTitle: z.string(),
  unitName: z.string().nullable(),
  unitType: z.string().nullable(),
  criticality: CriticitaSuccessioneSchema.nullable(),
  /** Candidati pronti entro un anno il cui posto primario non ha a sua volta un candidato. */
  chainGaps: z.number().int().min(0),
});
export type RigaTavola = z.infer<typeof RigaTavolaSchema>;

export const TavolaSuccessioneQuerySchema = z.object({
  /** `tutto`: il perimetro di chi guarda; `vertice`: Direttore Generale e prime linee. */
  perimetro: z.enum(["tutto", "vertice"]).default("tutto"),
});
export type TavolaSuccessioneQuery = z.infer<typeof TavolaSuccessioneQuerySchema>;

export const TavolaSuccessioneSchema = z.object({
  /** `TENANT` per il mandato HR, `UNITA` per chi guida una struttura (il suo sotto-albero). */
  scope: z.enum(["TENANT", "UNITA"]),
  summary: z.object({
    /** Posizioni attive nel registro delle critiche. */
    critical: z.number().int().min(0),
    criticalWithPlan: z.number().int().min(0),
    criticalReadyNow: z.number().int().min(0),
    criticalWithinYear: z.number().int().min(0),
    /** Ad alta criticità (anagrafica), fuori dal registro, senza un candidato. */
    highWithoutCandidates: z.number().int().min(0),
    /** Di cui in una filiale. */
    highWithoutCandidatesBranch: z.number().int().min(0),
    chainGaps: z.number().int().min(0),
  }),
  items: z.array(RigaTavolaSchema),
  /** Ultimo aggiornamento delle prontezze nel perimetro; null se non ce ne sono. */
  al: Data.nullable(),
});
export type TavolaSuccessione = z.infer<typeof TavolaSuccessioneSchema>;

/** Un posto della squadra di chi guarda (le posizioni che riportano alla sua). */
export const PostoSquadraSchema = CoperturaSchema.extend({
  positionId: z.uuid(),
  positionTitle: z.string(),
  /** Titolari attivi, «Cognome, Nome»; vuoto se il posto è vacante. */
  holders: z.array(z.string()),
  criticality: CriticitaSuccessioneSchema.nullable(),
  /** Livello di ruolo (ENTRY..EXECUTIVE), per indicare il posto più esposto. */
  seniority: z.string().nullable(),
});
export type PostoSquadra = z.infer<typeof PostoSquadraSchema>;

export const ChiMiSuccedeSchema = z.object({
  /** Il posto di chi guarda: solo la copertura, senza i nomi dei candidati. */
  mine: CoperturaSchema.extend({
    positionId: z.uuid(),
    positionTitle: z.string(),
    criticality: CriticitaSuccessioneSchema.nullable(),
  }).nullable(),
  team: z.array(PostoSquadraSchema),
});
export type ChiMiSuccede = z.infer<typeof ChiMiSuccedeSchema>;
