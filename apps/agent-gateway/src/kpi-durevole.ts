/**
 * kpi-durevole.ts — mandato HEURESYS-AI-20261212, corsia A, O1 (piano G1, D-1…D-6; decisione D-8 del lotto).
 *
 * Il percorso durevole delle modifiche di un indicatore proposte dall'assistente. Oggi, al clic «Consenti», il giro
 * del modello riprende e la scrittura parte dal turno del modello, con il gettone dell'agente. Con l'interruttore
 * acceso (`AGENT_GATEWAY_KPI_DUREVOLE=1`, spento per difetto, D-6) la modifica di un indicatore esistente non passa
 * più dal modello: al clic il gateway, con la sessione della persona che ha premuto (i suoi cookie, mai il gettone
 * dell'agente: ADR-0050 D6), crea la proposta durevole nel motore delle approvazioni, la decide a nome di lei (è il
 * suo clic, ADR-0063 D3) e la fa applicare all'effetto deterministico dell'API, che ricontrolla versione, impronta,
 * scadenza e permesso. Al modello torna la ricevuta, non il permesso di scrivere.
 *
 * Puro: nessun server, il fetch si inietta.
 */
export const STRUMENTO_KPI = "hrx_kpi_defs_upsert";
const CAMPI = ["name", "description", "formula", "unit", "polarity"] as const;

export function kpiDurevoleAcceso(env: NodeJS.ProcessEnv = process.env): boolean {
  return env["AGENT_GATEWAY_KPI_DUREVOLE"] === "1";
}

export interface RichiestaKpi {
  kpiDefinitionId: string;
  modifiche: Record<string, string | null>;
  motivo: string;
}

/**
 * La modifica di un indicatore ESISTENTE che passa dal percorso durevole: lo strumento giusto, con un id e solo campi
 * che l'effetto sa applicare. Tutto il resto (creazione, campi diversi, altri strumenti) resta sul percorso di oggi.
 */
export function richiestaKpiDaChiamata(tool: string, input: unknown): RichiestaKpi | null {
  if (tool !== STRUMENTO_KPI || typeof input !== "object" || input === null) return null;
  const { id, payload } = input as { id?: unknown; payload?: unknown };
  if (typeof id !== "string" || id.length === 0 || typeof payload !== "object" || payload === null) return null;
  const chiavi = Object.keys(payload);
  if (chiavi.length === 0 || chiavi.some((k) => !(CAMPI as readonly string[]).includes(k))) return null;
  const modifiche: Record<string, string | null> = {};
  for (const k of chiavi) {
    const v = (payload as Record<string, unknown>)[k];
    if (v !== null && typeof v !== "string") return null;
    modifiche[k] = v;
  }
  return { kpiDefinitionId: id, modifiche, motivo: "Modifica proposta dall'assistente e consentita dalla persona" };
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface SessionePersona { cookieAccess: string; cookieCsrf: string; csrfHeader: string }

export type EsitoKpiDurevole =
  | { ok: true; approvalRequestId: string; ricevuta: unknown }
  | { ok: false; passo: "proposta" | "passo" | "decisione" | "applicazione"; status: number; codice?: string; approvalRequestId?: string };

/** Proposta → decisione della persona → applicazione, tutto con la sessione di lei. Un passo che fallisce ferma tutto. */
export async function applicaKpiDurevole(
  baseUrl: string,
  persona: SessionePersona,
  r: RichiestaKpi,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<EsitoKpiDurevole> {
  const base = `${baseUrl.replace(/\/$/, "")}/v1/approvals`;
  const sessione = {
    cookie: `hrx_access=${persona.cookieAccess}; hrx_csrf=${persona.cookieCsrf}`,
    "x-csrf-token": persona.csrfHeader,
  };
  const chiama = async (method: string, url: string, body?: unknown) => {
    try {
      // Il tipo JSON solo con un corpo: l'API rifiuta un POST dichiarato JSON e vuoto (FST_ERR_CTP_EMPTY_JSON_BODY,
      // trovato dal vivo sul banco con l'apply).
      const headers: Record<string, string> = body !== undefined ? { ...sessione, "content-type": "application/json" } : { ...sessione };
      const res = await fetchImpl(url, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
      const dati = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, dati: dati as Record<string, unknown> | null };
    } catch {
      return { ok: false, status: 0, dati: null }; // un'API che non risponde non scrive niente
    }
  };
  // l'API risponde agli errori con `{ error: { code, message } }`
  const codice = (d: Record<string, unknown> | null) => {
    const e = d?.["error"] as { code?: unknown } | undefined;
    return typeof e?.code === "string" ? e.code : undefined;
  };

  const proposta = await chiama("POST", `${base}/kpi-proposals`, { ...r, origine: "assistente-hr" });
  const id = typeof proposta.dati?.["approvalRequestId"] === "string" ? (proposta.dati["approvalRequestId"] as string) : undefined;
  if (!proposta.ok || !id) return { ok: false, passo: "proposta", status: proposta.status, ...(codice(proposta.dati) ? { codice: codice(proposta.dati)! } : {}) };

  const dettaglio = await chiama("GET", `${base}/${id}`);
  const passi = (dettaglio.dati?.["steps"] as { approvalStepId?: string }[] | undefined) ?? [];
  const stepId = passi[0]?.approvalStepId;
  if (!dettaglio.ok || !stepId) return { ok: false, passo: "passo", status: dettaglio.status, approvalRequestId: id };

  const decisione = await chiama("POST", `${base}/${id}/steps/${stepId}/decide`, { decision: "APPROVE", comment: "consentita dalla persona nella finestra dell'assistente" });
  if (!decisione.ok) return { ok: false, passo: "decisione", status: decisione.status, approvalRequestId: id, ...(codice(decisione.dati) ? { codice: codice(decisione.dati)! } : {}) };

  const applicata = await chiama("POST", `${base}/${id}/apply`);
  if (!applicata.ok) return { ok: false, passo: "applicazione", status: applicata.status, approvalRequestId: id, ...(codice(applicata.dati) ? { codice: codice(applicata.dati)! } : {}) };

  const finale = await chiama("GET", `${base}/${id}`);
  const ricevuta = (finale.dati?.["metadata"] as Record<string, unknown> | undefined)?.["ricevutaKpi"] ?? null;
  return { ok: true, approvalRequestId: id, ricevuta };
}

/** Il testo che torna al modello al posto del permesso di scrivere: la scrittura l'ha già fatta l'API, o non si fa. */
export function messaggioPerIlModello(e: EsitoKpiDurevole): string {
  if (e.ok) return `La modifica è stata applicata dall'approvazione ${e.approvalRequestId} dopo il consenso della persona; non ripeterla. Ricevuta: ${JSON.stringify(e.ricevuta)}`;
  if (e.codice === "KPI_PROPOSAL_STALE") return "L'indicatore è cambiato dopo la proposta: niente è stato scritto. Rileggilo e proponi di nuovo.";
  return `La modifica non è stata applicata (${e.passo}, ${e.codice ?? e.status}): niente è stato scritto.`;
}
