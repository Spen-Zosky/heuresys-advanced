/**
 * packages/shared/src/schemas/merit-cycles.ts — i cicli di revisione salariale del tenant, in sola lettura
 * (piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4).
 *
 * Un ciclo è un periodo delle raccomandazioni retributive (`sys.sys_compensation_recommendations`): le proposte
 * del periodo, con il loro esito e la richiesta di approvazione che le ha decise. Gli importi seguono la stessa
 * maschera della retribuzione del modulo compensation (#99, #124): una riga mascherata non entra nelle somme e
 * il ciclo dice quante ne sono rimaste fuori, così un totale parziale non si legge come intero.
 */
import { z } from "zod";

export const MeritCycleSchema = z.object({
  periodStart: z.iso.date(),
  periodEnd: z.iso.date(),
  /** Persone con almeno una proposta nel ciclo. */
  people: z.number().int(),
  proposals: z.number().int(),
  approved: z.number().int(),
  rejected: z.number().int(),
  /** Proposte senza decisione: segnale PROPOSED. */
  pending: z.number().int(),
  /** Somma degli importi delle proposte approvate, sulle sole righe visibili; null se non ce n'è nessuna. */
  approvedAmountEur: z.number().nullable(),
  /** Somma degli importi di tutte le proposte, sulle sole righe visibili; null se non ce n'è nessuna. */
  proposedAmountEur: z.number().nullable(),
  /** Righe del ciclo con l'importo nascosto al profilo di chi guarda: escluse dalle somme. */
  maskedRows: z.number().int(),
});
export type MeritCycle = z.infer<typeof MeritCycleSchema>;

export const MeritCycleProposalSchema = z.object({
  recommendationId: z.uuid(),
  periodStart: z.iso.date(),
  userId: z.uuid(),
  /** «Cognome, Nome», ordine fatto dall'API (R1). */
  userName: z.string().nullable(),
  positionId: z.uuid().nullable(),
  positionTitle: z.string().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  /** null quando l'importo è nascosto al profilo di chi guarda (`masked`), o non c'è. */
  amountEur: z.number().nullable(),
  masked: z.boolean(),
  /** Segnale della proposta, testo libero del dato (PROPOSED, APPROVED, REJECTED): la pagina lo traduce. */
  signal: z.string(),
  /** Stato della richiesta di approvazione collegata, se c'è (APPROVED, REJECTED, APPLIED…). */
  approvalStatus: z.string().nullable(),
});
export type MeritCycleProposal = z.infer<typeof MeritCycleProposalSchema>;

export const MeritCyclesResponseSchema = z.object({
  cycles: z.array(MeritCycleSchema),
  proposals: z.array(MeritCycleProposalSchema),
});
export type MeritCyclesResponse = z.infer<typeof MeritCyclesResponseSchema>;
