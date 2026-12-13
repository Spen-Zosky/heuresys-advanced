/**
 * packages/shared/src/schemas/contesti-risorse-umane.ts — GET /v1/contesti/risorse-umane.
 *
 * La sezione «Risorse Umane» di ogni pagina di contesto (Enzo, 7/12/2026): Contesto Generale,
 * Sede Centrale, CEO Staff, Divisioni, Direzioni, Filiali, e la scheda della singola unità. È la stessa
 * sezione dappertutto, calcolata sul solo perimetro del contesto, così i numeri si confrontano: ogni
 * riquadro porta accanto il valore dell'intera azienda.
 *
 * Sei riquadri (organico, uscite e permanenza, continuità dei ruoli, prestazione e merito, conformità e
 * competenze, tempo e benessere) e le scoperte: frasi composte dal web con i18n a partire da un codice e
 * dai suoi numeri, ordinate per gravità, ognuna con la pagina dove si agisce. Nessuna scrittura: le
 * scoperte preparano, la persona decide (ADR-0063).
 *
 * Il riquadro del merito e la parte retributiva escono `null` a chi non vede retribuzioni o valutazioni
 * (ADR-0036): la sezione lo dichiara invece di nasconderlo, e il server non legge quei dati.
 */
import { z } from "zod";

export const CONTESTO_RU_VALUES = ["generale", "sede", "staff", "divisioni", "direzioni", "filiali", "unita"] as const;
export type ContestoRu = (typeof CONTESTO_RU_VALUES)[number];

export const RisorseUmaneQuerySchema = z.object({
  contesto: z.enum(CONTESTO_RU_VALUES),
  /** Con contesto «unita»: l'unità di cui leggere la sezione (con le unità sotto). */
  unitaId: z.string().uuid().optional(),
  /** Per chi vede più clienti (mandati di piattaforma). */
  tenantId: z.string().uuid().optional(),
});
export type RisorseUmaneQuery = z.infer<typeof RisorseUmaneQuerySchema>;

const num = z.number().nullable();

export const RuOrganicoSchema = z.object({
  persone: z.number().int(),
  posizioni: z.number().int(),
  vacanti: z.number().int(),
  vacantiOltre90: z.number().int(),
  etaMedia: num,
  anzianitaMedia: num,
  /** Percentuale di donne sulle persone con il genere registrato. */
  quotaDonne: num,
  responsabili: z.number().int(),
  riportiMedi: num,
  riportiMax: num,
});

export const RuUsciteSchema = z.object({
  uscite12m: z.number().int(),
  dimissioni: z.number().int(),
  pensionamenti: z.number().int(),
  altre: z.number().int(),
  /** Uscite su organico medio dell'anno, in percentuale. */
  tasso12m: num,
  assunti12m: z.number().int(),
  /** Le uscite dei 12 mesi prima (da 24 a 12 mesi fa), nello stesso perimetro: la tendenza. */
  uscitePrec12m: z.number().int(),
  /** Rischio d'uscita e talento sono valutazioni: `null` a chi non le vede. */
  aRischio: z.number().int().nullable(),
  talenti: z.number().int().nullable(),
  talentiARischio: z.number().int().nullable(),
  /** Data dell'ultimo calcolo del rischio d'uscita. */
  rischioCalcolatoIl: z.string().nullable(),
});

export const RuContinuitaSchema = z.object({
  critiche: z.number().int(),
  senzaProntoOra: z.number().int(),
  senzaCandidati: z.number().int(),
  richiesteAperte: z.number().int(),
  segnaliAperti: z.number().int(),
});

export const RuMeritoSchema = z.object({
  valutati: z.number().int(),
  votoMedio: num,
  /** Persone per voto arrotondato (1-5) dell'ultima valutazione annuale. */
  distribuzione: z.array(z.object({ voto: z.number().int(), persone: z.number().int() })),
  /** Voto 4 o più e retribuzione sotto la mediana del proprio livello contrattuale. */
  altoSottoMediana: z.number().int().nullable(),
  /** Voto sotto 3 e retribuzione sopra la mediana del proprio livello. */
  bassoSopraMediana: z.number().int().nullable(),
  /** Divario uomini-donne a parità di livello, media pesata; negativo = donne più alte. */
  divarioGenere: num,
  retribuzioneMedia: num,
});

export const RuConformitaSchema = z.object({
  certScadute: z.number().int(),
  certInScadenza: z.number().int(),
  personeCertCritiche: z.number().int(),
  perTipo: z.array(z.object({ nome: z.string(), scadute: z.number().int(), inScadenza: z.number().int(), regolamentare: z.boolean() })),
  obbligScaduti: z.number().int(),
  personeObbligScaduti: z.number().int(),
  lacuneRilevanti: z.number().int(),
});

export const RuTempoSchema = z.object({
  oreStraordinario90: z.number(),
  oreProCapite90: num,
  /** Quota delle ore di straordinario (12 mesi) fatta dal 10% delle persone che ne fa di più. */
  quotaTop10: num,
  malattiaPct: num,
  /** La malattia dell'anno prima (da 24 a 12 mesi fa), sulle stesse persone: la tendenza. */
  malattiaPctPrec: num,
  /** Le ore pro capite dei 90 giorni prima (da 180 a 90 giorni fa), sulle stesse persone. */
  oreProCapitePrec90: num,
  remotoPct: num,
  ferieMeno10: z.number().int(),
  climaUmore: num,
  climaCarico: num,
  climaRisposte: z.number().int(),
  climaUltimaData: z.string().nullable(),
});

/** I numeri dell'intera azienda accanto a quelli del contesto. */
export const RuConfrontoSchema = z.object({
  persone: z.number().int(),
  quotaRischio: num,
  quotaObbligScaduti: num,
  quotaCertCritiche: num,
  malattiaPct: num,
  remotoPct: num,
  oreProCapite90: num,
  votoMedio: num,
  tasso12m: num,
  etaMedia: num,
  quotaDonne: num,
});

export const RU_GRAVITA_VALUES = ["ALTA", "MEDIA", "INFO"] as const;

export const RuScopertaSchema = z.object({
  /** Codice della scoperta: il web ne compone la frase (risorseUmane.scoperte.<codice>). */
  codice: z.string(),
  gravita: z.enum(RU_GRAVITA_VALUES),
  /** Il riquadro a cui appartiene (organico, uscite, continuita, merito, conformita, tempo). */
  riquadro: z.string(),
  /** I numeri della frase (valori interi o decimali, testi brevi come il nome di un'unità). */
  parametri: z.record(z.string(), z.union([z.number(), z.string()])),
  /** Chiave dell'elenco di persone che la scoperta apre, se c'è. */
  elenco: z.string().nullable(),
  /** Codice dell'azione: il web ne ricava la pagina e il permesso. */
  azione: z.string().nullable(),
});
export type RuScoperta = z.infer<typeof RuScopertaSchema>;

export const RuUnitaRigaSchema = z.object({
  id: z.string().uuid(),
  nome: z.string(),
  persone: z.number().int(),
  aRischio: z.number().int().nullable(),
  talentiARischio: z.number().int().nullable(),
  personeObbligScaduti: z.number().int(),
  personeCertCritiche: z.number().int(),
  malattiaPct: num,
  oreProCapite90: num,
  votoMedio: num,
});

/**
 * Una persona dietro un numero, con il perché: senza il perché la finestra ripeterebbe solo il numero
 * (Enzo, 7/12/2026: «finestre che non spiegano niente»). Il significato dei campi dipende dall'elenco:
 *   aRischio, talentiARischio   codice = fascia di rischio d'uscita (MEDIUM, HIGH, CRITICAL)
 *   obbligScaduti               valore = formazioni obbligatorie scadute
 *   certCritiche                valore = scadute, riferimento = in scadenza, testo = i nomi
 *   ferieMeno10                 valore = giorni di ferie in 12 mesi
 *   straordinariTop             valore = ore di straordinario in 12 mesi
 *   altoSottoMediana, bassoSopraMediana  valore = retribuzione annua lorda, riferimento = mediana del livello, voto
 */
export const RuPersonaSchema = z.object({
  id: z.string().uuid(),
  etichetta: z.string(),
  unita: z.string().nullable(),
  valore: z.number().nullable(),
  riferimento: z.number().nullable(),
  codice: z.string().nullable(),
  testo: z.string().nullable(),
  voto: z.number().nullable(),
});

export const RisorseUmaneResponseSchema = z.object({
  tenantId: z.string().uuid(),
  cliente: z.string(),
  contesto: z.enum(CONTESTO_RU_VALUES),
  /** Nome dell'unità con contesto «unita». */
  nome: z.string().nullable(),
  unitaNelPerimetro: z.number().int(),
  /** Vero se chi guarda vede solo la propria catena: i numeri sono quelli della catena. */
  limitatoAllaCatena: z.boolean(),
  mascherati: z.object({ retribuzioni: z.boolean(), valutazioni: z.boolean() }),
  calcolatoIl: z.string(),
  organico: RuOrganicoSchema,
  uscite: RuUsciteSchema,
  continuita: RuContinuitaSchema,
  /** `null` a chi non vede le valutazioni. */
  merito: RuMeritoSchema.nullable(),
  conformita: RuConformitaSchema,
  tempo: RuTempoSchema,
  azienda: RuConfrontoSchema,
  scoperte: z.array(RuScopertaSchema),
  /** Le unità del contesto confrontate fra loro (le prime sotto il contesto). */
  unita: z.array(RuUnitaRigaSchema),
  /** Le persone dietro i numeri, per chiave (aRischio, talentiARischio, obbligScaduti, ...). */
  persone: z.record(z.string(), z.array(RuPersonaSchema)),
});
export type RisorseUmaneResponse = z.infer<typeof RisorseUmaneResponseSchema>;
