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
  /** La pagina della piattaforma che apre la fonte intera. */
  path: z.string(),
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
