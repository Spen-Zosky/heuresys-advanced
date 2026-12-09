"use client";

/**
 * apps/web/src/lib/use-agent-stream.ts — #159 F2, la metà di QUESTO repo.
 *
 * Il canale verso l'agent-gateway (#9 WI-B.2): apre lo stream SSE, ne interpreta i
 * blocchi, tiene lo stato della corsa e risolve le approvazioni umane. È **logica
 * applicativa, non design system**, e per questo vive qui: il rilievo S1083 su `#159`
 * ha nominato il rischio di scrivere il ponte come «componente riusabile» dentro
 * `apps/web`, che è ciò che il divieto permanente del progetto vieta. Il ponte è
 * quindi spezzato in due, e le due metà stanno in repo diversi:
 *
 *   · il CANALE (questo file) → resta qui, accanto a `use-inbox-stream.ts`, che è già
 *     il precedente per uno stream applicativo;
 *   · il COMPONENTE, la superficie visiva riusabile su ogni pagina idonea → va in
 *     `ux-design-shared` e torna come `@heuresys/ui`. Non è in questo file e non
 *     dev'esserci.
 *
 * ⭐ LA COSA CHE LO RENDE RIUSABILE, e che nella pagina non c'era: l'hook **non
 * traduce**. Restituisce un `code` i18n con i suoi parametri, e chi lo monta decide
 * in quale namespace tradurlo. Nella console di sviluppo i messaggi erano costruiti
 * con `t("agentDev.…")` dentro la logica: un secondo consumatore avrebbe ereditato
 * le stringhe della PRIMA pagina, ed è esattamente il difetto che `#159` è venuta a
 * togliere — «il ponte deve valere per le pagine future, non per la prima».
 *
 * Il gateway REDIGE già `tool` e `input` prima di emetterli (`server.ts`:
 * `redact(tool)` / `redact(input)`), quindi qui non transita mai un dato in chiaro.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AgentConversationSummary } from "@heuresys/shared/schemas/agent-conversations";
import { csrfStore } from "./api/csrf-store";
import { chiediConferma } from "./api/step-up";
import { MAX_RIGA, domandaDaPrompt, righeDaMessaggio } from "./agente/risposta";
import {
  elencoConversazioni,
  leggiAttivita,
  leggiConversazione,
  propostaDaDecidere,
  ultimaAttivita,
} from "./agente/conversazioni";

/** Acceso a build-time. I NOMI delle chiavi, mai i valori (R10). */
export const AGENT_DEV_ENABLED = process.env.NEXT_PUBLIC_ENABLE_AGENT_DEV === "1";
const GATEWAY_URL = (
  process.env.NEXT_PUBLIC_AGENT_GATEWAY_URL ?? "http://localhost:8790"
).replace(/\/$/, "");

/** Quante righe dello stream si tengono a video: una conversazione intera, non un giro solo. */
const MAX_RIGHE = 600;
/** Quante domande di una conversazione ripresa si rileggono dall'API. */
const MAX_ATTIVITA = 20;

/** Un'approvazione in attesa, emersa da un evento `approval_required`. */
export interface PendingApproval {
  approvalId: string;
  /** Già redatto dal gateway. */
  tool: unknown;
  /** Già redatto dal gateway. */
  input: unknown;
  /**
   * #252 — PERCHÉ si sta chiedendo. `write` è il caso di sempre; `read` esiste da `#252`:
   * la conversazione ha superato la soglia alta di persone distinte, e la lettura si è fermata.
   * ⚠ Assenti sui gateway che non portano ancora i tre campi: chi li mostra deve reggere
   * `undefined` invece di stampare «0 persone», che sarebbe un'affermazione falsa.
   */
  classe?: "read" | "write" | "unresolved";
  /** Quante persone distinte la conversazione aveva toccato quando si è chiesto. */
  personeDistinte?: number;
  /** Il livello di quel numero: `silenzioso` · `dichiarato` · `confermato` · `non-misurato`. */
  livello?: string;
  /** ADR-0056 D4: fin quando si può decidere (ISO). Dopo, il giro l'ha già negata. */
  expiresAt?: string;
}

/** Una riga dello stream (blocco SSE grezzo, con un tetto). */
export interface StreamLine {
  id: number;
  /** Il nome dell'`event:` quando c'è (`approval_required` / `error` / `done`), altrimenti `message`. */
  kind: string;
  text: string;
}

/**
 * Un avviso, NON tradotto. `code` è la chiave i18n **senza namespace**: chi monta
 * l'hook la prefissa col proprio. È questa la differenza fra un canale riusabile e
 * uno legato alla pagina che l'ha visto nascere per primo.
 */
export interface AgentNotice {
  kind: "ok" | "err";
  code:
    | "approvalResolved"
    | "noSession"
    | "errorRun"
    | "assistenteNonRaggiungibile"
    // ADR-0056 D4 (T6c): scartare chiede un motivo; una decisione arrivata tardi non si registra;
    // una conversazione con un giro aperto non si riprende due volte; una che non c'è non si apre.
    | "reasonRequired"
    | "approvalNotRecorded"
    // La proposta è scaduta mentre la finestra era aperta: la scheda sparisce e la persona lo sa.
    | "approvalExpired"
    // ADR-0050 D5: la persona ha confermato il secondo fattore dentro la finestra.
    | "stepUpConfirmed"
    | "conversationBusy"
    | "conversationNotFound";
  params?: Record<string, string>;
}

/**
 * Interpreta il `data:` di un evento `approval_required`. `null` se non è una richiesta
 * utilizzabile (JSON rotto, o senza `approvalId`: senza quello non c'è niente da risolvere).
 *
 * ⭐ FUORI DALL'HOOK PERCHÉ DEVE ESSERE PROVABILE (#252). Il filtro sui tre campi nuovi è la
 * parte che può sbagliare in silenzio, e dentro una `useCallback` si proverebbe solo montando
 * un componente. Qui è una funzione pura con i suoi casi limite.
 *
 * ⚠ I tre campi si accettano SOLO nella forma attesa. Un `personeDistinte: "molte"` non deve
 * arrivare al pannello come numero, e **assente non è zero**: chi non dichiara il numero fa dire
 * al pannello «non risulta misurato», non «0 persone».
 */
/**
 * Il motore dell'assistente non risponde: il proxy davanti al gateway restituisce 502, 503 o 504,
 * oppure (Next.js con il gateway spento) un 500 senza corpo JSON, «Internal Server Error». Un 500
 * del gateway vero porta un corpo JSON con il suo errore, e resta «Esecuzione fallita».
 */
export function motoreNonRaggiungibile(status: number, contentType: string | null, corpo: string): boolean {
  if (status === 502 || status === 503 || status === 504) return true;
  if (status !== 500) return false;
  if ((contentType ?? "").includes("application/json")) return false;
  return !corpo.trim().startsWith("{");
}

export function parseApprovalPayload(data: string): PendingApproval | null {
  let parsed: {
    approvalId?: unknown;
    tool?: unknown;
    input?: unknown;
    classe?: unknown;
    personeDistinte?: unknown;
    livello?: unknown;
    expiresAt?: unknown;
  };
  try {
    parsed = JSON.parse(data) as typeof parsed;
  } catch {
    return null; // payload malformato: si ignora, la riga resta nello stream
  }
  if (typeof parsed.approvalId !== "string" || !parsed.approvalId) return null;
  return {
    approvalId: parsed.approvalId,
    tool: parsed.tool,
    input: parsed.input,
    ...(parsed.classe === "read" || parsed.classe === "write" || parsed.classe === "unresolved"
      ? { classe: parsed.classe }
      : {}),
    ...(typeof parsed.personeDistinte === "number" && Number.isFinite(parsed.personeDistinte)
      ? { personeDistinte: parsed.personeDistinte }
      : {}),
    ...(typeof parsed.livello === "string" ? { livello: parsed.livello } : {}),
    ...(typeof parsed.expiresAt === "string" && !Number.isNaN(Date.parse(parsed.expiresAt))
      ? { expiresAt: parsed.expiresAt }
      : {}),
  };
}

/**
 * ADR-0056 D4 (T6c): l'evento `conversation` con cui il gateway dice in quale conversazione e
 * attività sta scrivendo. `null` se non ha la forma attesa: senza identificativo non c'è niente
 * da riprendere.
 */
export function parseConversationPayload(data: string): { conversationId: string; activityId: string } | null {
  try {
    const p = JSON.parse(data) as { conversationId?: unknown; activityId?: unknown };
    return typeof p.conversationId === "string" && p.conversationId && typeof p.activityId === "string" && p.activityId
      ? { conversationId: p.conversationId, activityId: p.activityId }
      : null;
  } catch {
    return null;
  }
}

/** Come si mostra nello stream un evento salvato (`TESTO`, `STRUMENTO`…), riletto dall'API. */
export function lineaDaEvento(e: { kind: string; payload: Record<string, unknown> }): { kind: string; text: string } {
  const p = e.payload;
  switch (e.kind) {
    case "TESTO":
      // Il messaggio fisso di una domanda tutta su dati vietati (gateway, omissis.ts).
      return { kind: p.rifiuto === true ? "rifiuto" : "message", text: typeof p.testo === "string" ? p.testo : "" };
    case "STRUMENTO":
      return { kind: "tool", text: typeof p.strumento === "string" ? p.strumento : "" };
    case "PROPOSTA":
      return { kind: "approval_required", text: typeof p.strumento === "string" ? p.strumento : "" };
    case "LIMITE":
      return { kind: "limit", text: typeof p.limite === "string" ? p.limite : "" };
    case "ERRORE":
      return { kind: "error", text: typeof p.messaggio === "string" ? p.messaggio : "" };
    case "FINE":
      return { kind: "done", text: typeof p.risultato === "string" ? p.risultato : "" };
    default:
      return { kind: e.kind.toLowerCase(), text: JSON.stringify(p) };
  }
}

/** Interpreta un blocco SSE («event: x\n data: {...}») in tipo + testo. */
export function parseSseBlock(block: string): { kind: string; data: string } {
  let kind = "message";
  const dataParts: string[] = [];
  for (const raw of block.split("\n")) {
    const line = raw.trimEnd();
    if (line.startsWith("event:")) kind = line.slice("event:".length).trim();
    else if (line.startsWith("data:")) dataParts.push(line.slice("data:".length).trim());
  }
  return { kind, data: dataParts.join("\n") };
}

export interface UseAgentStream {
  running: boolean;
  lines: StreamLine[];
  approval: PendingApproval | null;
  /** ADR-0050 D5: il giro ha trovato dati che chiedono il secondo fattore: la finestra offre il codice. */
  confermaRichiesta: boolean;
  /** Chiede il codice alla persona; se lo dà, la scheda sparisce e un avviso dice di ripetere la domanda. */
  confermaSecondoFattore: () => Promise<boolean>;
  notice: AgentNotice | null;
  /**
   * Apre lo stream per questo prompt. Non fa nulla se una corsa è già in volo o il prompt è vuoto.
   * `pagina` è ciò che la pagina aperta dichiara (dove si trova, che cosa mostra, quali comandi
   * della vista accetta): il gateway la passa al modello come dato, non come mandato.
   */
  run: (prompt: string, pagina?: PaginaPerAgente) => Promise<void>;
  /**
   * Smette di ascoltare. Dal 2026-11-08 (ADR-0056 D4) il giro NON si ferma: continua nel gateway
   * fino a un limite, e la finestra lo ritrova riprendendo la conversazione.
   */
  stop: () => void;
  /** Con `deny` il motivo è obbligatorio: l'API lo pretende, e senza resta l'avviso `reasonRequired`. */
  resolveApproval: (decision: "allow" | "deny", reason?: string) => Promise<void>;
  clearNotice: () => void;
  /** La conversazione in cui scrive `run`; `null` = la prossima ne apre una nuova. */
  conversationId: string | null;
  /** Le conversazioni della persona, lette dall'API (`refreshConversations`). */
  conversations: AgentConversationSummary[];
  refreshConversations: () => Promise<void>;
  /** Riprende una conversazione: ricarica ciò che l'ultima attività ha mostrato e la proposta in attesa. */
  resume: (conversationId: string) => Promise<void>;
  /** La prossima richiesta apre una conversazione nuova. */
  startNew: () => void;
}

/** Ciò che la finestra dice al gateway della pagina aperta (`comandi-vista.ts` del gateway). */
export interface PaginaPerAgente {
  percorso: string;
  titolo?: string;
  vista?: Record<string, unknown>;
  comandi: readonly string[];
}

/** L'esito di un comando della vista, come la pagina lo riferisce. */
export interface EsitoComandoPagina {
  stato: "ok" | "parziale" | "rifiutata";
  dettaglio?: string;
}

export interface OpzioniAgentStream {
  /** Esegue un comando della vista sulla pagina aperta. Assente, ogni comando torna «rifiutata». */
  onPageCommand?: (nome: string, argomenti: Record<string, unknown>) => EsitoComandoPagina;
}

/**
 * Interpreta il `data:` di un evento `nota`: la correzione che il gateway mette sotto il testo del
 * modello quando un comando non è avvenuto come raccontato (piano dell'assistente, blocco I4).
 * Si mostra come un messaggio, lo stesso che la finestra riaperta rilegge dal registro.
 */
export function parseNota(data: string): string | null {
  try {
    const p = JSON.parse(data) as { testo?: unknown };
    return typeof p.testo === "string" && p.testo.trim() ? p.testo : null;
  } catch {
    return null;
  }
}

/** Interpreta il `data:` di un evento `page_command`. `null` se non ne ha la forma. */
export function parsePageCommand(data: string): { commandId: string; nome: string; argomenti: Record<string, unknown> } | null {
  try {
    const p = JSON.parse(data) as { commandId?: unknown; nome?: unknown; argomenti?: unknown };
    if (typeof p.commandId !== "string" || !p.commandId || typeof p.nome !== "string") return null;
    const a = p.argomenti;
    return {
      commandId: p.commandId,
      nome: p.nome,
      argomenti: typeof a === "object" && a !== null && !Array.isArray(a) ? (a as Record<string, unknown>) : {},
    };
  } catch {
    return null;
  }
}

export function useAgentStream(opzioni: OpzioniAgentStream = {}): UseAgentStream {
  // La lingua della pagina viaggia con la domanda: l'assistente risponde in quella (ADR-0062).
  const { i18n } = useTranslation();
  const lingua = i18n.language?.startsWith("en") ? "en" : "it";
  const comandoRef = useRef(opzioni.onPageCommand);
  useEffect(() => {
    comandoRef.current = opzioni.onPageCommand;
  });
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<StreamLine[]>([]);
  const [approval, setApproval] = useState<PendingApproval | null>(null);
  const [confermaRichiesta, setConfermaRichiesta] = useState(false);
  const [notice, setNotice] = useState<AgentNotice | null>(null);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AgentConversationSummary[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const lineIdRef = useRef(0);

  const pushLine = useCallback((kind: string, text: string) => {
    lineIdRef.current += 1;
    const id = lineIdRef.current;
    // Tetto sul buffer reso: una conversazione lunga non deve gonfiare il DOM.
    setLines((prev) => [...prev.slice(-(MAX_RIGHE - 1)), { id, kind, text }]);
  }, []);

  const handleSseBlock = useCallback(
    (block: string) => {
      if (!block.trim()) return;
      const { kind, data } = parseSseBlock(block);
      if (kind === "approval_required") {
        const richiesta = parseApprovalPayload(data);
        if (richiesta) setApproval(richiesta);
      }
      if (kind === "conferma_richiesta") {
        setConfermaRichiesta(true);
        return;
      }
      if (kind === "conversation") {
        const c = parseConversationPayload(data);
        if (c) setConversationId(c.conversationId);
      }
      if (kind === "page_command") {
        // Il comando si applica appena arriva, e l'esito vero torna al gateway: l'assistente
        // racconta alla persona ciò che la pagina ha fatto, non ciò che voleva fare.
        const c = parsePageCommand(data);
        if (c) {
          let esito: EsitoComandoPagina;
          try {
            esito = comandoRef.current
              ? comandoRef.current(c.nome, c.argomenti)
              : { stato: "rifiutata", dettaglio: "Questa pagina non accetta comandi della vista." };
          } catch (e) {
            esito = { stato: "rifiutata", dettaglio: e instanceof Error ? e.message : String(e) };
          }
          void fetch(`${GATEWAY_URL}/agent/esiti`, {
            method: "POST",
            headers: { "content-type": "application/json", "x-csrf-token": csrfStore.get() ?? "" },
            credentials: "include",
            body: JSON.stringify({ commandId: c.commandId, ...esito }),
          }).catch(() => undefined);
          pushLine("page_command", `${c.nome} → ${esito.stato}${esito.dettaglio ? `: ${esito.dettaglio}` : ""}`);
          return;
        }
      }
      if (kind === "rifiuto") {
        // Il gateway ha deciso che la domanda era tutta su dati vietati: il suo testo sostituisce
        // la risposta del modello (lib/agente/messaggi.ts).
        const testo = parseNota(data);
        if (testo) pushLine("rifiuto", testo);
        return;
      }
      if (kind === "nota") {
        const testo = parseNota(data);
        if (testo) {
          pushLine("message", testo.replace(/\s+/g, " ").slice(0, 600));
          return;
        }
      }
      if (kind === "message") {
        // Lo stream dell'SDK non si mostra: solo il testo dell'assistente e gli strumenti che usa.
        for (const r of righeDaMessaggio(data)) pushLine(r.kind, r.text);
        return;
      }
      if (kind === "conversation") return; // identificativi tecnici, già in `conversationId`
      pushLine(kind, data.replace(/\s+/g, " ").slice(0, 600));
    },
    [pushLine],
  );

  const resolveApproval = useCallback(
    async (decision: "allow" | "deny", reason?: string) => {
      if (!approval) return;
      const { approvalId } = approval;
      try {
        const res = await fetch(`${GATEWAY_URL}/agent/approve`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            // ADR-0056 D4: il gateway registra la decisione nell'API con la sessione di chi preme,
            // e l'API vuole il token CSRF della finestra (double-submit), mai ricavato altrove.
            "x-csrf-token": csrfStore.get() ?? "",
          },
          credentials: "include",
          body: JSON.stringify({ approvalId, decision, ...(reason ? { reason } : {}) }),
        });
        if (res.status === 422) {
          // Scartare senza motivo: l'approvazione resta lì, la persona scrive il perché.
          setNotice({ kind: "err", code: "reasonRequired" });
          return;
        }
        const corpo = (await res.json().catch(() => ({}))) as { resolved?: unknown };
        setApproval(null);
        if (!res.ok || corpo.resolved !== true) {
          setNotice({ kind: "err", code: "approvalNotRecorded" });
          return;
        }
        setNotice({ kind: "ok", code: "approvalResolved", params: { decision } });
      } catch (err) {
        setNotice({
          kind: "err",
          code: "errorRun",
          params: { message: err instanceof Error ? err.message : String(err) },
        });
      }
    },
    [approval],
  );

  // Una proposta scaduta non si decide più: il gateway la rifiuterebbe (409). La scheda sparisce
  // all'ora di scadenza, invece di restare a video con due pulsanti che non fanno più niente.
  const scadenza = approval?.expiresAt;
  useEffect(() => {
    if (!scadenza) return;
    const apprId = approval?.approvalId;
    const chiudi = () => {
      setApproval((a) => (a && a.approvalId === apprId ? null : a));
      setNotice({ kind: "err", code: "approvalExpired" });
    };
    const resta = Date.parse(scadenza) - Date.now();
    if (resta <= 0) {
      chiudi();
      return;
    }
    const timer = setTimeout(chiudi, Math.min(resta, 2_147_000_000));
    return () => clearTimeout(timer);
  }, [scadenza, approval?.approvalId]);

  const confermaSecondoFattore = useCallback(async () => {
    const ok = await chiediConferma();
    if (ok) {
      setConfermaRichiesta(false);
      setNotice({ kind: "ok", code: "stepUpConfirmed" });
    }
    return ok;
  }, []);

  const run = useCallback(
    async (prompt: string, pagina?: PaginaPerAgente) => {
      if (running || !prompt.trim()) return;
      setRunning(true);
      setNotice(null);
      setApproval(null);
      setConfermaRichiesta(false);
      // La conversazione resta a video: la domanda si aggiunge sotto le precedenti.
      pushLine("prompt", domandaDaPrompt(prompt).slice(0, MAX_RIGA));

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(`${GATEWAY_URL}/agent`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "include", // inoltra i cookie hrx_access / hrx_csrf al gateway
          body: JSON.stringify({ prompt, lingua, ...(conversationId ? { conversationId } : {}), ...(pagina ? { pagina } : {}) }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const detail = await res.text().catch(() => "");
          if (res.status === 401) {
            setNotice({ kind: "err", code: "noSession" });
          } else if (res.status === 409) {
            setNotice({ kind: "err", code: "conversationBusy" });
          } else if (res.status === 404) {
            setNotice({ kind: "err", code: "conversationNotFound" });
          } else if (motoreNonRaggiungibile(res.status, res.headers.get("content-type"), detail)) {
            // Il motore dell'assistente non risponde (caso dell'anteprima del 7/12: «HTTP 500 Internal
            // Server Error» a video). Si dice in parole che cosa succede, non il codice HTTP.
            setNotice({ kind: "err", code: "assistenteNonRaggiungibile" });
          } else {
            setNotice({
              kind: "err",
              code: "errorRun",
              params: { message: `HTTP ${res.status} ${detail}`.trim() },
            });
          }
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        // I frame SSE sono separati da una riga vuota ("\n\n").
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";
          for (const block of blocks) handleSseBlock(block);
        }
        if (buffer.trim()) handleSseBlock(buffer);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          // interruzione voluta dall'utente: non è un errore, e non produce avviso
        } else {
          setNotice({
            kind: "err",
            code: "errorRun",
            params: { message: err instanceof Error ? err.message : String(err) },
          });
        }
      } finally {
        setRunning(false);
        abortRef.current = null;
      }
    },
    [running, handleSseBlock, conversationId, pushLine, lingua],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearNotice = useCallback(() => setNotice(null), []);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations(await elencoConversazioni());
    } catch (err) {
      setNotice({ kind: "err", code: "errorRun", params: { message: err instanceof Error ? err.message : String(err) } });
    }
  }, []);

  const resume = useCallback(
    async (id: string) => {
      if (running) return;
      setNotice(null);
      setApproval(null);
      setConfermaRichiesta(false);
      try {
        const c = await leggiConversazione(id);
        setConversationId(c.id);
        const ultima = ultimaAttivita(c);
        const righe: StreamLine[] = [];
        let n = 0;
        // L'intera conversazione, domanda dopo domanda (le ultime MAX_ATTIVITA), come in Claude.
        const attivita = c.activities.slice(-MAX_ATTIVITA);
        const dettagli = await Promise.all(attivita.map((a) => leggiAttivita(a.id)));
        attivita.forEach((a, i) => {
          righe.push({ id: ++n, kind: "prompt", text: domandaDaPrompt(a.prompt).slice(0, MAX_RIGA) });
          for (const e of dettagli[i]?.events ?? []) {
            const l = lineaDaEvento(e);
            const testuale = l.kind === "message" || l.kind === "rifiuto";
            righe.push({ id: ++n, kind: l.kind, text: testuale ? l.text.slice(0, MAX_RIGA) : l.text.replace(/\s+/g, " ").slice(0, 600) });
          }
        });
        if (ultima) {
          const dettaglio = dettagli[dettagli.length - 1] ?? (await leggiAttivita(ultima.id));
          const p = propostaDaDecidere(dettaglio.proposals);
          if (p) {
            setApproval({
              approvalId: p.id,
              tool: p.tool,
              input: p.input,
              classe: p.kind === "LETTURA" ? "read" : "write",
              ...(p.personsCount !== null ? { personeDistinte: p.personsCount } : {}),
              expiresAt: p.expiresAt,
            });
          }
        }
        lineIdRef.current = n;
        setLines(righe.slice(-MAX_RIGHE));
      } catch (err) {
        setNotice({ kind: "err", code: "conversationNotFound", params: { message: err instanceof Error ? err.message : String(err) } });
      }
    },
    [running],
  );

  const startNew = useCallback(() => {
    if (running) return;
    setConversationId(null);
    setApproval(null);
    setConfermaRichiesta(false);
    setLines([]);
    lineIdRef.current = 0;
  }, [running]);

  return {
    running,
    lines,
    approval,
    confermaRichiesta,
    confermaSecondoFattore,
    notice,
    run,
    stop,
    resolveApproval,
    clearNotice,
    conversationId,
    conversations,
    refreshConversations,
    resume,
    startNew,
  };
}
