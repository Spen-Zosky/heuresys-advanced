/**
 * apps/api/src/modules/agent-signals/service.ts — ADR-0063, voce F4a (decisione E6 di Enzo).
 *
 * @agente segnalatori (anagrafe: docs/architecture/agenti/ANAGRAFE_agenti.md)
 * @segnalatore D1:posizione-critica-senza-successore
 * @segnalatore D5:ampiezza-di-controllo
 * @segnalatore D5:posizione-scoperta
 * @segnalatore D2:competenze-non-rilevate
 * @segnalatore D1:obiettivo-di-carriera-in-attesa
 * @segnalatore D1:buco-a-catena
 *
 * I segnalatori osservano il tenant e segnalano, senza cambiare nulla. Tre, uno per domanda:
 *   · POSIZIONE_CRITICA_SENZA_SUCCESSORE (talenti, D1): una posizione critica senza nessun
 *     successore pronto ora;
 *   · AMPIEZZA_DI_CONTROLLO (organizzazione, D5): un capo con più riporti diretti della soglia;
 *   · POSIZIONE_SCOPERTA (organizzazione, D5): una posizione attiva senza titolare da troppo tempo.
 * Giro 3 del ragionamento (G3-14, l'agenda del Capo HR ghost), tre in più sulle domande del giro:
 *   · COMPETENZE_NON_RILEVATE (competenze, D01/D02): requisiti della posizione mai rilevati sulla persona;
 *     va solo a chi la guida (CATENA), mai alla persona: è un dato da raccogliere, non un divario;
 *   · OBIETTIVO_DI_CARRIERA_IN_ATTESA (talenti, D02): obiettivi dichiarati che aspettano il responsabile;
 *   · BUCO_A_CATENA (talenti, D07): chi è pronto entro un anno a una posizione critica lascia un posto senza
 *     candidati; va solo al mandato HR, mai ai titolari (ADR-0069: i nomi dei successori non scendono).
 * L'agenda (`agenda`) ne mostra al massimo tre alla settimana per persona, e l'esito che la persona dà
 * (accettata, scartata con il motivo, corretta) è ciò che il Capo HR ghost rilegge.
 * I numeri li calcola il codice (ADR-0063 D5, piano §6): qui non pensa nessun modello. Le soglie
 * sono dichiarate in SEGNALATORI e finiscono nell'evidenza di ogni segnalazione.
 *
 * A chi va (E6, «a ciascuno nel suo perimetro», I16-I22):
 *   · CATENA: chi dirige l'unità del soggetto, o la più vicina sopra; per la successione mai il
 *     titolare della posizione (la successione non si comunica a chi riguarda), quindi il suo capo;
 *   · MANDATO_HR: chi ha il mandato HR sul tenant (Direttore HR, amministratore, People manager),
 *     anche qui mai il titolare per la successione.
 * La guardia di 000522 ricontrolla nel database ogni destinatario e rifiuta chi è fuori.
 *
 * Il giro: ciò che è ancora vero si rivede (non si ripete); ciò che non è più vero si chiude
 * RISOLTA; ciò che resta vero ma non spetta più a quel destinatario si chiude RITIRATA; ciò che ha
 * superato la scadenza si chiude SCADUTA e, se è ancora vero, si riapre con un avviso nuovo (il
 * promemoria). Ogni segnalazione nuova mette un avviso nella casella della piattaforma della
 * persona (tipo SYSTEM, niente posta).
 */
import { oggiARoma } from "../../lib/date-only.js";
import type {
  AgentAgenda, AgentSignal, AgentSignalList, AgentSignalOutcome, AgentSignalOutcomeBody, AgentSignalStatus,
  AgentSignalerCode, AgentSignalSubjectType,
} from "@heuresys/shared";
import { SOGGETTO_PERSONA } from "@heuresys/shared";
import { pool, withTransaction } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { emitNotification } from "../../lib/notifications/emit.js";
import {
  testoSegnalazioneAmpiezza,
  testoSegnalazioneBuco,
  testoSegnalazioneInAttesa,
  testoSegnalazioneNonRilevate,
  testoSegnalazioneScoperta,
  testoSegnalazioneSuccessione,
} from "../../lib/notifications/messaggi.js";
import * as repo from "./repository.js";
import { capoDellUnita } from "../../lib/scope/org.js";

type Base = "CATENA" | "MANDATO_HR";

/**
 * Le soglie, la validità e a chi va ogni segnalatore. Cambiare qui, e la riga dell'anagrafe.
 * `to`: le basi dei destinatari (CATENA = il capo più vicino; MANDATO_HR = chi ha il mandato HR).
 * `avviso: false`: niente avviso nella casella, la segnalazione arriva con l'agenda (al massimo tre alla
 * settimana). È il caso dei tre del giro 3: la misura del 14/12 sulla produzione ne apre 154 + 49 + 7 al primo
 * giro, e 210 avvisi in un giorno sono il contrario di un'agenda.
 */
export const SEGNALATORI: Record<AgentSignalerCode, { domain: string; validDays: number; to: readonly Base[]; avviso?: false }> & {
  AMPIEZZA_DI_CONTROLLO: { threshold: number };
  POSIZIONE_SCOPERTA: { thresholdDays: number; highDays: number };
  OBIETTIVO_DI_CARRIERA_IN_ATTESA: { thresholdDays: number; highDays: number };
} = {
  POSIZIONE_CRITICA_SENZA_SUCCESSORE: { domain: "TALENTI", validDays: 30, to: ["CATENA", "MANDATO_HR"] },
  /** Oltre 10 riporti diretti: la misura di RTL del 26/11 ha mediana 2 e novantesimo percentile 7. */
  AMPIEZZA_DI_CONTROLLO: { domain: "ORGANIZZAZIONE", validDays: 30, to: ["CATENA", "MANDATO_HR"], threshold: 10 },
  /** Oltre 60 giorni senza titolare; oltre 180 la gravità sale. */
  POSIZIONE_SCOPERTA: { domain: "ORGANIZZAZIONE", validDays: 30, to: ["CATENA", "MANDATO_HR"], thresholdDays: 60, highDays: 180 },
  /** Al capo: rilevarle è il suo primo passo. Al mandato HR no, sarebbero centinaia di righe per persona. */
  COMPETENZE_NON_RILEVATE: { domain: "COMPETENZE", validDays: 30, to: ["CATENA"], avviso: false },
  /** Oltre 30 giorni senza risposta; oltre 90 la gravità sale. */
  OBIETTIVO_DI_CARRIERA_IN_ATTESA: { domain: "TALENTI", validDays: 30, to: ["CATENA"], avviso: false, thresholdDays: 30, highDays: 90 },
  /** Solo al mandato HR: il capo del candidato vedrebbe chi è candidato a salire (ADR-0069). */
  BUCO_A_CATENA: { domain: "TALENTI", validDays: 30, to: ["MANDATO_HR"], avviso: false },
};

const CODICI = Object.keys(SEGNALATORI) as AgentSignalerCode[];

/** Una segnalazione rilevata, prima di sapere a chi va. */
export interface Rilevazione {
  tenantId: string;
  signalerCode: AgentSignalerCode;
  subjectType: AgentSignalSubjectType;
  subjectId: string;
  unitId: string | null;
  severity: "INFO" | "MEDIUM" | "HIGH" | "CRITICAL";
  evidence: Record<string, string | number | boolean | null>;
  sourceUrl: string;
  /** Persone che non devono riceverla (per la successione: i titolari). */
  esclusi: string[];
  testo: { subject: string; body: string };
}

export interface Destinazione {
  userId: string;
  basis: "CATENA" | "MANDATO_HR";
}

export async function rileva(db: repo.Db): Promise<Rilevazione[]> {
  const out: Rilevazione[] = [];
  for (const r of await repo.posizioniCriticheSenzaSuccessore(db)) {
    out.push({
      tenantId: r.tenant_id, signalerCode: "POSIZIONE_CRITICA_SENZA_SUCCESSORE",
      subjectType: "POSITION", subjectId: r.position_id, unitId: r.unit_id,
      severity: r.candidates === 0 ? "CRITICAL" : "HIGH",
      evidence: { candidates: r.candidates, readyNow: 0, ready6Months: r.ready_6_months, position: r.position_title, unit: r.unit_name },
      sourceUrl: `/positions/${r.position_id}`,
      esclusi: r.holder_ids,
      testo: testoSegnalazioneSuccessione(r.position_title, r.unit_name ?? "—", r.candidates, r.ready_6_months),
    });
  }
  const amp = SEGNALATORI.AMPIEZZA_DI_CONTROLLO;
  for (const r of await repo.ampiezzeDiControllo(db, amp.threshold)) {
    out.push({
      tenantId: r.tenant_id, signalerCode: "AMPIEZZA_DI_CONTROLLO",
      subjectType: "POSITION", subjectId: r.position_id, unitId: r.unit_id,
      severity: "MEDIUM",
      evidence: { directReports: r.direct_reports, threshold: amp.threshold, position: r.position_title, unit: r.unit_name },
      sourceUrl: `/positions/${r.position_id}`,
      esclusi: [],
      testo: testoSegnalazioneAmpiezza(r.position_title, r.unit_name ?? "—", r.direct_reports, amp.threshold),
    });
  }
  const sc = SEGNALATORI.POSIZIONE_SCOPERTA;
  for (const r of await repo.posizioniScoperte(db, sc.thresholdDays)) {
    out.push({
      tenantId: r.tenant_id, signalerCode: "POSIZIONE_SCOPERTA",
      subjectType: "POSITION", subjectId: r.position_id, unitId: r.unit_id,
      severity: r.days > sc.highDays ? "HIGH" : "MEDIUM",
      evidence: { days: r.days, vacantSince: r.vacant_since, everAssigned: r.ever_assigned, thresholdDays: sc.thresholdDays, position: r.position_title, unit: r.unit_name },
      sourceUrl: `/positions/${r.position_id}`,
      esclusi: [],
      testo: testoSegnalazioneScoperta(r.position_title, r.unit_name ?? "—", r.days),
    });
  }
  for (const r of await repo.competenzeNonRilevate(db)) {
    out.push({
      tenantId: r.tenant_id, signalerCode: "COMPETENZE_NON_RILEVATE",
      subjectType: SOGGETTO_PERSONA, subjectId: r.user_id, unitId: r.unit_id,
      severity: r.not_assessed_critical > 0 ? "HIGH" : "MEDIUM",
      evidence: { notAssessed: r.not_assessed, notAssessedCritical: r.not_assessed_critical, required: r.required, position: r.position_title, unit: r.unit_name },
      sourceUrl: `/users/${r.user_id}`,
      esclusi: [r.user_id],
      testo: testoSegnalazioneNonRilevate(r.person_name, r.position_title, r.not_assessed, r.required),
    });
  }
  const att = SEGNALATORI.OBIETTIVO_DI_CARRIERA_IN_ATTESA;
  for (const r of await repo.obiettiviDiCarrieraInAttesa(db, att.thresholdDays)) {
    out.push({
      tenantId: r.tenant_id, signalerCode: "OBIETTIVO_DI_CARRIERA_IN_ATTESA",
      subjectType: SOGGETTO_PERSONA, subjectId: r.user_id, unitId: r.unit_id,
      severity: r.days > att.highDays ? "HIGH" : "MEDIUM",
      evidence: { pending: r.pending, pendingSince: r.pending_since, days: r.days, thresholdDays: att.thresholdDays, unit: r.unit_name },
      sourceUrl: `/users/${r.user_id}`,
      esclusi: [r.user_id],
      testo: testoSegnalazioneInAttesa(r.person_name, r.pending, r.days),
    });
  }
  for (const r of await repo.buchiACatena(db)) {
    out.push({
      tenantId: r.tenant_id, signalerCode: "BUCO_A_CATENA",
      subjectType: "POSITION", subjectId: r.position_id, unitId: r.unit_id,
      severity: r.readiness === "READY_NOW" ? "HIGH" : "MEDIUM",
      evidence: { target: r.target_position_title, readiness: r.readiness, position: r.position_title, unit: r.unit_name },
      sourceUrl: `/positions/${r.position_id}`,
      esclusi: r.holder_ids,
      testo: testoSegnalazioneBuco(r.position_title, r.unit_name ?? "—", r.target_position_title),
    });
  }
  return out;
}

/** A chi va una rilevazione: il capo più vicino nella catena, più chi ha il mandato HR. Senza doppioni. */
export async function destinatari(db: repo.Db, r: Rilevazione, mandatoHr: string[]): Promise<Destinazione[]> {
  const out: Destinazione[] = [];
  const basi = SEGNALATORI[r.signalerCode].to;
  if (basi.includes("CATENA") && r.unitId) {
    const capo = await capoDellUnita(db, r.unitId, r.esclusi);
    if (capo) out.push({ userId: capo, basis: "CATENA" });
  }
  for (const u of basi.includes("MANDATO_HR") ? mandatoHr : []) {
    if (r.esclusi.includes(u) || out.some((d) => d.userId === u)) continue;
    out.push({ userId: u, basis: "MANDATO_HR" });
  }
  return out;
}

export const chiave = (r: Pick<Rilevazione, "signalerCode" | "subjectId">): string => `${r.signalerCode}:${r.subjectId}`;

export interface EsitoGiro {
  detected: number;
  opened: number;
  kept: number;
  resolved: number;
  withdrawn: number;
  expired: number;
  notified: number;
  outOfScope: number;
  bySignaler: Record<string, number>;
}

/** In modalità di prova il giro finisce con questo errore, che fa annullare la transazione. */
class GiroDiProva extends Error {
  constructor(readonly esito: EsitoGiro) { super("giro di prova: nessuna scrittura"); }
}

/** Un giro dei segnalatori su tutti i tenant, in una transazione. `prova` = nessuna scrittura (ROLLBACK). */
export async function giro(opts: { prova?: boolean } = {}): Promise<EsitoGiro> {
  try {
    return await withTransaction(async (client) => {
      const esito = await giroDentro(client);
      if (opts.prova) throw new GiroDiProva(esito);
      return esito;
    });
  } catch (err) {
    if (err instanceof GiroDiProva) return err.esito;
    throw err;
  }
}

export async function giroDentro(db: repo.Db): Promise<EsitoGiro> {
  const rilevate = await rileva(db);
  const mandati = new Map<string, string[]>();
  // ciò che deve essere aperto ora: chiave+destinatario → rilevazione e base
  const attese = new Map<string, { r: Rilevazione; d: Destinazione }>();
  for (const r of rilevate) {
    if (!mandati.has(r.tenantId)) mandati.set(r.tenantId, await repo.personeConMandatoHr(db, r.tenantId));
    for (const d of await destinatari(db, r, mandati.get(r.tenantId)!)) {
      attese.set(`${d.userId}|${chiave(r)}`, { r, d });
    }
  }
  const chiaviVere = new Set(rilevate.map(chiave));
  const oggi = oggiARoma();

  const esito: EsitoGiro = {
    detected: rilevate.length, opened: 0, kept: 0, resolved: 0, withdrawn: 0, expired: 0, notified: 0, outOfScope: 0,
    bySignaler: Object.fromEntries(CODICI.map((c) => [c, rilevate.filter((r) => r.signalerCode === c).length])),
  };

  const tenute = new Set<string>();
  for (const a of await repo.segnalazioniAperte(db, CODICI)) {
    const k = `${a.agent_signal_recipient_user_id}|${a.agent_signal_dedupe_key}`;
    const atteso = attese.get(k);
    if (a.agent_signal_expires_on < oggi) {
      await repo.chiudi(db, a.agent_signal_id, "SCADUTA");
      esito.expired += 1;
    } else if (atteso) {
      await repo.rivista(db, a.agent_signal_id, atteso.r.severity, atteso.r.evidence);
      tenute.add(k);
      esito.kept += 1;
    } else if (chiaviVere.has(a.agent_signal_dedupe_key)) {
      await repo.chiudi(db, a.agent_signal_id, "RITIRATA");
      esito.withdrawn += 1;
    } else {
      await repo.chiudi(db, a.agent_signal_id, "RISOLTA");
      esito.resolved += 1;
    }
  }

  for (const [k, { r, d }] of attese) {
    if (tenute.has(k)) continue;
    const cfg = SEGNALATORI[r.signalerCode];
    const id = await repo.inserisci(db, {
      tenantId: r.tenantId, signalerCode: r.signalerCode, domain: cfg.domain, subjectType: r.subjectType,
      subjectId: r.subjectId, recipientUserId: d.userId, recipientBasis: d.basis, severity: r.severity,
      dedupeKey: chiave(r), evidence: r.evidence, sourceUrl: r.sourceUrl, validDays: cfg.validDays,
    });
    esito.opened += 1;
    if (cfg.avviso === false) continue;
    const avviso = await emitNotification(db, {
      tenantId: r.tenantId, userId: d.userId, type: "SYSTEM",
      subject: r.testo.subject, body: r.testo.body,
      // La risorsa dell'avviso è la POSIZIONE segnalata, non la segnalazione: la sentinella
      // v_inbox_resource_consistency (e la pulizia 000170 a ogni deploy) cerca resource_id in
      // sys_positions. Con l'id della segnalazione gli avvisi risultavano orfani e il deploy
      // li cancellava (14/12/2026). Il legame con la segnalazione resta in agent_signal_notification_id.
      priority: r.severity, resourceType: r.subjectType === "POSITION" ? "POSITION" : null,
      resourceId: r.subjectType === "POSITION" ? r.subjectId : null, actionUrl: r.sourceUrl,
    });
    if (avviso) {
      await repo.collegaAvviso(db, id, avviso);
      esito.notified += 1;
    }
  }
  esito.outOfScope = await repo.fuoriPerimetro(db);
  return esito;
}

const comeSegnalazione = (r: repo.RigaSegnalazione): AgentSignal => ({
  id: r.agent_signal_id,
  signalerCode: r.agent_signal_signaler_code as AgentSignalerCode,
  domain: r.agent_signal_domain,
  severity: r.agent_signal_severity as "INFO" | "MEDIUM" | "HIGH" | "CRITICAL",
  status: r.agent_signal_status as AgentSignalStatus,
  recipientBasis: r.agent_signal_recipient_basis as "CATENA" | "MANDATO_HR",
  subjectType: r.agent_signal_subject_type as AgentSignalSubjectType,
  subjectId: r.agent_signal_subject_id,
  subjectPersonName: r.person_name,
  positionTitle: r.position_title,
  unitName: r.unit_name,
  evidence: r.agent_signal_evidence,
  sourceUrl: r.agent_signal_source_url,
  firstSeenAt: r.first_seen_at,
  lastSeenAt: r.last_seen_at,
  expiresOn: r.expires_on,
  closedAt: r.closed_at,
  outcome: r.agent_signal_outcome as AgentSignalOutcome | null,
  outcomeReason: r.agent_signal_outcome_reason,
  outcomeAt: r.outcome_at,
});

/** La casella delle segnalazioni di chi chiede: solo le sue, mai quelle di altri. */
export async function mie(actor: ActorContext, status: AgentSignalStatus | undefined): Promise<AgentSignalList> {
  const righe = await repo.diUnaPersona(pool, actor.userId, status ?? "APERTA");
  return { items: righe.map(comeSegnalazione) };
}

/** Quante cose l'agenda mette davanti a una persona in una settimana (PROPOSTA.md §4.4). */
export const AGENDA_PER_SETTIMANA = 3;

type Stagione = AgentAgenda["season"];

/** Il momento dell'anno (calendario HR di RTL): obiettivi, verifica di metà anno, sviluppo, valutazione e talenti. */
export function stagione(d: Date): Stagione {
  const m = d.getUTCMonth();
  if (m <= 2) return "OBIETTIVI";
  if (m <= 5) return "VERIFICA_DI_META_ANNO";
  if (m <= 8) return "SVILUPPO";
  return "VALUTAZIONE_E_TALENTI";
}

/** I domini che il momento dell'anno mette avanti, a parità di gravità. */
const DOMINI_DELLA_STAGIONE: Record<Stagione, readonly string[]> = {
  OBIETTIVI: ["KPI", "COMPETENZE"],
  VERIFICA_DI_META_ANNO: ["COMPETENZE", "KPI"],
  SVILUPPO: ["COMPETENZE", "TALENTI"],
  VALUTAZIONE_E_TALENTI: ["TALENTI", "COMPETENZE"],
};

const PESO_GRAVITA: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, INFO: 3 };

/** Il lunedì della settimana di `d`, in ora di Roma, come YYYY-MM-DD. */
export function lunediDi(d: Date): string {
  const roma = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Rome" }));
  const giorno = (roma.getDay() + 6) % 7;
  roma.setDate(roma.getDate() - giorno);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${roma.getFullYear()}-${p(roma.getMonth() + 1)}-${p(roma.getDate())}`;
}

/** L'ordine dell'agenda: prima la gravità (l'effetto sul business), poi la stagione, poi la più vecchia. */
export function ordinaAgenda(righe: AgentSignal[], s: Stagione): AgentSignal[] {
  const dominii = DOMINI_DELLA_STAGIONE[s];
  const pesoStagione = (d: string) => { const i = dominii.indexOf(d); return i < 0 ? dominii.length : i; };
  return [...righe].sort((a, b) =>
    (PESO_GRAVITA[a.severity] ?? 9) - (PESO_GRAVITA[b.severity] ?? 9)
    || pesoStagione(a.domain) - pesoStagione(b.domain)
    || a.firstSeenAt.localeCompare(b.firstSeenAt)
    || a.id.localeCompare(b.id));
}

/**
 * L'agenda della settimana di chi chiede: al massimo tre segnalazioni aperte senza esito. Quelle a cui ha già
 * dato un esito in questa settimana occupano un posto: chi ne ha chiuse tre aspetta la settimana dopo.
 */
export async function agenda(actor: ActorContext, ora: Date = new Date()): Promise<AgentAgenda> {
  const s = stagione(ora);
  const aperte = (await repo.diUnaPersona(pool, actor.userId, "APERTA"))
    .filter((r) => r.agent_signal_outcome === null).map(comeSegnalazione);
  const fatte = await repo.esitiDellaSettimana(pool, actor.userId);
  const posti = Math.max(0, AGENDA_PER_SETTIMANA - fatte);
  const ordinate = ordinaAgenda(aperte, s);
  return { week: lunediDi(ora), season: s, items: ordinate.slice(0, posti), others: Math.max(0, ordinate.length - posti) };
}

/** L'esito che la persona dà a una SUA segnalazione. null = non c'è, o non è sua (404, senza dire quale). */
export async function esito(actor: ActorContext, id: string, body: AgentSignalOutcomeBody): Promise<AgentSignal | null> {
  return withTransaction(async (client) => {
    const ok = await repo.registraEsito(client, id, actor.userId, body.outcome, body.reason?.trim() || null);
    if (!ok) return null;
    for (const stato of ["APERTA", "RISOLTA", "SCADUTA", "RITIRATA"]) {
      const r = (await repo.diUnaPersona(client, actor.userId, stato)).find((x) => x.agent_signal_id === id);
      if (r) return comeSegnalazione(r);
    }
    return null;
  });
}

export const agentSignalsService = { giro, mie, agenda, esito };
