/**
 * Giro 3 del ragionamento, voce G3-13: le viste della successione (domanda D07), scelte da Enzo il
 * 14/12/2026 sulle bozze (`docs/piani/ragionamento-piattaforma_20261208/GIRO3.md`).
 *
 * La tavola e «chi mi succede» dicono solo quanti candidati coprono un posto e con quale prontezza:
 * nessun nome di candidato. I nomi stanno solo nel dettaglio di un posto (`DettaglioPostoSchema`),
 * che si apre dalla tavola con il permesso `career_succession:read` e nel perimetro di chi guarda:
 * il mandato HR legge tutti i nomi, chi guida una struttura solo le persone della sua catena e mai
 * i candidati al proprio posto (richiesta di Enzo del 19/12/2026: ogni dato della tavola si apre). La prontezza è quella dichiarata dalla Direzione Risorse Umane nei piani di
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

/**
 * La copertura per la tavola e il dettaglio. I conteggi per prontezza derivano da un giudizio
 * (EVALUATION): a chi legge per il solo mandato di piattaforma, o con il perimetro mascherato del
 * DPO, arrivano assenti e dichiarati in `masked`, come in `successor-candidates` (ADR-0032).
 */
export const CoperturaMascherabileSchema = CoperturaSchema
  .partial({ readyNow: true, withinYear: true, withinTwoYears: true })
  .extend({ masked: z.array(z.string()).optional() });
export type CoperturaMascherabile = z.infer<typeof CoperturaMascherabileSchema>;

/** Una riga della tavola della successione. */
export const RigaTavolaSchema = CoperturaMascherabileSchema.extend({
  positionId: z.uuid(),
  positionTitle: z.string(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  unitType: z.string().nullable(),
  criticality: CriticitaSuccessioneSchema.nullable(),
  /** Candidati pronti entro un anno il cui posto primario non ha a sua volta un candidato. */
  chainGaps: z.number().int().min(0).optional(),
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
    criticalReadyNow: z.number().int().min(0).optional(),
    criticalWithinYear: z.number().int().min(0).optional(),
    /** Ad alta criticità (anagrafica), fuori dal registro, senza un candidato. */
    highWithoutCandidates: z.number().int().min(0),
    /** Di cui in una filiale. */
    highWithoutCandidatesBranch: z.number().int().min(0),
    chainGaps: z.number().int().min(0).optional(),
    /** I conteggi trattenuti per chi guarda (`criticalReadyNow`, `criticalWithinYear`, `chainGaps`). */
    masked: z.array(z.string()).optional(),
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
  holders: z.array(z.object({ userId: z.uuid(), name: z.string() })),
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

export const DettaglioPostoParamSchema = z.object({ positionId: z.uuid() });
export type DettaglioPostoParam = z.infer<typeof DettaglioPostoParamSchema>;

/** Un candidato alla successione di un posto, con il suo posto attuale (per leggere il buco a catena). */
export const CandidatoPostoSchema = z.object({
  userId: z.uuid(),
  /** «Cognome, Nome». */
  name: z.string(),
  /** Prontezza dichiarata dalla Direzione Risorse Umane (READY_NOW, READY_6_MONTHS, …); null se manca, assente se trattenuta. */
  readiness: z.string().nullable().optional(),
  status: z.string(),
  poolId: z.uuid(),
  poolName: z.string().nullable(),
  /** Data dell'ultimo aggiornamento della candidatura. */
  updatedOn: Data.nullable(),
  /** Il posto primario attivo del candidato, con quanti candidati lo coprono a sua volta. */
  ownPost: z.object({
    positionId: z.uuid(),
    positionTitle: z.string(),
    unitId: z.uuid().nullable(),
    unitName: z.string().nullable(),
    candidates: z.number().int().min(0),
  }).nullable(),
  /** Pronto entro un anno e il suo posto resterebbe senza candidati. */
  chainGap: z.boolean().optional(),
  masked: z.array(z.string()).optional(),
});
export type CandidatoPosto = z.infer<typeof CandidatoPostoSchema>;

/** Il dettaglio di un posto della tavola: chi lo tiene, i piani e i candidati. */
export const DettaglioPostoSchema = CoperturaMascherabileSchema.extend({
  positionId: z.uuid(),
  positionTitle: z.string(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  criticality: CriticitaSuccessioneSchema.nullable(),
  reportsTo: z.object({ positionId: z.uuid(), positionTitle: z.string() }).nullable(),
  holders: z.array(z.object({ userId: z.uuid(), name: z.string() })),
  plans: z.array(z.object({ poolId: z.uuid(), name: z.string().nullable(), status: z.string() })),
  /** I candidati per nome che chi guarda può leggere; `candidates` resta il conteggio della copertura. */
  successors: z.array(CandidatoPostoSchema),
  /** Quanti candidati del posto stanno fuori dal perimetro di chi guarda: si contano, senza nome. */
  successorsOutOfScope: z.number().int().min(0),
  chainGaps: z.number().int().min(0).optional(),
});
export type DettaglioPosto = z.infer<typeof DettaglioPostoSchema>;
