/**
 * packages/shared/src/schemas/me-requests.ts — le richieste della persona all'azienda (piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4b).
 *
 * Una richiesta è una richiesta di approvazione (`sys.sys_approval_requests`, migrazione 000132) con
 * `resource_type = 'EMPLOYEE_REQUEST'` e il tipo nei metadati: nessuna tabella nuova. La nota spese va al
 * responsabile diretto; certificati e richieste generiche ai responsabili della Direzione HR del tenant, e
 * basta che decida uno di loro. L'elenco comprende anche le richieste di ferie e permessi.
 */
import { z } from "zod";

export const EMPLOYEE_REQUEST_RESOURCE_TYPE = "EMPLOYEE_REQUEST";

export const ME_REQUEST_KINDS = ["CERTIFICATO", "NOTA_SPESE", "RICHIESTA_GENERICA"] as const;
export type MeRequestKind = (typeof ME_REQUEST_KINDS)[number];

/** I certificati che l'ufficio del personale rilascia: di servizio, retributivo, Certificazione Unica. */
export const ME_CERTIFICATE_TYPES = ["SERVIZIO", "RETRIBUZIONE", "CERTIFICAZIONE_UNICA"] as const;
export const ME_EXPENSE_CATEGORIES = ["TRASFERTA", "VITTO", "ALLOGGIO", "TRASPORTO", "ALTRO"] as const;

export const CreateMeRequestBodySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("CERTIFICATO"),
    certificate: z.enum(ME_CERTIFICATE_TYPES),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal("NOTA_SPESE"),
    expenseDate: z.iso.date(),
    category: z.enum(ME_EXPENSE_CATEGORIES),
    amountEur: z.number().positive().max(10_000),
    description: z.string().trim().min(3).max(1000),
  }),
  z.object({
    kind: z.literal("RICHIESTA_GENERICA"),
    subject: z.string().trim().min(3).max(200),
    description: z.string().trim().min(3).max(2000),
  }),
]);
export type CreateMeRequestBody = z.infer<typeof CreateMeRequestBodySchema>;

export const MeRequestSubmittedSchema = z.object({
  approvalRequestId: z.uuid(),
  status: z.string(),
  /** «Cognome, Nome» di chi deve decidere. */
  approverNames: z.array(z.string()),
});
export type MeRequestSubmitted = z.infer<typeof MeRequestSubmittedSchema>;

/** Il tipo come la pagina lo mostra: i tre tipi di questo modulo più le ferie e i permessi. */
export const ME_REQUEST_LIST_KINDS = [...ME_REQUEST_KINDS, "FERIE_PERMESSI"] as const;

export const MeRequestItemSchema = z.object({
  approvalRequestId: z.uuid(),
  kind: z.enum(ME_REQUEST_LIST_KINDS),
  /** Il titolo registrato nella richiesta di approvazione (lingua canonica del dato). */
  title: z.string(),
  /** I dettagli da cui la pagina compone la descrizione nella lingua scelta; null quando il tipo non li ha. */
  certificate: z.enum(ME_CERTIFICATE_TYPES).nullable(),
  category: z.enum(ME_EXPENSE_CATEGORIES).nullable(),
  expenseDate: z.iso.date().nullable(),
  subject: z.string().nullable(),
  leaveType: z.string().nullable(),
  startDate: z.iso.date().nullable(),
  endDate: z.iso.date().nullable(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
  /** Stato della richiesta di approvazione: PENDING, APPROVED, REJECTED, APPLIED. */
  status: z.string(),
  /** Per una nota spese, l'importo richiesto. */
  amountEur: z.number().nullable(),
  /** «Cognome, Nome» di chi deve ancora decidere (vuoto se la richiesta è chiusa). */
  pendingApprovers: z.array(z.string()),
});
export type MeRequestItem = z.infer<typeof MeRequestItemSchema>;

export const MeRequestListResponseSchema = z.object({
  items: z.array(MeRequestItemSchema),
  totals: z.object({ all: z.number().int(), pending: z.number().int() }),
});
export type MeRequestListResponse = z.infer<typeof MeRequestListResponseSchema>;
