/**
 * Un giro dell'assistente, staccato dalla finestra (ADR-0056 D4, piano dei principi agentici T6b).
 *
 * Prima di T6 il giro viveva dentro la risposta HTTP: chiudere la finestra lo interrompeva, e ciò
 * che era successo restava solo nel diario del gate. Qui il giro:
 *  - CONTINUA a finestra chiusa. Lo ferma solo un limite: la durata massima, la scadenza del
 *    gettone (che non si rinnova, ADR-0050 D6: oltre, l'agente non potrebbe più chiamare
 *    l'API) o i giri del modello. `scrivi` verso una finestra chiusa non fa niente;
 *  - SCRIVE ciò che la persona vede nel registro della conversazione (`conversazione.ts`), così la
 *    finestra riaperta lo ritrova, e salva la sessione dell'SDK e le impronte delle persone lette;
 *  - SALVA ogni proposta prima di mostrarla, con la sua scadenza: la persona la ritrova e la decide
 *    anche da una finestra nuova. Una proposta che non si riesce a salvare è negata;
 *  - RIPRENDE una conversazione: la sessione dell'SDK salvata va a `resume`, e il contatore delle
 *    persone distinte riparte dalle impronte salvate (lo costruisce chi chiama), così il freno
 *    di ADR-0040 §4b non si aggira riprendendo.
 *
 * Il modulo non conosce HTTP né l'SDK: riceve chi esegue il giro (`esegui`) e dove scrivere. Così
 * le regole qui sopra si provano senza modello e senza server (test/giro.test.ts).
 */
import type { ApprovalRegistry } from "./approval-bridge.js";
import { redact } from "./redact.js";
import { kpiDurevoleAcceso, richiestaKpiDaChiamata } from "./kpi-durevole.js";
import { bareToolName } from "./mcp-tool-names.js";
import { rifiutoNelTesto } from "./omissis.js";
import type { ContatorePersone } from "./persone-distinte.js";
import type { ApprovalRequest, ApproveFn } from "./write-gate.js";
import {
  fineDi,
  misuraDi,
  riduci,
  sessioneDi,
  type MisuraChiamata,
  type MotivoArresto,
  type RegistroConversazione,
  type StatoAttivita,
} from "./conversazione.js";

/** Ciò che il giro usa del registro: il registro vero, o il suo doppio nelle prove. */
export type RegistroGiro = Pick<
  RegistroConversazione,
  "conversazione" | "attivitaId" | "aggiungi" | "svuota" | "proposta" | "stato" | "ricorda"
>;

/** Ciò che `esegui` riceve: lo stesso che `runHrAgent` accetta per questo giro. */
export interface OpzioniEsecuzione {
  approve: ApproveFn;
  abortController: AbortController;
  contatore: ContatorePersone;
  conversationId: string;
  resume?: string;
}

export interface GiroDeps {
  registro: RegistroGiro;
  /** Chi esegue il giro: in servizio `runHrAgent`, nelle prove un doppio. */
  esegui: (opts: OpzioniEsecuzione) => AsyncIterable<unknown>;
  /** Il contatore della conversazione, già seminato con le impronte salvate. */
  contatore: ContatorePersone;
  approvals: ApprovalRegistry;
  /** La persona per conto di cui l'agente lavora: la sola che può decidere le proposte. */
  owner: string;
  /** Quando scade il gettone d'agente (millisecondi dall'epoca). */
  scadenzaGettone: number;
  durataMs: number;
  approvalTimeoutMs: number;
  /** Verso la finestra. Una finestra chiusa non riceve niente, e il giro continua lo stesso. */
  scrivi: (pezzo: string) => void;
  /**
   * A fine giro, la nota che corregge il testo quando un'azione non è avvenuta come il modello
   * potrebbe raccontarla (blocco I4: `notaSugliEsiti` sui comandi della vista). `null`, niente nota.
   */
  nota?: () => string | null;
  /**
   * Le frasi per la persona sulle scritture approvate e non salvate (difetto del 2026-11-22).
   * Le scrive sempre il gateway, dopo il testo del modello, qualunque cosa il modello abbia detto:
   * l'esito di una scrittura non lo sceglie il modello.
   */
  scrittureNonSalvate?: () => readonly string[];
  /**
   * A fine giro, il messaggio fisso quando la domanda era tutta su dati che la persona non può
   * vedere (omissis.ts: almeno una lettura negata e nessuna riuscita). Lo decide il gateway, non
   * il modello, e prende il posto della sua risposta. `null`, la risposta resta quella del modello.
   */
  rifiuto?: () => string | null;
  /**
   * ADR-0050 D5: vero se nel giro una lettura chiedeva la conferma del secondo fattore. La finestra
   * riceve l'evento `conferma_richiesta` e offre alla persona il codice dentro la finestra stessa,
   * senza esenzioni: la conferma resta della persona e vale quindici minuti.
   */
  serveConferma?: () => boolean;
  /** Il posto della conversazione (limiti.ts): si sospende mentre il giro aspetta la persona. */
  attesa?: { sospendi: () => void; riprendi: () => void };
  /**
   * HEURESYS-AI-20261212, O1 (revisione, rilievo 3): la versione di un indicatore letta quando la richiesta di
   * modificarlo si apre, così la persona consente su quella e una modifica d'altri prima del clic dà 409 invece di
   * essere sovrascritta. Solo con il percorso durevole acceso; `undefined` se non si legge.
   */
  versioneKpi?: (kpiDefinitionId: string) => Promise<string | undefined>;
  /**
   * A fine giro, la riga di costo e durata per il registro delle chiamate dell'agente
   * (`POST /v1/agent-requests/calls`). Best effort: se non si scrive, il giro non cambia esito.
   */
  chiamata?: (c: ChiamataGiro) => Promise<void>;
  now?: () => number;
}

/** Una riga del registro di costo: com'è finito il giro, quanto è durato, quanto è costato. */
export interface ChiamataGiro extends MisuraChiamata {
  outcome: "OK" | "ERRORE" | "LIMITE";
  durationMs: number;
}

/** Il margine prima della scadenza del gettone: l'ultima chiamata deve ancora valere. */
export const MARGINE_GETTONE_MS = 15_000;

export interface EsitoGiro {
  stato: StatoAttivita;
  motivo?: MotivoArresto;
}

function evento(nome: string | undefined, dati: unknown): string {
  return `${nome ? `event: ${nome}\n` : ""}data: ${JSON.stringify(dati)}\n\n`;
}

export async function eseguiGiro(d: GiroDeps): Promise<EsitoGiro> {
  const now = d.now ?? Date.now;
  const { registro } = d;

  // La durata vera è la più corta fra il tetto della conversazione e la vita del gettone.
  const vitaGettone = d.scadenzaGettone - now() - MARGINE_GETTONE_MS;
  const perGettone = vitaGettone < d.durataMs;
  const tempo = Math.max(0, Math.min(d.durataMs, vitaGettone));

  d.scrivi(evento("conversation", { conversationId: registro.conversazione.id, activityId: registro.attivitaId }));

  const interrompi = new AbortController();
  let motivo: MotivoArresto | undefined;
  const timer = setTimeout(() => {
    motivo = perGettone ? "GETTONE" : "DURATA";
    interrompi.abort();
  }, tempo);

  const approve: ApproveFn = async (req: ApprovalRequest) => {
    // Il contesto non redatto resta solo in memoria, legato alla richiesta in attesa: serve al percorso durevole
    // (kpi-durevole.ts) per sapere quale modifica la persona ha consentito.
    const richiestaKpi = kpiDurevoleAcceso() ? richiestaKpiDaChiamata(bareToolName(req.tool), req.input) : null;
    const versioneVista = richiestaKpi && d.versioneKpi
      ? await d.versioneKpi(richiestaKpi.kpiDefinitionId).catch(() => undefined)
      : undefined;
    // Seconda revisione, nota A: con il percorso durevole acceso una modifica senza la versione letta non si propone
    // nemmeno alla persona (fail-closed): senza versione una modifica altrui fatta prima del clic verrebbe sovrascritta.
    if (richiestaKpi && versioneVista === undefined) {
      registro.aggiungi([{ kind: "ERRORE", payload: { messaggio: "versione dell'indicatore non letta: modifica negata" } }]);
      return {
        applicataAltrove: "Non sono riuscito a leggere la versione attuale dell'indicatore, quindi la modifica non è stata proposta né scritta. Rileggilo e riprova.",
        scritta: false,
      };
    }
    const { approvalId, decided } = d.approvals.create(d.owner, {
      tool: req.tool, input: req.input, ...(versioneVista !== undefined ? { versioneVista } : {}),
    });
    const scade = Math.min(now() + d.approvalTimeoutMs, d.scadenzaGettone);
    // Redatti una volta, per la finestra e per il registro: la proposta salvata non porta ciò che
    // la finestra non deve vedere (redact.ts, M-2).
    const tool = String(redact(req.tool));
    const input = redact(req.input);
    const payload = {
      approvalId,
      tool,
      input,
      ...(req.classe !== undefined ? { classe: req.classe } : {}),
      ...(req.personeDistinte !== undefined ? { personeDistinte: req.personeDistinte } : {}),
      ...(req.livello !== undefined ? { livello: req.livello } : {}),
      expiresAt: new Date(scade).toISOString(),
    };
    try {
      await registro.proposta({
        proposalId: approvalId,
        kind: req.classe === "read" ? "LETTURA" : "SCRITTURA",
        tool,
        input,
        ...(req.personeDistinte !== undefined ? { personsCount: req.personeDistinte } : {}),
        expiresAt: payload.expiresAt,
      });
    } catch (e) {
      // Fail-closed: una proposta che la persona non può ritrovare non si decide.
      d.approvals.resolve(approvalId, "deny");
      console.error(JSON.stringify({ level: "error", phase: "agent-gateway-giro", msg: "proposta non salvata, negata", error: String(e) }));
      registro.aggiungi([{ kind: "ERRORE", payload: { messaggio: "proposta non salvata: negata" } }]);
      return false;
    }
    registro.aggiungi([{ kind: "PROPOSTA", payload: { proposalId: approvalId, strumento: tool } }]);
    await registro.stato("IN_ATTESA");
    d.scrivi(evento("approval_required", payload));
    // Mentre aspetta la persona il giro non lavora: non occupa il suo posto personale (limiti.ts).
    d.attesa?.sospendi();
    try {
      const ok = await decided;
      await registro.stato("IN_CORSO");
      return ok;
    } finally {
      d.attesa?.riprendi();
    }
  };

  const avvio = now();
  let misura: MisuraChiamata | undefined;
  let sessione = registro.conversazione.sdkSessionRef ?? undefined;
  let fine: ReturnType<typeof fineDi>;
  let errore = false;
  let testoModello = "";
  try {
    for await (const ev of d.esegui({
      approve,
      abortController: interrompi,
      contatore: d.contatore,
      conversationId: registro.conversazione.id,
      ...(registro.conversazione.sdkSessionRef ? { resume: registro.conversazione.sdkSessionRef } : {}),
    })) {
      d.scrivi(evento(undefined, ev));
      const nuova = sessioneDi(ev);
      if (nuova && nuova !== sessione) {
        sessione = nuova;
        await registro.ricorda({ sdkSessionRef: nuova });
      }
      fine = fineDi(ev) ?? fine;
      misura = misuraDi(ev) ?? misura;
      const visti = riduci(ev);
      for (const v of visti) if (v.kind === "TESTO" && typeof v.payload.testo === "string") testoModello += `${v.payload.testo}\n`;
      if (visti.length > 0) {
        registro.aggiungi(visti);
        void registro.svuota();
      }
    }
  } catch (err) {
    // Un'interruzione voluta non è un errore: la si racconta qui sotto, una volta sola.
    if (motivo === undefined) {
      errore = true;
      console.error(JSON.stringify({ level: "error", phase: "agent-gateway-giro", msg: "giro fermato da un errore", error: String(err) }));
      registro.aggiungi([{ kind: "ERRORE", payload: { messaggio: "il giro si è fermato per un errore" } }]);
      d.scrivi(evento("error", { message: String(err) }));
    }
  } finally {
    clearTimeout(timer);
  }

  // La nota del gateway viene dopo il testo del modello e prima della fine, anche se il giro si è
  // fermato: un comando non confermato resta tale qualunque cosa sia successo dopo.
  const parti = [d.nota?.() ?? null, ...new Set(d.scrittureNonSalvate?.() ?? [])].filter((x): x is string => !!x && x.trim() !== "");
  const nota = parti.length > 0 ? parti.join("\n\n") : null;
  if (nota) {
    registro.aggiungi([{ kind: "TESTO", payload: { testo: nota, origine: "piattaforma" } }]);
    d.scrivi(evento("nota", { testo: nota }));
  }

  const rifiuto = motivo === undefined && !errore ? (d.rifiuto?.() ?? rifiutoNelTesto(testoModello)) : null;
  if (rifiuto) {
    registro.aggiungi([{ kind: "TESTO", payload: { testo: rifiuto, origine: "piattaforma", rifiuto: true } }]);
    d.scrivi(evento("rifiuto", { testo: rifiuto }));
  }

  if (motivo === undefined && !errore && d.serveConferma?.()) d.scrivi(evento("conferma_richiesta", {}));

  let esito: EsitoGiro;
  if (motivo !== undefined) {
    registro.aggiungi([{ kind: "LIMITE", payload: { limite: motivo } }]);
    d.scrivi(evento("limit", { limite: motivo, durataMs: tempo }));
    esito = { stato: "INTERROTTA", motivo };
  } else if (errore) {
    esito = { stato: "FALLITA", motivo: "ERRORE" };
  } else {
    esito = fine ? { stato: fine.esito, ...(fine.motivo ? { motivo: fine.motivo } : {}) } : { stato: "FATTA" };
  }
  await registro.stato(esito.stato, {
    ...(esito.motivo ? { stopReason: esito.motivo } : {}),
    // Il risultato salvato porta la nota: chi lo rilegge non trova un «fatto» senza la correzione.
    ...(rifiuto && esito.stato === "FATTA"
      ? { result: rifiuto }
      : fine?.risultato && esito.stato === "FATTA"
        ? { result: nota ? `${fine.risultato}\n\n${nota}` : fine.risultato }
        : {}),
  });
  await registro.ricorda({ personsSeen: d.contatore.impronte() });
  if (d.chiamata) {
    try {
      await d.chiamata({
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        ...misura,
        durationMs: Math.min(misura?.durationMs ?? Math.max(0, now() - avvio), 6 * 3_600_000),
        outcome: motivo !== undefined ? "LIMITE" : errore || esito.stato === "FALLITA" ? "ERRORE" : "OK",
      });
    } catch (e) {
      console.error(JSON.stringify({ level: "warn", phase: "agent-gateway-giro", msg: "chiamata non registrata", error: String(e) }));
    }
  }
  d.scrivi(evento("done", {}));
  return esito;
}
