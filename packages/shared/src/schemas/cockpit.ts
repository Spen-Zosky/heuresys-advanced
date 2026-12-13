/**
 * packages/shared/src/schemas/cockpit.ts
 *
 * Il cockpit dei ruoli ghost (ADR-0063 D2 e D3), fase 1: la vista «Oggi» in sola lettura.
 * Il catalogo degli strumenti e le soglie stanno nel database (000528); il valore di ogni strumento
 * lo calcola l'API dal vivo sui dati del tenant, la spia nasce dal confronto con la soglia in
 * vigore. Una soglia ancora PROPOSTA accende la spia, ma la pagina la mostra come proposta: la
 * approva una persona (fase 3).
 *
 * Fase 1 calcola i sei strumenti principali; gli altri escono con `calcolato: false` e il valore
 * vuoto, così la pagina dice che cosa manca invece di inventarlo.
 */

import { z } from "zod";

export const COCKPIT_SQUAD_VALUES = [
  "TALENTI", "COMPETENZE", "OBIETTIVI", "SELEZIONE", "ORGANIZZAZIONE", "PROCESSI", "AMMINISTRAZIONE",
] as const;
export const COCKPIT_UNIT_VALUES = ["PERCENTUALE", "CONTEGGIO", "GIORNI", "RAPPORTO", "PUNTEGGIO"] as const;
export const COCKPIT_POLARITY_VALUES = ["HIGHER_IS_BETTER", "LOWER_IS_BETTER", "TARGET_RANGE"] as const;
export const COCKPIT_CADENCE_VALUES = ["GIORNALIERA", "MENSILE", "TRIMESTRALE"] as const;
export const COCKPIT_THRESHOLD_STATUS_VALUES = ["PROPOSTA", "APPROVATA", "RITIRATA"] as const;
/** NORMALE, ATTENZIONE (oltre l'ambra), AVVISO (oltre il rosso), NON_MISURATO (niente valore o niente soglia). */
export const COCKPIT_LIGHT_VALUES = ["NORMALE", "ATTENZIONE", "AVVISO", "NON_MISURATO"] as const;

/**
 * Perché un valore manca: lo strumento non ha ancora il suo calcolo, la base è vuota, il ciclo
 * annuale c'è ma è in bozza o non c'è, nessuna rilevazione di clima è chiusa. Un dato assente non
 * si mostra mai come zero.
 */
export const COCKPIT_MISSING_REASON_VALUES = [
  "CALCOLO_NON_DISPONIBILE", "NESSUNA_BASE", "CICLO_IN_BOZZA", "NESSUN_CICLO_ANNUALE", "NESSUNA_RILEVAZIONE_CHIUSA",
  // Giro 1 del ragionamento (8/12/2026): l'indicatore legge un giudizio spento per tutti (GIUDIZI_SPENTI).
  "GIUDIZIO_SPENTO",
  // cockpit di unità (costruzione del 2026-12-08): lo strumento parla del tenant e non si restringe
  // a un'unità; l'obiettivo di business c'è ma la sua misura no
  "PERIMETRO_NON_SUPPORTATO", "MISURA_MANCANTE",
  // un perimetro di poche persone, per chi vede le valutazioni mascherate (revisione di #785, N8)
  "GRUPPO_TROPPO_PICCOLO",
] as const;
export const CockpitMissingReasonSchema = z.enum(COCKPIT_MISSING_REASON_VALUES);
export type CockpitMissingReason = z.infer<typeof CockpitMissingReasonSchema>;

export const CockpitLightSchema = z.enum(COCKPIT_LIGHT_VALUES);
export type CockpitLight = z.infer<typeof CockpitLightSchema>;

export const CockpitQuerySchema = z.object({
  /** Il tenant: chi ha il mandato di piattaforma lo nomina, gli altri leggono il proprio. */
  tenantId: z.uuid().optional(),
  /**
   * Il ruolo ghost di cui si vuole il cockpit (codice dell'unità ghost, per esempio DIV-CRED): gli
   * strumenti si restringono al suo perimetro. Senza, il cockpit HR su tutto il tenant.
   */
  ghost: z.string().trim().min(1).max(128).optional(),
  /**
   * «Come lo vede» (C5): una delle persone che tengono il ruolo (chi dirige un'unità in testa al
   * perimetro). Il perimetro si restringe alla sua catena (ADR-0036): il responsabile di una
   * filiale vede la sua filiale. Vale solo con `ghost`.
   */
  persona: z.uuid().optional(),
});
export type CockpitQuery = z.infer<typeof CockpitQuerySchema>;

export const CockpitThresholdSchema = z.object({
  thresholdId: z.uuid(),
  status: z.enum(COCKPIT_THRESHOLD_STATUS_VALUES),
  amberBelow: z.number().nullable(),
  redBelow: z.number().nullable(),
  amberAbove: z.number().nullable(),
  redAbove: z.number().nullable(),
  rationale: z.string().nullable(),
  approvedAt: z.string().nullable(),
});
export type CockpitThreshold = z.infer<typeof CockpitThresholdSchema>;

export const CockpitIndicatorSchema = z.object({
  indicatorId: z.uuid(),
  code: z.string(),
  /**
   * La squadra del modello (000564): per il cockpit HR una di COCKPIT_SQUAD_VALUES, per un cockpit di
   * unità un codice di `squads` (VENDITE, PERSONE, PROCESSI_PROGETTI…).
   */
  squad: z.string(),
  order: z.number().int(),
  unit: z.enum(COCKPIT_UNIT_VALUES),
  polarity: z.enum(COCKPIT_POLARITY_VALUES),
  cadence: z.enum(COCKPIT_CADENCE_VALUES),
  isPrimary: z.boolean(),
  /** Nome e definizione in italiano (il catalogo) e in inglese (sys_reference_translations). */
  name: z.string(),
  definition: z.string(),
  nameEn: z.string().nullable(),
  definitionEn: z.string().nullable(),
  sources: z.string(),
  /** Vero se l'API sa già calcolarlo; falso: lo strumento è nel catalogo ma il calcolo arriva dopo. */
  computed: z.boolean(),
  value: z.number().nullable(),
  /** Le due cifre da cui nasce una quota o una media, per non mostrare un numero senza la sua base. */
  numerator: z.number().nullable(),
  denominator: z.number().nullable(),
  /** A che cosa si riferisce il valore (il ciclo di valutazione, la rilevazione di clima), se serve. */
  reference: z.string().nullable(),
  /** La data del dato, se non è oggi (la chiusura della rilevazione, la fine del ciclo). */
  dataAsOf: z.string().nullable(),
  /** Vuoto se c'è il valore; altrimenti il perché manca. */
  missingReason: CockpitMissingReasonSchema.nullable(),
  threshold: CockpitThresholdSchema.nullable(),
  light: CockpitLightSchema,
});
export type CockpitIndicator = z.infer<typeof CockpitIndicatorSchema>;

/**
 * La striscia dell'organico in testa al cockpit: le grandezze che danno il contesto agli strumenti.
 * Le persone contano come personaInForza; un dato che il tenant non ha resta vuoto, non zero.
 */
export const CockpitHeadcountSchema = z.object({
  activePeople: z.number().int(),
  formerEmployees: z.number().int(),
  activePositions: z.number().int(),
  vacantPositions: z.number().int(),
  /** Posizioni attive senza titolare da oltre 90 giorni (o mai coperte e aperte da oltre 90 giorni). */
  vacantOver90Days: z.number().int(),
  activeUnits: z.number().int(),
  unitLevels: z.number().int(),
  /** Responsabili con almeno un riporto diretto, e i loro riporti: media, mediana, massimo. */
  managers: z.number().int(),
  reportsAvg: z.number().nullable(),
  reportsMedian: z.number().nullable(),
  reportsMax: z.number().int().nullable(),
  ageAvg: z.number().nullable(),
  tenureAvg: z.number().nullable(),
  genderMale: z.number().int(),
  genderFemale: z.number().int(),
  genderOther: z.number().int(),
  fixedTerm: z.number().int(),
  /** I rapporti di lavoro delle persone in forza, base dei contratti a termine. */
  employments: z.number().int(),
});
export type CockpitHeadcount = z.infer<typeof CockpitHeadcountSchema>;

export const COCKPIT_INTERVENTION_STATUS_VALUES = ["PREPARATO", "IN_CODA", "CONFERMATO", "SCARTATO", "ESEGUITO", "FALLITO"] as const;

/** Un intervento preparato dall'agente e non ancora deciso: lo conferma o lo scarta una persona. */
export const CockpitInterventionSchema = z.object({
  interventionId: z.uuid(),
  indicatorId: z.uuid(),
  title: z.string(),
  plan: z.string(),
  expectedEffect: z.string(),
  sources: z.string(),
  affectsPeople: z.boolean(),
  equityCheck: z.string().nullable(),
  alertLevel: z.string().nullable(),
  status: z.enum(COCKPIT_INTERVENTION_STATUS_VALUES),
  createdAt: z.string(),
  queuedAt: z.string().nullable(),
});
export type CockpitIntervention = z.infer<typeof CockpitInterventionSchema>;

export const COCKPIT_SQUAD_KIND_VALUES = ["MESTIERE", "OBIETTIVI", "PERSONE", "PROCESSI"] as const;

/** Una squadra del modello del cockpit (000564), con l'inglese. */
export const CockpitSquadSchema = z.object({
  code: z.string(),
  kind: z.enum(COCKPIT_SQUAD_KIND_VALUES),
  name: z.string(),
  nameEn: z.string().nullable(),
  order: z.number().int(),
});
export type CockpitSquad = z.infer<typeof CockpitSquadSchema>;

/** Una persona che tiene il ruolo: dirige un'unità in testa al perimetro del ruolo ghost. */
export const CockpitHolderSchema = z.object({
  userId: z.uuid(),
  /** «Cognome, Nome». */
  name: z.string(),
  /** L'unità che dirige in testa al perimetro (per il Capo filiale, la sua filiale). */
  unitName: z.string(),
});
export type CockpitHolder = z.infer<typeof CockpitHolderSchema>;

/** Il ruolo ghost di un cockpit di unità e il suo perimetro. */
export const CockpitGhostScopeSchema = z.object({
  ghostCode: z.string(),
  ghostName: z.string(),
  ghostKind: z.enum(["VERTICE", "DIVISIONE", "DIREZIONE", "FILIALE"]),
  /** Le unità organizzative attive del perimetro (il sottoalbero, o le filiali servite). */
  unitCount: z.number().int(),
  /** null se il ruolo non ha ancora un modello agganciato nel tenant. */
  modelCode: z.string().nullable(),
  deploymentStatus: z.enum(["PROTOTIPO", "IN_PROVA", "APPROVATO", "DA_PREPARARE"]),
  /** Falso per il cockpit HR, che guarda tutto il tenant. */
  scoped: z.boolean(),
  /** Le persone che tengono il ruolo, in ordine di cognome: fra queste si sceglie «come lo vede». */
  holders: z.array(CockpitHolderSchema),
  /** La persona di cui si guarda il cockpit: il perimetro è la sua catena; null = tutto il ruolo. */
  viewedAs: CockpitHolderSchema.nullable(),
});
export type CockpitGhostScope = z.infer<typeof CockpitGhostScopeSchema>;

/**
 * Un obiettivo di business del tenant assegnato a una posizione del perimetro, con l'ultima misura
 * (import mensile delle misure dei KPI). Lo stato confronta la misura con l'obiettivo e il minimo
 * dell'obiettivo stesso (spiaObiettivo nel servizio del cockpit).
 */
export const CockpitUnitKpiSchema = z.object({
  targetId: z.uuid(),
  kpiId: z.uuid(),
  kpiCode: z.string(),
  name: z.string(),
  /** Inglese da sys_reference_translations, se c'è. */
  nameEn: z.string().nullable(),
  unit: z.string().nullable(),
  polarity: z.enum(COCKPIT_POLARITY_VALUES).nullable(),
  positionCode: z.string(),
  positionTitle: z.string(),
  unitName: z.string().nullable(),
  target: z.number(),
  minimum: z.number().nullable(),
  stretch: z.number().nullable(),
  periodStart: z.string(),
  periodEnd: z.string(),
  value: z.number().nullable(),
  /** Il mese dell'ultima misura (AAAA-MM) e quando è stata registrata. */
  measuredPeriod: z.string().nullable(),
  recordedAt: z.string().nullable(),
  /** Le misure degli ultimi 12 mesi, dal più vecchio. */
  history: z.array(z.object({ period: z.string(), value: z.number() })),
  /** La squadra in cui il tenant lo ha agganciato; OBIETTIVI_UNITA se non è agganciato. */
  squad: z.string(),
  /** Parametro di volo: lo ha deciso l'aggancio del tenant. */
  isPrimary: z.boolean(),
  order: z.number().int(),
  light: CockpitLightSchema,
  missingReason: CockpitMissingReasonSchema.nullable(),
});
export type CockpitUnitKpi = z.infer<typeof CockpitUnitKpiSchema>;

export const CockpitTodayResponseSchema = z.object({
  tenantId: z.uuid(),
  computedAt: z.string(),
  /** Il ruolo ghost e il perimetro, se il cockpit è di un'unità; null per il cockpit HR. */
  ghost: CockpitGhostScopeSchema.nullable(),
  /** Le squadre del modello, nel suo ordine; vuoto per un ruolo che non ha ancora un cockpit. */
  squads: z.array(CockpitSquadSchema),
  /** Gli obiettivi di business del perimetro (vuoto per il cockpit HR). */
  unitKpis: z.array(CockpitUnitKpiSchema),
  items: z.array(CockpitIndicatorSchema),
  total: z.number().int(),
  /** Quanti strumenti l'API calcola oggi, su quanti il catalogo ne dichiara. */
  computedCount: z.number().int(),
  headcount: CockpitHeadcountSchema,
  /** Gli interventi aperti (preparati o in coda per la conferma), i più recenti prima. */
  interventions: z.array(CockpitInterventionSchema),
});
export type CockpitTodayResponse = z.infer<typeof CockpitTodayResponseSchema>;

// ── I cockpit dei ruoli ghost in un tenant: modello, stato, approvazione (mig 000548) ─────────

export const COCKPIT_DEPLOYMENT_STATUS_VALUES = ["PROTOTIPO", "IN_PROVA", "APPROVATO", "RITIRATO"] as const;
export type CockpitDeploymentStatus = (typeof COCKPIT_DEPLOYMENT_STATUS_VALUES)[number];

/** Un ruolo ghost del tenant con il suo cockpit; senza cockpit agganciato lo stato è DA_PREPARARE. */
export const CockpitRoleSchema = z.object({
  ghostCode: z.string(),
  ghostName: z.string(),
  ghostKind: z.enum(["VERTICE", "DIVISIONE", "DIREZIONE", "FILIALE"]),
  ghostLevel: z.number().int(),
  /** Falso se l'unità ghost non è più aperta (uscita o con un altro codice): il cockpit si può solo ritirare. */
  ghostOpen: z.boolean(),
  deploymentId: z.uuid().nullable(),
  modelCode: z.string().nullable(),
  modelName: z.string().nullable(),
  modelNameEn: z.string().nullable(),
  status: z.enum([...COCKPIT_DEPLOYMENT_STATUS_VALUES, "DA_PREPARARE"]),
  changedAt: z.string().nullable(),
  /** Chi ha fatto l'ultimo passaggio, «Cognome, Nome»; vuoto se il cockpit è nato dalla catena. */
  changedBy: z.string().nullable(),
});
export type CockpitRole = z.infer<typeof CockpitRoleSchema>;

export const CockpitRolesResponseSchema = z.object({
  tenantId: z.uuid(),
  items: z.array(CockpitRoleSchema),
  total: z.number().int(),
  /** Se chi guarda può approvare, rimettere in prova o ritirare (permesso cockpit:approve). */
  canDecide: z.boolean(),
});
export type CockpitRolesResponse = z.infer<typeof CockpitRolesResponseSchema>;

export const COCKPIT_DECISION_VALUES = ["APPROVA", "RIPROVA", "RITIRA"] as const;

export const CockpitDecisionParamsSchema = z.object({ deploymentId: z.uuid() });
export const CockpitDecisionBodySchema = z.object({
  decision: z.enum(COCKPIT_DECISION_VALUES),
  /** Lo stato che la persona ha visto quando ha deciso: se nel frattempo è cambiato, la decisione non passa. */
  expectedStatus: z.enum(COCKPIT_DEPLOYMENT_STATUS_VALUES),
  note: z.string().trim().max(1000).transform((v) => (v === "" ? undefined : v)).optional(),
});
export type CockpitDecisionBody = z.infer<typeof CockpitDecisionBodySchema>;
