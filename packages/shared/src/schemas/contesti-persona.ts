/**
 * Giro 3 del ragionamento, voce G3-12: il contesto della persona, per le viste della crescita
 * (G3-13) e per il confronto cieco (G3-15). Piano: `docs/piani/ragionamento-piattaforma_20261208/GIRO3.md`,
 * metodo: PROPOSTA.md §4.3 «I cinque contesti».
 *
 * Ogni sezione dichiara quanto dato ha e di che età: `quanti` è il numero di righe su cui poggia,
 * `al` la data del dato più recente (YYYY-MM-DD, ora di Roma). `quanti = 0` vuol dire «non si sa»:
 * la vista lo dice e non inventa un valore.
 */
import { z } from "zod";

const Data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function sezione<T extends z.ZodTypeAny>(dati: T) {
  return z.object({
    dati,
    /** Data del dato più recente su cui poggia la sezione; null se non c'è dato. */
    al: Data.nullable(),
    /** Righe su cui poggia la sezione; 0 = «non si sa». */
    quanti: z.number().int().min(0),
  });
}

/** Dove sta: posizione primaria attiva, unità, fascia (solo il nome), livello di ruolo, da quando. */
export const ContestoPersonaDoveSchema = sezione(z.object({
  /** Gli identificativi servono ad aprire la scheda della posizione e dell'unità. */
  positionId: z.uuid().nullable(),
  positionTitle: z.string().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  bandName: z.string().nullable(),
  seniority: z.string().nullable(),
  positionSince: Data.nullable(),
  hireDate: Data.nullable(),
  /** Guida una struttura (stessa regola della crescita, `lib/carriera/crescita.ts`). */
  leadership: z.boolean(),
  /** Funzione di controllo della posizione (ADR-0069 D6), oppure null. */
  controlFunction: z.string().nullable(),
}));

/** Le valutazioni che la persona può leggere (comunicate: ADR-0036 §5), le ultime quattro. */
export const ContestoPersonaValutazioniSchema = sezione(z.array(z.object({
  periodEnd: Data.nullable(),
  /** Voto calibrato se c'è, altrimenti il complessivo; null se non ancora espresso. */
  rating: z.number().nullable(),
  calibrated: z.boolean(),
  potential: z.string().nullable(),
})));

/** Gli obiettivi degli ultimi 24 mesi. Un obiettivo chiuso porta il suo raggiungimento (Q23). */
export const ContestoPersonaObiettiviSchema = sezione(z.object({
  closed: z.number().int().min(0),
  /** Raggiungimento medio degli obiettivi chiusi, 0-100; null se non ce ne sono. */
  closedAvgPct: z.number().int().nullable(),
  open: z.number().int().min(0),
  overdue: z.number().int().min(0),
}));

/** Le competenze richieste dalla posizione rispetto a quelle rilevate sulla persona. */
export const ContestoPersonaCompetenzeSchema = sezione(z.object({
  required: z.number().int().min(0),
  covered: z.number().int().min(0),
  below: z.number().int().min(0),
  /** Requisiti senza la rilevazione sulla persona: non sono un divario (ONDA3D). */
  notAssessed: z.number().int().min(0),
}));

/** Ciò che la persona ha dichiarato: le posizioni obiettivo non ritirate. */
export const ContestoPersonaDichiaratoSchema = sezione(z.array(z.object({
  positionId: z.uuid(),
  positionTitle: z.string(),
  status: z.string(),
  horizon: z.string().nullable(),
})));

/** La formazione obbligatoria (onda 2d del giro 2). */
export const ContestoPersonaObblighiSchema = sezione(z.object({
  open: z.number().int().min(0),
  overdue: z.number().int().min(0),
  nextDeadline: Data.nullable(),
}));

/** I piani di successione in cui la persona è candidata, con la prontezza dichiarata dall'HR. */
export const ContestoPersonaSuccessioneSchema = sezione(z.array(z.object({
  positionId: z.uuid(),
  positionTitle: z.string(),
  readiness: z.string().nullable(),
})));

export const ContestoPersonaSchema = z.object({
  dove: ContestoPersonaDoveSchema,
  valutazioni: ContestoPersonaValutazioniSchema,
  obiettivi: ContestoPersonaObiettiviSchema,
  competenze: ContestoPersonaCompetenzeSchema,
  dichiarato: ContestoPersonaDichiaratoSchema,
  obblighi: ContestoPersonaObblighiSchema,
  successione: ContestoPersonaSuccessioneSchema,
});
export type ContestoPersona = z.infer<typeof ContestoPersonaSchema>;
