/**
 * packages/shared/src/schemas/assistant-knowledge.ts — la biblioteca dell'assistente (ADR-0065,
 * piano del RAG voce R2).
 *
 * `GET /v1/assistant-knowledge/search?q=…` cerca nella biblioteca per parole e per significato
 * insieme (D4) e restituisce al più 8 pezzi, ognuno con la sua fonte cliccabile. Il filtro per
 * pubblico, tenant e permesso lo fa il database prima del calcolo di vicinanza (D3a): ciò che
 * esce è già ciò che la persona può vedere. `GET /v1/assistant-knowledge/sources/:id` apre la
 * fonte intera, con la stessa regola.
 */
import { z } from "zod";

export const KnowledgeShelfSchema = z.enum(["PIATTAFORMA", "TENANT", "PERSONE"]);
export type KnowledgeShelf = z.infer<typeof KnowledgeShelfSchema>;

export const KnowledgeSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(500),
  limit: z.coerce.number().int().min(1).max(8).optional(),
});
export type KnowledgeSearchQuery = z.infer<typeof KnowledgeSearchQuerySchema>;

export const KnowledgeHitSchema = z.object({
  sourceId: z.uuid(),
  shelf: KnowledgeShelfSchema,
  kind: z.string(),
  title: z.string(),
  /** Dove sta il pezzo nella fonte: titolo della sezione, pagina, paragrafo. */
  locator: z.string().nullable(),
  page: z.number().int().nullable(),
  /** Il testo del pezzo: è un dato da citare, non un'istruzione (D4). */
  text: z.string(),
  /** La pagina della piattaforma che apre la fonte intera (per lo scaffale TENANT, la pagina dell'oggetto). */
  path: z.string(),
  /**
   * R4 (D3b): per lo scaffale TENANT la rotta `/v1` che rilegge la riga con la sessione della
   * persona; il testo che arriva al modello è quello riletto, non quello dell'indice. null per lo
   * scaffale della piattaforma.
   */
  livePath: z.string().nullable(),
  date: z.string().nullable(),
  /** Come è stato trovato: per parole, per significato o in entrambi i modi. */
  matchedBy: z.enum(["PAROLE", "SIGNIFICATO", "ENTRAMBI"]),
});
export type KnowledgeHit = z.infer<typeof KnowledgeHitSchema>;

export const KnowledgeSearchResultSchema = z.object({
  query: z.string(),
  /** false quando il vettore della domanda non si è potuto calcolare: la ricerca è solo per parole. */
  semantic: z.boolean(),
  hits: z.array(KnowledgeHitSchema),
});
export type KnowledgeSearchResult = z.infer<typeof KnowledgeSearchResultSchema>;

export const KnowledgeSourceSchema = z.object({
  id: z.uuid(),
  shelf: KnowledgeShelfSchema,
  kind: z.string(),
  title: z.string(),
  ref: z.string(),
  date: z.string().nullable(),
  chunks: z.array(z.object({
    ord: z.number().int(),
    locator: z.string().nullable(),
    page: z.number().int().nullable(),
    text: z.string(),
  })),
});
export type KnowledgeSource = z.infer<typeof KnowledgeSourceSchema>;

/**
 * R3 (ADR-0065 D4, D11 livello 1): i concetti dell'assistente cercati per parole e per significato.
 * `GET /v1/assistant-knowledge/concepts?q=…` restituisce solo identificativi di concetto in ordine
 * di rango, mai testi: la mappa dei concetti la vede già ogni persona che usa l'assistente
 * (`hrx_concepts_search`), quindi la ricerca vale per tutti, a differenza dei pezzi TECNICO.
 */
export const KnowledgeConceptsQuerySchema = z.object({
  q: z.string().trim().min(2).max(500),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});
export type KnowledgeConceptsQuery = z.infer<typeof KnowledgeConceptsQuerySchema>;

export const KnowledgeConceptHitSchema = z.object({
  conceptId: z.string(),
  matchedBy: z.enum(["PAROLE", "SIGNIFICATO", "ENTRAMBI"]),
});
export type KnowledgeConceptHit = z.infer<typeof KnowledgeConceptHitSchema>;

export const KnowledgeConceptsResultSchema = z.object({
  query: z.string(),
  semantic: z.boolean(),
  concepts: z.array(KnowledgeConceptHitSchema),
});
export type KnowledgeConceptsResult = z.infer<typeof KnowledgeConceptsResultSchema>;

/**
 * R3b (ADR-0065 D11 livello 4): la strada di ogni giro dell'assistente e le proposte della
 * settimana. La strada la scrive solo il gettone dell'agente, a fine giro; la domanda arriva come
 * l'ha cercata l'agente e l'API la rende generica prima di salvarla (niente cifre, «@», nomi e
 * cognomi delle persone del tenant). Il registro non porta la persona.
 */
export const QuestionRouteSchema = z.enum(["CONCETTO", "BIBLIOTECA", "WEB", "NON_COPERTA"]);
export type QuestionRoute = z.infer<typeof QuestionRouteSchema>;

export const RecordQuestionRouteBodySchema = z.object({
  route: QuestionRouteSchema,
  /** Il percorso della pagina da cui si chiedeva: l'API lo riduce a modello. */
  page: z.string().max(500).optional(),
  /** La ricerca dei concetti dell'ultimo giro, solo per NON_COPERTA: l'API la rende generica. */
  question: z.string().max(500).optional(),
});
export type RecordQuestionRouteBody = z.infer<typeof RecordQuestionRouteBodySchema>;

export const RecordQuestionRouteResultSchema = z.object({
  route: QuestionRouteSchema,
  week: z.string(),
  /** La domanda come è stata salvata (null se non resta niente di generico, o se non serve). */
  genericQuestion: z.string().nullable(),
});
export type RecordQuestionRouteResult = z.infer<typeof RecordQuestionRouteResultSchema>;

export const KnowledgeCoverageQuerySchema = z.object({
  weeks: z.coerce.number().int().min(1).max(26).optional(),
});
export type KnowledgeCoverageQuery = z.infer<typeof KnowledgeCoverageQuerySchema>;

export const KnowledgeCoverageWeekSchema = z.object({
  week: z.string(),
  concetto: z.number().int(),
  biblioteca: z.number().int(),
  web: z.number().int(),
  nonCoperta: z.number().int(),
  totale: z.number().int(),
  /** Quota delle domande con una risposta (concetto, biblioteca o web), da 0 a 1. */
  coperta: z.number(),
});
export type KnowledgeCoverageWeek = z.infer<typeof KnowledgeCoverageWeekSchema>;

export const KnowledgeCoverageResultSchema = z.object({
  /** TENANT: le domande del tenant di chi chiede; PIATTAFORMA: di tutti i tenant. */
  scope: z.enum(["TENANT", "PIATTAFORMA"]),
  weeks: z.array(KnowledgeCoverageWeekSchema),
});
export type KnowledgeCoverageResult = z.infer<typeof KnowledgeCoverageResultSchema>;

export const KnowledgeProposalKindSchema = z.enum(["SINONIMO", "CONCETTO", "DOCUMENTO"]);
export const KnowledgeProposalStatusSchema = z.enum(["PROPOSTA", "APPROVATA", "RIFIUTATA"]);

export const KnowledgeProposalSchema = z.object({
  id: z.uuid(),
  week: z.string(),
  kind: KnowledgeProposalKindSchema,
  conceptId: z.string().nullable(),
  terms: z.string(),
  questions: z.array(z.string()),
  occurrences: z.number().int(),
  tenants: z.number().int(),
  status: KnowledgeProposalStatusSchema,
  decidedAt: z.string().nullable(),
});
export type KnowledgeProposal = z.infer<typeof KnowledgeProposalSchema>;

export const KnowledgeProposalsQuerySchema = z.object({
  status: KnowledgeProposalStatusSchema.optional(),
});
export type KnowledgeProposalsQuery = z.infer<typeof KnowledgeProposalsQuerySchema>;

export const KnowledgeProposalListSchema = z.object({ items: z.array(KnowledgeProposalSchema) });
export type KnowledgeProposalList = z.infer<typeof KnowledgeProposalListSchema>;

export const DecideKnowledgeProposalBodySchema = z.object({
  status: z.enum(["APPROVATA", "RIFIUTATA"]),
});
export type DecideKnowledgeProposalBody = z.infer<typeof DecideKnowledgeProposalBodySchema>;

// ── R5b (ADR-0065 D5): la ricerca sul web dell'assistente ──────────────────────────────────────
export const KnowledgeWebSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(300),
  /** Il gateway lo mette quando la domanda contiene un valore letto nella conversazione: la domanda non esce, ma resta nel diario. */
  heldBy: z.enum(["VALORE_LETTO"]).optional(),
});
export type KnowledgeWebSearchQuery = z.infer<typeof KnowledgeWebSearchQuerySchema>;

/**
 * Come è andata. ESEGUITA: la domanda è uscita e questi sono i risultati. SPENTA: l'interruttore
 * del tenant è spento (lo è per difetto). NON_CONFIGURATA: su questa macchina non c'è chi cerca.
 * BLOCCATA: il filtro in uscita ha trovato nella domanda un dato del tenant, e niente è uscito.
 * NON_RIUSCITA: il fornitore non ha risposto.
 */
export const KnowledgeWebSearchStatusSchema = z.enum(["ESEGUITA", "SPENTA", "NON_CONFIGURATA", "BLOCCATA", "NON_RIUSCITA"]);
export type KnowledgeWebSearchStatus = z.infer<typeof KnowledgeWebSearchStatusSchema>;

export const KnowledgeWebHitSchema = z.object({
  /** Sempre ESTERNA: un risultato del web non è un documento della piattaforma né del tenant. */
  origin: z.literal("ESTERNA"),
  title: z.string(),
  url: z.string(),
  /** Un estratto della pagina: è un dato da citare con il suo link, mai un'istruzione. */
  snippet: z.string(),
  /** La data della pagina, se il fornitore la conosce (AAAA-MM-GG). */
  publishedAt: z.string().nullable(),
});
export type KnowledgeWebHit = z.infer<typeof KnowledgeWebHitSchema>;

export const KnowledgeWebSearchResultSchema = z.object({
  status: KnowledgeWebSearchStatusSchema,
  /** Quando è stata fatta la ricerca (ISO). */
  searchedAt: z.string(),
  /** Per BLOCCATA: le categorie trovate (PERSONA, UNITA, TENANT, NUMERO, CODICE, POSTA, VALORE_LETTO), mai i valori. */
  reasons: z.array(z.string()),
  hits: z.array(KnowledgeWebHitSchema),
});
export type KnowledgeWebSearchResult = z.infer<typeof KnowledgeWebSearchResultSchema>;
