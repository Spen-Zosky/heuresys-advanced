/**
 * apps/api/src/modules/assistant-knowledge/service.ts — la biblioteca dell'assistente (ADR-0065,
 * piano del RAG voci R2, lo scaffale della piattaforma, e R4, lo scaffale dell'organizzazione del tenant).
 *
 * CHI VEDE CHE COSA (D8). Le guide d'uso (pubblico TUTTI) le vede ogni persona che usa
 * l'assistente; ADR e documenti tecnici (pubblico TECNICO) solo PLATFORM_ADMIN e HRMS_MANAGER.
 * La regola sta qui, in un punto solo, e il database la applica prima di cercare (D3a).
 *
 * IL VETTORE DELLA DOMANDA. Si calcola con Voyage, passando dalla cache di query condivisa con il
 * matching semantico. Se Voyage non risponde, o la chiave manca, la ricerca resta per parole e lo
 * dichiara (`semantic: false`): una ricerca che fallisce in silenzio sembrerebbe «niente trovato».
 */
import { pubblicoDi } from "../content/pubblico.js";
import type {
  DecideKnowledgeProposalBody, KnowledgeConceptsQuery, KnowledgeConceptsResult, KnowledgeCoverageQuery, KnowledgeCoverageResult,
  KnowledgeHit, KnowledgeProposal, KnowledgeProposalList, KnowledgeProposalsQuery, KnowledgeSearchQuery, KnowledgeSearchResult,
  KnowledgeSource, KnowledgeWebSearchQuery, KnowledgeWebSearchResult, RecordQuestionRouteBody, RecordQuestionRouteResult,
} from "@heuresys/shared";
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../errors/index.js";
import { makeEmbedder, type Embedder } from "../semantic-matching/voyage-client.js";
import { withQueryCache } from "../semantic-matching/query-embedding-cache.js";
import * as repo from "./repository.js";
import { haMandatoConoscenzaTecnica, haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import { ownUnitIds } from "../../lib/scope/org.js";
import { masksSensitiveClass } from "../../lib/scope/mask.js";
import { serveConferma } from "../../lib/scope/conferma.js";
import type { DataClass } from "../../lib/scope/data-classes.js";
import { userPermissionCodes } from "../../middleware/rbac.js";
import { lunedi, paginaModello, paroleDeiNomi, rendiGenerica } from "./domande.js";
import { createHash } from "node:crypto";
import { cercatoreDaAmbiente, filtroInUscita, risultatiEsterni, type CercatoreWeb } from "./web.js";

export const LIMITE_PREDEFINITO = 6;

/** Dove si apre una fonte: la pagina della biblioteca (apps/web, `/assistente/biblioteca/[id]`). */
export const percorsoFonte = (id: string): string => `/assistente/biblioteca/${id}`;

export interface AssistantKnowledgeDeps {
  makeEmbedder: () => Embedder;
  /** R5b: chi cerca sul web. Assente = quello dell'ambiente; null = nessuno. Le prove ne mettono uno finto. */
  cercatoreWeb?: CercatoreWeb | null;
}

const defaultDeps: AssistantKnowledgeDeps = { makeEmbedder: () => withQueryCache(makeEmbedder()) };

/**
 * Chi chiede, ridotto a ciò che decide la visibilità (D3a). Scaffale 1: il pubblico TECNICO lo
 * apre il mandato (D8, lib/scope/mandati.ts). Scaffale 2 (R4): il tenant della persona (anche per
 * il mandato di piattaforma: la biblioteca gli mostra solo il suo, più stretta delle pagine), i
 * suoi permessi (per un agente quelli del gettone) e, per il pubblico PERIMETRO, il perimetro
 * organizzativo letto dal resolver unico: tutto il tenant per i mandati, altrimenti le unità della
 * catena diretta e la propria (`ownUnitIds`).
 */
export async function lettoreDi(a: ActorContext): Promise<repo.Lettore> {
  const tecnico = haMandatoConoscenzaTecnica(a);
  const base = { pubblici: tecnico ? (["TUTTI", "TECNICO"] as const) : (["TUTTI"] as const) };
  if (!a.tenantId) {
    return {
      ...base, scaffali: ["PIATTAFORMA"], tenantId: null, permessi: [], perimetroTenant: false, unita: [],
      pubblico: { gestore: false, ruoli: [], unita: [], antenati: [] }, persone: repo.NESSUNA_PERSONA,
    };
  }
  const scope = await resolveOrgReadScope(pool, a);
  const perimetroTenant = scope.kind === "all" || scope.kind === "tenant";
  const permessi = userPermissionCodes(a);
  return {
    ...base,
    scaffali: ["PIATTAFORMA", "TENANT", "PERSONE"],
    tenantId: a.tenantId,
    permessi,
    perimetroTenant,
    unita: perimetroTenant ? [] : await ownUnitIds(pool, a.userId),
    pubblico: await pubblicoDi(pool, a),
    persone: {
      io: a.userId,
      tutto: perimetroTenant,
      // la catena sotto di sé (I18); per chi non è a capo, solo sé stesso, che `io` copre già
      ids: scope.kind === "subtree" ? scope.userIdAllowList.filter((u) => u !== a.userId) : [],
      classiAltri: await classiSugliAltri(a),
      permessiPropri: permessiSuSeStessi(permessi),
    },
  };
}

/**
 * R4c (I17): i propri testi si leggono dall'area personale, con i permessi `:self`. Per ogni
 * permesso di una fonte dello scaffale 3, quello dell'area personale che apre la stessa riga.
 */
export const PERMESSI_DI_SE: Readonly<Record<string, string>> = {
  "performance-review:read": "assessment:read:self",
  "goal:read": "goal:read:self",
};

/** I permessi delle fonti dello scaffale 3 con cui la persona legge i PROPRI testi. */
export function permessiSuSeStessi(permessi: readonly string[]): string[] {
  const ha = new Set(permessi);
  return Object.entries(PERMESSI_DI_SE).filter(([base, se]) => ha.has(base) || ha.has(se)).map(([base]) => base);
}

/** Le classi dei testi sulle persone che entrano nello scaffale 3 (R4c, `data_class` della 000546). */
export const CLASSI_DELLE_PERSONE: readonly DataClass[] = ["PERSONAL", "SKILL", "ACTIVITY", "EVALUATION", "COMPENSATION"];

/**
 * R4c: le classi dei testi di ALTRE persone che chi chiede legge in chiaro, con le regole delle
 * pagine. Escono le classi mascherate al suo mandato (piattaforma e DPO: retribuzione e
 * valutazioni, `mask.ts`) e quelle che chiedono una conferma recente del secondo fattore che la
 * sessione non ha (ADR-0050 D5). La conferma si chiede come per un elenco del tenant (soggetto
 * null): anche la catena di un mandato HR la chiede qui, regola più stretta delle pagine e
 * dichiarata nel piano. I propri testi non passano da qui (I17).
 */
export async function classiSugliAltri(a: ActorContext, conferma: typeof serveConferma = serveConferma): Promise<DataClass[]> {
  const out: DataClass[] = [];
  for (const c of CLASSI_DELLE_PERSONE) {
    if (masksSensitiveClass(a, c, null)) continue;
    if (await conferma(pool, a, c, null)) continue;
    out.push(c);
  }
  return out;
}

/** R4 (D3b): la rotta di lettura di una riga dello scaffale TENANT, da rileggere con la sessione della persona. */
export const ROTTE_DI_RILETTURA: Readonly<Record<string, (id: string) => string>> = {
  processo: (id) => `/processes/${id}/scheda`,
  posizione: (id) => `/positions/${id}`,
  unita: (id) => `/organization-units/${id}`,
  ruolo: (id) => `/job-roles/${id}`,
  kpi: (id) => `/kpi-definitions/${id}`,
  // R4b: la pagina dell'area personale applica pubblico, stato e finestra del documento; il gateway
  // la usa come verifica e tiene il testo del pezzo (pagina e paragrafo del PDF), che la pagina non ha.
  documento: (id) => `/me/content/${id}`,
};

/**
 * R4c (D3b): la rotta di lettura di un testo sulla persona. Per lo scaffale 3 la riga della fonte è
 * quella che la pagina rilegge: la valutazione, oppure l'obiettivo per descrizione, avanzamento e
 * commenti; la rotta applica perimetro, 404, maschere e secondo fattore.
 */
export const ROTTE_DELLE_PERSONE: Readonly<Record<string, (id: string) => string>> = {
  valutazione: (id) => `/performance-reviews/${id}`,
  obiettivo: (id) => `/goals/${id}`,
  avanzamento_obiettivo: (id) => `/goals/${id}/check-ins`,
};

/** R4c (I17): i propri testi si rileggono dall'area personale, che apre solo i propri. */
export const ROTTE_PROPRIE: Readonly<Record<string, (id: string) => string>> = {
  valutazione: () => `/me/performance`,
  obiettivo: (id) => `/me/goals/${id}/timeline`,
  avanzamento_obiettivo: (id) => `/me/goals/${id}/timeline`,
};

export function percorsoDiRilettura(shelf: string, kind: string, rowId: string | null, propria = false): string | null {
  if (!rowId) return null;
  if (shelf === "TENANT") return ROTTE_DI_RILETTURA[kind]?.(rowId) ?? null;
  if (shelf === "PERSONE") return (propria ? ROTTE_PROPRIE : ROTTE_DELLE_PERSONE)[kind]?.(rowId) ?? null;
  return null;
}

async function vettoreDellaDomanda(q: string, deps: AssistantKnowledgeDeps): Promise<number[] | null> {
  try {
    const [v] = await deps.makeEmbedder().embed([q], "query");
    return v ?? null;
  } catch {
    return null;
  }
}

export const assistantKnowledgeService = {
  /**
   * R5b (D5): la ricerca sul web. Spenta per difetto per ogni tenant; accesa solo con la firma di
   * chi l'ha decisa (repo.ricercaWebAccesa). Il filtro in uscita guarda la domanda prima che esca;
   * ogni ricerca, anche spenta o bloccata, lascia una riga nel diario del cancello.
   */
  async cercaSulWeb(a: ActorContext, q: KnowledgeWebSearchQuery, deps: AssistantKnowledgeDeps = defaultDeps): Promise<KnowledgeWebSearchResult> {
    if (!a.tenantId) throw new ForbiddenError("A web search belongs to a tenant", "WEB_SEARCH_NO_TENANT");
    const tenantId = a.tenantId;
    const searchedAt = new Date().toISOString();
    const argsHash = createHash("sha256").update(q.q).digest("hex");
    const diario = (allow: boolean, reason: string) =>
      repo.scriviDiarioWeb(pool, { tenantId, userId: a.userId, argsHash, allow, reason });
    const esito = async (status: KnowledgeWebSearchResult["status"], reasons: string[] = []): Promise<KnowledgeWebSearchResult> => {
      await diario(false, reasons.length > 0 ? `${status}:${reasons.join(",")}` : status);
      return { status, searchedAt, reasons, hits: [] };
    };

    if (!(await repo.ricercaWebAccesa(pool, tenantId))) return esito("SPENTA");
    const motivi: string[] = filtroInUscita(q.q, await repo.datiPerIlFiltro(pool, tenantId));
    if (q.heldBy) motivi.push(q.heldBy);
    if (motivi.length > 0) return esito("BLOCCATA", motivi);
    const cercatore = deps.cercatoreWeb !== undefined ? deps.cercatoreWeb : cercatoreDaAmbiente();
    if (!cercatore) return esito("NON_CONFIGURATA");
    let hits;
    try {
      hits = risultatiEsterni(await cercatore.cerca(q.q));
    } catch {
      return esito("NON_RIUSCITA");
    }
    await diario(true, `ESEGUITA:${hits.length}`);
    return { status: "ESEGUITA", searchedAt, reasons: [], hits };
  },

  async cerca(a: ActorContext, q: KnowledgeSearchQuery, deps: AssistantKnowledgeDeps = defaultDeps): Promise<KnowledgeSearchResult> {
    const vettore = await vettoreDellaDomanda(q.q, deps);
    const righe = await repo.cerca(pool, await lettoreDi(a), q.q, vettore, q.limit ?? LIMITE_PREDEFINITO);
    const hits: KnowledgeHit[] = righe.map((r) => ({
      sourceId: r.source_id,
      shelf: r.shelf,
      kind: r.kind,
      title: r.title,
      locator: r.locator,
      page: r.page,
      // R4c (D3b): l'indice non mostra mai da solo un testo sulla persona; lo mette il gateway
      // rileggendo `livePath` con la sessione di chi chiede, o il pezzo esce.
      text: r.shelf === "PERSONE" ? "" : r.text,
      // Scaffale 1: la pagina della biblioteca; scaffali 2 e 3: la pagina dell'oggetto, se c'è.
      path: r.shelf !== "PIATTAFORMA" && r.link ? r.link : percorsoFonte(r.source_id),
      livePath: percorsoDiRilettura(r.shelf, r.kind, r.row_id, r.subject_user_id === a.userId),
      date: r.date,
      matchedBy: r.per_parole && r.per_significato ? "ENTRAMBI" : r.per_significato ? "SIGNIFICATO" : "PAROLE",
    }));
    return { query: q.q, semantic: vettore !== null, hits };
  },

  /** R3: i concetti per parole e per significato, per ogni persona che usa l'assistente (solo id). */
  async concetti(q: KnowledgeConceptsQuery, deps: AssistantKnowledgeDeps = defaultDeps): Promise<KnowledgeConceptsResult> {
    const vettore = await vettoreDellaDomanda(q.q, deps);
    const righe = await repo.cercaConcetti(pool, q.q, vettore, q.limit ?? 10);
    return {
      query: q.q,
      semantic: vettore !== null,
      concepts: righe.map((r) => ({
        conceptId: r.concept_id,
        matchedBy: r.per_parole && r.per_significato ? "ENTRAMBI" : r.per_significato ? "SIGNIFICATO" : "PAROLE",
      })),
    };
  },

  /**
   * R3b (D11 livello 4): la strada di un giro. La scrive solo il gettone dell'agente, per la
   * persona e il tenant del gettone; la domanda si rende generica qui, con i nomi del tenant.
   */
  async registraStrada(a: ActorContext, body: RecordQuestionRouteBody): Promise<RecordQuestionRouteResult> {
    if (!a.agente) throw new ForbiddenError("Only an agent token records a question route", "QUESTION_ROUTE_AGENT_ONLY");
    if (!a.tenantId) throw new ForbiddenError("A question route belongs to a tenant", "QUESTION_ROUTE_NO_TENANT");
    const week = lunedi(new Date());
    let genericQuestion: string | null = null;
    if (body.route === "NON_COPERTA" && body.question) {
      genericQuestion = rendiGenerica(body.question, paroleDeiNomi(await repo.nomiDelTenant(pool, a.tenantId)));
    }
    await repo.scriviStrada(pool, {
      tenantId: a.tenantId, week, route: body.route, roles: [...a.roles].sort(),
      page: paginaModello(body.page), genericQuestion,
    });
    return { route: body.route, week, genericQuestion };
  },

  /** R3b: la copertura per settimana. Il mandato di piattaforma vede tutti i tenant, HRMS_MANAGER il suo. */
  async copertura(a: ActorContext, q: KnowledgeCoverageQuery): Promise<KnowledgeCoverageResult> {
    if (!haMandatoConoscenzaTecnica(a)) throw new ForbiddenError("Coverage is for the knowledge mandate", "PERMISSION_DENIED");
    const piattaforma = haMandatoPiattaforma(a);
    if (!piattaforma && !a.tenantId) throw new ForbiddenError("Coverage belongs to a tenant", "PERMISSION_DENIED");
    const righe = await repo.copertura(pool, piattaforma ? null : a.tenantId, q.weeks ?? 8);
    return {
      scope: piattaforma ? "PIATTAFORMA" : "TENANT",
      weeks: righe.map((r) => {
        const totale = r.concetto + r.biblioteca + r.web + r.non_coperta;
        return {
          week: r.week, concetto: r.concetto, biblioteca: r.biblioteca, web: r.web, nonCoperta: r.non_coperta, totale,
          coperta: totale === 0 ? 0 : Math.round(((totale - r.non_coperta) / totale) * 1000) / 1000,
        };
      }),
    };
  },

  /** R3b: le proposte della settimana, al solo mandato di piattaforma (D11: «al ruolo di Enzo»). */
  async proposte(a: ActorContext, q: KnowledgeProposalsQuery): Promise<KnowledgeProposalList> {
    if (!haMandatoPiattaforma(a)) throw new ForbiddenError("Proposals are for the platform mandate", "PERMISSION_DENIED");
    return { items: (await repo.proposte(pool, q.status ?? null)).map(daRigaProposta) };
  },

  async decidiProposta(a: ActorContext, id: string, body: DecideKnowledgeProposalBody): Promise<KnowledgeProposal> {
    if (!haMandatoPiattaforma(a)) throw new ForbiddenError("Proposals are for the platform mandate", "PERMISSION_DENIED");
    const r = await repo.decidiProposta(pool, id, body.status);
    if (r) return daRigaProposta(r);
    const esiste = (await repo.proposte(pool, null)).some((p) => p.id === id);
    if (!esiste) throw new NotFoundError("Knowledge proposal", "KNOWLEDGE_PROPOSAL_NOT_FOUND");
    throw new ConflictError("The proposal is already decided", "KNOWLEDGE_PROPOSAL_DECIDED");
  },

  async fonte(a: ActorContext, id: string): Promise<KnowledgeSource> {
    const trovata = await repo.fonte(pool, await lettoreDi(a), id);
    // Una fonte che la persona non può vedere non esiste per lei: 404, non 403. Un testo sulla
    // persona non si apre dalla biblioteca (R4c, D3b): si legge dalla sua pagina.
    if (!trovata || trovata.fonte.shelf === "PERSONE") throw new NotFoundError("Fonte della biblioteca", "KNOWLEDGE_SOURCE_NOT_FOUND");
    return { ...trovata.fonte, chunks: trovata.pezzi };
  },
};

function daRigaProposta(r: repo.RigaProposta): KnowledgeProposal {
  return {
    id: r.id, week: r.week, kind: r.kind, conceptId: r.concept_id, terms: r.terms, questions: r.questions,
    occurrences: r.occurrences, tenants: r.tenants, status: r.status, decidedAt: r.decided_at,
  };
}
