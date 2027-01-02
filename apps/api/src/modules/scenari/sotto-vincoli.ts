/**
 * apps/api/src/modules/scenari/sotto-vincoli.ts — lo scenario SOTTO VINCOLI (S-T5, mobilità interna
 * ottimale), voce F3b-4 del piano docs/piani/PIANO_heuresys-ai-driven_20261126.md (ADR-0063 D5, D6).
 *
 * `calcolaScenarioSottoVincoli` apre lo scenario, fa la fotografia, calcola con il calcolatore esatto
 * `calcolatori/sotto-vincoli.ts` e salva tutto in una transazione, senza scrivere tabelle di business.
 *
 * Le posizioni da coprire: quelle indicate, oppure quelle che oggi non hanno un titolare PRIMARY. Se
 * una posizione indicata ha un titolare, lo scenario lo fa uscire (leva PERSONA_ESCE), e la cosa si
 * dichiara.
 *
 * Le opzioni:
 *   A «nessuna mobilità»           (isBaseline): le posizioni restano da coprire;
 *   B «ottimo senza vincoli»       l'abbinamento migliore fra tutti i candidati ammessi;
 *   C «ottimo sotto i vincoli»     l'abbinamento migliore che rispetta i vincoli chiesti (o, se non se
 *                                  ne chiedono, quelli di riferimento: pronti entro 6 mesi, nessuno
 *                                  lascia una posizione critica); il risultato `costo_dei_vincoli` dice
 *                                  quanto valore i vincoli tolgono rispetto a B.
 *
 * Equità (F6b): per ogni opzione che sposta persone, il controllo confronta per genere, età,
 * nazionalità e stato civile chi riceve uno spostamento fra i candidati ammessi (pronti, sulle
 * posizioni da coprire, senza chi esce), prima dei vincoli: così l'effetto dei vincoli sui gruppi si
 * vede. Nessuna opzione è raccomandata.
 */
import type { PoolClient } from "pg";
import { withTransaction } from "../../db/client.js";
import { UnprocessableEntityError } from "../../errors/index.js";
import { CALCOLATORE_SOTTO_VINCOLI, calcolaSottoVincoli, type EsitoSottoVincoli, type Vincoli } from "./calcolatori/sotto-vincoli.js";
import * as repo from "./repository.js";
import { rigaEquita } from "./service.js";
import { dichiaraEquita } from "../../lib/equita/index.js";
import type { Fonte, TitolareOmbraCompleto } from "./repository.js";

export const VINCOLI_DI_RIFERIMENTO: Readonly<Required<Pick<Vincoli, "mesiMassimi" | "proteggiCritiche">>> = { mesiMassimi: 6, proteggiCritiche: true };
/** Che cosa conta come favorevole in un'opzione di mobilità: ricevere uno spostamento nella soluzione. */
export const EQUITA_FAVOREVOLE_SPOSTAMENTO = "RICEVE_UNO_SPOSTAMENTO" as const;
/** Ciò su cui il calcolatore sceglie: la prontezza (in mesi) e la criticità delle posizioni coperte e lasciate. */
export const EQUITA_INGRESSI_SOTTO_VINCOLI = ["readiness_level", "position_criticality"] as const;

export interface RichiestaSottoVincoli {
  tenantId: string;
  actorUserId: string | null;
  /** posizioni vere da coprire; senza, quelle senza titolare PRIMARY */
  positionIds?: readonly string[];
  vincoli?: Vincoli;
}

export interface ScenarioSottoVincoliCalcolato {
  scenarioId: string;
  versionId: string;
  fotografia: repo.Fotografia;
  opzioni: Array<{ code: string; optionId: string; esito: EsitoSottoVincoli }>;
}

const FONTI_STRUTTURA: readonly Fonte[] = [
  { kind: "DATO", ref: "/v1/positions", label: "Posizioni del tenant" },
  { kind: "DATO", ref: "/v1/user-position-assignments", label: "Titolari delle posizioni" },
];
const FONTI_SUCCESSIONE: readonly Fonte[] = [
  { kind: "DATO", ref: "/v1/succession-pools", label: "Tavole di successione" },
  { kind: "DATO", ref: "/v1/successor-candidates", label: "Candidati alla successione e prontezza" },
];
const FONTE_REGOLE: Fonte = { kind: "DOCUMENTO", ref: "doc:apps/api/src/modules/scenari/calcolatori/sotto-vincoli.ts", label: "Regole del calcolatore sotto vincoli" };

const METRICHE: ReadonlyArray<{ code: string; label: string; unit: string; valore: (e: EsitoSottoVincoli) => number | null; fonti: readonly Fonte[] }> = [
  { code: "posizioni_da_coprire", label: "Posizioni da coprire", unit: "posizioni", valore: (e) => e.daCoprire, fonti: FONTI_STRUTTURA },
  { code: "posizioni_coperte", label: "Posizioni coperte dall'interno", unit: "posizioni", valore: (e) => e.coperte, fonti: FONTI_SUCCESSIONE },
  { code: "vuoti_creati", label: "Posizioni lasciate scoperte da chi si sposta", unit: "posizioni", valore: (e) => e.vuotiCreati, fonti: [...FONTI_STRUTTURA, ...FONTI_SUCCESSIONE] },
  { code: "posizioni_scoperte", label: "Posizioni scoperte alla fine", unit: "posizioni", valore: (e) => e.scoperte.length, fonti: [...FONTI_STRUTTURA, ...FONTI_SUCCESSIONE] },
  { code: "posizioni_critiche_scoperte", label: "Posizioni critiche o ad alta criticità scoperte alla fine", unit: "posizioni", valore: (e) => e.scoperteCritiche, fonti: FONTI_STRUTTURA },
  { code: "persone_spostate", label: "Persone che si spostano", unit: "persone", valore: (e) => e.spostamenti.length, fonti: FONTI_SUCCESSIONE },
  { code: "valore_coperto", label: "Criticità coperta al netto dei vuoti creati", unit: "punti", valore: (e) => e.valoreTotale, fonti: [...FONTI_STRUTTURA, FONTE_REGOLE] },
  { code: "mesi_alla_copertura", label: "Mesi alla prontezza della persona meno pronta fra quelle scelte", unit: "mesi", valore: (e) => e.mesiAllaCopertura, fonti: FONTI_SUCCESSIONE },
];

function descriviVincoli(v: Vincoli): string {
  const parti: string[] = [];
  if (v.mesiMassimi !== undefined) parti.push(v.mesiMassimi === 0 ? "solo persone pronte subito" : `solo persone pronte entro ${v.mesiMassimi} mesi`);
  if (v.massimoSpostamenti !== undefined) parti.push(`al più ${v.massimoSpostamenti} spostamenti`);
  if (v.proteggiCritiche) parti.push("nessuno lascia una posizione critica o ad alta criticità");
  return parti.length > 0 ? parti.join("; ") : "nessun vincolo";
}

export async function calcolaScenarioSottoVincoli(r: RichiestaSottoVincoli): Promise<ScenarioSottoVincoliCalcolato> {
  return withTransaction((c) => calcolaDentro(c, r));
}

async function calcolaDentro(c: PoolClient, r: RichiestaSottoVincoli): Promise<ScenarioSottoVincoliCalcolato> {
  const vincoli: Vincoli = r.vincoli && Object.keys(r.vincoli).length > 0 ? r.vincoli : VINCOLI_DI_RIFERIMENTO;
  const vincoliChiesti = r.vincoli !== undefined && Object.keys(r.vincoli).length > 0;

  const scenarioId = await repo.inserisciScenario(c, {
    tenantId: r.tenantId,
    title: "Mobilità interna ottimale sotto vincoli",
    question: `Chi conviene spostare per coprire le posizioni aperte, pesate per criticità e creando il meno possibile di vuoti nuovi, se vale: ${descriviVincoli(vincoli)}?`,
    family: "SOTTO_VINCOLI",
    domain: "TALENTI",
    catalogCode: "S-T5",
    ownerUserId: r.actorUserId,
    actorUserId: r.actorUserId,
  });
  const versionId = await repo.inserisciVersione(c, scenarioId, r.tenantId, `Calcolata da ${CALCOLATORE_SOTTO_VINCOLI}`, r.actorUserId);
  const fotografia = await repo.fotografa(c, versionId);
  const ombra = await repo.leggiOmbra(c, versionId);
  const successori = await repo.leggiSuccessori(c, r.tenantId);

  // le posizioni da coprire, sulla fotografia
  const perSorgente = new Map(ombra.posizioni.flatMap((p) => (p.sourceId ? [[p.sourceId, p.id] as const] : [])));
  const titolari = ombra.titolari.filter((t) => t.tipo === "PRIMARY" && t.userId !== null);
  let daCoprire: string[];
  if (r.positionIds && r.positionIds.length > 0) {
    const fuori = r.positionIds.filter((id) => !perSorgente.has(id));
    if (fuori.length > 0) throw new UnprocessableEntityError({ positionIds: fuori }, "Posizioni che non sono attive nel tenant", "SCENARIO_POSITIONS_NOT_IN_TENANT");
    daCoprire = [...new Set(r.positionIds.map((id) => perSorgente.get(id)!))];
  } else {
    const occupate = new Set(titolari.map((t) => t.posizioneId));
    daCoprire = ombra.posizioni.filter((p) => !occupate.has(p.id)).map((p) => p.id);
  }
  const insieme = new Set(daCoprire);
  const uscite = [...new Set(titolari.filter((t) => insieme.has(t.posizioneId)).map((t) => t.userId as string))].sort();

  let ordinale = 1;
  const ipotesi = (a: Omit<Parameters<typeof repo.inserisciIpotesi>[1], "versionId" | "tenantId" | "ordinal">) =>
    repo.inserisciIpotesi(c, { versionId, tenantId: r.tenantId, ordinal: ordinale++, ...a });
  await ipotesi({
    kind: "DATO",
    statement: r.positionIds && r.positionIds.length > 0
      ? `Le posizioni da coprire sono le ${daCoprire.length} indicate${uscite.length > 0 ? `; ${uscite.length} hanno un titolare, che nello scenario esce` : ""}.`
      : `Le posizioni da coprire sono le ${daCoprire.length} senza un titolare principale al momento del calcolo.`,
    value: daCoprire.length, unit: "posizioni", fonti: FONTI_STRUTTURA,
  });
  await ipotesi({ kind: "DATO", statement: "Candidati e prontezza letti dalle tavole di successione attive del tenant; candidati ritirati e non pronti esclusi.", fonti: FONTI_SUCCESSIONE });
  await ipotesi({
    kind: "VINCOLO",
    statement: vincoliChiesti ? `Vincoli chiesti per l'opzione C: ${descriviVincoli(vincoli)}.` : `Nessun vincolo chiesto: per l'opzione C valgono quelli di riferimento, ${descriviVincoli(vincoli)}.`,
    fonti: [FONTE_REGOLE],
  });
  await ipotesi({
    kind: "POLITICA",
    statement: "Il valore di uno spostamento è il peso della posizione coperta meno quello della posizione lasciata scoperta (critica 4, alta 3, media 2, bassa 1); si tengono solo gli spostamenti che migliorano. L'abbinamento è l'ottimo esatto (flusso a costo minimo): prima il valore totale, poi meno mesi di prontezza, poi meno persone spostate. Un livello solo: le posizioni lasciate non si coprono a loro volta.",
    fonti: [FONTE_REGOLE],
  });

  const piani: Array<{ code: string; label: string; description: string; v: Vincoli; baseline: boolean }> = [
    { code: "A", label: "Nessuna mobilità", description: "Le posizioni da coprire restano scoperte.", v: { massimoSpostamenti: 0 }, baseline: true },
    { code: "B", label: "Ottimo senza vincoli", description: "L'abbinamento migliore fra tutti i candidati pronti, a qualunque orizzonte.", v: {}, baseline: false },
    { code: "C", label: "Ottimo sotto i vincoli", description: `L'abbinamento migliore che rispetta i vincoli: ${descriviVincoli(vincoli)}.`, v: vincoli, baseline: false },
  ];

  const opzioni: ScenarioSottoVincoliCalcolato["opzioni"] = [];
  const ingresso = { posizioni: ombra.posizioni, titolari: ombra.titolari, successori, daCoprire, uscite };
  let valoreSenzaVincoli = 0;
  for (const [i, p] of piani.entries()) {
    const esito = calcolaSottoVincoli(ingresso, p.v);
    if (p.code === "B") valoreSenzaVincoli = esito.valoreTotale;
    const toccaPersone = esito.spostamenti.length > 0;
    const optionId = await repo.inserisciOpzione(c, {
      versionId, tenantId: r.tenantId, code: p.code, label: p.label, description: p.description,
      isBaseline: p.baseline, touchesPeople: toccaPersone, ordinal: i + 1,
    });
    let leva = 1;
    for (const u of uscite) {
      await repo.inserisciLeva(c, { optionId, tenantId: r.tenantId, kind: "PERSONA_ESCE", targetType: "PERSONA", targetId: u, parameters: {}, ordinal: leva++ });
    }
    for (const s of esito.spostamenti) {
      const vera = ombra.posizioni.find((x) => x.id === s.posizioneId)?.sourceId ?? null;
      await repo.inserisciLeva(c, { optionId, tenantId: r.tenantId, kind: "PERSONA_SI_SPOSTA", targetType: "PERSONA", targetId: s.userId, parameters: { posizione: vera, mesi: s.mesi, valore: s.valore }, ordinal: leva++ });
    }
    if (p.v.mesiMassimi !== undefined) {
      await repo.inserisciLeva(c, { optionId, tenantId: r.tenantId, kind: "VINCOLO_TEMPO", targetType: "TENANT", targetId: null, parameters: { mesiMassimi: p.v.mesiMassimi }, ordinal: leva++ });
    }
    for (const m of METRICHE) {
      const v = m.valore(esito);
      if (v === null) continue;
      await repo.inserisciRisultato(c, { versionId, optionId, tenantId: r.tenantId, metricCode: m.code, metricLabel: m.label, value: v, unit: m.unit, computedBy: CALCOLATORE_SOTTO_VINCOLI, fonti: m.fonti });
    }
    if (p.code === "C") {
      await repo.inserisciRisultato(c, {
        versionId, optionId, tenantId: r.tenantId, metricCode: "costo_dei_vincoli",
        metricLabel: "Criticità coperta che i vincoli tolgono rispetto all'ottimo senza vincoli", value: valoreSenzaVincoli - esito.valoreTotale,
        unit: "punti", computedBy: CALCOLATORE_SOTTO_VINCOLI, fonti: [FONTE_REGOLE],
      });
    }
    if (toccaPersone) {
      const scelti = new Set(esito.spostamenti.map((x) => x.userId));
      const d = await dichiaraEquita(c, esito.candidati.map((userId) => ({ userId })), r.tenantId,
        (x) => scelti.has(x.userId), EQUITA_FAVOREVOLE_SPOSTAMENTO, EQUITA_INGRESSI_SOTTO_VINCOLI);
      for (const t of d.tratti) {
        await repo.inserisciEquita(c, { optionId, tenantId: r.tenantId, ...rigaEquita(t, d.persone), threshold: d.soglia, method: d.metodo });
      }
    }
    await scriviOmbra(c, { versionId, tenantId: r.tenantId, optionId, uscite, esito, titolari: ombra.titolari });
    opzioni.push({ code: p.code, optionId, esito });
  }

  await repo.segnaCalcolata(c, versionId);
  return { scenarioId, versionId, fotografia, opzioni };
}

/** Lo stato dopo le leve: chiuse le assegnazioni di chi esce e di chi si sposta, nuove quelle di chi copre. */
async function scriviOmbra(
  c: PoolClient,
  x: { versionId: string; tenantId: string; optionId: string; uscite: readonly string[]; esito: EsitoSottoVincoli; titolari: readonly TitolareOmbraCompleto[] },
): Promise<void> {
  const lasciano = new Set([...x.uscite, ...x.esito.spostamenti.map((s) => s.userId)]);
  for (const t of x.titolari) {
    if (t.tipo !== "PRIMARY" || t.userId === null || !lasciano.has(t.userId)) continue;
    await repo.inserisciAssegnazioneOmbra(c, { versionId: x.versionId, tenantId: x.tenantId, optionId: x.optionId, sourceId: null, positionId: t.posizioneId, userId: t.userId, kind: t.tipo, fte: t.fte, change: "CHIUSA" });
  }
  for (const s of x.esito.spostamenti) {
    await repo.inserisciAssegnazioneOmbra(c, { versionId: x.versionId, tenantId: x.tenantId, optionId: x.optionId, sourceId: null, positionId: s.posizioneId, userId: s.userId, kind: "PRIMARY", fte: 1, change: "NUOVA" });
  }
}
