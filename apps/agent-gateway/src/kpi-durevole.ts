/**
 * kpi-durevole.ts — mandato HEURESYS-AI-20261212, corsia A, O1 (piano G1, D-1…D-6; decisione D-8 del lotto).
 *
 * Il percorso durevole delle modifiche di un indicatore proposte dall'assistente. Oggi, al clic «Consenti», il giro
 * del modello riprende e la scrittura parte dal turno del modello, con il gettone dell'agente. Con l'interruttore
 * acceso (`AGENT_GATEWAY_KPI_DUREVOLE=1`, spento per difetto, D-6) la modifica di un indicatore esistente non passa
 * più dal modello: al clic il gateway, con la sessione della persona che ha premuto (i suoi cookie, mai il gettone
 * dell'agente: ADR-0050 D6), crea la proposta durevole nel motore delle approvazioni legandola alla versione
 * dell'indicatore letta quando la richiesta si è aperta, la decide a nome di lei (è il suo clic, ADR-0063 D3) e la fa
 * applicare all'effetto deterministico dell'API, che ricontrolla versione, impronta, scadenza e permesso. Al modello
 * torna l'esito, non il permesso di scrivere. La catena ha un tetto di tempo: oltre, l'esito si dichiara da
 * riconciliare con il numero della richiesta, mai «niente scritto» quando non lo si sa.
 *
 * Puro: nessun server, il fetch e l'orologio si iniettano.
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
  /** La versione (`updatedAt`) letta quando la richiesta si è aperta: l'API rifiuta con 409 se nel frattempo è cambiata. */
  versioneVista?: string;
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

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface SessionePersona { cookieAccess: string; cookieCsrf: string; csrfHeader: string }

export type PassoKpi = "proposta" | "passo" | "decisione" | "applicazione";
export type EsitoKpiDurevole =
  | { ok: true; approvalRequestId: string; ricevuta: unknown }
  | { ok: false; passo: PassoKpi; status: number; codice?: string; approvalRequestId?: string; tempoScaduto?: true };

/**
 * Proposta → decisione della persona → applicazione, tutto con la sessione di lei, entro `tettoMs`. Un passo che
 * fallisce ferma tutto; scaduto il tetto, le chiamate in volo si interrompono e l'esito dice a quale passo.
 */
export async function applicaKpiDurevole(
  baseUrl: string,
  persona: SessionePersona,
  r: RichiestaKpi,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  tettoMs = 30_000,
): Promise<EsitoKpiDurevole> {
  const base = `${baseUrl.replace(/\/$/, "")}/v1/approvals`;
  const sessione = {
    cookie: `hrx_access=${persona.cookieAccess}; hrx_csrf=${persona.cookieCsrf}`,
    "x-csrf-token": persona.csrfHeader,
  };
  const interrompi = new AbortController();
  const timer = setTimeout(() => interrompi.abort(), tettoMs);
  const chiama = async (method: string, url: string, body?: unknown) => {
    if (interrompi.signal.aborted) return { ok: false, status: 0, dati: null, scaduto: true };
    try {
      // Il tipo JSON solo con un corpo: l'API rifiuta un POST dichiarato JSON e vuoto (FST_ERR_CTP_EMPTY_JSON_BODY,
      // trovato dal vivo sul banco con l'apply).
      const headers: Record<string, string> = body !== undefined ? { ...sessione, "content-type": "application/json" } : { ...sessione };
      const res = await fetchImpl(url, {
        method, headers, signal: interrompi.signal, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const dati = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, dati: dati as Record<string, unknown> | null, scaduto: false };
    } catch {
      // un'API che non risponde, o il tetto scaduto: non si sa se il passo in volo sia arrivato
      return { ok: false, status: 0, dati: null, scaduto: interrompi.signal.aborted };
    }
  };
  // l'API risponde agli errori con `{ error: { code, message } }`
  const codice = (d: Record<string, unknown> | null) => {
    const e = d?.["error"] as { code?: unknown } | undefined;
    return typeof e?.code === "string" ? e.code : undefined;
  };
  const fallito = (passo: PassoKpi, x: { status: number; dati: Record<string, unknown> | null; scaduto: boolean }, approvalRequestId?: string): EsitoKpiDurevole => ({
    ok: false, passo, status: x.status,
    ...(codice(x.dati) ? { codice: codice(x.dati)! } : {}),
    ...(approvalRequestId ? { approvalRequestId } : {}),
    ...(x.scaduto ? { tempoScaduto: true as const } : {}),
  });

  try {
    const proposta = await chiama("POST", `${base}/kpi-proposals`, {
      kpiDefinitionId: r.kpiDefinitionId, modifiche: r.modifiche, motivo: r.motivo, origine: "assistente-hr",
      ...(r.versioneVista !== undefined ? { versioneVista: r.versioneVista } : {}),
    });
    const id = typeof proposta.dati?.["approvalRequestId"] === "string" ? (proposta.dati["approvalRequestId"] as string) : undefined;
    if (!proposta.ok || !id) return fallito("proposta", proposta);

    const dettaglio = await chiama("GET", `${base}/${id}`);
    const passi = (dettaglio.dati?.["steps"] as { approvalStepId?: string }[] | undefined) ?? [];
    const stepId = passi[0]?.approvalStepId;
    if (!dettaglio.ok || !stepId) return fallito("passo", dettaglio, id);

    const decisione = await chiama("POST", `${base}/${id}/steps/${stepId}/decide`, { decision: "APPROVE", comment: "consentita dalla persona nella finestra dell'assistente" });
    if (!decisione.ok) return fallito("decisione", decisione, id);

    const applicata = await chiama("POST", `${base}/${id}/apply`);
    if (!applicata.ok) return fallito("applicazione", applicata, id);

    const finale = await chiama("GET", `${base}/${id}`);
    const ricevuta = (finale.dati?.["metadata"] as Record<string, unknown> | undefined)?.["ricevutaKpi"] ?? null;
    return { ok: true, approvalRequestId: id, ricevuta };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Il testo che torna al modello al posto del permesso di scrivere (revisione, rilievo 6): dice che cosa è successo
 * all'indicatore e in che stato resta la richiesta, senza promettere ciò che non si sa.
 */
export function messaggioPerIlModello(e: EsitoKpiDurevole): string {
  if (e.ok) return `La modifica è stata applicata dall'approvazione ${e.approvalRequestId} dopo il consenso della persona; non ripeterla. Ricevuta: ${JSON.stringify(e.ricevuta)}`;
  const motivo = e.codice ?? (e.tempoScaduto ? "tempo scaduto" : e.status === 0 ? "API irraggiungibile" : String(e.status));
  if (e.passo === "applicazione" && (e.tempoScaduto || e.status === 0)) {
    return `Esito da riconciliare: l'applicazione della richiesta ${e.approvalRequestId} non ha risposto (${motivo}). Non dire che è stata scritta né che non lo è: la persona la ritrova fra le sue approvazioni.`;
  }
  if (e.passo === "proposta") {
    return e.codice === "KPI_PROPOSAL_STALE"
      ? "L'indicatore è cambiato dopo che la persona ha visto la proposta: niente è stato scritto e nessuna richiesta è nata. Rileggilo e proponi di nuovo."
      : `La proposta non è nata (${motivo}): niente è stato scritto.`;
  }
  const stato = e.passo === "applicazione" ? "approvata ma non applicata" : "in attesa, non decisa";
  const extra = e.codice === "KPI_PROPOSAL_STALE" ? " L'indicatore è cambiato nel frattempo: serve una proposta nuova." : "";
  return `L'indicatore non è stato modificato (${e.passo}: ${motivo}). La richiesta ${e.approvalRequestId} resta ${stato}.${extra}`;
}
