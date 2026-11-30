/**
 * packages/shared/src/schemas/agent-access.ts — gli accessi degli agenti (voce «Accessi degli
 * agenti» della barra approvata il 28/11, piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md).
 *
 * Un gettone d'agente non si salva (la rotta lo emette e basta, ADR-0050 D6): ciò che resta di ogni
 * accesso è la decisione del cancello (`audit.agent_gateway_decisions`, mig. 000452), una riga per
 * strumento chiamato dall'agente per conto di una persona, con l'esito. Questa lettura mostra quelle
 * decisioni in una finestra di giorni: chi ha prestato il proprio perimetro, che cosa l'agente ha
 * letto o proposto di scrivere, e che cosa il cancello ha lasciato passare o fermato.
 */
import { z } from "zod";
import { AgentOperationLabelSchema } from "./agent-weekly-summary.js";

export const AGENT_ACCESS_WINDOW_DAYS = [7, 30, 90] as const;

export const AgentAccessQuerySchema = z.object({
  days: z.coerce.number().int().refine((d) => (AGENT_ACCESS_WINDOW_DAYS as readonly number[]).includes(d), {
    message: "finestra ammessa: 7, 30 o 90 giorni",
  }).default(7),
});
export type AgentAccessQuery = z.infer<typeof AgentAccessQuerySchema>;

/** La famiglia della decisione, ricavata dalla ragione che il cancello scrive. */
export const AGENT_ACCESS_KINDS = ["READ", "WRITE", "VIEW", "REFUSED"] as const;
export const AgentAccessKindSchema = z.enum(AGENT_ACCESS_KINDS);
export type AgentAccessKind = z.infer<typeof AgentAccessKindSchema>;

/** La ragione, ridotta alle famiglie che il cancello conosce (apps/agent-gateway/src/write-gate.ts). */
export const AGENT_ACCESS_REASONS = [
  "READ_AUTO_ALLOW", "READ_OVER_THRESHOLD_APPROVED", "READ_OVER_THRESHOLD_CONSENTED",
  "READ_OVER_THRESHOLD_DENIED", "READ_OVER_THRESHOLD_EXPIRED",
  "WRITE_HUMAN_APPROVED", "WRITE_DENIED_OR_TIMEOUT", "WRITE_CAPABILITY_LIBERA",
  "VIEW_COMMAND", "TOOL_NOT_ALLOWLISTED", "OPERATION_UNRESOLVED", "ACTION_CLASS_UNKNOWN", "OTHER",
] as const;
export const AgentAccessReasonSchema = z.enum(AGENT_ACCESS_REASONS);
export type AgentAccessReason = z.infer<typeof AgentAccessReasonSchema>;

export const AgentAccessDecisionSchema = z.object({
  id: z.string(),
  at: z.string(),
  userId: z.string().nullable(),
  personName: z.string().nullable(),
  tenantName: z.string(),
  kind: AgentAccessKindSchema,
  reason: AgentAccessReasonSchema,
  allowed: z.boolean(),
  operationLabel: AgentOperationLabelSchema,
  method: z.string().nullable(),
  /** Persone distinte lette dalla conversazione fino a quella decisione, se il cancello le ha misurate. */
  people: z.number().int().nullable(),
  conversationId: z.string().nullable(),
});
export type AgentAccessDecision = z.infer<typeof AgentAccessDecisionSchema>;

export const AgentAccessPersonSchema = z.object({
  userId: z.string().nullable(),
  personName: z.string().nullable(),
  tenantName: z.string(),
  reads: z.number().int(),
  writes: z.number().int(),
  refused: z.number().int(),
  conversations: z.number().int(),
  lastAt: z.string(),
});
export type AgentAccessPerson = z.infer<typeof AgentAccessPersonSchema>;

export const AgentAccessResponseSchema = z.object({
  days: z.number().int(),
  from: z.string(),
  to: z.string(),
  totals: z.object({
    decisions: z.number().int(),
    allowed: z.number().int(),
    refused: z.number().int(),
    people: z.number().int(),
    conversations: z.number().int(),
  }),
  people: z.array(AgentAccessPersonSchema),
  decisions: z.array(AgentAccessDecisionSchema),
  /** Le decisioni vere nella finestra; l'elenco ne porta al più 500, dalla più recente. */
  decisionsTotal: z.number().int(),
});
export type AgentAccessResponse = z.infer<typeof AgentAccessResponseSchema>;
