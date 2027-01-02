/**
 * packages/shared/src/schemas/me.ts
 * Employee Self-Service Portal schemas — every action implicitly scopes to
 * req.user.userId at the route level (no :userId in any URL).
 */
import { z } from "zod";

import { paginationFields } from "./_pagination.js";
import { LearningGapSkillEntrySchema } from "./learning-gaps.js";
/* --- profile ---------------------------------------------------------- */

export const MeProfileSchema = z.object({
  userId: z.uuid(),
  tenantId: z.uuid().nullable(),
  email: z.email(),
  displayName: z.string().nullable(),
  locale: z.string().nullable(),
  timezone: z.string().nullable(),
  roles: z.array(z.string()),
  bio: z.string().nullable(),
  pictureUri: z.string().nullable(),
  phone: z.string().nullable(),
  linkedinUri: z.string().nullable(),
  contactPrefs: z.record(z.string(), z.unknown()),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MeProfile = z.infer<typeof MeProfileSchema>;

export const UpdateMeProfileBodySchema = z.object({
  displayName: z.string().min(1).max(255).optional(),
  locale: z.string().max(16).nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  bio: z.string().max(4096).nullable().optional(),
  pictureUri: z.string().max(4096).nullable().optional(),
  phone: z.string().max(64).nullable().optional(),
  linkedinUri: z.string().max(4096).nullable().optional(),
  contactPrefs: z.record(z.string(), z.unknown()).optional(),
});
export type UpdateMeProfileBody = z.infer<typeof UpdateMeProfileBodySchema>;

/* --- extended profile (S1010 — anagraphic/employment satellites, mig 000164) --
 * Feeds the /me/profile tab UI (Panoramica + Organizzazione), mirroring the
 * legacy portal profile. Read-only aggregate; data is production (no-PII
 * abandoned, ADR-0023/0026). All scalar sections are nullable-by-field. */

export const MeIdentitySchema = z.object({
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  middleName: z.string().nullable(),
  birthDate: z.string().nullable(),
  birthPlace: z.string().nullable(),
  gender: z.string().nullable(),
  nationality: z.string().nullable(),
  maritalStatus: z.string().nullable(),
  taxId: z.string().nullable(),
});

export const MeIdentityDocumentSchema = z.object({
  kind: z.string(),
  number: z.string(),
  expiryDate: z.string().nullable(),
  /** Origine della riga (I23, A-14): IMPORT, NATIVO o MATERIALIZZAZIONE (`DATA_ROW_ORIGINS`). */
  origineDato: z.string(),
});

export const MeAddressSchema = z.object({
  kind: z.string(),
  street: z.string().nullable(),
  city: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string().nullable(),
  region: z.string().nullable(),
});

export const MeContactsSchema = z.object({
  phoneMobile: z.string().nullable(),
  phoneHome: z.string().nullable(),
  personalEmail: z.string().nullable(),
});

export const MeEmergencyContactSchema = z.object({
  name: z.string().nullable(),
  phone: z.string().nullable(),
  relationship: z.string().nullable(),
});

export const MeFamilyMemberSchema = z.object({
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  relationship: z.string().nullable(),
  birthDate: z.string().nullable(),
  gender: z.string().nullable(),
  isDependent: z.boolean(),
});

export const MeEducationSchema = z.object({
  degree: z.string(),
  institution: z.string(),
  fieldOfStudy: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  grade: z.string().nullable(),
});

export const MeBankingSchema = z.object({
  iban: z.string().nullable(),
  swiftBic: z.string().nullable(),
  bankName: z.string().nullable(),
  accountNumber: z.string().nullable(),
});

export const MeOrganizationSchema = z.object({
  jobTitle: z.string().nullable(),
  department: z.string().nullable(),
  orgUnit: z.string().nullable(),
  location: z.string().nullable(),
  costCenter: z.string().nullable(),
  managerName: z.string().nullable(),
  positionCode: z.string().nullable(),
  positionTitle: z.string().nullable(),
});

/** salary + fascia (payScale*) sono la retribuzione: optional perché il dossier
 *  li maschera sotto il mandato piattaforma (ADR-0032). I fatti del rapporto
 *  (date, sede, stato) restano sempre. */
export const MeEmploymentSchema = z.object({
  salary: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  payScaleArea: z.string().nullable().optional(),
  payScaleType: z.string().nullable().optional(),
  payScaleGroup: z.string().nullable().optional(),
  payScaleLevel: z.string().nullable().optional(),
  payPeriodsPerYear: z.number().int().nullable().optional(),
  workSchedulePct: z.number().nullable(),
  pernr: z.string().nullable(),
  companyCode: z.string().nullable(),
  personnelArea: z.string().nullable(),
  personnelSubarea: z.string().nullable(),
  hireDate: z.string().nullable(),
  seniorityDate: z.string().nullable(),
  probationEndDate: z.string().nullable(),
  contractEndDate: z.string().nullable(),
  terminationDate: z.string().nullable(),
  terminationReason: z.string().nullable(),
  status: z.string().nullable(),
  masked: z.array(z.string()).optional(),
});

export const MeAuthSummarySchema = z.object({
  username: z.string().nullable(),
  roles: z.array(z.string()),
  lastLogin: z.string().nullable(),
});

/** GET /v1/me/profile/full — aggregate profile feeding the tabbed /me/profile UI. */
export const MeProfileFullSchema = z.object({
  userId: z.uuid(),
  displayName: z.string().nullable(),
  email: z.email(),
  identity: MeIdentitySchema,
  documents: z.array(MeIdentityDocumentSchema),
  addresses: z.array(MeAddressSchema),
  contacts: MeContactsSchema,
  emergency: MeEmergencyContactSchema,
  family: z.array(MeFamilyMemberSchema),
  education: z.array(MeEducationSchema),
  banking: MeBankingSchema.nullable(),
  organization: MeOrganizationSchema,
  employment: MeEmploymentSchema.nullable(),
  auth: MeAuthSummarySchema,
});
export type MeProfileFull = z.infer<typeof MeProfileFullSchema>;

/* --- contracts (S1010 F2 — employment contract history, mig 000165) -------- */

export const MeContractSchema = z.object({
  type: z.string().nullable(),
  code: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  probationEndDate: z.string().nullable(),
  ccnlType: z.string().nullable(),
  ccnlLevel: z.string().nullable(),
  // retribuzione contrattuale: optional per il mask del dossier (ADR-0032);
  // l'inquadramento CCNL resta visibile, e' classificazione, non importo
  grossAnnualSalary: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  salaryType: z.string().nullable().optional(),
  paymentFrequency: z.string().nullable().optional(),
  workHoursWeekly: z.number().nullable(),
  workScheduleType: z.string().nullable(),
  partTimePercentage: z.number().nullable(),
  jobTitle: z.string().nullable(),
  status: z.string().nullable(),
  terminationDate: z.string().nullable(),
  terminationReason: z.string().nullable(),
  notes: z.string().nullable(),
  masked: z.array(z.string()).optional(),
  /** Origine della riga (I23, A-14): IMPORT, NATIVO o MATERIALIZZAZIONE (`DATA_ROW_ORIGINS`). */
  origineDato: z.string(),
});
export type MeContract = z.infer<typeof MeContractSchema>;

export const MeContractsResponseSchema = z.object({
  items: z.array(MeContractSchema),
  total: z.number().int().min(0),
});
export type MeContractsResponse = z.infer<typeof MeContractsResponseSchema>;

/* --- pay-slips (S1011 F4 — cedolini history, mig 000167) ------------------ */

/** I campi-denaro sono optional: sotto il mandato piattaforma (ADR-0032, #124 D1)
 *  il dossier li RIMUOVE e li dichiara in `masked`. Self-scope (I17) e mandato HR
 *  (I20) li ricevono sempre; /v1/me/* non maschera mai. */
export const MePaySlipSchema = z.object({
  period: z.string().nullable(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  grossPay: z.number().nullable().optional(),
  netPay: z.number().nullable().optional(),
  deductions: z.record(z.string(), z.number()).optional(),
  paymentDate: z.string().nullable(),
  status: z.string().nullable(),
  /** Valuta del rapporto di lavoro in cui la busta e' pagata (F-1, piano interfacce). */
  currency: z.string().nullable().optional(),
  masked: z.array(z.string()).optional(),
  /** Origine della riga (I23, A-14): IMPORT, NATIVO o MATERIALIZZAZIONE (`DATA_ROW_ORIGINS`). */
  origineDato: z.string(),
});
export type MePaySlip = z.infer<typeof MePaySlipSchema>;

export const MePaySlipsResponseSchema = z.object({
  items: z.array(MePaySlipSchema),
  total: z.number().int().min(0),
});
export type MePaySlipsResponse = z.infer<typeof MePaySlipsResponseSchema>;

/* --- performance (S1010 F3a — review history, read-only consultation) ------ */

/** I campi-giudizio sono optional: EVALUATION sotto mandato piattaforma viene
 *  mascherata nel dossier (ADR-0032, #124 D1). Tipo, periodo e stato restano. */
export const MePerformanceReviewSchema = z.object({
  type: z.string().nullable(),
  status: z.string().nullable(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  overallRating: z.number().nullable().optional(),
  goalRating: z.number().nullable().optional(),
  competencyRating: z.number().nullable().optional(),
  potentialRating: z.string().nullable().optional(),
  performanceBox: z.number().int().nullable().optional(),
  potentialBox: z.number().int().nullable().optional(),
  masked: z.array(z.string()).optional(),
});
export type MePerformanceReview = z.infer<typeof MePerformanceReviewSchema>;
export const MePerformanceResponseSchema = z.object({
  items: z.array(MePerformanceReviewSchema),
  total: z.number().int().min(0),
});
export type MePerformanceResponse = z.infer<typeof MePerformanceResponseSchema>;

/* --- attendance (S1010 F3a — imported attendance/overtime/leave, read-only) - */

export const MeAttendanceDaySchema = z.object({
  date: z.string().nullable(),
  clockIn: z.string().nullable(),
  clockOut: z.string().nullable(),
  hoursRegular: z.number().nullable(),
  hoursOvertime: z.number().nullable(),
  hoursTotal: z.number().nullable(),
  status: z.string().nullable(),
  /** Origine della riga (I23, A-14): IMPORT, NATIVO o MATERIALIZZAZIONE (`DATA_ROW_ORIGINS`). */
  origineDato: z.string(),
});
export const MeOvertimeEntrySchema = z.object({
  date: z.string().nullable(),
  type: z.string().nullable(),
  hours: z.number().nullable(),
  totalCompensation: z.number().nullable(),
  status: z.string().nullable(),
  /** Origine della riga (I23, A-14): IMPORT, NATIVO o MATERIALIZZAZIONE (`DATA_ROW_ORIGINS`). */
  origineDato: z.string(),
});
export const MeLeaveBalanceSchema = z.object({
  leaveType: z.string().nullable(),
  year: z.number().int().nullable(),
  totalDays: z.number().nullable(),
  usedDays: z.number().nullable(),
  pendingDays: z.number().nullable(),
  carryoverDays: z.number().nullable(),
  /** Origine della riga (I23, A-14): IMPORT, NATIVO o MATERIALIZZAZIONE (`DATA_ROW_ORIGINS`). */
  origineDato: z.string(),
});
export const MeAttendanceResponseSchema = z.object({
  recent: z.array(MeAttendanceDaySchema),
  overtime: z.array(MeOvertimeEntrySchema),
  leaveBalances: z.array(MeLeaveBalanceSchema),
});
export type MeAttendanceResponse = z.infer<typeof MeAttendanceResponseSchema>;

/* --- time-off request submission (B3 #34 — the first real approval flow) --- */

/** Mirrors the sys_time_off_requests leave_type CHECK (11 values — PAID_LEAVE added by
 *  mig. 000391 / B9, 2026-09-09: 869 attendance rows carried that status with no request
 *  type able to represent it). */
export const ME_LEAVE_TYPES = [
  "VACATION", "SICK", "PERSONAL", "MATERNITY", "PATERNITY",
  "BEREAVEMENT", "STUDY", "SABBATICAL", "UNPAID", "OTHER", "PAID_LEAVE",
] as const;
export const MeLeaveTypeSchema = z.enum(ME_LEAVE_TYPES);
export type MeLeaveType = z.infer<typeof MeLeaveTypeSchema>;

export const CreateMeTimeOffRequestBodySchema = z.object({
  leaveType: MeLeaveTypeSchema,
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  halfDayStart: z.boolean().optional(),
  halfDayEnd: z.boolean().optional(),
  reason: z.string().max(2000).nullable().optional(),
});
export type CreateMeTimeOffRequestBody = z.infer<typeof CreateMeTimeOffRequestBodySchema>;

/** The submission creates an APPROVAL request (TIME_OFF_REQUEST); the time-off
 *  row is written by the apply-effect handler only once the manager approves. */
export const MeTimeOffRequestSubmittedSchema = z.object({
  approvalRequestId: z.uuid(),
  title: z.string(),
  status: z.string(),
  daysRequested: z.number(),
  approverUserId: z.uuid(),
});
export type MeTimeOffRequestSubmitted = z.infer<typeof MeTimeOffRequestSubmittedSchema>;

/* --- permissions (RBAC -> UI gating; reflects the caller's OWN grants) ---- */

export const MePermissionsResponseSchema = z.object({
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});
export type MePermissionsResponse = z.infer<typeof MePermissionsResponseSchema>;

/* --- UI interfaces registry (U1) — DB-driven sidebar, 5 SECTIONS (S1009 IA redesign) --- */
// The 3 PET perspectives (PROCESS/ENTERPRISE/TALENT) were replaced by 5 always-visible
// collapsible sections. The response key stays `perspectives` for continuity; the codes
// are the section ids, returned in display order.
export const PerspectiveCodeSchema = z.enum([
  "OVERVIEW", "GOVERNANCE", "WORKFORCE", "INTELLIGENCE", "PERSONAL",
]);
export type PerspectiveCode = z.infer<typeof PerspectiveCodeSchema>;

export const MeInterfaceSchema = z.object({
  code: z.string(),
  label: z.string(),
  route: z.string(),
  icon: z.string().nullable(),
  sidebarGroup: z.string(),
  order: z.number().int(),
});
export type MeInterface = z.infer<typeof MeInterfaceSchema>;

export const MePerspectiveGroupSchema = z.object({
  code: PerspectiveCodeSchema,
  label: z.string(),
  interfaces: z.array(MeInterfaceSchema),
});
export type MePerspectiveGroup = z.infer<typeof MePerspectiveGroupSchema>;

/** GET /v1/me/interfaces — sidebar interfaces visible to the caller, grouped by the 3 PET
 *  perspectives (all 3 always present, so an empty perspective renders an honest empty-state). */
/** S-1 (piano interfacce 2026-11-03): per ogni rotta del registro, attiva o assorbita come
 *  scheda, se chi chiama la può aprire. La pagina web lo usa come guardia: chi digita
 *  l'indirizzo di una pagina che non gli spetta vede «non hai accesso», non una pagina a
 *  metà con errori 403. L'autorità resta l'API; questa è la stessa regola del menu. */
export const MeRouteAccessSchema = z.object({
  route: z.string(),
  allowed: z.boolean(),
});
export type MeRouteAccess = z.infer<typeof MeRouteAccessSchema>;

export const MeInterfacesResponseSchema = z.object({
  perspectives: z.array(MePerspectiveGroupSchema),
  routes: z.array(MeRouteAccessSchema),
});
export type MeInterfacesResponse = z.infer<typeof MeInterfacesResponseSchema>;

/* --- positions -------------------------------------------------------- */

export const MePositionAssignmentSchema = z.object({
  userPositionAssignmentId: z.uuid(),
  positionId: z.uuid(),
  positionCode: z.string(),
  positionTitle: z.string(),
  isPrimary: z.boolean(),
  status: z.string(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
});
export const MePositionsResponseSchema = z.object({
  items: z.array(MePositionAssignmentSchema), total: z.number().int().min(0),
});

/* --- skills + self-assessment ---------------------------------------- */

export const MeSkillEvidenceSchema = z.object({
  userSkillEvidenceId: z.uuid(),
  skillId: z.uuid(),
  skillCode: z.string(),
  skillName: z.string(),
  declaredProficiency: z.string(),
  source: z.string(),
  assessedAt: z.iso.datetime(),
  score: z.number().nullable(),
  comment: z.string().nullable(),
});
export const MeSkillsResponseSchema = z.object({
  items: z.array(MeSkillEvidenceSchema), total: z.number().int().min(0),
});

/**
 * #46 D1 — CURRENT skill possession (sys_user_skills), distinct from the evidence trail
 * above: `MeSkillEvidence` is the append-only history of assessments (many rows per skill),
 * this is the one-row-per-skill snapshot that gap analysis and matching actually consume.
 */
export const MeSkillPossessionSchema = z.object({
  userSkillId: z.uuid(),
  skillId: z.uuid(),
  skillCode: z.string(),
  skillName: z.string(),
  proficiency: z.string(),
  proficiencyRank: z.number().int().nullable(),
  yearsExperience: z.number().nullable(),
  isPrimary: z.boolean(),
  isVerified: z.boolean(),
  source: z.string(),
  lastUsedOn: z.string().nullable(),
});
export type MeSkillPossession = z.infer<typeof MeSkillPossessionSchema>;

export const MeSkillPossessionResponseSchema = z.object({
  items: z.array(MeSkillPossessionSchema), total: z.number().int().min(0),
});
export type MeSkillPossessionResponse = z.infer<typeof MeSkillPossessionResponseSchema>;

export const CreateMeSelfAssessmentBodySchema = z.object({
  skillId: z.uuid(),
  declaredProficiency: z.string().min(1).max(32),
  score: z.number().min(0).max(100).nullable().optional(),
  comment: z.string().max(4096).nullable().optional(),
});
export type CreateMeSelfAssessmentBody = z.infer<typeof CreateMeSelfAssessmentBodySchema>;

/* --- surveys (Surveys-M2 ESS self-response) -------------------------- */

export const MeSurveyListItemSchema = z.object({
  surveyId: z.uuid(),
  title: z.string(),
  status: z.string(),
  isAnonymous: z.boolean(),
  questionCount: z.number().int(),
  /** Null when the survey is reachable only through one's own answers: no assignment row
   *  exists to date it, and inventing a date would state a fact nobody recorded. */
  assignedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  /** How many answers of MINE this survey holds — 0 means assigned but not answered yet. */
  answerCount: z.number().int().min(0),
  /** Compilato: assegnazione completata oppure almeno una risposta propria (D2-05). */
  completed: z.boolean(),
});
export type MeSurveyListItem = z.infer<typeof MeSurveyListItemSchema>;
export const MeSurveysResponseSchema = z.object({
  items: z.array(MeSurveyListItemSchema), total: z.number().int().min(0),
});
export type MeSurveysResponse = z.infer<typeof MeSurveysResponseSchema>;

export const MeSurveyQuestionSchema = z.object({
  questionId: z.uuid(),
  text: z.string(),
  type: z.string(),
  category: z.string().nullable(),
  displayOrder: z.number().int().nullable(),
  isRequired: z.boolean(),
});
export const MeSurveyAnswerSchema = z.object({
  questionId: z.uuid(),
  ratingValue: z.number().int().nullable(),
  textValue: z.string().nullable(),
  choiceValue: z.string().nullable(),
});
export const MeSurveyDetailSchema = z.object({
  surveyId: z.uuid(),
  title: z.string(),
  status: z.string(),
  isAnonymous: z.boolean(),
  completedAt: z.iso.datetime().nullable(),
  questions: z.array(MeSurveyQuestionSchema),
  myAnswers: z.array(MeSurveyAnswerSchema),
});
export type MeSurveyDetail = z.infer<typeof MeSurveyDetailSchema>;

export const SubmitMeSurveyAnswerSchema = z.object({
  questionId: z.uuid(),
  ratingValue: z.number().int().min(0).max(10).nullable().optional(),
  textValue: z.string().max(4096).nullable().optional(),
  choiceValue: z.string().max(200).nullable().optional(),
});
export const SubmitMeSurveyResponseBodySchema = z.object({
  answers: z.array(SubmitMeSurveyAnswerSchema).min(1).max(100),
});
export type SubmitMeSurveyResponseBody = z.infer<typeof SubmitMeSurveyResponseBodySchema>;

export const SubmitMeSurveyResultSchema = z.object({
  submitted: z.number().int(),
  completedAt: z.iso.datetime(),
});
export type SubmitMeSurveyResult = z.infer<typeof SubmitMeSurveyResultSchema>;

export const MeSurveyIdParamSchema = z.object({ surveyId: z.uuid() });

/* --- learning -------------------------------------------------------- */

export const MeLearningAssignmentSchema = z.object({
  userLearningAssignmentId: z.uuid(),
  moduleId: z.uuid().nullable(),
  initiativeId: z.uuid().nullable(),
  pathId: z.uuid().nullable(),
  isMandatory: z.boolean(),
  status: z.string(),
  deadline: z.string().nullable(),
  /** Quale delle tre gambe è valorizzata (CHECK `sys_ula_scope_check`). */
  kind: z.enum(["MODULE", "INITIATIVE", "PATH"]),
  /** Il nome leggibile della cosa assegnata: chi la consulta ha bisogno di questo, non di un uuid. */
  title: z.string().nullable(),
  moduleTitle: z.string().nullable(),
  initiativeCode: z.string().nullable(),
  pathName: z.string().nullable(),
  /** Quando l'assegnazione è nata: è la data di iscrizione mostrata nel portale. */
  enrolledAt: z.string().nullable(),
});
export type MeLearningAssignment = z.infer<typeof MeLearningAssignmentSchema>;
export const MeLearningResponseSchema = z.object({
  items: z.array(MeLearningAssignmentSchema), total: z.number().int().min(0),
});
export type MeLearningResponse = z.infer<typeof MeLearningResponseSchema>;

export const CreateMeEnrollmentBodySchema = z.object({
  moduleId: z.uuid().nullable().optional(),
  pathId: z.uuid().nullable().optional(),
  initiativeId: z.uuid().nullable().optional(),
}).refine(
  (b) => b.moduleId || b.pathId || b.initiativeId,
  { error: "At least one of moduleId / pathId / initiativeId required" },
);
export type CreateMeEnrollmentBody = z.infer<typeof CreateMeEnrollmentBodySchema>;

/* --- gaps + assessments --------------------------------------------- */

export const MeGapSchema = z.object({
  learningGapId: z.uuid(),
  skillId: z.uuid().nullable(),
  positionId: z.uuid().nullable(),
  /** Le competenze che la lacuna riguarda, normalizzate dal dato (vedi
   *  `learning-gaps.ts`). Qui pesa più che altrove: `skillId` è NULL su tutte le righe
   *  vive, quindi senza questa lista la persona vedeva le PROPRIE lacune senza sapere di
   *  che competenza si trattasse — e I17 fa dell'area personale il pavimento, non il
   *  posto dove si vede meno. */
  skillGaps: z.array(LearningGapSkillEntrySchema),
  severity: z.string(),
  score: z.number().nullable(),
  detectedAt: z.iso.datetime(),
});
export const MeGapsResponseSchema = z.object({
  items: z.array(MeGapSchema), total: z.number().int().min(0),
});
export type MeGap = z.infer<typeof MeGapSchema>;
export type MeGapsResponse = z.infer<typeof MeGapsResponseSchema>;

export const MeAssessmentSchema = z.object({
  assessmentId: z.uuid(),
  kind: z.string(),
  status: z.string(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export const MeAssessmentsResponseSchema = z.object({
  items: z.array(MeAssessmentSchema), total: z.number().int().min(0),
});

/* --- career targets -------------------------------------------------- */

export const MeCareerTargetSchema = z.object({
  userTargetPositionId: z.uuid(),
  positionId: z.uuid(),
  horizon: z.string().nullable(),
  reviewStatus: z.string(),
  reviewNotes: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export const MeCareerResponseSchema = z.object({
  items: z.array(MeCareerTargetSchema), total: z.number().int().min(0),
});

/* --- Il mio spazio: gli elenchi da cui si sceglie (Enzo, 7/12/2026, scelta 2B) ----------
 * In IL MIO SPAZIO si mostra solo ciò che riguarda la persona collegata: gli elenchi da cui
 * sceglie un obiettivo, un percorso o una competenza da valutare non sono più i cataloghi
 * dell'azienda (o di tutti i clienti), ma ciò che discende dalla sua posizione e dal suo
 * profilo. Nessuna ricerca nel resto. */

/** Perché una posizione è proposta come obiettivo: il ruolo a cui riporto, un piano di
 *  successione in cui sono candidato, un passo successivo di un percorso della mia posizione,
 *  oppure una posizione compatibile con il mio profilo. */
export const CAREER_CANDIDATE_REASON = ["SUPERIORE", "SUCCESSIONE", "PASSO", "COMPATIBILE"] as const;
export const CareerCandidateReasonSchema = z.enum(CAREER_CANDIDATE_REASON);
export type CareerCandidateReason = z.infer<typeof CareerCandidateReasonSchema>;

/** Una posizione proponibile come obiettivo: solo se per me è una crescita, professionale e
 *  retributiva (criterio PC-12, regola di Enzo del 7/12/2026). */
export const MeCareerCandidateSchema = z.object({
  positionId: z.uuid(),
  positionTitle: z.string(),
  unitName: z.string().nullable(),
  reason: CareerCandidateReasonSchema,
  /** Il passo (1, 2, ...) nel percorso della mia posizione; null se non viene da un percorso. */
  pathStep: z.number().int().nullable(),
  pathName: z.string().nullable(),
  /** Prontezza dichiarata nel piano di successione (READY_NOW...); null fuori dai piani. */
  readiness: z.string().nullable(),
  /** Compatibilità 0..1 fra il mio profilo e il ruolo della posizione; null se non misurabile. */
  score: z.number().nullable(),
  /** Nome della fascia retributiva di arrivo (mai gli importi). */
  toBandName: z.string().nullable(),
  /** Aumento percentuale del punto medio della fascia di arrivo su quello della mia. */
  payIncreasePct: z.number().int().nullable(),
  /** Livello di ruolo di arrivo (ENTRY...EXECUTIVE) e se è più alto del mio. */
  toSeniority: z.string().nullable(),
  seniorityUp: z.boolean(),
  /** Competenze della posizione che ho già al livello richiesto, sul totale richiesto. */
  skillsCovered: z.number().int().min(0),
  skillsRequired: z.number().int().min(0),
  /** Giro 3: competenze richieste che su di me non sono mai state rilevate. Non sono un divario
   *  («non si sa») e non entrano né in skillsCovered né nel primo passo. */
  skillsNotAssessed: z.number().int().min(0),
  /** La prima competenza da sviluppare: la più critica fra quelle rilevate sotto il livello richiesto. */
  firstStepSkill: z.string().nullable(),
  firstStepProficiency: z.string().nullable(),
});
export type MeCareerCandidate = z.infer<typeof MeCareerCandidateSchema>;
export const MeCareerCandidatesResponseSchema = z.object({
  fromPositionTitle: z.string().nullable(),
  /** Nome della mia fascia retributiva. */
  fromBandName: z.string().nullable(),
  /** true se guido una divisione, una direzione o sto nello staff della Direzione Generale:
   *  allora si propongono solo il ruolo superiore, la successione e i passi verso l'alto. */
  leadership: z.boolean(),
  /** Giro 3, G3-11 (ADR-0069 D6): la funzione di controllo della mia posizione
   *  (COMPLIANCE, RISK_MANAGEMENT, INTERNAL_AUDIT, ANTIRICICLAGGIO), oppure null. Se c'è, le
   *  crescite proposte restano dentro le funzioni di controllo, e la pagina dice perché. */
  controlFunction: z.string().nullable(),
  items: z.array(MeCareerCandidateSchema),
  total: z.number().int().min(0),
});
export type MeCareerCandidatesResponse = z.infer<typeof MeCareerCandidatesResponseSchema>;

/** Un percorso formativo che mi riguarda: richiesto dalla mia posizione, oppure che sviluppa
 *  competenze che la mia posizione chiede. */
export const MeLearningCandidateSchema = z.object({
  learningPathId: z.uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** true obbligatorio per la posizione, false consigliato, null se non è un requisito. */
  mandatory: z.boolean().nullable(),
  /** Le competenze della mia posizione che il percorso sviluppa, già in elenco. */
  skills: z.string().nullable(),
});
export type MeLearningCandidate = z.infer<typeof MeLearningCandidateSchema>;
export const MeLearningCandidatesResponseSchema = z.object({
  fromPositionTitle: z.string().nullable(),
  items: z.array(MeLearningCandidateSchema),
  total: z.number().int().min(0),
});
export type MeLearningCandidatesResponse = z.infer<typeof MeLearningCandidatesResponseSchema>;

/** Una competenza che posso autovalutare: richiesta dalla mia posizione o già mia. */
export const MeSkillCandidateSchema = z.object({
  skillId: z.uuid(),
  skillCode: z.string(),
  skillName: z.string(),
  requiredProficiency: z.string().nullable(),
  criticality: z.string().nullable(),
  currentProficiency: z.string().nullable(),
});
export type MeSkillCandidate = z.infer<typeof MeSkillCandidateSchema>;
export const MeSkillCandidatesResponseSchema = z.object({
  fromPositionTitle: z.string().nullable(),
  items: z.array(MeSkillCandidateSchema),
  total: z.number().int().min(0),
});
export type MeSkillCandidatesResponse = z.infer<typeof MeSkillCandidatesResponseSchema>;

/** Gli orizzonti ammessi: il CHECK di `sys_user_target_positions.user_target_position_horizon`
 *  (RD-08: varchar + CHECK nel DB, discriminatore TS qui). Il form del portale li offre in una select. */
export const CAREER_TARGET_HORIZON_VALUES = ["SHORT_TERM", "MEDIUM_TERM", "LONG_TERM"] as const;
export const CareerTargetHorizonSchema = z.enum(CAREER_TARGET_HORIZON_VALUES);
export type CareerTargetHorizon = z.infer<typeof CareerTargetHorizonSchema>;

export const CreateMeCareerTargetBodySchema = z.object({
  positionId: z.uuid(),
  horizon: CareerTargetHorizonSchema.nullable().optional(),
});
export type CreateMeCareerTargetBody = z.infer<typeof CreateMeCareerTargetBodySchema>;

/* --- career sub-tabs (S1011 F3b — /me/career navtab) ------------------ */

// Obiettivi — the caller's own goals (sys_goals, subject-user backfilled mig 000166).
export const MeGoalSchema = z.object({
  goalId: z.uuid(), // #26 (S1018): enables the self activity-timeline drill-down
  title: z.string().nullable(),
  description: z.string().nullable(),
  type: z.string().nullable(),
  category: z.string().nullable(),
  status: z.string().nullable(),
  priority: z.string().nullable(),
  progressPercent: z.number().nullable(),
  weight: z.number().nullable(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  completedAt: z.string().nullable(),
});
export type MeGoal = z.infer<typeof MeGoalSchema>;
export const MeGoalsResponseSchema = z.object({
  items: z.array(MeGoalSchema),
  total: z.number().int().min(0),
});
export type MeGoalsResponse = z.infer<typeof MeGoalsResponseSchema>;

// Rischio & Successione — own flight-risk (latest) + succession-readiness per target position (latest).
export const MeFlightRiskSchema = z.object({
  value: z.number().nullable(),
  band: z.string().nullable(),
  modelVersion: z.string().nullable(),
  computedAt: z.string().nullable(),
});
export const MeSuccessionRowSchema = z.object({
  positionId: z.uuid(),
  positionTitle: z.string().nullable(),
  value: z.number().nullable(),
  horizon: z.string().nullable(),
  modelVersion: z.string().nullable(),
  computedAt: z.string().nullable(),
});
export const MeRiskResponseSchema = z.object({
  flightRisk: MeFlightRiskSchema.nullable(),
  succession: z.array(MeSuccessionRowSchema),
});
export type MeRiskResponse = z.infer<typeof MeRiskResponseSchema>;

// Percorsi — career paths reachable from the caller's PRIMARY position + own personal plans.
export const MeCareerPathStepSchema = z.object({
  ordinal: z.number().int(),
  originPositionTitle: z.string().nullable(),
  targetPositionTitle: z.string().nullable(),
  typicalDurationMonths: z.number().int().nullable(),
});
export const MeCareerPathSchema = z.object({
  careerPathId: z.uuid(),
  code: z.string().nullable(),
  name: z.string().nullable(),
  kind: z.string().nullable(),
  steps: z.array(MeCareerPathStepSchema),
});
/**
 * #161/S1048 — un piano di carriera dichiara un PERCORSO, non una posizione.
 *
 * Misurato sui 113 piani reali: `user_career_plan_path_id` è valorizzato su
 * 113/113, mentre `target_position_id` e `horizon_months` sono NULL su tutti.
 * Non è dato mancante: il legacy da cui provengono non porta affatto un bersaglio
 * (le sue chiavi sono source_id, notes, target_completion, status, started_at) —
 * il piano dice «sto seguendo il Risk Management Track», e il traguardo puntuale
 * vive semmai in `sys_user_target_positions`, che è un'altra cosa.
 *
 * `pathName` è quindi il campo che il piano possiede davvero. Gli altri due
 * restano nel contratto perché il modello li ammette e un piano futuro potrà
 * valorizzarli, ma la pagina non deve promettere una colonna che oggi è vuota
 * per costruzione.
 */
export const MeCareerPlanSchema = z.object({
  status: z.string().nullable(),
  pathName: z.string().nullable(),
  targetPositionTitle: z.string().nullable(),
  horizonMonths: z.number().int().nullable(),
});
export const MeCareerPathsResponseSchema = z.object({
  fromPositionTitle: z.string().nullable(),
  paths: z.array(MeCareerPathSchema),
  plans: z.array(MeCareerPlanSchema),
});
export type MeCareerPathsResponse = z.infer<typeof MeCareerPathsResponseSchema>;

/* --- personal analytics (S1011 F5.1 — /me/analytics) ------------------ */

export const MeAnalyticsMonthSchema = z.object({
  month: z.string(),            // 'YYYY-MM'
  regularHours: z.number(),
  overtimeHours: z.number(),
});
export const MeAnalyticsResponseSchema = z.object({
  attendanceTrend: z.array(MeAnalyticsMonthSchema),
  summary: z.object({
    goalsCount: z.number().int(),
    skillsCount: z.number().int(),
    latestPerformanceRating: z.number().nullable(),
    leaveBalanceDays: z.number().nullable(),
  }),
});
export type MeAnalyticsResponse = z.infer<typeof MeAnalyticsResponseSchema>;

/* --- personal approvals (S1011 F5.3 — /me/approvals, track-only) ------ */

export const MeApprovalRowSchema = z.object({
  title: z.string().nullable(),
  status: z.string().nullable(),
  priority: z.string().nullable(),
  resourceType: z.string().nullable(),
  createdAt: z.string().nullable(),
  resolvedAt: z.string().nullable(),
  /** V-3 (ADR-0049): processo e attivita' della richiesta, se nasce da un processo. */
  processName: z.string().nullable(),
  processStepName: z.string().nullable(),
});
export const MeApprovalsResponseSchema = z.object({
  items: z.array(MeApprovalRowSchema),
  byStatus: z.object({ pending: z.number().int(), approved: z.number().int(), rejected: z.number().int() }),
  total: z.number().int().min(0),
});
export type MeApprovalsResponse = z.infer<typeof MeApprovalsResponseSchema>;

/* --- inbox ----------------------------------------------------------- */

/** Il significato di un avviso scritto dall'API: un codice e i parametri, che il web compone in lingua. */
export const StructuredMessageSchema = z
  .object({
    code: z.enum([
      "APPROVAL_REMINDER",
      "APPROVAL_OVERDUE",
      "GAP_CLOSURE_DUE",
      "AGENT_WEEKLY_SUMMARY",
      "AGENT_SIGNAL_POSIZIONE_CRITICA_SENZA_SUCCESSORE",
      "AGENT_SIGNAL_AMPIEZZA_DI_CONTROLLO",
      "AGENT_SIGNAL_POSIZIONE_SCOPERTA",
      "AGENT_SIGNAL_COMPETENZE_NON_RILEVATE",
      "AGENT_SIGNAL_OBIETTIVO_DI_CARRIERA_IN_ATTESA",
      "AGENT_SIGNAL_BUCO_A_CATENA",
      "TRANSFER_CANCELLED_PERSONA",
      "TRANSFER_CANCELLED_POSIZIONE",
      "TRANSFER_CANCELLED_CHIUSURA",
      "ASSIGNMENT_CANCELLED_PERSONA",
      "ASSIGNMENT_CANCELLED_POSIZIONE",
      "ASSIGNMENT_CANCELLED_INCARICO",
      "TRANSFER_CANCELLED_FINITO",
      "TRANSFER_CANCELLED_DATA",
      "TRANSFER_CANCELLED_ANNULLATA",
      "ASSIGNMENT_CANCELLED_SOVRAPPOSTO",
      "ASSIGNMENT_CANCELLED_ANNULLATA",
      "TERMINATION_CANCELLED_FINITO",
      "TERMINATION_CANCELLED_SUPERATA",
      "TERMINATION_CANCELLED_DATA",
      "TERMINATION_CANCELLED_ANNULLATA",
      "TERMINATION_EARLY",
      "CANCELLATION_TOO_LATE",
      "CANCELLATION_PERSON_LEFT",
      "REQUEST_SUBJECT_GONE",
    ]),
    params: z.record(z.string(), z.union([z.string(), z.number()])),
  });
export type StructuredMessage = z.infer<typeof StructuredMessageSchema>;

export const MeInboxNotificationSchema = z.object({
  notificationId: z.uuid(),
  type: z.string(),
  subject: z.string(),
  body: z.string().nullable(),
  /**
   * Il significato dell'avviso, ricavato in lettura dal testo salvato (niente riscrittura del dato): un codice
   * e i parametri, con cui il web compone la frase nella lingua di chi guarda. Null per gli avvisi che l'API
   * non scrive da se' (restano col testo salvato).
   */
  message: StructuredMessageSchema.nullable(),
  actionUrl: z.string().nullable(),
  resourceType: z.string().nullable(),
  resourceId: z.uuid().nullable(),
  priority: z.string(),
  status: z.string(),
  readAt: z.iso.datetime().nullable(),
  dismissedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export const MeInboxResponseSchema = z.object({
  items: z.array(MeInboxNotificationSchema), total: z.number().int().min(0),
});

export const MeInboxQuerySchema = z.object({
  status: z.enum(["UNREAD", "READ", "DISMISSED"]).optional(),
  ...paginationFields(200, 50),
});
export type MeInboxQuery = z.infer<typeof MeInboxQuerySchema>;

export const PatchMeInboxBodySchema = z.object({
  status: z.enum(["READ", "DISMISSED"]),
});
export type PatchMeInboxBody = z.infer<typeof PatchMeInboxBodySchema>;

export const NotificationIdParamSchema = z.object({ notificationId: z.uuid() });

/* --- kpis (ESS-8) ---------------------------------------------------- */

export const MeKpiTargetSchema = z.object({
  positionKpiRequirementId: z.uuid().nullable(),
  positionId: z.uuid().nullable(),
  kpiDefinitionId: z.uuid(),
  kpiCode: z.string(),
  kpiName: z.string(),
  unit: z.string().nullable(),
  polarity: z.string(),
  targetTemplate: z.record(z.string(), z.unknown()),
  weight: z.string(),
  latestMeasuredValue: z.string().nullable(),
  latestTargetValue: z.string().nullable(),
  latestRecordedAt: z.iso.datetime().nullable(),
  /**
   * #99 F5 — il bersaglio ASSEGNATO alla persona, da `sys.sys_kpi_targets`.
   *
   * Fino a S1061 questa rotta diceva alla persona *a che punto è* (l'ultima rilevazione)
   * e *cosa la posizione richiede*, ma non *dove doveva arrivare*: le 301 righe su 158
   * persone di `sys_kpi_targets` non erano raggiungibili da nessuna superficie self, e
   * un obiettivo che non si può leggere non è un obiettivo. `null` quando alla persona
   * non è stato assegnato alcun bersaglio per quel KPI — «non assegnato» e «zero» non
   * si confondono.
   */
  assignedTarget: z
    .object({
      kpiTargetId: z.uuid(),
      periodStart: z.string(),
      periodEnd: z.string(),
      targetValue: z.string().nullable(),
      minimumValue: z.string().nullable(),
      stretchValue: z.string().nullable(),
      unit: z.string().nullable(),
    })
    .nullable(),
});
export type MeKpiTarget = z.infer<typeof MeKpiTargetSchema>;

export const MeKpisResponseSchema = z.object({
  items: z.array(MeKpiTargetSchema),
  total: z.number().int().min(0),
});

/* --- #99 F5 (S1061): le tre superfici che I17 pretendeva e non c'erano ---------------
 *
 * Non sono tre pagine nuove per completezza formale: ciascuna copre un dato che descrive
 * la persona, che il database porta popolato, e che nessuna rotta le faceva leggere.
 * ------------------------------------------------------------------------------------ */

/**
 * I rapporti di mentoring REALI, dai due lati.
 *
 * Il portale esponeva `sys_mentor_match_scores` (/me/mentor-matches), cioè i
 * **suggerimenti** di abbinamento: la persona vedeva chi *potrebbe* avere come mentore e
 * non chi *ha davvero*. `role` dice da che parte sta in quel rapporto.
 */
export const MeMentorshipSchema = z.object({
  mentorshipId: z.uuid(),
  role: z.enum(["MENTOR", "MENTEE"]),
  /** L'altra persona del rapporto. Il nome sì, la graduatoria no (Enzo, 2026-08-04). */
  counterpartUserId: z.uuid().nullable(),
  counterpartName: z.string().nullable(),
  status: z.string(),
  focusAreas: z.array(z.string()),
  goals: z.array(z.string()),
  meetingFrequency: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
});
export type MeMentorship = z.infer<typeof MeMentorshipSchema>;
export const MeMentorshipsResponseSchema = z.object({
  items: z.array(MeMentorshipSchema),
  total: z.number().int().min(0),
});

/**
 * I processi aziendali a cui la persona partecipa.
 *
 * 845 righe che **nessun modulo API leggeva** — misurato in S1061, zero riscontri di
 * `sys_process_participants` in `apps/api/src/modules`. Non è un dato sensibile: è il
 * proprio lavoro. Cade anche sotto il cancello di esposizione (#79).
 */
export const MeProcessParticipationSchema = z.object({
  participationId: z.uuid(),
  organizationUnitProcessId: z.uuid(),
  processName: z.string().nullable(),
  organizationUnitName: z.string().nullable(),
  role: z.string(),
  isActive: z.boolean(),
  /** ADR-0044: il posto da cui si partecipa. Dal passo 3b c'e' sempre; resta annullabile
   *  nel contratto per non rompere chi lo legge (aggiunta, nessun campo tolto). */
  positionId: z.uuid().nullable(),
  positionTitle: z.string().nullable(),
});
export type MeProcessParticipation = z.infer<typeof MeProcessParticipationSchema>;
export const MeProcessParticipationsResponseSchema = z.object({
  items: z.array(MeProcessParticipationSchema),
  total: z.number().int().min(0),
});

/**
 * Chi lavora a un processo che possiedo, in TUTTE le unità che vi collaborano (ADR-0036
 * §8, dominio `process_coordination`, scelta B di Enzo del 2026-10-27).
 *
 * Il contratto è chiuso apposta (`strict`): nome, posto, unità e i due ruoli RACI, e niente
 * altro. È la cella `PERSONAL = mask` della matrice: l'identità professionale — la stessa
 * che l'organigramma mostra già a chiunque lavori nel tenant (#193) — e nessun dato privato,
 * economico, valutativo o di competenza (I18).
 */
export const MeProcessCollaboratorSchema = z.object({
  participationId: z.uuid(),
  organizationUnitProcessId: z.uuid(),
  organizationUnitName: z.string().nullable(),
  /** Il ruolo RACI dell'UNITÀ nel processo (OWNER, CONTRIBUTOR, CONSULTED, INFORMED). */
  unitRole: z.string(),
  /** Il ruolo RACI della PARTECIPAZIONE, cioè del posto. */
  participantRole: z.string(),
  positionId: z.uuid(),
  positionTitle: z.string().nullable(),
  userId: z.uuid(),
  personName: z.string().nullable(),
}).strict();
export type MeProcessCollaborator = z.infer<typeof MeProcessCollaboratorSchema>;
export const MeProcessCollaboratorsResponseSchema = z.object({
  organizationUnitProcessId: z.uuid(),
  processName: z.string().nullable(),
  items: z.array(MeProcessCollaboratorSchema),
  total: z.number().int().min(0),
});
export const MeOrgUnitProcessIdParamSchema = z.object({ organizationUnitProcessId: z.uuid() });

/**
 * Le attività di un processo che possiedo, e quanto lavoro vi appartiene (ADR-0049, cella
 * `ACTIVITY = read` del dominio `process_coordination`, ADR-0036 §8).
 *
 * Il contratto è chiuso apposta (`strict`). Le attività dicono che cosa si fa e quale unità lo
 * fa; le richieste sono soltanto CONTATE per tipo, stato e attività. Nessun titolo, nessun corpo,
 * nessuna persona: il titolo di una richiesta retributiva porta l'importo, e questa è una cella
 * ACTIVITY, non COMPENSATION (I18).
 */
export const MeProcessActivitySchema = z.object({
  stepId: z.uuid(),
  code: z.string(),
  name: z.string(),
  ordinal: z.number().int().min(1),
  organizationUnitName: z.string().nullable(),
  /** Vero quando l'unità che esegue l'attività è quella della riga OWNER su cui mi appoggio. */
  isOwnerUnit: z.boolean(),
  requestCount: z.number().int().min(0),
}).strict();
export type MeProcessActivity = z.infer<typeof MeProcessActivitySchema>;
export const MeProcessRequestCountSchema = z.object({
  resourceType: z.string().nullable(),
  status: z.string(),
  stepCode: z.string().nullable(),
  count: z.number().int().min(0),
}).strict();
export type MeProcessRequestCount = z.infer<typeof MeProcessRequestCountSchema>;
export const MeProcessActivitiesResponseSchema = z.object({
  organizationUnitProcessId: z.uuid(),
  tenantProcessId: z.uuid().nullable(),
  processName: z.string().nullable(),
  activities: z.array(MeProcessActivitySchema),
  requests: z.array(MeProcessRequestCountSchema),
  requestTotal: z.number().int().min(0),
}).strict();

/**
 * Il punteggio di divario di competenze calcolato sulla persona.
 *
 * Stessa natura di `sys_model_predictions`, che Enzo ha dichiarato visibile
 * all'interessato il 2026-08-04, e stessa prescrizione: **si espongono anche il modello e
 * la data**, non il punteggio nudo — un numero senza sapere chi e quando l'ha calcolato
 * non è una spiegazione, è un verdetto.
 */
export const MeSkillGapScoreSchema = z.object({
  skillGapScoreId: z.uuid(),
  positionId: z.uuid().nullable(),
  positionTitle: z.string().nullable(),
  score: z.string().nullable(),
  segment: z.string().nullable(),
  modelVersion: z.string().nullable(),
  computedAt: z.iso.datetime().nullable(),
});
export type MeSkillGapScore = z.infer<typeof MeSkillGapScoreSchema>;
export const MeSkillGapScoresResponseSchema = z.object({
  items: z.array(MeSkillGapScoreSchema),
  total: z.number().int().min(0),
});

/* --- certifications (ESS-11) ----------------------------------------- */

export const MeCertificationSchema = z.object({
  userCertificationId: z.uuid(),
  name: z.string(),
  issuer: z.string(),
  issuedDate: z.string().nullable(),
  expiresDate: z.string().nullable(),
  credentialId: z.string().nullable(),
  documentUri: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MeCertification = z.infer<typeof MeCertificationSchema>;

export const MeCertificationsResponseSchema = z.object({
  items: z.array(MeCertificationSchema),
  total: z.number().int().min(0),
});

export const CreateMeCertificationBodySchema = z.object({
  name: z.string().min(1).max(255),
  issuer: z.string().min(1).max(255),
  issuedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  expiresDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  credentialId: z.string().max(255).nullable().optional(),
  documentUri: z.string().max(4096).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});
export type CreateMeCertificationBody = z.infer<typeof CreateMeCertificationBodySchema>;

/* --- documents (ESS-12) ---------------------------------------------- */

export const ME_DOCUMENT_KINDS = [
  "CV",
  "CERTIFICATE",
  "CONTRACT_REFERENCE",
  "TRAINING_RECORD",
  "EVIDENCE_PROOF",
  "OTHER",
] as const;

export const MeDocumentSchema = z.object({
  userDocumentId: z.uuid(),
  kind: z.enum(ME_DOCUMENT_KINDS),
  title: z.string(),
  uri: z.string(),
  mimeType: z.string().nullable(),
  sizeBytes: z.number().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MeDocument = z.infer<typeof MeDocumentSchema>;

export const MeDocumentsResponseSchema = z.object({
  items: z.array(MeDocumentSchema),
  total: z.number().int().min(0),
});

/** #26 (S1018): param for GET /v1/me/goals/:goalId/timeline. */
export const MeGoalIdParamSchema = z.object({ goalId: z.uuid() });

/* --- #59 F/F5 (ADR-0031, S1028): il mio sviluppo — score calcolati self ----- */

/** One scoring feature with its evidence (from the model's own derivation). */
export const MeScoreFactorSchema = z.object({
  feature: z.string(),
  weight: z.number(),
  raw: z.number().nullable(),
  normalized: z.number().nullable(),
  contribution: z.number(),
});
export type MeScoreFactor = z.infer<typeof MeScoreFactorSchema>;

export const MeFlightRiskSelfSchema = z.object({
  value: z.number(),
  band: z.enum(["LOW", "MEDIUM", "HIGH"]),
  modelVersion: z.string(),
  computedAt: z.iso.datetime(),
  factors: z.array(MeScoreFactorSchema),
});
export type MeFlightRiskSelf = z.infer<typeof MeFlightRiskSelfSchema>;

export const MeCapabilitySelfSchema = z.object({
  value: z.number(),
  coverage: z.number().nullable(),
  modelVersion: z.string(),
  computedAt: z.iso.datetime(),
});
export type MeCapabilitySelf = z.infer<typeof MeCapabilitySelfSchema>;

/** GET /v1/me/development — the caller's OWN computed intelligence, coach
 *  framing (ADR-0031 supersedes D-6). Either block is null when the platform
 *  has not computed a score for the caller yet (real empty-state). */
export const MeDevelopmentResponseSchema = z.object({
  flightRisk: MeFlightRiskSelfSchema.nullable(),
  capability: MeCapabilitySelfSchema.nullable(),
  generatedAt: z.iso.datetime(),
});
export type MeDevelopmentResponse = z.infer<typeof MeDevelopmentResponseSchema>;

/* --- esperienze professionali precedenti (esposizione C5-gate) --------- */

/**
 * Il curriculum di chi chiama: le esperienze precedenti all'ingresso in azienda.
 * Erano scritte nel database ma nessun endpoint le leggeva, quindi la carriera
 * di una persona restava invisibile nel portale.
 */
export const MeProfessionalExperienceSchema = z.object({
  professionalExperienceId: z.uuid(),
  employer: z.string(),
  roleTitle: z.string(),
  industry: z.string().nullable(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  description: z.string().nullable(),
  /** Durata in mesi, derivata: quello che un curriculum mostra davvero. */
  durationMonths: z.number().int().nullable(),
});
export type MeProfessionalExperience = z.infer<typeof MeProfessionalExperienceSchema>;

export const MeProfessionalExperiencesResponseSchema = z.object({
  items: z.array(MeProfessionalExperienceSchema),
  total: z.number().int().min(0),
});
export type MeProfessionalExperiencesResponse =
  z.infer<typeof MeProfessionalExperiencesResponseSchema>;

/* --- ciò che un algoritmo dice di me (#126) --------------------------- */

export const MePredictionSchema = z.object({
  predictionId: z.uuid(),
  type: z.string(),
  value: z.number().nullable(),
  label: z.string().nullable(),
  confidence: z.number().nullable(),
  computedAt: z.iso.datetime().nullable(),
  validUntil: z.iso.datetime().nullable(),
  /** Il modello che ha prodotto il numero. Esce insieme al punteggio di proposito: un
   *  valore nudo su una persona non è un'informazione, è una sentenza senza processo. */
  modelName: z.string().nullable(),
  modelVersion: z.string().nullable(),
  modelAlgorithm: z.string().nullable(),
});
export type MePrediction = z.infer<typeof MePredictionSchema>;
export const MePredictionsResponseSchema = z.object({
  items: z.array(MePredictionSchema), total: z.number().int().min(0),
});
export type MePredictionsResponse = z.infer<typeof MePredictionsResponseSchema>;

export const MeMentorMatchSchema = z.object({
  matchId: z.uuid(),
  skillName: z.string().nullable(),
  myLevel: z.number().nullable(),
  // mentorLevel tolto (giro 1 del ragionamento, G1-11): il livello di competenza di un'altra
  // persona è un suo dato di valutazione, non si mostra a chi cerca un mentore.
  score: z.number().nullable(),
  isRecommended: z.boolean(),
  mentorName: z.string().nullable(),
  expiresAt: z.iso.datetime().nullable(),
});
export type MeMentorMatch = z.infer<typeof MeMentorMatchSchema>;
export const MeMentorMatchesResponseSchema = z.object({
  items: z.array(MeMentorMatchSchema), total: z.number().int().min(0),
});
export type MeMentorMatchesResponse = z.infer<typeof MeMentorMatchesResponseSchema>;

export const MePulseCheckSchema = z.object({
  pulseCheckId: z.uuid(),
  date: z.string().nullable(),
  weekNumber: z.number().int().nullable(),
  moodScore: z.number().int().nullable(),
  workloadScore: z.number().int().nullable(),
  satisfactionScore: z.number().int().nullable(),
  comment: z.string().nullable(),
});
export type MePulseCheck = z.infer<typeof MePulseCheckSchema>;
export const MePulseChecksResponseSchema = z.object({
  items: z.array(MePulseCheckSchema), total: z.number().int().min(0),
});
export type MePulseChecksResponse = z.infer<typeof MePulseChecksResponseSchema>;
