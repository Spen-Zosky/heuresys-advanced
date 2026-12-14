/**
 * packages/shared/src/schemas/agent-signals.ts — ADR-0063, piano «Heuresys AI-driven» voce F4a
 * (decisione E6 di Enzo del 2026-11-26: agenti che segnalano senza scrivere, a ciascuno nel suo
 * perimetro, in una casella dentro la piattaforma, per ora senza posta).
 *
 * Le segnalazioni le produce il segnalatore notturno (`agents:signals`) leggendo lo stato del
 * tenant; la persona legge solo le proprie (`GET /v1/agent-signals`). Ogni segnalazione porta i
 * numeri che la reggono e la pagina della fonte. Sola lettura: il giudizio «utile/non utile» è
 * la voce F4b.
 */
import { z } from "zod";

export const AgentSignalerCodeSchema = z.enum([
  "POSIZIONE_CRITICA_SENZA_SUCCESSORE",
  "AMPIEZZA_DI_CONTROLLO",
  "POSIZIONE_SCOPERTA",
  // Giro 3 del ragionamento (G3-14): l'agenda del Capo HR ghost sulle domande D01, D02 e D07.
  "COMPETENZE_NON_RILEVATE",
  "OBIETTIVO_DI_CARRIERA_IN_ATTESA",
  "BUCO_A_CATENA",
]);
export type AgentSignalerCode = z.infer<typeof AgentSignalerCodeSchema>;

export const AgentSignalStatusSchema = z.enum(["APERTA", "RISOLTA", "SCADUTA", "RITIRATA"]);
export type AgentSignalStatus = z.infer<typeof AgentSignalStatusSchema>;

export const AgentSignalsQuerySchema = z.object({
  /** Assente = solo le aperte. */
  status: AgentSignalStatusSchema.optional(),
});
export type AgentSignalsQuery = z.infer<typeof AgentSignalsQuerySchema>;

/** L'esito che la persona registra (G3-14): accettata, scartata con il motivo, corretta. */
export const AgentSignalOutcomeSchema = z.enum(["ACCETTATA", "SCARTATA", "CORRETTA"]);
export type AgentSignalOutcome = z.infer<typeof AgentSignalOutcomeSchema>;

/** Su che cosa cade una segnalazione: un posto, un'unità o una persona (G3-14). */
export const AgentSignalSubjectTypeSchema = z.enum(["POSITION", "ORGANIZATION_UNIT", "USER"]);
export type AgentSignalSubjectType = z.infer<typeof AgentSignalSubjectTypeSchema>;
/** Il soggetto «persona»: un nome solo, così il codice dell'API non ripete la stringa (cricchetto S-5). */
export const SOGGETTO_PERSONA: AgentSignalSubjectType = AgentSignalSubjectTypeSchema.enum.USER;

export const AgentSignalSchema = z.object({
  id: z.uuid(),
  signalerCode: AgentSignalerCodeSchema,
  domain: z.string(),
  severity: z.enum(["INFO", "MEDIUM", "HIGH", "CRITICAL"]),
  status: AgentSignalStatusSchema,
  /** CATENA: dirigi l'unità del soggetto o una che le sta sopra; MANDATO_HR: hai il mandato HR sul tenant. */
  recipientBasis: z.enum(["CATENA", "MANDATO_HR"]),
  subjectType: AgentSignalSubjectTypeSchema,
  subjectId: z.uuid(),
  /** Con soggetto USER: la persona, «Cognome, Nome». */
  subjectPersonName: z.string().nullable(),
  positionTitle: z.string().nullable(),
  unitName: z.string().nullable(),
  /** I numeri che reggono la segnalazione (candidati, riporti, giorni, soglia). */
  evidence: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  sourceUrl: z.string().nullable(),
  firstSeenAt: z.string(),
  lastSeenAt: z.string(),
  expiresOn: z.string(),
  closedAt: z.string().nullable(),
  outcome: AgentSignalOutcomeSchema.nullable(),
  outcomeReason: z.string().nullable(),
  outcomeAt: z.string().nullable(),
});
export type AgentSignal = z.infer<typeof AgentSignalSchema>;

export const AgentSignalListSchema = z.object({ items: z.array(AgentSignalSchema) });
export type AgentSignalList = z.infer<typeof AgentSignalListSchema>;

/**
 * L'agenda del Capo HR ghost (giro 3, G3-14; PROPOSTA.md §4.4): al massimo tre cose alla settimana per
 * persona, in ordine di effetto sul business e secondo il calendario dell'anno. Le tre comprendono quelle
 * a cui la persona ha già dato un esito in questa settimana: chi ha chiuso le sue tre aspetta la prossima.
 */
export const AgentAgendaSchema = z.object({
  /** Lunedì della settimana (YYYY-MM-DD, ora di Roma). */
  week: z.string(),
  /** Il momento dell'anno che decide l'ordine a parità di gravità. */
  season: z.enum(["OBIETTIVI", "VERIFICA_DI_META_ANNO", "SVILUPPO", "VALUTAZIONE_E_TALENTI"]),
  items: z.array(AgentSignalSchema).max(3),
  /** Le altre segnalazioni aperte senza esito, che restano per le settimane dopo. */
  others: z.number().int().min(0),
});
export type AgentAgenda = z.infer<typeof AgentAgendaSchema>;

export const AgentSignalOutcomeBodySchema = z.object({
  outcome: AgentSignalOutcomeSchema,
  /** Obbligatorio per SCARTATA: il motivo è ciò che il Capo HR ghost rilegge. */
  reason: z.string().trim().min(1).max(1000).optional(),
}).refine((b) => b.outcome !== "SCARTATA" || (b.reason ?? "").length > 0, {
  message: "Uno scarto porta il suo motivo", path: ["reason"],
});
export type AgentSignalOutcomeBody = z.infer<typeof AgentSignalOutcomeBodySchema>;
