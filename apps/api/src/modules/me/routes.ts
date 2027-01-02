/**
 * apps/api/src/modules/me/routes.ts
 *
 * Employee Self-Service Portal routes (ADR-0011).
 *
 * Hard self-scope contract:
 *   - No `:userId` URL param anywhere under /v1/me/*.
 *   - userId is always sourced from req.user.userId via the local `selfActor`
 *     helper. Service methods never accept userId from request input.
 *   - Routes here use `requirePermission(":self")` perms from the seed.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { RisoluzioneParamsSchema, RisoluzioneQuerySchema, RisoluzioneResponseSchema, QuadroQuerySchema, QuadroResponseSchema, RubricaResponseSchema, CreateMeRequestBodySchema, MeRequestListResponseSchema, MeRequestSubmittedSchema } from "@heuresys/shared";
import { areeDa, leggiQuadro } from "../quadro/service.js";
import { leggiRisoluzione } from "../quadro/risoluzione.js";
import { leggiRubrica } from "../rubrica/repository.js";
import { organigrammaDi } from "../organigramma/service.js";
import { OrganigrammaQuerySchema, OrganigrammaResponseSchema } from "@heuresys/shared";
import type { FastifyRequest } from "fastify";
import {
  MeProfileSchema, MeProfileFullSchema, MeContractsResponseSchema, MePaySlipsResponseSchema,
  MePerformanceResponseSchema, MeAttendanceResponseSchema, UpdateMeProfileBodySchema,
  MePositionsResponseSchema, MeGoalIdParamSchema, GoalTimelineResponseSchema,
  MeGapClosureResponseSchema, EvidenceSubjectQuerySchema, EvidenceListResponseSchema,
  MeSkillsResponseSchema, MeSkillEvidenceSchema, CreateMeSelfAssessmentBodySchema,
  MeSkillPossessionResponseSchema,
  MeCareerCandidatesResponseSchema, ContestoPersonaSchema, ChiMiSuccedeSchema, MeLearningCandidatesResponseSchema, MeSkillCandidatesResponseSchema,
  MeSurveysResponseSchema, MeSurveyDetailSchema,
  SubmitMeSurveyResponseBodySchema, SubmitMeSurveyResultSchema, MeSurveyIdParamSchema,
  MeLearningResponseSchema, MeLearningAssignmentSchema, CreateMeEnrollmentBodySchema,
  MeProfessionalExperiencesResponseSchema,
  MeGapsResponseSchema, MeAssessmentsResponseSchema,
  MeCareerResponseSchema, MeCareerTargetSchema, CreateMeCareerTargetBodySchema,
  MeGoalsResponseSchema, MeRiskResponseSchema, MeCareerPathsResponseSchema,
  MeAnalyticsResponseSchema, MeApprovalsResponseSchema,
  MeInboxResponseSchema, MeInboxNotificationSchema, MeInboxQuerySchema,
  PatchMeInboxBodySchema, NotificationIdParamSchema,
  NotificationPreferencesResponseSchema, UpdateNotificationPreferenceBodySchema,
  MeDevelopmentResponseSchema,
  MeKpisResponseSchema,
  MeMentorshipsResponseSchema,
  MeProcessParticipationsResponseSchema,
  MeProcessCollaboratorsResponseSchema, MeOrgUnitProcessIdParamSchema, MeProcessActivitiesResponseSchema,
  MeSkillGapScoresResponseSchema,
  MeDelegationsResponseSchema,
  MeCertificationsResponseSchema, MeCertificationSchema, CreateMeCertificationBodySchema,
  MePredictionsResponseSchema, MeMentorMatchesResponseSchema, MePulseChecksResponseSchema,
  MeDocumentsResponseSchema,
  MePermissionsResponseSchema,
  MeInterfacesResponseSchema,
  UserPreferenceSchema, UpdateUserPreferenceBodySchema,
  MyTeamsResponseSchema,
  ContentDocumentListResponseSchema, ContentDocumentDetailResponseSchema,
  MeContentFilterSchema, ContentIdParamSchema,
  ListContentMediaResponseSchema, ContentMediaDocParamSchema, ContentMediaIdParamSchema,
  ListActiveSessionsResponseSchema,
  RevokeSessionParamsSchema, RevokeSessionResponseSchema,
  RevokeOtherSessionsBodySchema, RevokeOtherSessionsResponseSchema,
  TimeOffRequestListQuerySchema, TimeOffRequestListResponseSchema,
  UserTimelineListQuerySchema, UserTimelineListResponseSchema, UserTimelineSummaryResponseSchema,
  CreateMeTimeOffRequestBodySchema, MeTimeOffRequestSubmittedSchema,
  GdprExportBundleSchema, ConsentStateResponseSchema,
  ConsentEventBodySchema, ConsentEventResponseSchema,
} from "@heuresys/shared";
import {
  CreateMyDelegationBodySchema, DelegationSchema, DelegationIdParamSchema, RevokeDelegationBodySchema,
  DelegationCandidatesResponseSchema, DelegatedApprovalsResponseSchema, DelegatedApprovalParamsSchema,
  DelegationProposalsResponseSchema, DecideApprovalStepBodySchema, ApprovalStepSchema,
} from "@heuresys/shared";
import { meService, type SelfActor } from "./service.js";
import { gdprService } from "../gdpr/service.js";
import { actorFromRequest } from "../../lib/actor.js";
import { timeOffService } from "../time-off/service.js";
import { meRequestsService } from "../me-requests/service.js";
import { userTimelineService } from "../user-timeline/service.js";
import { teamsService } from "../teams/service.js";
import { delegationsService } from "../delegations/service.js";
import { contentService } from "../content/service.js";
import { createMediaService } from "../content/media-service.js";
import { LocalDiskStore } from "../content/media-store.js";
import { env } from "../../config/env.js";
import { successioneService } from "../successione/service.js";
import { requirePermission, userPermissionCodes } from "../../middleware/rbac.js";
import { ForbiddenError, UnauthorizedError } from "../../errors/index.js";
import { subscribeInbox, type InboxEvent } from "../../lib/inbox-stream.js";
import { sessioneConsentita } from "../../lib/accesso.js";
import { pool } from "../../db/client.js";
import { z } from "zod";

/**
 * Cadenza del battito sul flusso SSE. Sotto il minuto perché i proxy che chiudono le
 * connessioni inattive lo fanno tipicamente a 60s.
 */
const INBOX_HEARTBEAT_MS = 25_000;

function selfActor(req: FastifyRequest): SelfActor {
  if (!req.user) throw new UnauthorizedError("Authentication required");
  return { userId: req.user.userId, tenantId: req.user.tenantId, roles: req.user.roles };
}

export const meRoutes: FastifyPluginAsyncZod = async (app) => {
  // Caller's own RBAC permission codes — drives the web sidebar (mirrors the API requirePermission
  // gate). Authenticated-only (reflects self); intentionally no requirePermission so every role can
  // read its own grants.
  app.get("/permissions", {
    schema: { response: { 200: MePermissionsResponseSchema } },
  }, async (req) => {
    const actor = selfActor(req);
    return { roles: actor.roles, permissions: userPermissionCodes({ roles: actor.roles, agente: req.user?.agente }) };
  });

  // DB-driven sidebar registry (U1) — the interfaces the caller can see, grouped by PET
  // perspective. Authenticated-only (reflects self), like /permissions; gating is in the service.
  app.get("/interfaces", {
    schema: { response: { 200: MeInterfacesResponseSchema } },
  }, async (req) => meService.getInterfaces(selfActor(req)));

  app.get("/profile", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeProfileSchema } },
  }, async (req) => meService.getProfile(selfActor(req)));

  app.patch("/profile", {
    preHandler: [app.verifyCsrf, requirePermission("user_profile:update:self")],
    schema: { body: UpdateMeProfileBodySchema, response: { 200: MeProfileSchema } },
  }, async (req) => meService.updateProfile(selfActor(req), req.body));

  // Aggregate anagraphic/employment profile (mig 000164) — feeds the tabbed /me/profile UI.
  app.get("/profile/full", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeProfileFullSchema } },
  }, async (req) => meService.getProfileFull(selfActor(req)));

  // Employment contract history (mig 000165) — Contratti tab.
  app.get("/contracts", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeContractsResponseSchema } },
  }, async (req) => meService.getContracts(selfActor(req)));

  // Pay-slips / cedolini history (mig 000167) — Cedolini tab (F4). Self read-only consultation.
  app.get("/pay-slips", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MePaySlipsResponseSchema } },
  }, async (req) => meService.getPaySlips(selfActor(req)));

  // Performance review history (read-only) — My HR Performance sub-tab (F3a).
  app.get("/performance", {
    preHandler: [requirePermission("assessment:read:self")],
    schema: { response: { 200: MePerformanceResponseSchema } },
  }, async (req) => meService.getPerformance(selfActor(req)));

  // Attendance/overtime/leave consultation (read-only) — My HR Presenze sub-tab (F3a).
  app.get("/attendance", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeAttendanceResponseSchema } },
  }, async (req) => meService.getAttendance(selfActor(req)));

  // A/L8 (#33): own time-off REQUESTS (the requests table, never surfaced before). Balances
  // stay on /me/attendance; this is the consultative request history. I17 self floor.
  app.get("/time-off/requests", {
    preHandler: [requirePermission("leave:read:self")],
    schema: { querystring: TimeOffRequestListQuerySchema, response: { 200: TimeOffRequestListResponseSchema } },
  }, async (req) => timeOffService.listOwnRequests(selfActor(req), req.query));

  // B3 (#34): ESS submission — creates a TIME_OFF_REQUEST approval (approver =
  // direct org manager); the leave tables are written only by the apply-effect
  // once approved. Full ActorContext (not SelfActor): createRequest applies I5.
  app.post("/time-off/requests", {
    preHandler: [app.verifyCsrf, requirePermission("leave:request:self")],
    schema: { body: CreateMeTimeOffRequestBodySchema, response: { 200: MeTimeOffRequestSubmittedSchema } },
  }, async (req) => timeOffService.submitOwnRequest(actorFromRequest(req), req.body));

  // Gruppo 4b delle pagine mancanti: le richieste della persona (certificati, note spese, richieste
  // generiche) come richieste di approvazione, e il loro elenco con le ferie. Pavimento I17: solo le proprie.
  app.get("/requests", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeRequestListResponseSchema } },
  }, async (req) => meRequestsService.listOwn(actorFromRequest(req)));

  app.post("/requests", {
    preHandler: [app.verifyCsrf, requirePermission("user_profile:update:self")],
    schema: { body: CreateMeRequestBodySchema, response: { 200: MeRequestSubmittedSchema } },
  }, async (req) => meRequestsService.submit(actorFromRequest(req), req.body));

  // D5 (#49): la propria storia. Pavimento I17 — il filtro e' l'identita' di
  // chi chiede, non il suo posto nell'organigramma.
  app.get("/timeline", {
    preHandler: [requirePermission("timeline:read:self")],
    schema: { querystring: UserTimelineListQuerySchema, response: { 200: UserTimelineListResponseSchema } },
  }, async (req) => userTimelineService.listOwn(actorFromRequest(req), req.query));

  app.get("/timeline/summary", {
    preHandler: [requirePermission("timeline:read:self")],
    schema: { querystring: UserTimelineListQuerySchema, response: { 200: UserTimelineSummaryResponseSchema } },
  }, async (req) => userTimelineService.summarizeOwn(actorFromRequest(req), req.query));

  app.get("/positions", {
    preHandler: [requirePermission("user_position_assignment:read:self")],
    schema: { response: { 200: MePositionsResponseSchema } },
  }, async (req) => meService.listPositions(selfActor(req)));

  app.get("/skills", {
    preHandler: [requirePermission("skill:read:self")],
    schema: { response: { 200: MeSkillsResponseSchema } },
  }, async (req) => meService.listSkills(selfActor(req)));

  // #46 D1 — current possession (sys_user_skills). Literal path before any /skills/:x.
  // Self-scope (I17): SKILL is sensitive, so another user's possession is org-gated and
  // does NOT live here — this endpoint only ever returns the caller's own inventory.
  app.get("/skills/possession", {
    preHandler: [requirePermission("skill:read:self")],
    schema: { response: { 200: MeSkillPossessionResponseSchema } },
  }, async (req) => meService.listSkillPossession(selfActor(req)));

  // Il mio spazio (scelta 2B): le competenze che posso autovalutare, solo mie.
  app.get("/skills/candidates", {
    preHandler: [requirePermission("skill:read:self")],
    schema: { response: { 200: MeSkillCandidatesResponseSchema } },
  }, async (req) => meService.listSkillCandidates(selfActor(req)));

  app.post("/skills/self-assessments", {
    preHandler: [app.verifyCsrf, requirePermission("skill:self_assess")],
    schema: { body: CreateMeSelfAssessmentBodySchema, response: { 201: MeSkillEvidenceSchema } },
  }, async (req, reply) => {
    const e = await meService.submitSelfAssessment(selfActor(req), req.body);
    reply.code(201).send(e);
  });

  /* --- surveys (Surveys-M2 ESS self-response) -------------------------- */

  // List the surveys ASSIGNED to me that are active (per-user M2 assignment). Self-scoped; the
  // userId is always req.user, never a URL param.
  app.get("/surveys", {
    preHandler: [requirePermission("surveys:respond:self")],
    schema: { response: { 200: MeSurveysResponseSchema } },
  }, async (req) => meService.listSurveys(selfActor(req)));

  // One assigned survey + its questions + my existing answers. A survey not assigned to me (or
  // cross-tenant) → 404 (no-leak).
  app.get("/surveys/:surveyId", {
    preHandler: [requirePermission("surveys:respond:self")],
    schema: { params: MeSurveyIdParamSchema, response: { 200: MeSurveyDetailSchema } },
  }, async (req) => meService.getSurvey(selfActor(req), req.params.surveyId));

  // Submit my own answers (append-only, one row per answer) + mark the assignment completed.
  // CSRF-protected state change. Re-submit → 409 SURVEY_ALREADY_ANSWERED; type mismatch → 422.
  app.post("/surveys/:surveyId/responses", {
    preHandler: [app.verifyCsrf, requirePermission("surveys:respond:self")],
    schema: {
      params: MeSurveyIdParamSchema,
      body: SubmitMeSurveyResponseBodySchema,
      response: { 201: SubmitMeSurveyResultSchema },
    },
  }, async (req, reply) => {
    const result = await meService.submitSurvey(selfActor(req), req.params.surveyId, req.body);
    reply.code(201).send(result);
  });

  app.get("/professional-experiences", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeProfessionalExperiencesResponseSchema } },
  }, async (req) => meService.listProfessionalExperiences(selfActor(req)));

  app.get("/learning", {
    preHandler: [requirePermission("learning:read:self")],
    schema: { response: { 200: MeLearningResponseSchema } },
  }, async (req) => meService.listLearning(selfActor(req)));

  // Il mio spazio (scelta 2B): i percorsi della mia posizione e delle sue competenze.
  app.get("/learning/catalogue", {
    preHandler: [requirePermission("learning:read:self")],
    schema: { response: { 200: MeLearningCandidatesResponseSchema } },
  }, async (req) => meService.listLearningCandidates(selfActor(req)));

  app.post("/learning/enrollments", {
    preHandler: [app.verifyCsrf, requirePermission("learning:enroll:self")],
    schema: { body: CreateMeEnrollmentBodySchema, response: { 201: MeLearningAssignmentSchema } },
  }, async (req, reply) => {
    const a = await meService.enrollLearning(selfActor(req), req.body);
    reply.code(201).send(a);
  });

  app.get("/gaps", {
    preHandler: [requirePermission("gap_analysis:read:self")],
    schema: { response: { 200: MeGapsResponseSchema } },
  }, async (req) => meService.listGaps(selfActor(req)));

  // #30 (S1018): own gap-closure plans + actions (read-only, I17 self floor).
  app.get("/gaps/closure", {
    preHandler: [requirePermission("gap_analysis:read:self")],
    schema: { response: { 200: MeGapClosureResponseSchema } },
  }, async (req) => meService.getGapsClosure(selfActor(req)));

  // #27 (S1018): own evidence drill-down ("why my scores"), I17 self floor.
  app.get("/evidence", {
    preHandler: [requirePermission("evidence:read:self")],
    schema: { querystring: EvidenceSubjectQuerySchema, response: { 200: EvidenceListResponseSchema } },
  }, async (req) => meService.getEvidence(selfActor(req), req.query.types, req.query.limit, req.query.offset));

  app.get("/assessments", {
    preHandler: [requirePermission("assessment:read:self")],
    schema: { response: { 200: MeAssessmentsResponseSchema } },
  }, async (req) => meService.listAssessments(selfActor(req)));

  app.get("/career", {
    preHandler: [requirePermission("career_succession:read:self")],
    schema: { response: { 200: MeCareerResponseSchema } },
  }, async (req) => meService.listCareerTargets(selfActor(req)));

  // Il mio spazio (Enzo, 7/12/2026, scelta 2B): l'elenco da cui scelgo l'obiettivo, solo mio.
  app.get("/career/target-candidates", {
    preHandler: [requirePermission("career_succession:read:self")],
    schema: { response: { 200: MeCareerCandidatesResponseSchema } },
  }, async (req) => meService.listCareerCandidates(selfActor(req)));

  // Giro 3, G3-12: il contesto della persona, con l'età e la quantità di ogni dato.
  app.get("/contesto", {
    preHandler: [requirePermission("career_succession:read:self")],
    schema: { response: { 200: ContestoPersonaSchema } },
  }, async (req) => meService.getContesto(selfActor(req)));

  // Giro 3, G3-13 (vista 2): chi coprirebbe il mio posto e quelli che riportano al mio, solo per
  // prontezza dichiarata e senza i nomi dei candidati.
  app.get("/successione", {
    preHandler: [requirePermission("career_succession:read:self")],
    schema: { response: { 200: ChiMiSuccedeSchema } },
  }, async (req) => successioneService.chiMiSuccede(selfActor(req)));

  app.post("/career/target-positions", {
    preHandler: [app.verifyCsrf, requirePermission("career:request_target:self")],
    schema: { body: CreateMeCareerTargetBodySchema, response: { 201: MeCareerTargetSchema } },
  }, async (req, reply) => {
    const t = await meService.addCareerTarget(selfActor(req), req.body);
    reply.code(201).send(t);
  });

  // /me/career sub-tabs (S1011 F3b). Obiettivi reads own goals (goal:read:self, mig 000166);
  // Rischio & Successione + Percorsi reuse career_succession:read:self. All self-scoped.
  app.get("/goals", {
    preHandler: [requirePermission("goal:read:self")],
    schema: { response: { 200: MeGoalsResponseSchema } },
  }, async (req) => meService.getGoals(selfActor(req)));

  // #26 (S1018): activity timeline of one OWN goal (updates ∪ check-ins ∪ milestones).
  app.get("/goals/:goalId/timeline", {
    preHandler: [requirePermission("goal:read:self")],
    schema: { params: MeGoalIdParamSchema, response: { 200: GoalTimelineResponseSchema } },
  }, async (req) => meService.getGoalTimeline(selfActor(req), req.params.goalId));

  app.get("/risk", {
    preHandler: [requirePermission("career_succession:read:self")],
    schema: { response: { 200: MeRiskResponseSchema } },
  }, async (req) => meService.getRisk(selfActor(req)));

  app.get("/career-paths", {
    preHandler: [requirePermission("career_succession:read:self")],
    schema: { response: { 200: MeCareerPathsResponseSchema } },
  }, async (req) => meService.getCareerPaths(selfActor(req)));

  // Personal analytics (F5.1) — own attendance trend + summary KPIs (broad self read).
  app.get("/analytics", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: MeAnalyticsResponseSchema } },
  }, async (req) => meService.getAnalytics(selfActor(req)));

  // Personal approvals (F5.3, track-only) — the caller's own approval requests (approval:read:self, mig 000168).
  app.get("/approvals", {
    preHandler: [requirePermission("approval:read:self")],
    schema: { response: { 200: MeApprovalsResponseSchema } },
  }, async (req) => meService.getApprovals(selfActor(req)));

  app.get("/inbox", {
    preHandler: [requirePermission("notification:read:self")],
    schema: { querystring: MeInboxQuerySchema, response: { 200: MeInboxResponseSchema } },
  }, async (req) => meService.listInbox(selfActor(req), req.query));

  app.patch("/inbox/:notificationId", {
    preHandler: [app.verifyCsrf, requirePermission("notification:mark_read:self")],
    schema: { params: NotificationIdParamSchema, body: PatchMeInboxBodySchema, response: { 200: MeInboxNotificationSchema } },
  }, async (req) => meService.patchInbox(selfActor(req), req.params.notificationId, req.body));

  /**
   * #38 B6 — flusso di avvisi della posta in arrivo (SSE). Sostituisce il sondaggio a 30s.
   *
   * Non manda MAI il contenuto della notifica: manda un segnale, e il client rilegge da
   * `GET /v1/me/inbox`, dove valgono permessi, filtro per tenant e schema. Un canale che
   * trasportasse il contenuto sarebbe una seconda superficie di lettura da proteggere.
   *
   * Lo schema di risposta è volutamente assente: la risposta è un flusso, non un corpo, e
   * la scrittura passa da `reply.raw` — dichiarare uno schema qui farebbe serializzare a
   * Fastify una risposta che non arriverà mai.
   */
  app.get("/inbox/stream", {
    preHandler: [requirePermission("notification:read:self")],
    // Solo per il listino OpenAPI (R6): la risposta e' un flusso SSE che resta aperto; con
    // reply.hijack() Fastify non serializza niente, lo schema qui documenta e non trasforma.
    schema: {
      response: {
        200: {
          description: "Flusso Server-Sent Events delle notifiche personali; resta aperto.",
          content: { "text/event-stream": { schema: z.string() } },
        },
      },
    },
  }, async (req, reply) => {
    const { userId, familyId = null, tenantId } = req.user!;
    const diAzienda = tenantId !== null;

    // Senza hijack Fastify considera la risposta conclusa al ritorno dell'handler e
    // chiude il socket: il client vedrebbe «other side closed» invece del flusso.
    // Da qui in poi il ciclo di vita della risposta è nostro.
    reply.hijack();

    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      // Senza questo, un reverse proxy accumula la risposta in un buffer e il flusso
      // arriva a blocchi o non arriva: è il modo tipico in cui SSE funziona in locale
      // e tace in produzione.
      "x-accel-buffering": "no",
    });
    // Commento iniziale: apre subito il flusso lato client (onopen) invece di lasciarlo
    // in attesa del primo evento reale, che potrebbe non arrivare mai.
    reply.raw.write(": connesso\n\n");

    const send = (event: InboxEvent): void => {
      reply.raw.write(`event: inbox\ndata: ${JSON.stringify({ op: event.op })}\n\n`);
    };
    const unsubscribe = await subscribeInbox(userId, send, req.log);

    // Battito periodico: tiene viva la connessione attraverso proxy e NAT che chiudono
    // le connessioni inattive, e fa accorgere il client di una caduta.
    // Il flusso resta aperto più a lungo del gettone: a ogni battito si guarda se la persona può
    // ancora stare dentro. Un guasto del database non chiude niente: decide il battito dopo.
    const heartbeat = setInterval(() => {
      sessioneConsentita(pool, userId, familyId, diAzienda).then(
        (si) => { if (si) reply.raw.write(": battito\n\n"); else reply.raw.end(); },
        () => reply.raw.write(": battito\n\n"),
      );
    }, INBOX_HEARTBEAT_MS);

    const close = (): void => {
      clearInterval(heartbeat);
      unsubscribe();
    };
    req.raw.on("close", close);
    req.raw.on("error", close);
    // Nessun return di corpo: dopo hijack la risposta resta aperta finché il client
    // non chiude.
  });

  // 3.4 notification center — per-user delivery preferences (self). GET+PATCH both
  // under notification:read:self (self preference management, no separate write perm).
  app.get("/notification-preferences", {
    preHandler: [requirePermission("notification:read:self")],
    schema: { response: { 200: NotificationPreferencesResponseSchema } },
  }, async (req) => meService.getNotificationPreferences(selfActor(req)));

  app.patch("/notification-preferences", {
    preHandler: [app.verifyCsrf, requirePermission("notification:read:self")],
    schema: { body: UpdateNotificationPreferenceBodySchema, response: { 200: NotificationPreferencesResponseSchema } },
  }, async (req) => meService.updateNotificationPreference(selfActor(req), req.body));

  app.get("/kpis", {
    preHandler: [requirePermission("kpi:read:self")],
    schema: { response: { 200: MeKpisResponseSchema } },
  }, async (req) => meService.listKpis(selfActor(req)));

  // #59 F/F5 (ADR-0031, supersedes D-6): the caller's OWN computed scores with
  // evidence — coach framing lives in the web copy, the API is neutral data.
  app.get("/development", {
    preHandler: [requirePermission("insight:read:self")],
    schema: { response: { 200: MeDevelopmentResponseSchema } },
  }, async (req) => meService.getDevelopment(selfActor(req)));

  // #126 (Enzo, 2026-08-04): le predizioni algoritmiche su di me, il modello che le ha
  // prodotte e la data. 468 righe su 156 persone di 158 stavano su di loro senza che
  // potessero vederle.
  app.get("/predictions", {
    preHandler: [requirePermission("insight:read:self")],
    schema: { response: { 200: MePredictionsResponseSchema } },
  }, async (req) => meService.listPredictions(selfActor(req)));

  // #126: solo il lato ALLIEVO. Dal lato mentore la stessa tabella è una classifica fra
  // persone, e quella non è cosa dell'interessato.
  app.get("/mentor-matches", {
    preHandler: [requirePermission("insight:read:self")],
    schema: { response: { 200: MeMentorMatchesResponseSchema } },
  }, async (req) => meService.listMentorMatches(selfActor(req)));

  // Enzo, 2026-08-13: ciò che la persona ha dichiarato di suo pugno, lo può rivedere.
  app.get("/pulse-checks", {
    preHandler: [requirePermission("insight:read:self")],
    schema: { response: { 200: MePulseChecksResponseSchema } },
  }, async (req) => meService.listPulseChecks(selfActor(req)));

  // #99 F5 (S1061) — le tre superfici che I17 pretendeva e non c'erano. Nessun permesso
  // nuovo: si riusano quelli che il ruolo base USER già detiene, come per /mentor-matches.

  // I rapporti di mentoring REALI. Gemella di /mentor-matches, che mostra i suggerimenti:
  // vedere chi si potrebbe avere come mentore senza vedere chi si ha è una mezza verità.
  app.get("/mentorships", {
    preHandler: [requirePermission("insight:read:self")],
    schema: { response: { 200: MeMentorshipsResponseSchema } },
  }, async (req) => meService.listMentorships(selfActor(req)));

  // I processi a cui partecipo: 845 righe che nessun modulo API leggeva (#79).
  app.get("/processes", {
    preHandler: [requirePermission("team:read:self")],
    schema: { response: { 200: MeProcessParticipationsResponseSchema } },
  }, async (req) => meService.listProcessParticipations(selfActor(req)));

  // ADR-0036 §8 (scelta B, 2026-10-27) — chi lavora a un processo che POSSIEDO, in tutte le
  // unità che vi collaborano: nome, posto, unità, ruoli RACI. Il punto d'appoggio è una mia
  // partecipazione OWNER, non un `:userId`: il contratto del modulo resta intatto.
  app.get("/processes/:organizationUnitProcessId/participants", {
    preHandler: [requirePermission("team:read:self")],
    schema: { params: MeOrgUnitProcessIdParamSchema, response: { 200: MeProcessCollaboratorsResponseSchema } },
  }, async (req) => meService.listProcessCollaborators(selfActor(req), req.params.organizationUnitProcessId));

  // ADR-0049 — le attività di un processo che POSSIEDO, con l'unità che le esegue, e i conteggi
  // delle richieste che gli appartengono. Stesso appoggio della rotta dei partecipanti.
  app.get("/processes/:organizationUnitProcessId/activities", {
    preHandler: [requirePermission("team:read:self")],
    schema: { params: MeOrgUnitProcessIdParamSchema, response: { 200: MeProcessActivitiesResponseSchema } },
  }, async (req) => meService.listProcessActivities(selfActor(req), req.params.organizationUnitProcessId));

  // Il punteggio di divario calcolato su di me, con modello e data: la prescrizione che
  // Enzo ha dato per le predizioni il 2026-08-04, applicata a un dato della stessa specie.
  app.get("/skill-gap-scores", {
    preHandler: [requirePermission("gap_analysis:read:self")],
    schema: { response: { 200: MeSkillGapScoresResponseSchema } },
  }, async (req) => meService.listSkillGapScores(selfActor(req)));

  // #99 F6b — le deleghe che mi riguardano, dai due lati (conferite e ricevute). I17: il
  // permesso riusato è `approval:read:self`, che il ruolo base USER detiene — la delega
  // nasce per le approvazioni, quindi è la stessa materia, non un permesso nuovo per comodità.
  // Classe C2 del piano interfaccia sistematica: la rubrica del perimetro (nomi di persone,
  // posizioni, unità) per non mostrare mai un'email o un identificativo al posto di un nome.
  // Solo nomi, gli stessi dell'organigramma: il pavimento è il permesso di sola persona che ha
  // ogni ruolo.
  app.get("/rubrica", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { response: { 200: RubricaResponseSchema } },
  }, async (req) => leggiRubrica(actorFromRequest(req)));

  // Piano organigrammi a blocchi (2026-11-14): l'organigramma vivo di un cliente, con le persone
  // per unità. Gli stessi nomi della rubrica, raccolti per albero: stesso pavimento di permesso.
  app.get("/organigramma", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { querystring: OrganigrammaQuerySchema, response: { 200: OrganigrammaResponseSchema } },
  }, async (req) => organigrammaDi(actorFromRequest(req), req.query));

  // Classe C15: il quadro degli insight di una pagina, sul perimetro di chi guarda (ADR-0027).
  // Conteggi, mai nomi né importi individuali; le lenti sensibili solo per i mandati HR.
  app.get("/quadro", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { querystring: QuadroQuerySchema, response: { 200: QuadroResponseSchema } },
  }, async (req) =>
    leggiQuadro(actorFromRequest(req), areeDa(req.query.aree), (chiave, errore) =>
      req.log.warn({ chiave, err: errore }, "quadro: lente non calcolata"), req.query.lingua));

  // Il percorso di risoluzione di un avviso del quadro (2026-12-02): elementi e azioni eseguibili.
  app.get("/quadro/:chiave/risoluzione", {
    preHandler: [requirePermission("user_profile:read:self")],
    schema: { params: RisoluzioneParamsSchema, querystring: RisoluzioneQuerySchema, response: { 200: RisoluzioneResponseSchema, 404: z.object({ error: z.string() }) } },
  }, async (req, reply) => {
    const r = await leggiRisoluzione(actorFromRequest(req), req.params.chiave, req.query.lingua ?? "it");
    if (!r) return reply.code(404).send({ error: "avviso_sconosciuto" });
    return r;
  });

  app.get("/delegations", {
    preHandler: [requirePermission("approval:read:self")],
    schema: { response: { 200: MeDelegationsResponseSchema } },
  }, async (req) => delegationsService.listMine(actorFromRequest(req)));

  // ADR-0051 — la delega di CATENA dall'area personale. Il pavimento è lo stesso permesso di
  // sola persona (`approval:read:self`, del ruolo base USER): il diritto di delegare non viene da
  // un ruolo ma dall'essere capo, e lo misura il servizio con la catena (§1, §4). Chi non ha
  // nessuno nella catena riceve un elenco vuoto di candidati e un 422 se prova a delegare.
  app.get("/delegations/candidates", {
    preHandler: [requirePermission("approval:read:self")],
    schema: { response: { 200: DelegationCandidatesResponseSchema } },
  }, async (req) => delegationsService.candidates(actorFromRequest(req)));

  app.get("/delegations/proposals", {
    preHandler: [requirePermission("approval:read:self")],
    schema: { response: { 200: DelegationProposalsResponseSchema } },
  }, async (req) => delegationsService.proposals(actorFromRequest(req)));

  app.post("/delegations", {
    preHandler: [app.verifyCsrf, requirePermission("approval:read:self")],
    schema: { body: CreateMyDelegationBodySchema, response: { 201: DelegationSchema } },
  }, async (req, reply) => {
    const creata = await delegationsService.createMine(actorFromRequest(req), req.body);
    return reply.code(201).send(creata);
  });

  app.post("/delegations/:id/revoke", {
    preHandler: [app.verifyCsrf, requirePermission("approval:read:self")],
    schema: { params: DelegationIdParamSchema, body: RevokeDelegationBodySchema, response: { 200: DelegationSchema } },
  }, async (req) => delegationsService.revokeMine(actorFromRequest(req), req.params.id, req.body.reason ?? null));

  // §3 e §5 — la casella del delegato e la decisione «per conto di». Non serve `approval:decide`:
  // il titolo è la delega, e ogni sua condizione si ri-verifica dentro la transazione.
  app.get("/delegations/approvals", {
    preHandler: [requirePermission("approval:read:self")],
    schema: { response: { 200: DelegatedApprovalsResponseSchema } },
  }, async (req) => delegationsService.delegatedApprovals(actorFromRequest(req)));

  app.post("/delegations/approvals/:requestId/steps/:stepId/decide", {
    preHandler: [app.verifyCsrf, requirePermission("approval:read:self")],
    schema: { params: DelegatedApprovalParamsSchema, body: DecideApprovalStepBodySchema, response: { 200: ApprovalStepSchema } },
  }, async (req) => delegationsService.decideOnBehalf(
    actorFromRequest(req), req.params.requestId, req.params.stepId, req.body,
  ));

  app.get("/certifications", {
    preHandler: [requirePermission("certification:read:self")],
    schema: { response: { 200: MeCertificationsResponseSchema } },
  }, async (req) => meService.listCertifications(selfActor(req)));

  app.post("/certifications", {
    preHandler: [app.verifyCsrf, requirePermission("certification:upload:self")],
    schema: { body: CreateMeCertificationBodySchema, response: { 201: MeCertificationSchema } },
  }, async (req, reply) => {
    const c = await meService.addCertification(selfActor(req), req.body);
    reply.code(201).send(c);
  });

  app.get("/documents", {
    preHandler: [requirePermission("document:read:self")],
    schema: { response: { 200: MeDocumentsResponseSchema } },
  }, async (req) => meService.listDocuments(selfActor(req)));

  // UI preferences (WS-4 P1) — theme + locale, server source-of-truth. Self-scoped; GET returns
  // the brand defaults if no row exists yet, PATCH upserts (CSRF-protected state change).
  app.get("/preferences", {
    preHandler: [requirePermission("me:preferences:read")],
    schema: { response: { 200: UserPreferenceSchema } },
  }, async (req) => meService.getPreferences(selfActor(req)));

  app.patch("/preferences", {
    preHandler: [app.verifyCsrf, requirePermission("me:preferences:update")],
    schema: { body: UpdateUserPreferenceBodySchema, response: { 200: UserPreferenceSchema } },
  }, async (req) => meService.updatePreferences(selfActor(req), req.body));

  // "My team" (WS-4 R1b) — the caller's own teams (lead + member), with members. Self-scoped
  // (reflects the caller); delegates to the teams service, which owns the team data + scope axis.
  app.get("/team", {
    preHandler: [requirePermission("team:read:self")],
    schema: { response: { 200: MyTeamsResponseSchema } },
  }, async (req) => {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    return teamsService.myTeams({
      userId: req.user.userId,
      tenantId: req.user.tenantId,
      roles: req.user.roles,
    });
  });

  // ESS knowledge base (cap④ CMS P2) — published, tenant-scoped content the caller can read.
  // Self-scoped (own tenant); delegates to the content service, which owns the table + the
  // published-only/effective-window filter. Drafts are never visible here.
  app.get("/content", {
    preHandler: [requirePermission("me:content:read")],
    schema: { querystring: MeContentFilterSchema, response: { 200: ContentDocumentListResponseSchema } },
  }, async (req) => contentService.listPublishedForMe(actorFromRequest(req), req.query));

  app.get("/content/:id", {
    preHandler: [requirePermission("me:content:read")],
    schema: { params: ContentIdParamSchema, response: { 200: ContentDocumentDetailResponseSchema } },
  }, async (req) => contentService.getPublishedForMe(actorFromRequest(req), req.params.id));

  // ESS media serve (cap④ CMS P3 close, S982): the media of PUBLISHED documents
  // in the caller's tenant. Same blob store as the admin surface; the guard is
  // published-only (drafts / cross-tenant -> 404, no leak). Read-only — no
  // multipart, no CSRF. me:content:read covers it ("media is part of the
  // document", mig 000105).
  const meMediaService = createMediaService(new LocalDiskStore(env.MEDIA_STORAGE_DIR));
  const meTenant = (req: FastifyRequest): string => {
    const { tenantId } = selfActor(req);
    if (!tenantId) throw new ForbiddenError("ESS content requires a tenant context", "TENANT_REQUIRED");
    return tenantId;
  };

  app.get("/content/:id/media", {
    preHandler: [requirePermission("me:content:read")],
    schema: { params: ContentMediaDocParamSchema, response: { 200: ListContentMediaResponseSchema } },
  }, async (req) => meMediaService.listForPublishedDocument(meTenant(req), req.params.id, actorFromRequest(req)));

  // Binary stream — no zod response schema (passthrough). Images are served
  // INLINE (handbook embeds render them); everything else stays attachment.
  // nosniff kept; the upload mime-allowlist excludes SVG, so inline is safe.
  app.get("/content/media/:mediaId", {
    preHandler: [requirePermission("me:content:read")],
    schema: {
      params: ContentMediaIdParamSchema,
      // Per il listino OpenAPI (R6): il corpo e' il file col SUO mime (immagine inline, il resto
      // allegato); il flusso passa da reply.send(stream), che Fastify non serializza.
      response: {
        200: {
          description: "Il media pubblicato, servito col proprio content-type e content-disposition.",
          // z.unknown(): il tipo del provider deve accettare uno stream Node in reply.send.
          content: { "application/octet-stream": { schema: z.unknown() } },
        },
      },
    },
  }, async (req, reply) => {
    const { row, stream } = await meMediaService.resolveForDownloadPublished(
      meTenant(req),
      req.params.mediaId,
      actorFromRequest(req),
    );
    const safeName = row.filename.replace(/[^\w.\- ]+/g, "_");
    const disposition = row.mime.startsWith("image/") ? "inline" : "attachment";
    reply
      .header("content-type", row.mime)
      .header("content-length", String(row.sizeBytes))
      .header("content-disposition", `${disposition}; filename="${safeName}"`)
      .header("x-content-type-options", "nosniff");
    return reply.send(stream);
  });

  // Session management (MVP-4 §2.5) — list + revoke the caller's own refresh-token families.
  // me:sessions:manage (granted to all roles). The "current" family is flagged client-side via
  // GET /v1/auth/sessions/current (the refresh cookie is not sent to /v1/me/*).
  app.get("/security/sessions", {
    preHandler: [requirePermission("me:sessions:manage")],
    schema: { response: { 200: ListActiveSessionsResponseSchema } },
  }, async (req) => meService.listSessions(selfActor(req)));

  app.delete("/security/sessions/:familyId", {
    preHandler: [app.verifyCsrf, requirePermission("me:sessions:manage")],
    schema: { params: RevokeSessionParamsSchema, response: { 200: RevokeSessionResponseSchema } },
  }, async (req) => {
    await meService.revokeSession(selfActor(req), req.params.familyId);
    return { revoked: true as const };
  });

  app.post("/security/sessions/revoke-others", {
    preHandler: [app.verifyCsrf, requirePermission("me:sessions:manage")],
    schema: { body: RevokeOtherSessionsBodySchema, response: { 200: RevokeOtherSessionsResponseSchema } },
  }, async (req) => meService.revokeOtherSessions(selfActor(req), req.body.currentFamilyId));

  // D-14 F3/F4 — GDPR self-service (I17 floor): Art. 15/20 export of one's OWN
  // data + append-only consent ledger. POST for the export: it writes the
  // sys_gdpr_requests accountability row.
  app.post("/gdpr/export", {
    preHandler: [app.verifyCsrf, requirePermission("gdpr:export:self")],
    schema: { response: { 200: GdprExportBundleSchema } },
  }, async (req) => {
    // full ActorContext (typed roles) — the gdpr service tenant-guard is a
    // no-op for self, but the signature wants the shared actor shape.
    const a = actorFromRequest(req);
    return gdprService.exportSubject(a, a.userId);
  });

  app.get("/consents", {
    preHandler: [requirePermission("consent:manage:self")],
    schema: { response: { 200: ConsentStateResponseSchema } },
  }, async (req) => meService.consentState(selfActor(req)));

  app.post("/consents", {
    preHandler: [app.verifyCsrf, requirePermission("consent:manage:self")],
    schema: { body: ConsentEventBodySchema, response: { 200: ConsentEventResponseSchema } },
  }, async (req) => meService.recordConsent(selfActor(req), req.body));
};
