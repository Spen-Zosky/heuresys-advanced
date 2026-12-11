/**
 * apps/api/src/modules/me/repository.ts
 * All queries are scoped to a single user_id supplied by the caller —
 * the route layer derives it from req.user.userId and never accepts it
 * from URL params or body.
 */
import type { Pool, PoolClient } from "pg";
import type {
  MeProfile, MeProfileFull, MeContract, MePaySlip, MePerformanceReview, MeAttendanceResponse, UpdateMeProfileBody,
  MeGoal, MeRiskResponse, MeCareerPathsResponse, MeAnalyticsResponse, MeApprovalsResponse,
  MeSkillEvidenceSchema, CreateMeSelfAssessmentBody, MeSkillPossession,
  CreateMeEnrollmentBody, CreateMeCareerTargetBody,
  MeInboxQuery, PatchMeInboxBody,
  MeKpiTarget, MeCertification, CreateMeCertificationBody, MeDocument,
  MeMentorship, MeProcessParticipation, MeProcessCollaborator, MeProcessActivity, MeProcessRequestCount, MeSkillGapScore,
  UserPreference, UpdateUserPreferenceBody,
  CareerCandidateReason, MeCareerCandidatesResponse, MeLearningCandidatesResponse, MeSkillCandidatesResponse,
} from "@heuresys/shared";
import { ME_PREFERENCE_DEFAULTS } from "@heuresys/shared";
import type { z } from "zod";
import { toDateOnly } from "../../lib/date-only.js";
import type { DataClass } from "../../lib/scope/data-classes.js";
import { normalizzaCompetenze } from "../learning-gaps/repository.js";
import { CRESCITA_SQL, GUIDA_CARRIERA_SQL, MIA_POSIZIONE_SQL } from "../../lib/carriera/crescita.js";
import { PARTECIPANTI_OGGI_SQL } from "../../lib/scope/functional.js";
import { messaggioDellAvviso } from "../../lib/notifications/messaggi.js";

export type DbConnector = Pool | PoolClient;
type SkillEvidence = z.infer<typeof MeSkillEvidenceSchema>;

/* --- UI interfaces registry (U1) -------------------------------------- */

export interface UiInterfaceRow {
  code: string;
  label: string;
  route: string;
  icon: string | null;
  sidebarGroup: string;
  perspective: string;
  requiredResource: string | null;
  requiredAction: string | null;
  requiresAdmin: boolean;
  order: number;
  /** false = pagina assorbita come scheda (S1009): fuori dal menu, rotta ancora viva. */
  isActive: boolean;
  /**
   * Le classi di dato che questa voce espone (#99 F7, mig. `000315`).
   *
   * Vuoto = «questa pagina non espone dati di persona» — cataloghi, blueprint, processi,
   * strutture — ed e' un'affermazione, non un'omissione: M1 non ha voce in capitolo e
   * decide il solo RBAC. Le voci dell'area personale sono vuote apposta (I17).
   */
  dataClasses: DataClass[];
  /**
   * Il sottoinsieme di `dataClasses` che il tenant apre a chiunque (#193, mig. `000317`).
   *
   * Oggi una sola: `ORG_CHART`/`PERSONAL`. L'organigramma mostra persone — e lo dichiara,
   * altrimenti mentirebbe — ma quel dato e' la **rubrica aziendale**, e per decisione di
   * Enzo del 2026-08-16 resta visibile a chiunque lavori in azienda. Senza questo, M1 la
   * toglierebbe a 117 utenti su 161.
   */
  dataClassesOpenToTenant: DataClass[];
}

/** All sidebar interfaces of the DB-driven registry, active and absorbed (S1009: an absorbed
 *  page leaves the sidebar with is_active=false but keeps its route as a tab). Visibility/gating
 *  is applied in the service layer; the sidebar shows only active rows, the page guard (S-1)
 *  uses all of them. */
export async function loadInterfaces(q: DbConnector): Promise<UiInterfaceRow[]> {
  const res = await q.query<UiInterfaceRow>(
    `SELECT ui_interface_code              AS code,
            ui_interface_label             AS label,
            ui_interface_route             AS route,
            ui_interface_icon              AS icon,
            ui_interface_sidebar_group     AS "sidebarGroup",
            ui_interface_perspective       AS perspective,
            ui_interface_required_resource AS "requiredResource",
            ui_interface_required_action   AS "requiredAction",
            ui_interface_requires_admin    AS "requiresAdmin",
            ui_interface_order             AS "order",
            ui_interface_is_active         AS "isActive",
            -- #99 F7: le classi dichiarate dalla 000315. Il COALESCE a '{}' c'e' perche' una
            -- voce senza dichiarazioni deve arrivare come lista VUOTA, non come NULL: e' la
            -- differenza fra «non espone dati di persona» e «non lo sappiamo», e la seconda
            -- non deve esistere.
            COALESCE((SELECT array_agg(dc.data_class ORDER BY dc.data_class)
                        FROM sys.sys_ui_interface_data_classes dc
                       WHERE dc.ui_interface_id = i.ui_interface_id), '{}') AS "dataClasses",
            -- #193 (mig. 000317): le classi che la voce espone MA che sono aperte a chiunque
            -- lavori nel tenant — dato di livello rubrica aziendale. Arrivano SEPARATE, non
            -- sottratte dalle altre: dataClasses deve continuare a dire la verita' su cosa
            -- la pagina mostra. E' il servizio a decidere che M1 non le filtra, e lo fa in un
            -- punto solo e leggibile.
            COALESCE((SELECT array_agg(dc.data_class ORDER BY dc.data_class)
                        FROM sys.sys_ui_interface_data_classes dc
                       WHERE dc.ui_interface_id = i.ui_interface_id
                         AND dc.data_class_open_to_tenant), '{}') AS "dataClassesOpenToTenant"
       FROM sys.sys_ui_interfaces i
      ORDER BY ui_interface_order, ui_interface_code`,
  );
  return res.rows;
}

/* --- profile --------------------------------------------------------- */

interface UserRow {
  user_id: string; user_tenant_id: string | null; user_email: string;
  user_display_name: string | null; user_locale: string | null;
  user_timezone: string | null;
}

interface ProfileRow {
  user_profile_bio: string | null;
  user_profile_picture_uri: string | null;
  user_profile_phone: string | null;
  user_profile_linkedin_uri: string | null;
  user_profile_contact_prefs: Record<string, unknown>;
  user_profile_metadata: Record<string, unknown>;
  created_at: Date; updated_at: Date;
}

export async function loadProfile(q: DbConnector, userId: string, roles: string[]): Promise<MeProfile | null> {
  const userRes = await q.query<UserRow>(
    `SELECT user_id, user_tenant_id, user_email, user_display_name,
            user_locale, user_timezone
       FROM sys.sys_users WHERE user_id = $1`, [userId],
  );
  const u = userRes.rows[0];
  if (!u) return null;
  const profRes = await q.query<ProfileRow>(
    `SELECT user_profile_bio, user_profile_picture_uri, user_profile_phone,
            user_profile_linkedin_uri, user_profile_contact_prefs,
            user_profile_metadata, created_at, updated_at
       FROM sys.sys_user_profiles WHERE user_profile_user_id = $1`, [userId],
  );
  const p = profRes.rows[0];
  const now = new Date().toISOString();
  return {
    userId: u.user_id,
    tenantId: u.user_tenant_id,
    email: u.user_email,
    displayName: u.user_display_name,
    locale: u.user_locale,
    timezone: u.user_timezone,
    roles,
    bio: p?.user_profile_bio ?? null,
    pictureUri: p?.user_profile_picture_uri ?? null,
    phone: p?.user_profile_phone ?? null,
    linkedinUri: p?.user_profile_linkedin_uri ?? null,
    contactPrefs: p?.user_profile_contact_prefs ?? {},
    metadata: p?.user_profile_metadata ?? {},
    createdAt: p?.created_at?.toISOString() ?? now,
    updatedAt: p?.updated_at?.toISOString() ?? now,
  };
}

export async function upsertProfile(
  q: DbConnector, userId: string, tenantId: string | null, patch: UpdateMeProfileBody,
): Promise<void> {
  if (patch.displayName !== undefined || patch.locale !== undefined || patch.timezone !== undefined) {
    const sets: string[] = []; const params: unknown[] = [];
    const add = (col: string, v: unknown) => { params.push(v); sets.push(`${col} = $${params.length}`); };
    if (patch.displayName !== undefined) add("user_display_name", patch.displayName);
    if (patch.locale !== undefined) add("user_locale", patch.locale);
    if (patch.timezone !== undefined) add("user_timezone", patch.timezone);
    sets.push("updated_at = now()");
    params.push(userId);
    await q.query(`UPDATE sys.sys_users SET ${sets.join(", ")} WHERE user_id = $${params.length}`, params);
  }
  if (!tenantId) return;
  await q.query(
    `INSERT INTO sys.sys_user_profiles (
        user_profile_user_id, user_profile_tenant_id, user_profile_bio,
        user_profile_picture_uri, user_profile_phone, user_profile_linkedin_uri,
        user_profile_contact_prefs, created_by, updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $1, $1)
      ON CONFLICT (user_profile_user_id) DO UPDATE SET
        user_profile_bio = COALESCE(EXCLUDED.user_profile_bio, sys.sys_user_profiles.user_profile_bio),
        user_profile_picture_uri = COALESCE(EXCLUDED.user_profile_picture_uri, sys.sys_user_profiles.user_profile_picture_uri),
        user_profile_phone = COALESCE(EXCLUDED.user_profile_phone, sys.sys_user_profiles.user_profile_phone),
        user_profile_linkedin_uri = COALESCE(EXCLUDED.user_profile_linkedin_uri, sys.sys_user_profiles.user_profile_linkedin_uri),
        user_profile_contact_prefs = CASE WHEN $8::boolean THEN EXCLUDED.user_profile_contact_prefs ELSE sys.sys_user_profiles.user_profile_contact_prefs END,
        updated_at = now(),
        updated_by = $1`,
    [
      userId, tenantId,
      patch.bio ?? null, patch.pictureUri ?? null,
      patch.phone ?? null, patch.linkedinUri ?? null,
      JSON.stringify(patch.contactPrefs ?? {}),
      patch.contactPrefs !== undefined,
    ],
  );
}

/* --- extended profile (full aggregate — anagraphic satellites, mig 000164) -- */

export async function loadProfileFull(q: DbConnector, userId: string, roles: string[]): Promise<MeProfileFull | null> {
  const userRes = await q.query<{
    user_id: string; user_email: string; user_display_name: string | null;
    user_first_name: string | null; user_last_name: string | null;
  }>(
    `SELECT user_id, user_email, user_display_name, user_first_name, user_last_name
       FROM sys.sys_users WHERE user_id = $1`, [userId],
  );
  const u = userRes.rows[0];
  if (!u) return null;

  const [demoRes, docsRes, addrRes, famRes, eduRes, bankRes, empRes, orgRes] = await Promise.all([
    q.query<{
      middle_name: string | null; birth_date: string | null; birth_place: string | null;
      gender: string | null; nationality: string | null; marital_status: string | null; tax_id: string | null;
      phone_mobile: string | null; phone_home: string | null; personal_email: string | null;
      emergency_name: string | null; emergency_phone: string | null; emergency_relationship: string | null;
    }>(
      `SELECT user_demographics_middle_name AS middle_name,
              to_char(user_demographics_birth_date,'YYYY-MM-DD') AS birth_date,
              user_demographics_birth_place AS birth_place,
              user_demographics_gender AS gender,
              user_demographics_nationality AS nationality,
              user_demographics_marital_status AS marital_status,
              user_demographics_tax_id AS tax_id,
              user_demographics_phone_mobile AS phone_mobile,
              user_demographics_phone_home AS phone_home,
              user_demographics_personal_email AS personal_email,
              user_demographics_emergency_name AS emergency_name,
              user_demographics_emergency_phone AS emergency_phone,
              user_demographics_emergency_relationship AS emergency_relationship
         FROM sys.sys_user_demographics WHERE user_demographics_user_id = $1`, [userId]),
    q.query<{ kind: string; number: string; expiry_date: string | null; origine_dato: string }>(
      `SELECT user_identity_document_kind AS kind, user_identity_document_number AS number,
              to_char(user_identity_document_expiry_date,'YYYY-MM-DD') AS expiry_date, origine_dato
         FROM sys.sys_user_identity_documents WHERE user_identity_document_user_id = $1
        ORDER BY user_identity_document_kind`, [userId]),
    q.query<{ kind: string; street: string | null; city: string | null; postal_code: string | null; country: string | null; region: string | null }>(
      `SELECT user_address_kind AS kind, user_address_street AS street, user_address_city AS city,
              user_address_postal_code AS postal_code, user_address_country AS country, user_address_region AS region
         FROM sys.sys_user_addresses WHERE user_address_user_id = $1
        ORDER BY user_address_is_primary DESC, user_address_kind`, [userId]),
    q.query<{ first_name: string | null; last_name: string | null; relationship: string | null; birth_date: string | null; gender: string | null; is_dependent: boolean }>(
      `SELECT user_family_member_first_name AS first_name, user_family_member_last_name AS last_name,
              user_family_member_relationship AS relationship,
              to_char(user_family_member_birth_date,'YYYY-MM-DD') AS birth_date,
              user_family_member_gender AS gender, user_family_member_is_dependent AS is_dependent
         FROM sys.sys_user_family_members WHERE user_family_member_user_id = $1
        ORDER BY user_family_member_birth_date NULLS LAST`, [userId]),
    q.query<{ degree: string; institution: string; field_of_study: string | null; start_date: string | null; end_date: string | null; grade: string | null }>(
      `SELECT user_education_degree AS degree, user_education_institution AS institution,
              user_education_field_of_study AS field_of_study,
              to_char(user_education_start_date,'YYYY-MM-DD') AS start_date,
              to_char(user_education_end_date,'YYYY-MM-DD') AS end_date,
              user_education_grade AS grade
         FROM sys.sys_user_education_records WHERE user_education_record_user_id = $1
        ORDER BY user_education_end_date DESC NULLS LAST`, [userId]),
    q.query<{ iban: string | null; swift_bic: string | null; bank_name: string | null; account_number: string | null }>(
      `SELECT user_bank_iban AS iban, user_bank_swift_bic AS swift_bic,
              user_bank_bank_name AS bank_name, user_bank_account_number AS account_number
         FROM sys.sys_user_bank_details WHERE user_bank_user_id = $1`, [userId]),
    q.query<{
      salary: string | null; currency: string | null; pay_scale_area: string | null; pay_scale_type: string | null;
      pay_scale_group: string | null; pay_scale_level: string | null; pay_periods_per_year: number | null; work_schedule_pct: string | null;
      pernr: string | null; company_code: string | null; personnel_area: string | null; personnel_subarea: string | null;
      hire_date: string | null; seniority_date: string | null; probation_end_date: string | null; contract_end_date: string | null;
      termination_date: string | null; termination_reason: string | null; status: string | null;
    }>(
      `SELECT user_employment_salary AS salary, user_employment_currency AS currency,
              user_employment_pay_scale_area AS pay_scale_area, user_employment_pay_scale_type AS pay_scale_type,
              user_employment_pay_scale_group AS pay_scale_group, user_employment_pay_scale_level AS pay_scale_level,
              user_employment_pay_periods_per_year AS pay_periods_per_year, user_employment_work_schedule_pct AS work_schedule_pct,
              user_employment_pernr AS pernr, user_employment_company_code AS company_code,
              user_employment_personnel_area AS personnel_area, user_employment_personnel_subarea AS personnel_subarea,
              to_char(user_employment_hire_date,'YYYY-MM-DD') AS hire_date,
              to_char(user_employment_seniority_date,'YYYY-MM-DD') AS seniority_date,
              to_char(user_employment_probation_end_date,'YYYY-MM-DD') AS probation_end_date,
              to_char(user_employment_contract_end_date,'YYYY-MM-DD') AS contract_end_date,
              to_char(user_employment_termination_date,'YYYY-MM-DD') AS termination_date,
              user_employment_termination_reason AS termination_reason, user_employment_status AS status
         FROM sys.sys_user_employment WHERE user_employment_user_id = $1`, [userId]),
    q.query<{ position_code: string | null; position_title: string | null; org_unit_name: string | null; manager_name: string | null }>(
      `SELECT p.position_code, p.position_title,
              ou.organization_unit_name AS org_unit_name,
              COALESCE(
                -- il responsabile e' chi TIENE la posizione di destinazione (I1: titolare e
                -- proprietario sono distinti); il proprietario resta come ripiego.
                (SELECT (tu.user_last_name || ', ' || tu.user_first_name)
                   FROM sys.sys_user_position_assignments ta
                   JOIN sys.sys_users tu ON tu.user_id = ta.user_position_assignment_user_id
                  WHERE ta.user_position_assignment_position_id = p.position_reports_to_position_id
                    AND ta.user_position_assignment_kind = 'PRIMARY'
                    AND ta.user_position_assignment_status = 'ACTIVE'
                  ORDER BY ta.user_position_assignment_start_date DESC NULLS LAST
                  LIMIT 1),
                mu.user_last_name || ', ' || mu.user_first_name) AS manager_name
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
         LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
         LEFT JOIN sys.sys_positions mp ON mp.position_id = p.position_reports_to_position_id
         -- Il responsabile è il TITOLARE della posizione a cui si riporta (incarico PRIMARY ACTIVE),
         -- non il suo proprietario (I1: proprietario e titolare sono distinti). Il 15/11/2026, con il
         -- proprietario, 126 persone su 161 vedevano «Responsabile: —» (rilievo forense D2-01).
         -- Il proprietario resta come ripiego, per la posizione superiore scoperta.
         LEFT JOIN LATERAL (
               SELECT ma.user_position_assignment_user_id AS user_id
                 FROM sys.sys_user_position_assignments ma
                WHERE ma.user_position_assignment_position_id = mp.position_id
                  AND ma.user_position_assignment_status = 'ACTIVE'
                ORDER BY (ma.user_position_assignment_kind = 'PRIMARY') DESC,
                         ma.user_position_assignment_start_date DESC NULLS LAST, ma.user_position_assignment_user_id
                LIMIT 1
         ) mt ON true
         LEFT JOIN sys.sys_users mu ON mu.user_id = coalesce(mt.user_id, mp.position_owner_user_id)
        WHERE a.user_position_assignment_user_id = $1
          AND a.user_position_assignment_kind = 'PRIMARY'
          -- come sopra: l'ordinamento da solo non basta, un incarico chiuso di
          -- recente vincerebbe su quello in corso.
          AND a.user_position_assignment_status = 'ACTIVE'
        ORDER BY a.user_position_assignment_start_date DESC NULLS LAST
        LIMIT 1`, [userId]),
  ]);

  const d = demoRes.rows[0];
  const bank = bankRes.rows[0];
  const emp = empRes.rows[0];
  const org = orgRes.rows[0];
  const num = (v: string | null | undefined): number | null => (v == null ? null : Number(v));

  return {
    userId: u.user_id,
    displayName: u.user_display_name,
    email: u.user_email,
    identity: {
      firstName: u.user_first_name, lastName: u.user_last_name,
      middleName: d?.middle_name ?? null, birthDate: d?.birth_date ?? null, birthPlace: d?.birth_place ?? null,
      gender: d?.gender ?? null, nationality: d?.nationality ?? null,
      maritalStatus: d?.marital_status ?? null, taxId: d?.tax_id ?? null,
    },
    documents: docsRes.rows.map((r) => ({ kind: r.kind, number: r.number, expiryDate: r.expiry_date, origineDato: r.origine_dato })),
    addresses: addrRes.rows.map((r) => ({
      kind: r.kind, street: r.street, city: r.city, postalCode: r.postal_code, country: r.country, region: r.region,
    })),
    contacts: {
      phoneMobile: d?.phone_mobile ?? null, phoneHome: d?.phone_home ?? null, personalEmail: d?.personal_email ?? null,
    },
    emergency: {
      name: d?.emergency_name ?? null, phone: d?.emergency_phone ?? null, relationship: d?.emergency_relationship ?? null,
    },
    family: famRes.rows.map((r) => ({
      firstName: r.first_name, lastName: r.last_name, relationship: r.relationship,
      birthDate: r.birth_date, gender: r.gender, isDependent: r.is_dependent,
    })),
    education: eduRes.rows.map((r) => ({
      degree: r.degree, institution: r.institution, fieldOfStudy: r.field_of_study,
      startDate: r.start_date, endDate: r.end_date, grade: r.grade,
    })),
    banking: bank
      ? { iban: bank.iban, swiftBic: bank.swift_bic, bankName: bank.bank_name, accountNumber: bank.account_number }
      : null,
    organization: {
      jobTitle: org?.position_title ?? null,
      department: org?.org_unit_name ?? null,
      orgUnit: org?.org_unit_name ?? null,
      location: null,
      costCenter: null,
      managerName: org?.manager_name ?? null,
      positionCode: org?.position_code ?? null,
      positionTitle: org?.position_title ?? null,
    },
    employment: emp
      ? {
          salary: num(emp.salary), currency: emp.currency,
          payScaleArea: emp.pay_scale_area, payScaleType: emp.pay_scale_type,
          payScaleGroup: emp.pay_scale_group, payScaleLevel: emp.pay_scale_level,
          payPeriodsPerYear: emp.pay_periods_per_year, workSchedulePct: num(emp.work_schedule_pct),
          pernr: emp.pernr, companyCode: emp.company_code,
          personnelArea: emp.personnel_area, personnelSubarea: emp.personnel_subarea,
          hireDate: emp.hire_date, seniorityDate: emp.seniority_date,
          probationEndDate: emp.probation_end_date, contractEndDate: emp.contract_end_date,
          terminationDate: emp.termination_date, terminationReason: emp.termination_reason, status: emp.status,
        }
      : null,
    auth: { username: u.user_email, roles, lastLogin: null },
  };
}

/* --- contracts (S1010 F2, mig 000165) -------------------------------- */

export async function loadContracts(q: DbConnector, userId: string): Promise<MeContract[]> {
  const res = await q.query<{
    type: string | null; code: string | null; start_date: string | null; end_date: string | null;
    probation_end_date: string | null; ccnl_type: string | null; ccnl_level: string | null;
    gross_annual_salary: string | null; currency: string | null; salary_type: string | null;
    payment_frequency: string | null; work_hours_weekly: string | null; work_schedule_type: string | null;
    part_time_percentage: string | null; job_title: string | null; status: string | null;
    termination_date: string | null; termination_reason: string | null; notes: string | null;
    origine_dato: string;
  }>(
    `SELECT user_contract_type AS type, user_contract_code AS code,
            to_char(user_contract_start_date,'YYYY-MM-DD') AS start_date,
            to_char(user_contract_end_date,'YYYY-MM-DD') AS end_date,
            to_char(user_contract_probation_end_date,'YYYY-MM-DD') AS probation_end_date,
            user_contract_ccnl_type AS ccnl_type, user_contract_ccnl_level AS ccnl_level,
            user_contract_gross_annual_salary AS gross_annual_salary, user_contract_currency AS currency,
            user_contract_salary_type AS salary_type, user_contract_payment_frequency AS payment_frequency,
            user_contract_work_hours_weekly AS work_hours_weekly, user_contract_work_schedule_type AS work_schedule_type,
            user_contract_part_time_percentage AS part_time_percentage, user_contract_job_title AS job_title,
            user_contract_status AS status,
            to_char(user_contract_termination_date,'YYYY-MM-DD') AS termination_date,
            user_contract_termination_reason AS termination_reason, user_contract_notes AS notes, origine_dato
       FROM sys.sys_user_contracts WHERE user_contract_user_id = $1
      ORDER BY user_contract_start_date DESC NULLS LAST`, [userId],
  );
  const num = (v: string | null): number | null => (v == null ? null : Number(v));
  return res.rows.map((r) => ({
    type: r.type, code: r.code, startDate: r.start_date, endDate: r.end_date, probationEndDate: r.probation_end_date,
    ccnlType: r.ccnl_type, ccnlLevel: r.ccnl_level, grossAnnualSalary: num(r.gross_annual_salary), currency: r.currency,
    salaryType: r.salary_type, paymentFrequency: r.payment_frequency, workHoursWeekly: num(r.work_hours_weekly),
    workScheduleType: r.work_schedule_type, partTimePercentage: num(r.part_time_percentage), jobTitle: r.job_title,
    status: r.status, terminationDate: r.termination_date, terminationReason: r.termination_reason, notes: r.notes,
    origineDato: r.origine_dato,
  }));
}

/* --- pay-slips (S1011 F4, mig 000167) -------------------------------- */

export async function loadPaySlips(q: DbConnector, userId: string): Promise<MePaySlip[]> {
  const res = await q.query<{
    period: string | null; period_start: string | null; period_end: string | null;
    gross_pay: string | null; net_pay: string | null; deductions: Record<string, number> | null;
    payment_date: string | null; status: string | null; currency: string | null; origine_dato: string;
  }>(
    // F-1 (piano interfacce, 2026-11-04): la busta non porta una valuta sua; e' pagata nella
    // valuta del rapporto di lavoro, che la pagina usa invece di scrivere EUR a mano.
    `SELECT user_pay_slip_period AS period,
            to_char(user_pay_slip_period_start,'YYYY-MM-DD') AS period_start,
            to_char(user_pay_slip_period_end,'YYYY-MM-DD') AS period_end,
            user_pay_slip_gross_pay AS gross_pay, user_pay_slip_net_pay AS net_pay,
            user_pay_slip_deductions AS deductions,
            to_char(user_pay_slip_payment_date,'YYYY-MM-DD') AS payment_date,
            user_pay_slip_status AS status, origine_dato,
            (SELECT e.user_employment_currency FROM sys.sys_user_employment e
              WHERE e.user_employment_user_id = $1 LIMIT 1) AS currency
       FROM sys.sys_user_pay_slips WHERE user_pay_slip_user_id = $1
      ORDER BY user_pay_slip_period_start DESC NULLS LAST`, [userId],
  );
  return res.rows.map((r) => ({
    period: r.period, periodStart: r.period_start, periodEnd: r.period_end,
    grossPay: numOrNull(r.gross_pay), netPay: numOrNull(r.net_pay),
    deductions: r.deductions ?? {}, paymentDate: r.payment_date, status: r.status,
    currency: r.currency, origineDato: r.origine_dato,
  }));
}

/* --- performance (S1010 F3a, read-only) ------------------------------ */

export async function loadPerformance(q: DbConnector, userId: string): Promise<MePerformanceReview[]> {
  const res = await q.query<{
    type: string | null; status: string | null; period_start: string | null; period_end: string | null;
    overall_rating: string | null; goal_rating: string | null; competency_rating: string | null;
    potential_rating: string | null; performance_box: number | null; potential_box: number | null;
  }>(
    `SELECT review_type AS type, review_status AS status,
            to_char(review_period_start,'YYYY-MM-DD') AS period_start,
            to_char(review_period_end,'YYYY-MM-DD') AS period_end,
            review_overall_rating AS overall_rating, review_goal_achievement_rating AS goal_rating,
            review_competency_rating AS competency_rating, review_potential_rating AS potential_rating,
            review_performance_box AS performance_box, review_potential_box AS potential_box
       FROM sys.sys_performance_reviews
      WHERE review_subject_user_id = $1
        -- [#92 F5] Solo le valutazioni COMUNICATE. ADR-0036 §5 le elenca fra le quattro
        -- eccezioni al mandato HR e ne fissa il criterio: shared_at OPPURE acknowledged_at.
        -- Una valutazione scritta ma non ancora consegnata non si legge dall'area personale:
        -- sarebbe scavalcare il colloquio in cui gliela si dice. Misurato prima di
        -- correggere: una persona ne vedeva 4 e doveva vederne 2.
        AND (review_shared_at IS NOT NULL OR review_acknowledged_at IS NOT NULL)
      ORDER BY review_period_end DESC NULLS LAST`, [userId],
  );
  const num = (v: string | null): number | null => (v == null ? null : Number(v));
  return res.rows.map((r) => ({
    type: r.type, status: r.status, periodStart: r.period_start, periodEnd: r.period_end,
    overallRating: num(r.overall_rating), goalRating: num(r.goal_rating), competencyRating: num(r.competency_rating),
    potentialRating: r.potential_rating, performanceBox: r.performance_box, potentialBox: r.potential_box,
  }));
}

/* --- attendance (S1010 F3a — consultation of imported data) ---------- */

export async function loadAttendance(q: DbConnector, userId: string): Promise<MeAttendanceResponse> {
  const num = (v: string | null): number | null => (v == null ? null : Number(v));
  const [att, ot, bal] = await Promise.all([
    q.query<{ date: string | null; clock_in: string | null; clock_out: string | null; hours_regular: string | null; hours_overtime: string | null; hours_total: string | null; status: string | null; origine_dato: string }>(
      `SELECT to_char(attendance_date,'YYYY-MM-DD') AS date,
              to_char(attendance_clock_in,'HH24:MI') AS clock_in, to_char(attendance_clock_out,'HH24:MI') AS clock_out,
              attendance_hours_regular AS hours_regular, attendance_hours_overtime AS hours_overtime,
              attendance_hours_total AS hours_total, attendance_status AS status, origine_dato
         FROM sys.sys_attendance WHERE attendance_subject_user_id = $1
        ORDER BY attendance_date DESC LIMIT 30`, [userId]),
    q.query<{ date: string | null; type: string | null; hours: string | null; total_compensation: string | null; status: string | null; origine_dato: string }>(
      `SELECT to_char(overtime_date,'YYYY-MM-DD') AS date, overtime_type AS type, overtime_hours AS hours,
              overtime_total_compensation AS total_compensation, overtime_status AS status, origine_dato
         FROM sys.sys_overtime WHERE overtime_subject_user_id = $1
        ORDER BY overtime_date DESC LIMIT 30`, [userId]),
    q.query<{ leave_type: string | null; year: number | null; total_days: string | null; used_days: string | null; pending_days: string | null; carryover_days: string | null; origine_dato: string }>(
      `SELECT balance_leave_type AS leave_type, balance_year AS year, balance_total_days AS total_days,
              balance_used_days AS used_days, balance_pending_days AS pending_days, balance_carryover_days AS carryover_days,
              origine_dato
         FROM sys.sys_time_off_balances WHERE balance_subject_user_id = $1
        ORDER BY balance_year DESC, balance_leave_type`, [userId]),
  ]);
  return {
    recent: att.rows.map((r) => ({
      date: r.date, clockIn: r.clock_in, clockOut: r.clock_out,
      hoursRegular: num(r.hours_regular), hoursOvertime: num(r.hours_overtime), hoursTotal: num(r.hours_total), status: r.status,
      origineDato: r.origine_dato,
    })),
    overtime: ot.rows.map((r) => ({
      date: r.date, type: r.type, hours: num(r.hours), totalCompensation: num(r.total_compensation), status: r.status,
      origineDato: r.origine_dato,
    })),
    leaveBalances: bal.rows.map((r) => ({
      leaveType: r.leave_type, year: r.year, totalDays: num(r.total_days), usedDays: num(r.used_days),
      pendingDays: num(r.pending_days), carryoverDays: num(r.carryover_days), origineDato: r.origine_dato,
    })),
  };
}

/* --- career sub-tabs (S1011 F3b) ------------------------------------- */

const numOrNull = (v: string | null): number | null => (v == null ? null : Number(v));

/** Obiettivi — the caller's own goals (subject-user backfilled by mig 000166). */
export async function loadMyGoals(q: DbConnector, userId: string): Promise<MeGoal[]> {
  const res = await q.query<{
    goal_id: string;
    title: string | null; description: string | null; type: string | null; category: string | null;
    status: string | null; priority: string | null; progress_percent: string | null; weight: string | null;
    start_date: string | null; due_date: string | null; completed_at: Date | null;
  }>(
    `SELECT goal_id, goal_title AS title, goal_description AS description, goal_type AS type, goal_category AS category,
            goal_status AS status, goal_priority AS priority,
            goal_progress_percent AS progress_percent, goal_weight AS weight,
            to_char(goal_start_date,'YYYY-MM-DD') AS start_date,
            to_char(goal_due_date,'YYYY-MM-DD') AS due_date,
            goal_completed_at AS completed_at
       FROM sys.sys_goals WHERE goal_subject_user_id = $1
      ORDER BY goal_due_date DESC NULLS LAST, goal_title`, [userId],
  );
  return res.rows.map((r) => ({
    goalId: r.goal_id,
    title: r.title, description: r.description, type: r.type, category: r.category,
    status: r.status, priority: r.priority,
    progressPercent: numOrNull(r.progress_percent), weight: numOrNull(r.weight),
    startDate: r.start_date, dueDate: r.due_date,
    completedAt: r.completed_at ? r.completed_at.toISOString() : null,
  }));
}

/** Rischio & Successione — own latest flight-risk + latest succession-readiness per target position. */
export async function loadMyRisk(q: DbConnector, userId: string): Promise<MeRiskResponse> {
  const [fr, sc] = await Promise.all([
    q.query<{ value: string | null; band: string | null; model_version: string | null; computed_at: Date | null }>(
      `SELECT flight_risk_score_value AS value, flight_risk_score_band AS band,
              flight_risk_score_model_version AS model_version, flight_risk_score_computed_at AS computed_at
         FROM sys.sys_flight_risk_scores WHERE flight_risk_score_user_id = $1
        ORDER BY flight_risk_score_computed_at DESC LIMIT 1`, [userId]),
    q.query<{ position_id: string; position_title: string | null; value: string | null; horizon: string | null; model_version: string | null; computed_at: Date | null }>(
      `SELECT DISTINCT ON (s.succession_readiness_score_position_id)
              s.succession_readiness_score_position_id AS position_id, p.position_title,
              s.succession_readiness_score_value AS value, s.succession_readiness_score_horizon AS horizon,
              s.succession_readiness_score_model_version AS model_version,
              s.succession_readiness_score_computed_at AS computed_at
         FROM sys.sys_succession_readiness_scores s
         LEFT JOIN sys.sys_positions p ON p.position_id = s.succession_readiness_score_position_id
        WHERE s.succession_readiness_score_user_id = $1
        ORDER BY s.succession_readiness_score_position_id, s.succession_readiness_score_computed_at DESC`, [userId]),
  ]);
  const frRow = fr.rows[0];
  return {
    flightRisk: frRow
      ? { value: numOrNull(frRow.value), band: frRow.band, modelVersion: frRow.model_version,
          computedAt: frRow.computed_at ? frRow.computed_at.toISOString() : null }
      : null,
    succession: sc.rows.map((r) => ({
      positionId: r.position_id, positionTitle: r.position_title, value: numOrNull(r.value),
      horizon: r.horizon, modelVersion: r.model_version,
      computedAt: r.computed_at ? r.computed_at.toISOString() : null,
    })),
  };
}

/** Percorsi — career paths reachable from the caller's PRIMARY position + own personal plans. */
export async function loadMyCareerPaths(q: DbConnector, userId: string): Promise<MeCareerPathsResponse> {
  const prim = await q.query<{ position_id: string; position_title: string | null }>(
    `SELECT a.user_position_assignment_position_id AS position_id, p.position_title
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
      WHERE a.user_position_assignment_user_id = $1
        AND a.user_position_assignment_kind = 'PRIMARY'
        -- Senza il filtro di stato, un LIMIT 1 senza ordinamento restituisce
        -- un'assegnazione QUALSIASI fra quelle mai avute, chiuse comprese: misurato
        -- su alberto.colombo, che si vedeva come «Securities Dealer» (incarico
        -- chiuso nel 2020) invece che nella posizione attuale, e quindi senza alcun
        -- percorso. Restava invisibile finché le posizioni disattivate avevano
        -- ancora percorsi attaccati; il riallineamento di #155 (mig 000277) li ha
        -- tolti, e la pagina è diventata vuota. Riguarda 140 persone su 163.
        AND a.user_position_assignment_status = 'ACTIVE'
      ORDER BY a.user_position_assignment_start_date DESC NULLS LAST
      LIMIT 1`, [userId],
  );
  const primary = prim.rows[0] ?? null;

  const pathsRes = primary
    ? await q.query<{ career_path_id: string; code: string | null; name: string | null; kind: string | null }>(
        `SELECT cp.career_path_id, cp.career_path_code AS code, cp.career_path_name AS name, cp.career_path_kind AS kind
           FROM sys.sys_position_career_paths pcp
           JOIN sys.sys_career_paths cp ON cp.career_path_id = pcp.career_path_id
          WHERE pcp.position_id = $1
          ORDER BY cp.career_path_name`, [primary.position_id])
    : { rows: [] as Array<{ career_path_id: string; code: string | null; name: string | null; kind: string | null }> };

  const pathIds = pathsRes.rows.map((r) => r.career_path_id);
  const stepsRes = pathIds.length > 0
    ? await q.query<{ path_id: string; ordinal: number; origin_title: string | null; target_title: string | null; duration: number | null }>(
        // Criterio PC-12 (Enzo, 7/12/2026): di un percorso si mostrano solo i passi che per me
        // sono una crescita, cioè quelli dopo il mio, verso posizioni attive di fascia più alta.
        // Prima uscivano anche i passi già alle spalle e quelli verso posizioni chiuse (27 su 59).
        `${GUIDA_CARRIERA_SQL}
         SELECT s.career_path_step_path_id AS path_id, s.career_path_step_ordinal AS ordinal,
                po.position_title AS origin_title, pt.position_title AS target_title,
                s.career_path_step_typical_duration_months AS duration
           FROM sys.sys_career_path_steps s
           JOIN sys.sys_positions pt ON pt.position_id = s.career_path_step_target_position_id
           JOIN fasce f ON f.position_id = pt.position_id
           CROSS JOIN guida g
           LEFT JOIN sys.sys_positions po ON po.position_id = s.career_path_step_origin_position_id
          WHERE s.career_path_step_path_id = ANY($2::uuid[])
            AND pt.position_is_active AND pt.position_id <> g.pid
            AND s.career_path_step_ordinal > COALESCE((
                  SELECT max(s2.career_path_step_ordinal) FROM sys.sys_career_path_steps s2
                   WHERE s2.career_path_step_path_id = s.career_path_step_path_id
                     AND s2.career_path_step_target_position_id = g.pid), 0)
            AND ${CRESCITA_SQL}
          ORDER BY s.career_path_step_path_id, s.career_path_step_ordinal`, [userId, pathIds])
    : { rows: [] as Array<{ path_id: string; ordinal: number; origin_title: string | null; target_title: string | null; duration: number | null }> };

  // #161 — il piano dichiara un PERCORSO, ed è l'unico dei tre campi che possiede
  // davvero: misurato sui 113 piani reali, `path_id` è valorizzato su 113/113
  // mentre bersaglio e orizzonte sono NULL su tutti (il legacy di provenienza non
  // porta un bersaglio). Senza questo join la pagina mostrava «piano ACTIVE» e una
  // colonna vuota accanto.
  const plansRes = await q.query<{ status: string | null; path_name: string | null; target_title: string | null; horizon_months: number | null }>(
    `SELECT pl.user_career_plan_status AS status, cp.career_path_name AS path_name,
            pt.position_title AS target_title,
            pl.user_career_plan_horizon_months AS horizon_months
       FROM sys.sys_user_career_plans pl
       LEFT JOIN sys.sys_career_paths cp ON cp.career_path_id = pl.user_career_plan_path_id
       LEFT JOIN sys.sys_positions pt ON pt.position_id = pl.user_career_plan_target_position_id
      WHERE pl.user_career_plan_user_id = $1
      ORDER BY pl.created_at DESC`, [userId],
  );

  return {
    fromPositionTitle: primary?.position_title ?? null,
    // Un percorso senza più passi di crescita non si propone.
    paths: pathsRes.rows
      .map((p) => ({
        careerPathId: p.career_path_id, code: p.code, name: p.name, kind: p.kind,
        steps: stepsRes.rows
          .filter((s) => s.path_id === p.career_path_id)
          .map((s) => ({
            ordinal: s.ordinal, originPositionTitle: s.origin_title,
            targetPositionTitle: s.target_title, typicalDurationMonths: s.duration,
          })),
      }))
      .filter((p) => p.steps.length > 0),
    plans: plansRes.rows.map((pl) => ({
      status: pl.status, pathName: pl.path_name,
      targetPositionTitle: pl.target_title, horizonMonths: pl.horizon_months,
    })),
  };
}

/* --- personal analytics (S1011 F5.1) --------------------------------- */

export async function loadMyAnalytics(q: DbConnector, userId: string): Promise<MeAnalyticsResponse> {
  const [trend, goals, skills, perf, leave] = await Promise.all([
    q.query<{ month: string; regular: string | null; overtime: string | null }>(
      `SELECT to_char(date_trunc('month', attendance_date), 'YYYY-MM') AS month,
              sum(attendance_hours_regular) AS regular, sum(attendance_hours_overtime) AS overtime
         FROM sys.sys_attendance WHERE attendance_subject_user_id = $1
        GROUP BY 1 ORDER BY 1`, [userId]),
    q.query<{ n: string }>(`SELECT count(*) AS n FROM sys.sys_goals WHERE goal_subject_user_id = $1`, [userId]),
    q.query<{ n: string }>(`SELECT count(*) AS n FROM sys.sys_user_skills WHERE user_skill_user_id = $1`, [userId]),
    q.query<{ rating: string | null }>(
      // [collaudo B, P1.2] Lo stesso criterio di «Le mie valutazioni» (loadPerformance qui sopra,
      // ADR-0036 §5): solo le valutazioni COMUNICATE. Senza il filtro la persona leggeva qui il voto
      // di una valutazione scritta e non ancora consegnata, prima del colloquio.
      `SELECT review_overall_rating AS rating FROM sys.sys_performance_reviews
        WHERE review_subject_user_id = $1
          AND (review_shared_at IS NOT NULL OR review_acknowledged_at IS NOT NULL)
        ORDER BY review_period_end DESC NULLS LAST LIMIT 1`, [userId]),
    q.query<{ days: string | null }>(
      `SELECT sum(balance_total_days + COALESCE(balance_carryover_days, 0) - COALESCE(balance_used_days, 0)) AS days
         FROM sys.sys_time_off_balances
        WHERE balance_subject_user_id = $1
          -- ferie dell'anno in corso: sommare tutti gli anni e tutti i tipi (malattia
          -- compresa, 180 giorni l'anno) dava 773 giorni "disponibili" (D2-03).
          AND balance_leave_type = 'VACATION' AND balance_year = EXTRACT(year FROM CURRENT_DATE)::int`, [userId]),
  ]);
  return {
    attendanceTrend: trend.rows.map((r) => ({
      month: r.month, regularHours: Number(r.regular ?? 0), overtimeHours: Number(r.overtime ?? 0),
    })),
    summary: {
      goalsCount: Number(goals.rows[0]?.n ?? 0),
      skillsCount: Number(skills.rows[0]?.n ?? 0),
      latestPerformanceRating: numOrNull(perf.rows[0]?.rating ?? null),
      leaveBalanceDays: numOrNull(leave.rows[0]?.days ?? null),
    },
  };
}

/* --- personal approvals (S1011 F5.3, track-only — own requests) ------ */

export async function loadMyApprovals(q: DbConnector, userId: string): Promise<MeApprovalsResponse> {
  const res = await q.query<{
    title: string | null; status: string | null; priority: string | null;
    resource_type: string | null; created_at: Date | null; resolved_at: Date | null;
    process_name: string | null; process_step_name: string | null;
  }>(
    `SELECT r.approval_request_title AS title, r.approval_request_status AS status,
            r.approval_request_priority AS priority, r.approval_request_resource_type AS resource_type,
            r.created_at, r.approval_request_resolved_at AS resolved_at,
            tp.tenant_process_name AS process_name, st.tenant_process_step_name AS process_step_name
       FROM sys.sys_approval_requests r
       LEFT JOIN sys.sys_tenant_processes tp ON tp.tenant_process_id = r.approval_request_tenant_process_id
       LEFT JOIN sys.sys_tenant_process_steps st ON st.tenant_process_step_id = r.approval_request_tenant_process_step_id
      WHERE r.created_by = $1
      ORDER BY r.created_at DESC`, [userId],
  );
  const items = res.rows.map((r) => ({
    title: r.title, status: r.status, priority: r.priority, resourceType: r.resource_type,
    createdAt: r.created_at ? r.created_at.toISOString() : null,
    resolvedAt: r.resolved_at ? r.resolved_at.toISOString() : null,
    processName: r.process_name, processStepName: r.process_step_name,
  }));
  const byStatus = { pending: 0, approved: 0, rejected: 0 };
  for (const it of items) {
    // V-1: APPLIED e' un'approvazione gia' applicata, non una richiesta in attesa.
    if (it.status === "APPROVED" || it.status === "APPLIED") byStatus.approved++;
    else if (it.status === "REJECTED") byStatus.rejected++;
    else byStatus.pending++;
  }
  return { items, byStatus, total: items.length };
}

/* --- positions ------------------------------------------------------- */

export async function listMyPositions(q: DbConnector, userId: string): Promise<{ items: Array<{
  userPositionAssignmentId: string; positionId: string; positionCode: string; positionTitle: string;
  isPrimary: boolean; status: string; startDate: string | null; endDate: string | null;
}>; total: number; }> {
  const res = await q.query<{
    user_position_assignment_id: string;
    user_position_assignment_position_id: string;
    position_code: string;
    position_title: string;
    is_primary: boolean;
    user_position_assignment_status: string;
    user_position_assignment_start_date: Date | null;
    user_position_assignment_end_date: Date | null;
  }>(
    `SELECT a.user_position_assignment_id,
            a.user_position_assignment_position_id,
            p.position_code, p.position_title,
            (a.user_position_assignment_kind = 'PRIMARY') AS is_primary,
            a.user_position_assignment_status,
            a.user_position_assignment_start_date,
            a.user_position_assignment_end_date
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
      WHERE a.user_position_assignment_user_id = $1
      ORDER BY is_primary DESC, a.user_position_assignment_start_date DESC NULLS LAST`,
    [userId],
  );
  const items = res.rows.map((r) => ({
    userPositionAssignmentId: r.user_position_assignment_id,
    positionId: r.user_position_assignment_position_id,
    positionCode: r.position_code,
    positionTitle: r.position_title,
    isPrimary: r.is_primary,
    status: r.user_position_assignment_status,
    startDate: r.user_position_assignment_start_date
      ? toDateOnly(r.user_position_assignment_start_date) : null,
    endDate: r.user_position_assignment_end_date
      ? toDateOnly(r.user_position_assignment_end_date) : null,
  }));
  return { items, total: items.length };
}

/* --- skills + self-assessment --------------------------------------- */

export async function listMySkills(q: DbConnector, userId: string): Promise<{ items: SkillEvidence[]; total: number }> {
  const res = await q.query<{
    user_skill_evidence_id: string;
    user_skill_evidence_skill_id: string;
    skill_code: string; skill_name: string;
    user_skill_evidence_declared_proficiency: string;
    user_skill_evidence_source: string;
    user_skill_evidence_assessed_at: Date;
    user_skill_evidence_score: string | null;
    user_skill_evidence_comment: string | null;
  }>(
    `SELECT e.user_skill_evidence_id, e.user_skill_evidence_skill_id,
            s.skill_code, s.skill_name,
            e.user_skill_evidence_declared_proficiency,
            e.user_skill_evidence_source,
            e.user_skill_evidence_assessed_at,
            e.user_skill_evidence_score,
            e.user_skill_evidence_comment
       FROM sys.sys_user_skill_evidence e
       JOIN sys.sys_skills s ON s.skill_id = e.user_skill_evidence_skill_id
      WHERE e.user_skill_evidence_user_id = $1
      ORDER BY e.user_skill_evidence_assessed_at DESC`,
    [userId],
  );
  const items: SkillEvidence[] = res.rows.map((r) => ({
    userSkillEvidenceId: r.user_skill_evidence_id,
    skillId: r.user_skill_evidence_skill_id,
    skillCode: r.skill_code,
    skillName: r.skill_name,
    declaredProficiency: r.user_skill_evidence_declared_proficiency,
    source: r.user_skill_evidence_source,
    assessedAt: r.user_skill_evidence_assessed_at.toISOString(),
    score: r.user_skill_evidence_score === null ? null : Number(r.user_skill_evidence_score),
    comment: r.user_skill_evidence_comment,
  }));
  return { items, total: items.length };
}

/**
 * #46 D1 — the CURRENT skill possession of a user (sys_user_skills), one row per skill.
 *
 * Distinct from listMySkills above, which returns the append-only EVIDENCE trail: a user
 * can have many assessments of the same skill over time, but exactly one current level.
 * Gap analysis and matching consume this snapshot; the trail explains how it got there.
 *
 * The proficiency RANK is resolved from sys_skill_proficiency_levels rather than hardcoded,
 * so a caller can order/compare levels without duplicating the vocabulary (LEFT JOIN: an
 * unknown code yields a null rank instead of dropping the row).
 */
export async function listMySkillPossession(
  q: DbConnector,
  userId: string,
): Promise<{ items: MeSkillPossession[]; total: number }> {
  const res = await q.query<{
    user_skill_id: string;
    user_skill_skill_id: string;
    skill_code: string;
    skill_name: string;
    user_skill_proficiency: string;
    rank: number | null;
    user_skill_years_experience: string | null;
    user_skill_is_primary: boolean;
    user_skill_is_verified: boolean;
    user_skill_source: string;
    user_skill_last_used_on: Date | null;
  }>(
    `SELECT us.user_skill_id, us.user_skill_skill_id,
            s.skill_code, s.skill_name,
            us.user_skill_proficiency,
            pl.skill_proficiency_level_rank AS rank,
            us.user_skill_years_experience,
            us.user_skill_is_primary, us.user_skill_is_verified,
            us.user_skill_source, us.user_skill_last_used_on
       FROM sys.sys_user_skills us
       JOIN sys.sys_skills s ON s.skill_id = us.user_skill_skill_id
       LEFT JOIN sys.sys_skill_proficiency_levels pl
              ON pl.skill_proficiency_level_code = us.user_skill_proficiency
      WHERE us.user_skill_user_id = $1
      ORDER BY pl.skill_proficiency_level_rank DESC NULLS LAST, s.skill_name`,
    [userId],
  );
  const items: MeSkillPossession[] = res.rows.map((r) => ({
    userSkillId: r.user_skill_id,
    skillId: r.user_skill_skill_id,
    skillCode: r.skill_code,
    skillName: r.skill_name,
    proficiency: r.user_skill_proficiency,
    proficiencyRank: r.rank === null ? null : Number(r.rank),
    yearsExperience: r.user_skill_years_experience === null ? null : Number(r.user_skill_years_experience),
    isPrimary: r.user_skill_is_primary,
    isVerified: r.user_skill_is_verified,
    source: r.user_skill_source,
    lastUsedOn: r.user_skill_last_used_on === null ? null : toDateOnly(r.user_skill_last_used_on),
  }));
  return { items, total: items.length };
}

export async function insertSelfAssessment(
  q: DbConnector, userId: string, tenantId: string, body: CreateMeSelfAssessmentBody,
): Promise<SkillEvidence> {
  const res = await q.query<{
    user_skill_evidence_id: string; user_skill_evidence_skill_id: string;
    skill_code: string; skill_name: string;
    user_skill_evidence_declared_proficiency: string;
    user_skill_evidence_assessed_at: Date;
    user_skill_evidence_score: string | null;
    user_skill_evidence_comment: string | null;
  }>(
    `WITH ins AS (
       INSERT INTO sys.sys_user_skill_evidence (
         user_skill_evidence_user_id, user_skill_evidence_tenant_id,
         user_skill_evidence_skill_id, user_skill_evidence_declared_proficiency,
         user_skill_evidence_source, user_skill_evidence_score,
         user_skill_evidence_comment, created_by
       ) VALUES ($1, $2, $3, $4, 'SELF_ASSESSMENT', $5, $6, $1)
       RETURNING user_skill_evidence_id, user_skill_evidence_skill_id,
                 user_skill_evidence_declared_proficiency,
                 user_skill_evidence_assessed_at, user_skill_evidence_score,
                 user_skill_evidence_comment
     )
     SELECT ins.*, s.skill_code, s.skill_name
       FROM ins JOIN sys.sys_skills s ON s.skill_id = ins.user_skill_evidence_skill_id`,
    [userId, tenantId, body.skillId, body.declaredProficiency, body.score ?? null, body.comment ?? null],
  );
  const r = res.rows[0]!;
  return {
    userSkillEvidenceId: r.user_skill_evidence_id,
    skillId: r.user_skill_evidence_skill_id,
    skillCode: r.skill_code,
    skillName: r.skill_name,
    declaredProficiency: r.user_skill_evidence_declared_proficiency,
    source: "SELF_ASSESSMENT",
    assessedAt: r.user_skill_evidence_assessed_at.toISOString(),
    score: r.user_skill_evidence_score === null ? null : Number(r.user_skill_evidence_score),
    comment: r.user_skill_evidence_comment,
  };
}

export async function skillVisibleToTenant(q: DbConnector, skillId: string, tenantId: string): Promise<boolean> {
  const res = await q.query<{ x: number }>(
    `SELECT 1 AS x FROM sys.sys_skills
      WHERE skill_id = $1 AND (skill_is_global = true OR skill_tenant_id = $2) LIMIT 1`,
    [skillId, tenantId],
  );
  return res.rows.length > 0;
}

/* --- surveys (Surveys-M2 ESS self-response) -------------------------- */

export interface SurveyListItem {
  surveyId: string; title: string; status: string; isAnonymous: boolean;
  questionCount: number; assignedAt: string | null; completedAt: string | null;
  /** How many answers of MINE this survey holds. 0 = assigned but not answered yet. */
  answerCount: number;
  /** Compilato = assegnazione completata OPPURE almeno una risposta propria (D2-05): la
   *  riga di assegnazione puo' mancare o non essere chiusa anche per chi ha risposto. */
  completed: boolean;
}

/** Surveys the caller can open: the ones ASSIGNED and still active (to answer), plus every
 *  survey the caller has ALREADY ANSWERED, whatever its status (to review).
 *
 *  The second half is the fix for a real defect, measured on production data 2026-08-13:
 *  the query used to require BOTH an assignment AND `survey_status = 'active'`, and the
 *  result was that **0 of 8.288 answers** were reachable by the people who wrote them.
 *  Two independent causes, either of which alone was enough:
 *    · 786 of 948 assignments point at a `closed` survey — an answered survey closes, and
 *      with it the only door to one's own answers;
 *    · 398 of the 961 person/survey pairs that HAVE answers carry no assignment row at all,
 *      so even an active survey would 404 on the detail guard.
 *  Hence the union on answers rather than a widened status filter: the right to review what
 *  one wrote cannot depend on a campaign still being open, nor on a bookkeeping row.
 *  (Decision by Enzo, 2026-08-13: «la persona può rivedere le proprie risposte».)
 *
 *  questionCount is a correlated subquery so an unanswered survey still shows its size. */
export async function listMyAssignedSurveys(
  q: DbConnector, userId: string, tenantId: string,
): Promise<SurveyListItem[]> {
  const res = await q.query<{
    survey_id: string; survey_title: string; survey_status: string;
    survey_is_anonymous: boolean; question_count: string;
    survey_assignment_assigned_at: Date | null; survey_assignment_completed_at: Date | null;
    answer_count: string;
  }>(
    `WITH mine AS (
        SELECT a.survey_assignment_survey_id AS survey_id,
               a.survey_assignment_assigned_at AS assigned_at,
               a.survey_assignment_completed_at AS completed_at
          FROM sys.sys_survey_assignments a
          JOIN sys.sys_surveys s2 ON s2.survey_id = a.survey_assignment_survey_id
         WHERE a.survey_assignment_user_id = $1
           AND a.survey_assignment_tenant_id = $2
           AND s2.survey_status = 'active'
        UNION
        SELECT r.survey_response_survey_id, NULL::timestamptz, NULL::timestamptz
          FROM sys.sys_survey_responses r
         WHERE r.survey_response_subject_user_id = $1
           AND r.survey_response_tenant_id = $2
     )
     SELECT s.survey_id, s.survey_title, s.survey_status, s.survey_is_anonymous,
            (SELECT count(*) FROM sys.sys_survey_questions qq
              WHERE qq.survey_question_survey_id = s.survey_id)::text AS question_count,
            max(m.assigned_at) AS survey_assignment_assigned_at,
            max(m.completed_at) AS survey_assignment_completed_at,
            (SELECT count(*) FROM sys.sys_survey_responses rr
              WHERE rr.survey_response_survey_id = s.survey_id
                AND rr.survey_response_subject_user_id = $1
                AND rr.survey_response_tenant_id = $2)::text AS answer_count
       FROM mine m
       JOIN sys.sys_surveys s ON s.survey_id = m.survey_id
      WHERE s.survey_tenant_id = $2
      GROUP BY s.survey_id, s.survey_title, s.survey_status, s.survey_is_anonymous
      ORDER BY max(m.assigned_at) DESC NULLS LAST, s.survey_title`,
    [userId, tenantId],
  );
  return res.rows.map((r) => ({
    surveyId: r.survey_id,
    title: r.survey_title,
    status: r.survey_status,
    isAnonymous: r.survey_is_anonymous,
    questionCount: Number(r.question_count),
    // Null when the survey is reachable only through one's own answers: there is no
    // assignment row to date it. Faking a date here would invent a fact.
    assignedAt: r.survey_assignment_assigned_at
      ? r.survey_assignment_assigned_at.toISOString() : null,
    completedAt: r.survey_assignment_completed_at
      ? r.survey_assignment_completed_at.toISOString() : null,
    answerCount: Number(r.answer_count),
    completed: r.survey_assignment_completed_at != null || Number(r.answer_count) > 0,
  }));
}

export interface SurveyAssignmentRow {
  completedAt: Date | null;
  surveyStatus: string;
  title: string;
  isAnonymous: boolean;
  /** True when a real assignment row backs this claim; false when the caller reaches the
   *  survey ONLY through answers they already wrote. Reading is allowed either way —
   *  writing requires the assignment, exactly as before (see `submitSurvey`). */
  hasAssignment: boolean;
}

/** The caller's claim on one survey (self-scope guard): an assignment, OR at least one answer
 *  of their own. Null = neither → 404 no-leak (cross-tenant / cross-user surveys stay
 *  indistinguishable from non-existent).
 *
 *  The second branch is deliberate and was measured: 398 of the 961 person/survey pairs that
 *  hold answers have NO assignment row, so an assignment-only guard hides a person's own
 *  words from them. Having written an answer is a stronger claim to a survey than being
 *  listed for it — the tenant match keeps the guard closed. */
export async function findMySurveyAssignment(
  q: DbConnector, userId: string, tenantId: string, surveyId: string,
): Promise<SurveyAssignmentRow | null> {
  const res = await q.query<{
    survey_assignment_completed_at: Date | null;
    survey_status: string; survey_title: string; survey_is_anonymous: boolean;
    has_assignment: boolean;
  }>(
    `SELECT a.survey_assignment_completed_at, s.survey_status,
            s.survey_title, s.survey_is_anonymous,
            (a.survey_assignment_survey_id IS NOT NULL) AS has_assignment
       FROM sys.sys_surveys s
       LEFT JOIN sys.sys_survey_assignments a
              ON a.survey_assignment_survey_id = s.survey_id
             AND a.survey_assignment_user_id = $1
             AND a.survey_assignment_tenant_id = $2
      WHERE s.survey_id = $3
        AND s.survey_tenant_id = $2
        AND (a.survey_assignment_survey_id IS NOT NULL
             OR EXISTS (SELECT 1 FROM sys.sys_survey_responses r
                         WHERE r.survey_response_survey_id = s.survey_id
                           AND r.survey_response_subject_user_id = $1
                           AND r.survey_response_tenant_id = $2))`,
    [userId, tenantId, surveyId],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    completedAt: r.survey_assignment_completed_at,
    surveyStatus: r.survey_status,
    title: r.survey_title,
    isAnonymous: r.survey_is_anonymous,
    hasAssignment: r.has_assignment,
  };
}

export interface SurveyQuestionRow {
  questionId: string; text: string; type: string;
  category: string | null; displayOrder: number | null; isRequired: boolean;
}

/** The ordered questions of a survey. */
export async function listSurveyQuestions(
  q: DbConnector, surveyId: string,
): Promise<SurveyQuestionRow[]> {
  const res = await q.query<{
    survey_question_id: string; survey_question_text: string;
    survey_question_type: string; survey_question_category: string | null;
    survey_question_display_order: number | null; survey_question_is_required: boolean;
  }>(
    `SELECT survey_question_id, survey_question_text, survey_question_type,
            survey_question_category, survey_question_display_order,
            survey_question_is_required
       FROM sys.sys_survey_questions
      WHERE survey_question_survey_id = $1
      ORDER BY survey_question_display_order NULLS LAST, survey_question_id`,
    [surveyId],
  );
  return res.rows.map((r) => ({
    questionId: r.survey_question_id,
    text: r.survey_question_text,
    type: r.survey_question_type,
    category: r.survey_question_category,
    displayOrder: r.survey_question_display_order === null
      ? null : Number(r.survey_question_display_order),
    isRequired: r.survey_question_is_required,
  }));
}

export interface SurveyAnswerRow {
  questionId: string; ratingValue: number | null;
  textValue: string | null; choiceValue: string | null;
}

/** The caller's OWN responses for one survey (subject_user_id = me), mapped to the answer shape. */
export async function listMySurveyAnswers(
  q: DbConnector, userId: string, tenantId: string, surveyId: string,
): Promise<SurveyAnswerRow[]> {
  const res = await q.query<{
    survey_response_question_id: string | null;
    survey_response_rating_value: number | null;
    survey_response_text_value: string | null;
    survey_response_choice_value: string | null;
  }>(
    `SELECT survey_response_question_id, survey_response_rating_value,
            survey_response_text_value, survey_response_choice_value
       FROM sys.sys_survey_responses
      WHERE survey_response_survey_id = $1
        AND survey_response_tenant_id = $2
        AND survey_response_subject_user_id = $3
      ORDER BY created_at`,
    [surveyId, tenantId, userId],
  );
  return res.rows
    .filter((r) => r.survey_response_question_id !== null)
    .map((r) => ({
      questionId: r.survey_response_question_id as string,
      ratingValue: r.survey_response_rating_value,
      textValue: r.survey_response_text_value,
      choiceValue: r.survey_response_choice_value,
    }));
}

/** INSERT one append-only response row (inside a tx). The natural key makes a re-submit collide on
 *  UNIQUE(tenant, natural_key) → the caller maps 23505 to 409 ALREADY_ANSWERED. */
export async function insertSurveyResponse(
  client: PoolClient,
  args: {
    surveyId: string; questionId: string; tenantId: string; userId: string;
    naturalKey: string; ratingValue: number | null;
    textValue: string | null; choiceValue: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO sys.sys_survey_responses (
        survey_response_survey_id, survey_response_question_id,
        survey_response_tenant_id, survey_response_subject_user_id,
        survey_response_natural_key, survey_response_rating_value,
        survey_response_text_value, survey_response_choice_value
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      args.surveyId, args.questionId, args.tenantId, args.userId,
      args.naturalKey, args.ratingValue, args.textValue, args.choiceValue,
    ],
  );
}

/** Stamp the assignment completed (inside the same tx as the response inserts). Returns the
 *  completion timestamp. user_id + tenant guarded → only the caller's own assignment. */
export async function markSurveyAssignmentCompleted(
  client: PoolClient, userId: string, tenantId: string, surveyId: string,
): Promise<string> {
  const res = await client.query<{ survey_assignment_completed_at: Date }>(
    `UPDATE sys.sys_survey_assignments
        SET survey_assignment_completed_at = now(), updated_at = now()
      WHERE survey_assignment_user_id = $1
        AND survey_assignment_tenant_id = $2
        AND survey_assignment_survey_id = $3
      RETURNING survey_assignment_completed_at`,
    [userId, tenantId, surveyId],
  );
  return res.rows[0]!.survey_assignment_completed_at.toISOString();
}

/* --- learning ------------------------------------------------------- */

interface LearningRow {
  user_learning_assignment_id: string;
  user_learning_assignment_module_id: string | null;
  user_learning_assignment_initiative_id: string | null;
  user_learning_assignment_path_id: string | null;
  user_learning_assignment_is_mandatory: boolean;
  user_learning_assignment_status: string;
  user_learning_assignment_deadline: Date | null;
  created_at: Date;
  module_title: string | null;
  initiative_code: string | null;
  initiative_cohort_name: string | null;
  path_name: string | null;
}

/**
 * La riga porta tre gambe alternative (modulo / iniziativa / percorso) e il
 * CHECK `sys_ula_scope_check` garantisce che almeno una sia valorizzata: il
 * titolo da mostrare è quello della gamba che c'è. Senza questa risoluzione la
 * pagina ESS avrebbe solo tre uuid e nessun nome da leggere.
 */
function toAssignment(r: LearningRow) {
  const kind = r.user_learning_assignment_initiative_id
    ? "INITIATIVE" as const
    : r.user_learning_assignment_module_id
      ? "MODULE" as const
      : "PATH" as const;
  const title =
    r.initiative_cohort_name ?? r.initiative_code ?? r.module_title ?? r.path_name ?? null;
  return {
    userLearningAssignmentId: r.user_learning_assignment_id,
    moduleId: r.user_learning_assignment_module_id,
    initiativeId: r.user_learning_assignment_initiative_id,
    pathId: r.user_learning_assignment_path_id,
    isMandatory: r.user_learning_assignment_is_mandatory,
    status: r.user_learning_assignment_status,
    deadline: r.user_learning_assignment_deadline
      ? toDateOnly(r.user_learning_assignment_deadline) : null,
    kind,
    title,
    moduleTitle: r.module_title,
    initiativeCode: r.initiative_code,
    pathName: r.path_name,
    enrolledAt: r.created_at.toISOString(),
  };
}

export async function listMyLearning(q: DbConnector, userId: string) {
  const res = await q.query<LearningRow>(
    `SELECT a.user_learning_assignment_id, a.user_learning_assignment_module_id,
            a.user_learning_assignment_initiative_id, a.user_learning_assignment_path_id,
            a.user_learning_assignment_is_mandatory, a.user_learning_assignment_status,
            a.user_learning_assignment_deadline, a.created_at,
            m.learning_module_title    AS module_title,
            ti.training_initiative_code        AS initiative_code,
            ti.training_initiative_cohort_name AS initiative_cohort_name,
            p.learning_path_name       AS path_name
       FROM sys.sys_user_learning_assignments a
       LEFT JOIN sys.sys_learning_modules m
              ON m.learning_module_id = a.user_learning_assignment_module_id
       LEFT JOIN sys.sys_training_initiatives ti
              ON ti.training_initiative_id = a.user_learning_assignment_initiative_id
       LEFT JOIN sys.sys_learning_paths p
              ON p.learning_path_id = a.user_learning_assignment_path_id
      WHERE a.user_learning_assignment_user_id = $1
      ORDER BY a.user_learning_assignment_deadline NULLS LAST, a.created_at DESC`,
    [userId],
  );
  const items = res.rows.map(toAssignment);
  return { items, total: items.length };
}

export async function insertEnrollment(
  q: DbConnector, userId: string, tenantId: string, body: CreateMeEnrollmentBody,
) {
  // la riga si rilegge risolvendo i nomi con la STESSA query della lista: due
  // forme diverse per la stessa entita' sono il difetto da cui nasce questo fix
  const res = await q.query<LearningRow>(
    `WITH nuova AS (
       INSERT INTO sys.sys_user_learning_assignments (
         user_learning_assignment_tenant_id, user_learning_assignment_user_id,
         user_learning_assignment_module_id, user_learning_assignment_path_id,
         user_learning_assignment_initiative_id, user_learning_assignment_is_mandatory,
         user_learning_assignment_status, user_learning_assignment_assigned_by
       ) VALUES ($1, $2, $3, $4, $5, false, 'ASSIGNED', $2)
       RETURNING *
     )
     SELECT a.user_learning_assignment_id, a.user_learning_assignment_module_id,
            a.user_learning_assignment_initiative_id, a.user_learning_assignment_path_id,
            a.user_learning_assignment_is_mandatory, a.user_learning_assignment_status,
            a.user_learning_assignment_deadline, a.created_at,
            m.learning_module_title    AS module_title,
            ti.training_initiative_code        AS initiative_code,
            ti.training_initiative_cohort_name AS initiative_cohort_name,
            p.learning_path_name       AS path_name
       FROM nuova a
       LEFT JOIN sys.sys_learning_modules m
              ON m.learning_module_id = a.user_learning_assignment_module_id
       LEFT JOIN sys.sys_training_initiatives ti
              ON ti.training_initiative_id = a.user_learning_assignment_initiative_id
       LEFT JOIN sys.sys_learning_paths p
              ON p.learning_path_id = a.user_learning_assignment_path_id`,
    [tenantId, userId, body.moduleId ?? null, body.pathId ?? null, body.initiativeId ?? null],
  );
  return toAssignment(res.rows[0]!);
}

/* --- gaps + assessments --------------------------------------------- */

export async function listMyGaps(q: DbConnector, userId: string) {
  const res = await q.query<{
    learning_gap_id: string; learning_gap_skill_id: string | null;
    learning_gap_position_id: string | null;
    learning_gap_severity: string; learning_gap_score: string | null;
    learning_gap_detected_at: Date;
    learning_gap_metadata: Record<string, unknown>;
  }>(
    // `learning_gap_metadata` serve perché è LÌ che stanno i nomi delle competenze:
    // `learning_gap_skill_id` è NULL su tutte le righe vive (misurato 2026-08-14), quindi
    // senza questa colonna la persona leggeva le proprie lacune senza sapere di cosa.
    `SELECT learning_gap_id, learning_gap_skill_id, learning_gap_position_id,
            learning_gap_severity, learning_gap_score, learning_gap_detected_at,
            learning_gap_metadata
       FROM sys.sys_learning_gaps WHERE learning_gap_user_id = $1
       ORDER BY learning_gap_detected_at DESC`,
    [userId],
  );
  const items = res.rows.map((r) => ({
    learningGapId: r.learning_gap_id,
    skillId: r.learning_gap_skill_id,
    positionId: r.learning_gap_position_id,
    // Stessa normalizzazione della superficie amministrativa, importata e non ricopiata:
    // due dialetti sono già abbastanza, due implementazioni che li interpretano sarebbero
    // il modo sicuro per farli divergere.
    skillGaps: normalizzaCompetenze(r.learning_gap_metadata),
    severity: r.learning_gap_severity,
    score: r.learning_gap_score === null ? null : Number(r.learning_gap_score),
    detectedAt: r.learning_gap_detected_at.toISOString(),
  }));
  return { items, total: items.length };
}

export async function listMyAssessments(q: DbConnector, userId: string) {
  const res = await q.query<{
    assessment_id: string; assessment_kind: string;
    assessment_status: string; assessment_period_start: Date | null;
    assessment_period_end: Date | null; created_at: Date;
  }>(
    `SELECT assessment_id, assessment_kind, assessment_status,
            assessment_period_start, assessment_period_end, created_at
       FROM sys.sys_assessments WHERE assessment_subject_user_id = $1
       ORDER BY created_at DESC`,
    [userId],
  );
  const items = res.rows.map((r) => ({
    assessmentId: r.assessment_id,
    kind: r.assessment_kind, status: r.assessment_status,
    periodStart: r.assessment_period_start
      ? toDateOnly(r.assessment_period_start)! : null,
    periodEnd: r.assessment_period_end
      ? toDateOnly(r.assessment_period_end)! : null,
    createdAt: r.created_at.toISOString(),
  }));
  return { items, total: items.length };
}

/* --- career targets ------------------------------------------------- */

export async function listMyCareerTargets(q: DbConnector, userId: string) {
  const res = await q.query<{
    user_target_position_id: string; user_target_position_position_id: string;
    user_target_position_horizon: string | null; user_target_position_review_status: string;
    user_target_position_review_notes: string | null; created_at: Date;
  }>(
    `SELECT user_target_position_id, user_target_position_position_id,
            user_target_position_horizon, user_target_position_review_status,
            user_target_position_review_notes, created_at
       FROM sys.sys_user_target_positions
      WHERE user_target_position_user_id = $1
      ORDER BY created_at DESC`,
    [userId],
  );
  const items = res.rows.map((r) => ({
    userTargetPositionId: r.user_target_position_id,
    positionId: r.user_target_position_position_id,
    horizon: r.user_target_position_horizon,
    reviewStatus: r.user_target_position_review_status,
    reviewNotes: r.user_target_position_review_notes,
    createdAt: r.created_at.toISOString(),
  }));
  return { items, total: items.length };
}

export async function positionInTenant(q: DbConnector, positionId: string, tenantId: string): Promise<boolean> {
  const res = await q.query<{ x: number }>(
    `SELECT 1 AS x FROM sys.sys_positions WHERE position_id = $1 AND position_tenant_id = $2 LIMIT 1`,
    [positionId, tenantId],
  );
  return res.rows.length > 0;
}

export async function insertCareerTarget(
  q: DbConnector, userId: string, tenantId: string, body: CreateMeCareerTargetBody,
) {
  const res = await q.query<{
    user_target_position_id: string; user_target_position_position_id: string;
    user_target_position_horizon: string | null; user_target_position_review_status: string;
    user_target_position_review_notes: string | null; created_at: Date;
  }>(
    `INSERT INTO sys.sys_user_target_positions (
        user_target_position_tenant_id, user_target_position_user_id,
        user_target_position_position_id, user_target_position_horizon,
        created_by, updated_by
      ) VALUES ($1, $2, $3, $4, $2, $2)
      RETURNING user_target_position_id, user_target_position_position_id,
                user_target_position_horizon, user_target_position_review_status,
                user_target_position_review_notes, created_at`,
    [tenantId, userId, body.positionId, body.horizon ?? null],
  );
  const r = res.rows[0]!;
  return {
    userTargetPositionId: r.user_target_position_id,
    positionId: r.user_target_position_position_id,
    horizon: r.user_target_position_horizon,
    reviewStatus: r.user_target_position_review_status,
    reviewNotes: r.user_target_position_review_notes,
    createdAt: r.created_at.toISOString(),
  };
}

/* --- inbox --------------------------------------------------------- */

interface NotificationRow {
  notification_id: string; notification_type: string; notification_subject: string;
  notification_body: string | null; notification_action_url: string | null;
  notification_resource_type: string | null; notification_resource_id: string | null;
  notification_priority: string; notification_status: string;
  notification_read_at: Date | null; notification_dismissed_at: Date | null;
  created_at: Date;
}

function toNotif(r: NotificationRow) {
  return {
    notificationId: r.notification_id,
    type: r.notification_type, subject: r.notification_subject,
    body: r.notification_body, message: messaggioDellAvviso(r.notification_type, r.notification_subject, r.notification_body),
    actionUrl: r.notification_action_url,
    resourceType: r.notification_resource_type, resourceId: r.notification_resource_id,
    priority: r.notification_priority, status: r.notification_status,
    readAt: r.notification_read_at ? r.notification_read_at.toISOString() : null,
    dismissedAt: r.notification_dismissed_at ? r.notification_dismissed_at.toISOString() : null,
    createdAt: r.created_at.toISOString(),
  };
}

export async function listInbox(q: DbConnector, userId: string, query: MeInboxQuery) {
  const where: string[] = ["notification_user_id = $1"]; const params: unknown[] = [userId];
  if (query.status) { params.push(query.status); where.push(`notification_status = $${params.length}`); }
  params.push(query.limit); const lim = params.length;
  params.push(query.offset); const off = params.length;
  const tr = await q.query<{ total: string }>(
    `SELECT count(*)::text AS total FROM sys.sys_inbox_notifications WHERE ${where.join(" AND ")}`,
    params.slice(0, params.length - 2),
  );
  const res = await q.query<NotificationRow>(
    `SELECT notification_id, notification_type, notification_subject, notification_body,
            notification_action_url, notification_resource_type, notification_resource_id,
            notification_priority, notification_status, notification_read_at,
            notification_dismissed_at, created_at
       FROM sys.sys_inbox_notifications
      WHERE ${where.join(" AND ")}
      ORDER BY created_at DESC LIMIT $${lim} OFFSET $${off}`,
    params,
  );
  return { items: res.rows.map(toNotif), total: Number(tr.rows[0]?.total ?? 0) };
}

/* --- notification preferences (3.4) ----------------------------------- */

export async function getNotificationPreferenceRows(
  q: DbConnector,
  userId: string,
): Promise<{ type: string; in_app: boolean; email: boolean }[]> {
  const res = await q.query<{ type: string; in_app: boolean; email: boolean }>(
    `SELECT preference_notification_type AS type,
            preference_in_app_enabled    AS in_app,
            preference_email_enabled     AS email
       FROM sys.sys_notification_preferences
      WHERE preference_user_id = $1`,
    [userId],
  );
  return res.rows;
}

/** Upsert one (user,type) preference; partial — a null channel keeps the existing value. */
export async function upsertNotificationPreference(
  q: DbConnector,
  tenantId: string | null,
  userId: string,
  type: string,
  inApp: boolean | null,
  email: boolean | null,
): Promise<void> {
  await q.query(
    `INSERT INTO sys.sys_notification_preferences (
       preference_tenant_id, preference_user_id, preference_notification_type,
       preference_in_app_enabled, preference_email_enabled
     ) VALUES ($1, $2, $3, COALESCE($4, true), COALESCE($5, false))
     ON CONFLICT (preference_user_id, preference_notification_type) DO UPDATE SET
       preference_in_app_enabled = COALESCE($4, sys.sys_notification_preferences.preference_in_app_enabled),
       preference_email_enabled  = COALESCE($5, sys.sys_notification_preferences.preference_email_enabled)`,
    [tenantId, userId, type, inApp, email],
  );
}

export async function findInboxNotification(q: DbConnector, userId: string, notificationId: string) {
  const res = await q.query<NotificationRow>(
    `SELECT notification_id, notification_type, notification_subject, notification_body,
            notification_action_url, notification_resource_type, notification_resource_id,
            notification_priority, notification_status, notification_read_at,
            notification_dismissed_at, created_at
       FROM sys.sys_inbox_notifications
      WHERE notification_id = $1 AND notification_user_id = $2`,
    [notificationId, userId],
  );
  return res.rows[0] ? toNotif(res.rows[0]) : null;
}

export async function patchInboxNotification(
  q: DbConnector, userId: string, notificationId: string, body: PatchMeInboxBody,
) {
  const tsCol = body.status === "READ" ? "notification_read_at" : "notification_dismissed_at";
  const res = await q.query<NotificationRow>(
    `UPDATE sys.sys_inbox_notifications SET
        notification_status = $1,
        ${tsCol} = COALESCE(${tsCol}, now())
      WHERE notification_id = $2 AND notification_user_id = $3
      RETURNING notification_id, notification_type, notification_subject, notification_body,
                notification_action_url, notification_resource_type, notification_resource_id,
                notification_priority, notification_status, notification_read_at,
                notification_dismissed_at, created_at`,
    [body.status, notificationId, userId],
  );
  return res.rows[0] ? toNotif(res.rows[0]) : null;
}

/* --- kpis (ESS-8) ---------------------------------------------------- */

export async function listMyKpis(
  q: DbConnector,
  userId: string,
): Promise<{ items: MeKpiTarget[]; total: number }> {
  const r = await q.query<{
    position_kpi_requirement_id: string | null;
    position_id: string | null;
    kpi_definition_id: string;
    kpi_code: string;
    kpi_name: string;
    kpi_unit: string | null;
    kpi_polarity: string;
    target_template: Record<string, unknown> | null;
    weight: string | null;
    latest_measured_value: string | null;
    latest_target_value: string | null;
    latest_recorded_at: Date | null;
    // #99 F5 — il bersaglio assegnato alla persona, che questa rotta non mostrava.
    kpi_target_id: string | null;
    kpi_target_period_start: Date | null;
    kpi_target_period_end: Date | null;
    kpi_target_target_value: string | null;
    kpi_target_minimum_value: string | null;
    kpi_target_stretch_value: string | null;
    kpi_target_unit: string | null;
  }>(
    `SELECT
       pkr.position_kpi_requirement_id,
       pkr.position_id,
       ids.kpi_definition_id,
       k.kpi_definition_code      AS kpi_code,
       k.kpi_definition_name      AS kpi_name,
       k.kpi_definition_unit      AS kpi_unit,
       k.kpi_definition_polarity  AS kpi_polarity,
       pkr.target_template,
       pkr.weight::text,
       ev.user_kpi_evidence_measured_value::text AS latest_measured_value,
       ev.user_kpi_evidence_target_value::text   AS latest_target_value,
       ev.user_kpi_evidence_recorded_at          AS latest_recorded_at,
       tg.kpi_target_id,
       tg.kpi_target_period_start,
       tg.kpi_target_period_end,
       tg.kpi_target_target_value::text   AS kpi_target_target_value,
       tg.kpi_target_minimum_value::text  AS kpi_target_minimum_value,
       tg.kpi_target_stretch_value::text  AS kpi_target_stretch_value,
       tg.kpi_target_unit
     -- D2-04: l'insieme dei KPI e' l'UNIONE fra i requisiti della posizione corrente e i
     -- bersagli assegnati alla persona. Partire solo dai requisiti nascondeva il bersaglio
     -- reale (158 persone su 158 con bersagli) quando il KPI non e' tra quelli richiesti.
     FROM (
       SELECT pk.kpi_definition_id
         FROM sys.sys_user_position_assignments pa
         JOIN sys.sys_position_kpi_requirements pk
           ON pk.position_id = pa.user_position_assignment_position_id
        WHERE pa.user_position_assignment_user_id = $1
          AND pa.user_position_assignment_status  = 'ACTIVE'
          AND pa.user_position_assignment_kind    = 'PRIMARY'
       UNION
       SELECT t0.kpi_target_kpi_id FROM sys.sys_kpi_targets t0
        WHERE t0.kpi_target_user_id = $1
     ) ids
     JOIN sys.sys_kpi_definitions k
       ON k.kpi_definition_id = ids.kpi_definition_id
     LEFT JOIN LATERAL (
       SELECT r.position_kpi_requirement_id, r.position_id, r.target_template, r.weight
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_position_kpi_requirements r
           ON r.position_id = a.user_position_assignment_position_id
        WHERE a.user_position_assignment_user_id = $1
          AND a.user_position_assignment_status  = 'ACTIVE'
          AND a.user_position_assignment_kind    = 'PRIMARY'
          AND r.kpi_definition_id = ids.kpi_definition_id
        LIMIT 1
     ) pkr ON true
     LEFT JOIN LATERAL (
       SELECT * FROM sys.sys_user_kpi_evidence e
        WHERE e.user_kpi_evidence_user_id = $1
          AND e.user_kpi_evidence_kpi_id  = ids.kpi_definition_id
        ORDER BY e.user_kpi_evidence_recorded_at DESC
        LIMIT 1
     ) ev ON true
     -- #99 F5: il bersaglio ASSEGNATO alla persona per quel KPI. Si prende il periodo
     -- piu' recente, non tutti: la rotta risponde «dove devo arrivare adesso».
     LEFT JOIN LATERAL (
       SELECT * FROM sys.sys_kpi_targets t
        WHERE t.kpi_target_user_id = $1
          AND t.kpi_target_kpi_id  = ids.kpi_definition_id
        ORDER BY t.kpi_target_period_end DESC NULLS LAST
        LIMIT 1
     ) tg ON true
     ORDER BY k.kpi_definition_name`,
    [userId],
  );
  const items: MeKpiTarget[] = r.rows.map((row) => ({
    positionKpiRequirementId: row.position_kpi_requirement_id,
    positionId: row.position_id,
    kpiDefinitionId: row.kpi_definition_id,
    kpiCode: row.kpi_code,
    kpiName: row.kpi_name,
    unit: row.kpi_unit,
    polarity: row.kpi_polarity,
    targetTemplate: row.target_template ?? {},
    weight: row.weight ?? "0",
    latestMeasuredValue: row.latest_measured_value,
    latestTargetValue: row.latest_target_value,
    latestRecordedAt: row.latest_recorded_at ? row.latest_recorded_at.toISOString() : null,
    assignedTarget: row.kpi_target_id
      ? {
          kpiTargetId: row.kpi_target_id,
          periodStart: toDateOnly(row.kpi_target_period_start) ?? "",
          periodEnd: toDateOnly(row.kpi_target_period_end) ?? "",
          targetValue: row.kpi_target_target_value,
          minimumValue: row.kpi_target_minimum_value,
          stretchValue: row.kpi_target_stretch_value,
          unit: row.kpi_target_unit,
        }
      : null,
  }));
  return { items, total: items.length };
}

/* --- #99 F5 (S1061): le tre superfici che I17 pretendeva e non c'erano ---------------
 *
 * Ciascuna copre una tabella che il censimento di `check_completezza_self.py` dava
 * SCOPERTA: dato popolato che descrive la persona e che nessuna rotta le faceva leggere.
 * ------------------------------------------------------------------------------------ */

/** I rapporti di mentoring reali, dai DUE lati: si è mentore di qualcuno e allievo di
 *  qualcun altro, e la stessa persona può essere entrambe le cose.
 *
 *  Fino a S1061 il portale mostrava solo `sys_mentor_match_scores` — i **suggerimenti**.
 *  Vedere chi si potrebbe avere come mentore senza vedere chi si ha davvero è la forma
 *  peggiore di mezza verità: sembra che il dato ci sia. */
export async function listMyMentorships(
  q: DbConnector,
  userId: string,
  tenantId: string,
): Promise<{ items: MeMentorship[]; total: number }> {
  const res = await q.query<{
    mentorship_id: string;
    role: string;
    counterpart_user_id: string | null;
    counterpart_name: string | null;
    mentorship_status: string;
    mentorship_focus_areas: string[] | null;
    mentorship_goals: string[] | null;
    mentorship_meeting_frequency: string | null;
    mentorship_start_date: Date | null;
    mentorship_end_date: Date | null;
  }>(
    `SELECT m.mentorship_id,
            CASE WHEN m.mentorship_mentor_user_id = $1 THEN 'MENTOR' ELSE 'MENTEE' END AS role,
            CASE WHEN m.mentorship_mentor_user_id = $1
                 THEN m.mentorship_mentee_user_id ELSE m.mentorship_mentor_user_id END AS counterpart_user_id,
            nullif(trim(coalesce(u.user_first_name, '') || ' ' || coalesce(u.user_last_name, '')), '')
              AS counterpart_name,
            m.mentorship_status, m.mentorship_focus_areas, m.mentorship_goals,
            m.mentorship_meeting_frequency, m.mentorship_start_date, m.mentorship_end_date
       FROM sys.sys_mentorships m
       LEFT JOIN sys.sys_users u
         ON u.user_id = CASE WHEN m.mentorship_mentor_user_id = $1
                             THEN m.mentorship_mentee_user_id ELSE m.mentorship_mentor_user_id END
      WHERE (m.mentorship_mentor_user_id = $1 OR m.mentorship_mentee_user_id = $1)
        AND m.mentorship_tenant_id = $2
      ORDER BY m.mentorship_start_date DESC NULLS LAST`,
    [userId, tenantId],
  );
  const items: MeMentorship[] = res.rows.map((r) => ({
    mentorshipId: r.mentorship_id,
    role: r.role === "MENTOR" ? "MENTOR" : "MENTEE",
    counterpartUserId: r.counterpart_user_id,
    counterpartName: r.counterpart_name,
    status: r.mentorship_status,
    focusAreas: r.mentorship_focus_areas ?? [],
    goals: r.mentorship_goals ?? [],
    meetingFrequency: r.mentorship_meeting_frequency,
    startDate: toDateOnly(r.mentorship_start_date),
    endDate: toDateOnly(r.mentorship_end_date),
  }));
  return { items, total: items.length };
}

/** I processi aziendali a cui partecipo, col ruolo che vi ho.
 *
 *  845 righe che nessun modulo API leggeva — non «non esposte al portale personale»:
 *  invisibili ovunque, il caso che il cancello di esposizione (#79) esiste per trovare.
 *
 *  ADR-0044 passo 3a: sono le partecipazioni delle POSIZIONI che occupo oggi (frammento
 *  unico `PARTECIPANTI_OGGI_SQL`), non le righe che portano il mio nome. Chi cambia posto
 *  vede i processi del posto nuovo, senza che nessuno riscriva le partecipazioni. */
export async function listMyProcessParticipations(
  q: DbConnector,
  userId: string,
  tenantId: string,
): Promise<{ items: MeProcessParticipation[]; total: number }> {
  const res = await q.query<{
    participant_id: string;
    org_unit_process_id: string;
    process_name: string | null;
    organization_unit_name: string | null;
    role: string;
    is_active: boolean;
    position_id: string | null;
    position_title: string | null;
  }>(
    `SELECT pp.participant_id,
            pp.org_unit_process_id,
            -- Il nome del processo è quello del tenant (000462), come nella vista dell'owner: il nome del
            -- modello resta solo dove il tenant non ne ha uno. Due nomi per lo stesso processo erano un caso
            -- della confusione fra processi del modello e processi del tenant (2026-11-18).
            coalesce(tp.tenant_process_name, bpr.blueprint_process_name) AS process_name,
            ou.organization_unit_name,
            pp.role,
            pp.is_active,
            pp.position_id,
            pos.position_title
       FROM ${PARTECIPANTI_OGGI_SQL} pp
       LEFT JOIN sys.sys_positions pos
              ON pos.position_id = pp.position_id
       LEFT JOIN sys.sys_organization_unit_processes oup
              ON oup.organization_unit_process_id = pp.org_unit_process_id
       LEFT JOIN sys.sys_tenant_processes tp
              ON tp.tenant_process_id = oup.org_unit_process_tenant_process_id
             AND tp.tenant_process_tenant_id = oup.org_unit_process_tenant_id
       LEFT JOIN sys.sys_blueprint_process_registry bpr
              ON bpr.blueprint_process_id = oup.org_unit_process_blueprint_process_id
       LEFT JOIN sys.sys_organization_units ou
              ON ou.organization_unit_id = oup.org_unit_process_org_unit_id
      WHERE pp.user_id = $1
        AND pp.tenant_id = $2
      ORDER BY pp.is_active DESC, coalesce(tp.tenant_process_name, bpr.blueprint_process_name) NULLS LAST, pp.participant_id`,
    [userId, tenantId],
  );
  const items: MeProcessParticipation[] = res.rows.map((r) => ({
    participationId: r.participant_id,
    organizationUnitProcessId: r.org_unit_process_id,
    processName: r.process_name,
    organizationUnitName: r.organization_unit_name,
    role: r.role,
    isActive: r.is_active,
    positionId: r.position_id,
    positionTitle: r.position_title,
  }));
  return { items, total: items.length };
}

/** Chi lavora a un processo che possiedo, in tutte le unità che vi collaborano.
 *
 *  ADR-0036 §8, dominio `process_coordination` (scelta B di Enzo, 2026-10-27). Il punto di
 *  partenza è UNA MIA partecipazione: l'unità-processo indicata deve essere una in cui oggi
 *  occupo un posto OWNER. Se non lo è si restituisce `null`, e il chiamante risponde 404 —
 *  «non è tuo» e «non esiste» non si distinguono.
 *
 *  Il processo è il modello (`blueprint_process_id`) di quella riga; le unità che vi
 *  collaborano sono tutte le righe dello stesso tenant con lo stesso modello, qualunque sia
 *  il loro ruolo RACI. Le persone si ricavano dai posti (`PARTECIPANTI_OGGI_SQL`, ADR-0044):
 *  una posizione vacante partecipa ma non porta nessun nome.
 *
 *  ⚠ Cosa NON fa, ed è la metà della decisione: non allarga `functionalScopeUserIds`. Le
 *  attività di queste persone (approvazioni, squadre, progetti) non portano il processo a cui
 *  appartengono, quindi allargare l'asse funzionale aprirebbe all'owner TUTTE le loro
 *  attività — proprio ciò che la scelta B esclude. */
export async function listProcessCollaborators(
  q: DbConnector,
  ownerUserId: string,
  tenantId: string,
  organizationUnitProcessId: string,
): Promise<{
  organizationUnitProcessId: string;
  processName: string | null;
  items: MeProcessCollaborator[];
  total: number;
} | null> {
  const mio = await q.query<{ blueprint_process_id: string; process_name: string | null }>(
    `SELECT oup.org_unit_process_blueprint_process_id AS blueprint_process_id,
            coalesce(tp.tenant_process_name, bpr.blueprint_process_name) AS process_name
       FROM sys.sys_organization_unit_processes oup
       LEFT JOIN sys.sys_tenant_processes tp
              ON tp.tenant_process_id = oup.org_unit_process_tenant_process_id
             AND tp.tenant_process_tenant_id = oup.org_unit_process_tenant_id
       LEFT JOIN sys.sys_blueprint_process_registry bpr
              ON bpr.blueprint_process_id = oup.org_unit_process_blueprint_process_id
      WHERE oup.organization_unit_process_id = $1
        AND oup.org_unit_process_tenant_id = $2
        AND EXISTS (SELECT 1 FROM ${PARTECIPANTI_OGGI_SQL} mine
                     WHERE mine.org_unit_process_id = oup.organization_unit_process_id
                       AND mine.user_id = $3
                       AND mine.role = 'OWNER'
                       AND mine.is_active)`,
    [organizationUnitProcessId, tenantId, ownerUserId],
  );
  const processo = mio.rows[0];
  if (!processo) return null;

  const res = await q.query<{
    participant_id: string;
    org_unit_process_id: string;
    organization_unit_name: string | null;
    unit_role: string;
    participant_role: string;
    position_id: string;
    position_title: string | null;
    user_id: string;
    person_name: string | null;
  }>(
    `SELECT pp.participant_id,
            pp.org_unit_process_id,
            ou.organization_unit_name,
            oup.org_unit_process_role AS unit_role,
            pp.role                   AS participant_role,
            pp.position_id,
            pos.position_title,
            pp.user_id,
            nullif(trim(coalesce(u.user_first_name, '') || ' ' || coalesce(u.user_last_name, '')), '')
              AS person_name
       FROM ${PARTECIPANTI_OGGI_SQL} pp
       JOIN sys.sys_organization_unit_processes oup
         ON oup.organization_unit_process_id = pp.org_unit_process_id
       LEFT JOIN sys.sys_organization_units ou
              ON ou.organization_unit_id = oup.org_unit_process_org_unit_id
       LEFT JOIN sys.sys_positions pos
              ON pos.position_id = pp.position_id
       LEFT JOIN sys.sys_users u
              ON u.user_id = pp.user_id
      WHERE pp.is_active
        AND pp.tenant_id = $1
        AND oup.org_unit_process_tenant_id = $1
        AND oup.org_unit_process_blueprint_process_id = $2
      ORDER BY CASE oup.org_unit_process_role
                 WHEN 'OWNER' THEN 0 WHEN 'CONTRIBUTOR' THEN 1
                 WHEN 'CONSULTED' THEN 2 ELSE 3 END,
               ou.organization_unit_name NULLS LAST, person_name NULLS LAST, pp.participant_id`,
    [tenantId, processo.blueprint_process_id],
  );
  const items: MeProcessCollaborator[] = res.rows.map((r) => ({
    participationId: r.participant_id,
    organizationUnitProcessId: r.org_unit_process_id,
    organizationUnitName: r.organization_unit_name,
    unitRole: r.unit_role,
    participantRole: r.participant_role,
    positionId: r.position_id,
    positionTitle: r.position_title,
    userId: r.user_id,
    personName: r.person_name,
  }));
  return {
    organizationUnitProcessId,
    processName: processo.process_name,
    items,
    total: items.length,
  };
}

/** Il processo `$1` del tenant `$2` e i suoi sottoprocessi attivi: le attività di un sottoprocesso
 *  restano attività del processo di chi lo possiede. */
const PROCESSO_E_SOTTOPROCESSI_SQL = `(SELECT x.tenant_process_id FROM sys.sys_tenant_processes x
   WHERE x.tenant_process_tenant_id = $2
     AND (x.tenant_process_id = $1 OR (x.tenant_process_parent_id = $1 AND x.tenant_process_is_active)))`;

/** Le attività di un processo che possiedo, e quanto lavoro vi appartiene (ADR-0049).
 *
 *  Stesso appoggio di `listProcessCollaborators`: l'unità-processo indicata deve essere una in cui
 *  oggi occupo un posto OWNER, altrimenti `null` e il chiamante risponde 404. Il processo è quello
 *  del tenant (`org_unit_process_tenant_process_id`, 000462); finché il riempimento non l'ha
 *  scritto la riga non ne ha, e la risposta lo dice con `tenantProcessId = null` e liste vuote.
 *
 *  Le richieste si CONTANO e basta: tipo, stato, attività. È la cella ACTIVITY = read di
 *  `process_coordination`; titolo, corpo e persone delle richieste restano fuori (I18). */
export async function listProcessActivities(
  q: DbConnector,
  ownerUserId: string,
  tenantId: string,
  organizationUnitProcessId: string,
): Promise<{
  organizationUnitProcessId: string;
  tenantProcessId: string | null;
  processName: string | null;
  activities: MeProcessActivity[];
  requests: MeProcessRequestCount[];
  requestTotal: number;
} | null> {
  const mio = await q.query<{ tenant_process_id: string | null; process_name: string | null; org_unit_id: string }>(
    `SELECT oup.org_unit_process_tenant_process_id AS tenant_process_id,
            coalesce(tp.tenant_process_name, bpr.blueprint_process_name) AS process_name,
            oup.org_unit_process_org_unit_id AS org_unit_id
       FROM sys.sys_organization_unit_processes oup
       LEFT JOIN sys.sys_tenant_processes tp
              ON tp.tenant_process_id = oup.org_unit_process_tenant_process_id
             AND tp.tenant_process_tenant_id = oup.org_unit_process_tenant_id
       LEFT JOIN sys.sys_blueprint_process_registry bpr
              ON bpr.blueprint_process_id = oup.org_unit_process_blueprint_process_id
      WHERE oup.organization_unit_process_id = $1
        AND oup.org_unit_process_tenant_id = $2
        AND EXISTS (SELECT 1 FROM ${PARTECIPANTI_OGGI_SQL} mine
                     WHERE mine.org_unit_process_id = oup.organization_unit_process_id
                       AND mine.user_id = $3
                       AND mine.role = 'OWNER'
                       AND mine.is_active)`,
    [organizationUnitProcessId, tenantId, ownerUserId],
  );
  const processo = mio.rows[0];
  if (!processo) return null;
  if (!processo.tenant_process_id) {
    return {
      organizationUnitProcessId, tenantProcessId: null, processName: processo.process_name,
      activities: [], requests: [], requestTotal: 0,
    };
  }

  const passi = await q.query<{
    step_id: string; code: string; name: string; ordinal: number;
    unit_id: string | null; unit_name: string | null; request_count: string;
  }>(
    `SELECT s.tenant_process_step_id AS step_id, s.tenant_process_step_code AS code,
            s.tenant_process_step_name AS name, s.tenant_process_step_ordinal AS ordinal,
            s.tenant_process_step_org_unit_id AS unit_id, ou.organization_unit_name AS unit_name,
            (SELECT count(*) FROM sys.sys_approval_requests a
              WHERE a.approval_request_tenant_id = $2
                AND a.approval_request_tenant_process_step_id = s.tenant_process_step_id) AS request_count
       FROM sys.sys_tenant_process_steps s
       JOIN sys.sys_tenant_processes tp ON tp.tenant_process_id = s.tenant_process_step_process_id
       LEFT JOIN sys.sys_organization_units ou
              ON ou.organization_unit_id = s.tenant_process_step_org_unit_id
             AND ou.organization_unit_tenant_id = $2
      WHERE s.tenant_process_step_process_id IN ${PROCESSO_E_SOTTOPROCESSI_SQL}
        AND s.tenant_process_step_tenant_id = $2
      ORDER BY tp.tenant_process_level, tp.tenant_process_name, s.tenant_process_step_ordinal, s.tenant_process_step_code`,
    [processo.tenant_process_id, tenantId],
  );
  const conti = await q.query<{ resource_type: string | null; status: string; step_code: string | null; n: string }>(
    `SELECT a.approval_request_resource_type AS resource_type, a.approval_request_status AS status,
            s.tenant_process_step_code AS step_code, count(*) AS n
       FROM sys.sys_approval_requests a
       LEFT JOIN sys.sys_tenant_process_steps s
              ON s.tenant_process_step_id = a.approval_request_tenant_process_step_id
      WHERE a.approval_request_tenant_id = $2
        AND a.approval_request_tenant_process_id IN ${PROCESSO_E_SOTTOPROCESSI_SQL}
      GROUP BY 1, 2, 3
      ORDER BY 1 NULLS LAST, 2, 3 NULLS FIRST`,
    [processo.tenant_process_id, tenantId],
  );
  const requests: MeProcessRequestCount[] = conti.rows.map((r) => ({
    resourceType: r.resource_type, status: r.status, stepCode: r.step_code, count: Number(r.n),
  }));
  return {
    organizationUnitProcessId,
    tenantProcessId: processo.tenant_process_id,
    processName: processo.process_name,
    activities: passi.rows.map((r) => ({
      stepId: r.step_id,
      code: r.code,
      name: r.name,
      ordinal: r.ordinal,
      organizationUnitName: r.unit_name,
      isOwnerUnit: r.unit_id !== null && r.unit_id === processo.org_unit_id,
      requestCount: Number(r.request_count),
    })),
    requests,
    requestTotal: requests.reduce((t, r) => t + r.count, 0),
  };
}

/** Il punteggio di divario di competenze calcolato su di me.
 *
 *  Si espongono anche modello e data, non il punteggio nudo: è la prescrizione che Enzo
 *  ha dato il 2026-08-04 per le predizioni, e questa è la stessa specie di dato. */
export async function listMySkillGapScores(
  q: DbConnector,
  userId: string,
  tenantId: string,
): Promise<{ items: MeSkillGapScore[]; total: number }> {
  const res = await q.query<{
    skill_gap_score_id: string;
    skill_gap_score_position_id: string | null;
    position_title: string | null;
    skill_gap_score_value: string | null;
    skill_gap_score_segment: string | null;
    skill_gap_score_model_version: string | null;
    skill_gap_score_computed_at: Date | null;
  }>(
    `SELECT s.skill_gap_score_id, s.skill_gap_score_position_id,
            p.position_title,
            s.skill_gap_score_value::text AS skill_gap_score_value,
            s.skill_gap_score_segment, s.skill_gap_score_model_version,
            s.skill_gap_score_computed_at
       FROM sys.sys_skill_gap_scores s
       LEFT JOIN sys.sys_positions p ON p.position_id = s.skill_gap_score_position_id
      WHERE s.skill_gap_score_user_id = $1
        AND s.skill_gap_score_tenant_id = $2
      ORDER BY s.skill_gap_score_computed_at DESC NULLS LAST`,
    [userId, tenantId],
  );
  const items: MeSkillGapScore[] = res.rows.map((r) => ({
    skillGapScoreId: r.skill_gap_score_id,
    positionId: r.skill_gap_score_position_id,
    positionTitle: r.position_title,
    score: r.skill_gap_score_value,
    segment: r.skill_gap_score_segment,
    modelVersion: r.skill_gap_score_model_version,
    computedAt: r.skill_gap_score_computed_at ? r.skill_gap_score_computed_at.toISOString() : null,
  }));
  return { items, total: items.length };
}

/* --- certifications (ESS-11) ----------------------------------------- */

interface CertRow {
  user_certification_id: string;
  user_certification_name: string;
  user_certification_issuer: string;
  user_certification_issued_date: Date | null;
  user_certification_expires_date: Date | null;
  user_certification_credential_id: string | null;
  user_certification_document_uri: string | null;
  user_certification_metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

function toCert(r: CertRow): MeCertification {
  return {
    userCertificationId: r.user_certification_id,
    name: r.user_certification_name,
    issuer: r.user_certification_issuer,
    issuedDate: r.user_certification_issued_date ? toDateOnly(r.user_certification_issued_date) : null,
    expiresDate: r.user_certification_expires_date ? toDateOnly(r.user_certification_expires_date) : null,
    credentialId: r.user_certification_credential_id,
    documentUri: r.user_certification_document_uri,
    metadata: r.user_certification_metadata,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

const CERT_COLS = `user_certification_id, user_certification_name, user_certification_issuer,
  user_certification_issued_date, user_certification_expires_date, user_certification_credential_id,
  user_certification_document_uri, user_certification_metadata, created_at, updated_at`;

export async function listMyCertifications(
  q: DbConnector,
  userId: string,
): Promise<{ items: MeCertification[]; total: number }> {
  const r = await q.query<CertRow>(
    `SELECT ${CERT_COLS} FROM sys.sys_user_certifications
      WHERE user_certification_user_id = $1
      ORDER BY user_certification_issued_date DESC NULLS LAST, user_certification_name`,
    [userId],
  );
  const items = r.rows.map(toCert);
  return { items, total: items.length };
}

export async function insertMyCertification(
  q: DbConnector,
  userId: string,
  tenantId: string,
  body: CreateMeCertificationBody,
): Promise<MeCertification> {
  const r = await q.query<CertRow>(
    `INSERT INTO sys.sys_user_certifications (
       user_certification_user_id, user_certification_tenant_id,
       user_certification_name, user_certification_issuer,
       user_certification_issued_date, user_certification_expires_date,
       user_certification_credential_id, user_certification_document_uri,
       user_certification_metadata, created_by, updated_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $1, $1)
     RETURNING ${CERT_COLS}`,
    [
      userId,
      tenantId,
      body.name,
      body.issuer,
      body.issuedDate ?? null,
      body.expiresDate ?? null,
      body.credentialId ?? null,
      body.documentUri ?? null,
      JSON.stringify(body.metadata ?? {}),
    ],
  );
  return toCert(r.rows[0]!);
}

/* --- documents (ESS-12) ---------------------------------------------- */

interface DocRow {
  user_document_id: string;
  user_document_kind: string;
  user_document_title: string;
  user_document_uri: string;
  user_document_mime_type: string | null;
  user_document_size_bytes: string | null;
  user_document_metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

function toDoc(r: DocRow): MeDocument {
  return {
    userDocumentId: r.user_document_id,
    kind: r.user_document_kind as MeDocument["kind"],
    title: r.user_document_title,
    uri: r.user_document_uri,
    mimeType: r.user_document_mime_type,
    sizeBytes: r.user_document_size_bytes !== null ? Number(r.user_document_size_bytes) : null,
    metadata: r.user_document_metadata,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

export async function listMyDocuments(
  q: DbConnector,
  userId: string,
): Promise<{ items: MeDocument[]; total: number }> {
  const r = await q.query<DocRow>(
    `SELECT user_document_id, user_document_kind, user_document_title, user_document_uri,
            user_document_mime_type, user_document_size_bytes::text AS user_document_size_bytes,
            user_document_metadata, created_at, updated_at
       FROM sys.sys_user_documents
      WHERE user_document_user_id = $1
      ORDER BY created_at DESC`,
    [userId],
  );
  const items = r.rows.map(toDoc);
  return { items, total: items.length };
}

/* --- preferences (WS-4 P1) ------------------------------------------- */

interface PreferenceRow {
  user_preference_theme: UserPreference["theme"];
  user_preference_locale: UserPreference["locale"];
  user_preference_sidebar_order: string[] | null;
}

/** The caller's stored UI preferences, or the brand defaults when no row exists yet. */
export async function loadPreferences(q: DbConnector, userId: string): Promise<UserPreference> {
  const res = await q.query<PreferenceRow>(
    `SELECT user_preference_theme, user_preference_locale, user_preference_sidebar_order
       FROM sys.sys_user_preferences WHERE user_preference_user_id = $1`,
    [userId],
  );
  const row = res.rows[0];
  if (!row) {
    return {
      theme: ME_PREFERENCE_DEFAULTS.theme,
      locale: ME_PREFERENCE_DEFAULTS.locale,
      sidebarOrder: null,
    };
  }
  return {
    theme: row.user_preference_theme,
    locale: row.user_preference_locale,
    sidebarOrder: row.user_preference_sidebar_order,
  };
}

/** Upsert the 1:1 preferences row. A field omitted from `patch` keeps its current stored value
 *  (or the default if no row exists). Returns the resulting full preference. */
export async function upsertPreferences(
  q: DbConnector, userId: string, tenantId: string | null, patch: UpdateUserPreferenceBody,
): Promise<UserPreference> {
  // $3/$5 carry the raw patch (NULL when the field is omitted). On INSERT (no row yet) an omitted
  // field falls back to the brand default ($4/$6); on UPDATE an omitted field keeps the stored value.
  // PATCH is a true partial update. La colonna user_preference_palette non si tocca più (24/11/2026):
  // alla prima riga prende il default del DB, e nessuno la legge.
  const res = await q.query<PreferenceRow>(
    `INSERT INTO sys.sys_user_preferences (
        user_preference_user_id, user_preference_tenant_id,
        user_preference_theme, user_preference_locale, user_preference_sidebar_order, created_by, updated_by
      ) VALUES ($1, $2, COALESCE($3, $4), COALESCE($5, $6), $8::jsonb, $1, $1)
      ON CONFLICT (user_preference_user_id) DO UPDATE SET
        user_preference_theme   = COALESCE($3, sys.sys_user_preferences.user_preference_theme),
        user_preference_locale  = COALESCE($5, sys.sys_user_preferences.user_preference_locale),
        -- $7: l ordine dei gruppi e nel patch; null nel patch lo azzera (ordine standard),
        -- l omissione lo lascia com e.
        user_preference_sidebar_order = CASE WHEN $7 THEN $8::jsonb ELSE sys.sys_user_preferences.user_preference_sidebar_order END,
        user_preference_tenant_id = COALESCE(sys.sys_user_preferences.user_preference_tenant_id, EXCLUDED.user_preference_tenant_id),
        updated_at = now(),
        updated_by = $1
      RETURNING user_preference_theme, user_preference_locale, user_preference_sidebar_order`,
    [
      userId,
      tenantId,
      patch.theme ?? null,
      ME_PREFERENCE_DEFAULTS.theme,
      patch.locale ?? null,
      ME_PREFERENCE_DEFAULTS.locale,
      patch.sidebarOrder !== undefined,
      patch.sidebarOrder === undefined || patch.sidebarOrder === null ? null : JSON.stringify(patch.sidebarOrder),
    ],
  );
  const r = res.rows[0]!;
  return {
    theme: r.user_preference_theme,
    locale: r.user_preference_locale,
    sidebarOrder: r.user_preference_sidebar_order,
  };
}

/* --- #59 F/F5 (ADR-0031): il mio sviluppo — score calcolati self ------------ */

interface FlightRiskFeatureRow {
  feature?: unknown;
  weight?: unknown;
  raw?: unknown;
  normalized?: unknown;
  contribution?: unknown;
}

/** The caller's OWN flight-risk score + capability (EMPLOYEE) score, evidence
 *  included (the model's derivation payload). Self-scope by construction. */
export async function readMyDevelopment(
  q: DbConnector,
  userId: string,
): Promise<{
  flightRisk: {
    value: number; band: "LOW" | "MEDIUM" | "HIGH"; modelVersion: string; computedAt: string;
    factors: Array<{ feature: string; weight: number; raw: number | null; normalized: number | null; contribution: number }>;
  } | null;
  capability: { value: number; coverage: number | null; modelVersion: string; computedAt: string } | null;
}> {
  const fr = await q.query<{
    value: string; band: string; model_version: string; computed_at: Date;
    payload: { derivation?: { features?: FlightRiskFeatureRow[] } } | null;
  }>(
    `SELECT flight_risk_score_value AS value, flight_risk_score_band AS band,
            flight_risk_score_model_version AS model_version,
            flight_risk_score_computed_at   AS computed_at,
            flight_risk_score_payload       AS payload
       FROM sys.sys_flight_risk_scores
      WHERE flight_risk_score_user_id = $1
      ORDER BY flight_risk_score_computed_at DESC
      LIMIT 1`,
    [userId],
  );
  const cap = await q.query<{
    value: string; coverage: string | null; model_version: string; computed_at: Date;
  }>(
    `SELECT capability_score_value AS value, capability_score_coverage AS coverage,
            capability_score_model_version AS model_version,
            capability_score_computed_at   AS computed_at
       FROM sys.sys_capability_scores
      WHERE capability_score_subject_type = 'EMPLOYEE'
        AND capability_score_subject_id = $1
      ORDER BY capability_score_computed_at DESC
      LIMIT 1`,
    [userId],
  );

  const frRow = fr.rows[0];
  const capRow = cap.rows[0];
  const num = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;

  return {
    flightRisk: frRow
      ? {
          value: Number(frRow.value),
          // CHECK-constrained column (RD-08) — the union is the live domain
          band: frRow.band as "LOW" | "MEDIUM" | "HIGH",
          modelVersion: frRow.model_version,
          computedAt: frRow.computed_at.toISOString(),
          factors: (frRow.payload?.derivation?.features ?? []).map((f) => ({
            feature: String(f.feature ?? "unknown"),
            weight: num(f.weight) ?? 0,
            raw: num(f.raw),
            normalized: num(f.normalized),
            contribution: num(f.contribution) ?? 0,
          })),
        }
      : null,
    capability: capRow
      ? {
          value: Number(capRow.value),
          coverage: capRow.coverage == null ? null : Number(capRow.coverage),
          modelVersion: capRow.model_version,
          computedAt: capRow.computed_at.toISOString(),
        }
      : null,
  };
}

/* --- esperienze professionali precedenti ------------------------------ */

/**
 * Il curriculum di chi chiama. Erano righe scritte e mai lette: la carriera di
 * una persona prima dell'ingresso in azienda restava invisibile nel portale.
 * La durata in mesi si calcola qui perche' e' quello che un curriculum mostra —
 * non l'aritmetica fra due date lasciata al client.
 */
export async function listMyProfessionalExperiences(q: DbConnector, userId: string) {
  const res = await q.query<{
    user_prof_exp_id: string; user_prof_exp_employer: string;
    user_prof_exp_role_title: string; user_prof_exp_industry: string | null;
    user_prof_exp_start_date: Date; user_prof_exp_end_date: Date | null;
    user_prof_exp_description: string | null; mesi: string | null;
  }>(
    `SELECT user_prof_exp_id, user_prof_exp_employer, user_prof_exp_role_title,
            user_prof_exp_industry, user_prof_exp_start_date, user_prof_exp_end_date,
            user_prof_exp_description,
            CASE WHEN user_prof_exp_end_date IS NULL THEN NULL
                 ELSE (extract(year  FROM age(user_prof_exp_end_date, user_prof_exp_start_date)) * 12
                     + extract(month FROM age(user_prof_exp_end_date, user_prof_exp_start_date)))::text
            END AS mesi
       FROM sys.sys_user_professional_experiences
      WHERE user_prof_exp_user_id = $1
      ORDER BY user_prof_exp_start_date DESC`,
    [userId],
  );
  const items = res.rows.map((r) => ({
    professionalExperienceId: r.user_prof_exp_id,
    employer: r.user_prof_exp_employer,
    roleTitle: r.user_prof_exp_role_title,
    industry: r.user_prof_exp_industry,
    startDate: toDateOnly(r.user_prof_exp_start_date)!,
    endDate: toDateOnly(r.user_prof_exp_end_date),
    description: r.user_prof_exp_description,
    durationMonths: r.mesi === null ? null : Number(r.mesi),
  }));
  return { items, total: items.length };
}

/* --- ciò che un algoritmo dice di me (#126, Enzo 2026-08-04) ------------------------- */

export interface MyPredictionRow {
  predictionId: string; type: string; value: number | null; label: string | null;
  confidence: number | null; computedAt: string | null; validUntil: string | null;
  modelName: string | null; modelVersion: string | null; modelAlgorithm: string | null;
}

/** Le predizioni che un modello ha calcolato SU DI ME.
 *
 *  Misura del 2026-08-04: 468 righe su 156 persone di 158 — quasi tutti avevano una
 *  predizione su di sé che non potevano vedere. Decisione di Enzo: visibile.
 *
 *  Il modello viene esposto insieme al punteggio, e non è un vezzo: un numero nudo che
 *  dice «0,93» su una persona non è un'informazione, è una sentenza senza processo. Chi
 *  legge deve poter vedere quale modello lo ha prodotto, con che algoritmo e quando. */
export async function listMyPredictions(
  q: DbConnector, userId: string, tenantId: string,
): Promise<MyPredictionRow[]> {
  const res = await q.query<{
    prediction_id: string; prediction_type: string; prediction_value: string | null;
    prediction_label: string | null; prediction_confidence: string | null;
    prediction_computed_at: Date | null; prediction_valid_until: Date | null;
    model_name: string | null; model_version: string | null; model_algorithm: string | null;
  }>(
    `SELECT p.prediction_id, p.prediction_type, p.prediction_value, p.prediction_label,
            p.prediction_confidence, p.prediction_computed_at, p.prediction_valid_until,
            m.model_name, m.model_version, m.model_algorithm
       FROM sys.sys_model_predictions p
       LEFT JOIN sys.sys_predictive_models m ON m.model_id = p.prediction_model_id
      WHERE p.prediction_subject_user_id = $1
        AND p.prediction_tenant_id = $2
      ORDER BY p.prediction_computed_at DESC NULLS LAST, p.prediction_type`,
    [userId, tenantId],
  );
  return res.rows.map((r) => ({
    predictionId: r.prediction_id,
    type: r.prediction_type,
    value: r.prediction_value === null ? null : Number(r.prediction_value),
    label: r.prediction_label,
    confidence: r.prediction_confidence === null ? null : Number(r.prediction_confidence),
    computedAt: r.prediction_computed_at ? r.prediction_computed_at.toISOString() : null,
    validUntil: r.prediction_valid_until ? r.prediction_valid_until.toISOString() : null,
    modelName: r.model_name,
    modelVersion: r.model_version,
    modelAlgorithm: r.model_algorithm,
  }));
}

export interface MyMentorMatchRow {
  matchId: string; skillName: string | null; myLevel: number | null;
  mentorLevel: number | null; score: number | null; isRecommended: boolean;
  mentorName: string | null; expiresAt: string | null;
}

/** Gli abbinamenti con un mentore in cui l'ALLIEVO sono io.
 *
 *  Enzo, 2026-08-04: visibile, «ma solo il punteggio dell'allievo verso i PROPRI mentori».
 *  Da qui il filtro su `match_mentee_user_id` e NON su `match_mentor_user_id`: dal lato
 *  mentore la stessa tabella sarebbe una graduatoria fra persone — chi mi è stato
 *  abbinato e con che punteggio rispetto agli altri — e quella non è cosa mia.
 *  `match_recommendation_rank` non esce: è la posizione in una classifica. */
export async function listMyMentorMatches(
  q: DbConnector, userId: string, tenantId: string,
): Promise<MyMentorMatchRow[]> {
  const res = await q.query<{
    match_id: string; match_skill_name: string | null;
    match_mentee_level: string | null; match_mentor_level: string | null;
    match_score: string | null; match_is_recommended: boolean;
    mentor_name: string | null; match_expires_at: Date | null;
  }>(
    `SELECT mm.match_id, mm.match_skill_name, mm.match_mentee_level, mm.match_mentor_level,
            mm.match_score, mm.match_is_recommended, mm.match_expires_at,
            nullif(trim(coalesce(u.user_first_name, '') || ' ' || coalesce(u.user_last_name, '')), '')
              AS mentor_name
       FROM sys.sys_mentor_match_scores mm
       LEFT JOIN sys.sys_users u ON u.user_id = mm.match_mentor_user_id
      WHERE mm.match_mentee_user_id = $1
        AND mm.match_tenant_id = $2
      ORDER BY mm.match_score DESC NULLS LAST`,
    [userId, tenantId],
  );
  return res.rows.map((r) => ({
    matchId: r.match_id,
    skillName: r.match_skill_name,
    myLevel: r.match_mentee_level === null ? null : Number(r.match_mentee_level),
    mentorLevel: r.match_mentor_level === null ? null : Number(r.match_mentor_level),
    score: r.match_score === null ? null : Number(r.match_score),
    isRecommended: r.match_is_recommended,
    mentorName: r.mentor_name,
    expiresAt: r.match_expires_at ? r.match_expires_at.toISOString() : null,
  }));
}

/** Le mie rilevazioni di umore, carico e soddisfazione — le ho scritte io.
 *
 *  Enzo, 2026-08-13, come estensione derivata della decisione sui sondaggi: ciò che la
 *  persona ha dichiarato di suo pugno, lo può rivedere. 2.834 righe su 157 persone, che
 *  `insights` legge già per calcolarne un punteggio — il punteggio esisteva, la materia
 *  prima no. */
export async function listMyPulseChecks(
  q: DbConnector, userId: string, tenantId: string,
): Promise<{
  pulseCheckId: string; date: string | null; weekNumber: number | null;
  moodScore: number | null; workloadScore: number | null;
  satisfactionScore: number | null; comment: string | null;
}[]> {
  const res = await q.query<{
    pulse_check_id: string; pulse_check_date: Date | null; pulse_check_week_number: number | null;
    pulse_check_mood_score: number | null; pulse_check_workload_score: number | null;
    pulse_check_satisfaction_score: number | null; pulse_check_comment: string | null;
  }>(
    `SELECT pulse_check_id, pulse_check_date, pulse_check_week_number,
            pulse_check_mood_score, pulse_check_workload_score,
            pulse_check_satisfaction_score, pulse_check_comment
       FROM sys.sys_pulse_checks
      WHERE pulse_check_subject_user_id = $1
        AND pulse_check_tenant_id = $2
      ORDER BY pulse_check_date DESC NULLS LAST`,
    [userId, tenantId],
  );
  return res.rows.map((r) => ({
    pulseCheckId: r.pulse_check_id,
    date: toDateOnly(r.pulse_check_date),
    weekNumber: r.pulse_check_week_number,
    moodScore: r.pulse_check_mood_score,
    workloadScore: r.pulse_check_workload_score,
    satisfactionScore: r.pulse_check_satisfaction_score,
    comment: r.pulse_check_comment,
  }));
}

/* --- Il mio spazio: gli elenchi da cui si sceglie (Enzo, 7/12/2026, scelta 2B) ---------------
 * Tutti e tre partono dalla posizione PRIMARIA attiva della persona collegata (lo stesso
 * criterio di `loadMyCareerPaths`) e restano nella sua azienda (`tenantId` = la sua, anche per
 * un mandato di piattaforma: in Il mio spazio guarda sé stesso). Senza posizione, gli elenchi
 * sono vuoti: niente si riempie con il catalogo dell'azienda. */

async function miaPosizione(q: DbConnector, userId: string): Promise<{ pid: string; titolo: string | null } | null> {
  const r = await q.query<{ pid: string; titolo: string | null }>(MIA_POSIZIONE_SQL, [userId]);
  return r.rows[0] ?? null;
}

/** Obiettivo di carriera: solo le posizioni che per me sono una crescita, professionale e
 *  retributiva (criterio PC-12, regola di Enzo del 7/12/2026). Le fonti, in quest'ordine: il
 *  ruolo a cui riporto, i piani di successione in cui sono candidato, i passi dei percorsi della
 *  mia posizione che vengono dopo il mio, le posizioni compatibili con il mio profilo.
 *  Crescita = fascia retributiva di arrivo con il punto medio più alto della mia; nella stessa
 *  fascia vale solo un livello di ruolo più alto, e solo per chi non guida una struttura. Chi
 *  guida una divisione, una direzione o sta nello staff della Direzione Generale non riceve
 *  posizioni compatibili: solo superiore, successione e passi verso l'alto. Le compatibili non
 *  superano di oltre il 60% il punto medio della mia fascia. Una posizione con lo stesso titolo
 *  nella stessa unità compare una volta sola: per chi sceglie è la stessa meta. */
export async function listMyCareerCandidates(
  q: DbConnector, userId: string, tenantId: string, limiteCompatibili: number,
): Promise<MeCareerCandidatesResponse> {
  const guida = await q.query<{
    titolo: string | null; fascia: string | null; leadership: boolean;
  }>(
    `${GUIDA_CARRIERA_SQL}
     SELECT titolo, fascia, leadership FROM guida`,
    [userId],
  );
  const io = guida.rows[0];
  if (!io) return { fromPositionTitle: null, fromBandName: null, leadership: false, items: [], total: 0 };
  const res = await q.query<{
    position_id: string; position_title: string | null; position_code: string; unit_name: string | null;
    motivo: CareerCandidateReason; passo: number | null; percorso: string | null; prontezza: string | null;
    score: string | null; fascia: string | null; aumento: string | null; seniority: string | null;
    seniority_su: boolean; coperte: string; richieste: string; primo: string | null; primo_livello: string | null;
  }>(
    `${GUIDA_CARRIERA_SQL},
     me AS (SELECT embedding FROM sys.sys_user_profile_embeddings WHERE user_id = $1),
     fonti AS (
       SELECT g.sup AS pid, 0 AS ordine, 'SUPERIORE' AS motivo, NULL::int AS passo, NULL::text AS percorso,
              NULL::text AS prontezza
         FROM guida g WHERE g.sup IS NOT NULL
       UNION ALL
       SELECT sp.succession_pool_position_id, 1, 'SUCCESSIONE', NULL, NULL, sc.successor_candidate_readiness_level
         FROM sys.sys_successor_candidates sc
         JOIN sys.sys_succession_pools sp ON sp.succession_pool_id = sc.successor_candidate_pool_id
        WHERE sc.successor_candidate_user_id = $1 AND sc.successor_candidate_tenant_id = $2
       UNION ALL
       SELECT s.career_path_step_target_position_id, 2, 'PASSO', s.career_path_step_ordinal, cp.career_path_name, NULL
         FROM guida g
         JOIN sys.sys_position_career_paths pcp ON pcp.position_id = g.pid
         JOIN sys.sys_career_paths cp ON cp.career_path_id = pcp.career_path_id
         JOIN sys.sys_career_path_steps s ON s.career_path_step_path_id = cp.career_path_id
        WHERE s.career_path_step_target_position_id IS NOT NULL
          AND s.career_path_step_ordinal > COALESCE((
                SELECT max(s2.career_path_step_ordinal) FROM sys.sys_career_path_steps s2
                 WHERE s2.career_path_step_path_id = cp.career_path_id
                   AND s2.career_path_step_target_position_id = g.pid), 0)
       UNION ALL
       SELECT x.position_id, 3, 'COMPATIBILE', NULL, NULL, NULL
         FROM guida g CROSS JOIN LATERAL (
           SELECT p.position_id
             FROM sys.sys_positions p
             JOIN sys.sys_job_role_embeddings jre ON jre.job_role_id = p.position_job_role_id
             JOIN fasce f ON f.position_id = p.position_id
            WHERE NOT g.leadership AND EXISTS (SELECT 1 FROM me)
              AND p.position_is_active AND p.position_tenant_id = $2 AND p.position_id <> g.pid
              AND ${CRESCITA_SQL}
              AND (f.mid IS NULL OR g.mid IS NULL OR f.mid <= g.mid * 1.6)
            ORDER BY jre.embedding <=> (SELECT embedding FROM me), p.position_code
            LIMIT $3) x),
     cand AS (
       SELECT DISTINCT ON (fo.pid) fo.*
         FROM fonti fo
         JOIN guida g ON true
         JOIN sys.sys_positions p ON p.position_id = fo.pid
         JOIN fasce f ON f.position_id = fo.pid
        WHERE p.position_is_active AND p.position_tenant_id = $2 AND fo.pid <> g.pid
          AND ${CRESCITA_SQL}
        ORDER BY fo.pid, fo.ordine, fo.passo)
     SELECT p.position_id, p.position_title, p.position_code, ou.organization_unit_name AS unit_name,
            c.motivo, c.passo, c.percorso, COALESCE(c.prontezza, pr.prontezza) AS prontezza,
            CASE WHEN jre.embedding IS NULL OR NOT EXISTS (SELECT 1 FROM me) THEN NULL
                 ELSE (1 - (jre.embedding <=> (SELECT embedding FROM me)))::text END AS score,
            f.nome AS fascia,
            CASE WHEN f.mid IS NULL OR g.mid IS NULL OR g.mid = 0 THEN NULL
                 ELSE round(100 * (f.mid - g.mid) / g.mid)::text END AS aumento,
            f.sen AS seniority, COALESCE(f.sen_r > g.sen_r, false) AS seniority_su,
            cop.coperte::text, cop.richieste::text, pp.primo, pp.primo_livello
       FROM cand c
       JOIN guida g ON true
       JOIN sys.sys_positions p ON p.position_id = c.pid
       JOIN fasce f ON f.position_id = c.pid
       LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
       LEFT JOIN sys.sys_job_role_embeddings jre ON jre.job_role_id = p.position_job_role_id
       -- La prontezza si cerca a parte: se il ruolo superiore è anche nel piano di successione,
       -- DISTINCT ON tiene il motivo SUPERIORE e senza questo la prontezza andrebbe persa.
       LEFT JOIN LATERAL (
         SELECT sc.successor_candidate_readiness_level AS prontezza
           FROM sys.sys_successor_candidates sc
           JOIN sys.sys_succession_pools sp ON sp.succession_pool_id = sc.successor_candidate_pool_id
          WHERE sc.successor_candidate_user_id = $1 AND sc.successor_candidate_tenant_id = $2
            AND sp.succession_pool_position_id = c.pid
          ORDER BY CASE sc.successor_candidate_readiness_level WHEN 'READY_NOW' THEN 0 WHEN 'READY_6_MONTHS' THEN 1
                   WHEN 'READY_1_YEAR' THEN 2 WHEN 'READY_2_YEARS' THEN 3 ELSE 4 END
          LIMIT 1) pr ON true
       CROSS JOIN LATERAL (
         SELECT count(*) AS richieste,
                count(*) FILTER (WHERE lu.skill_proficiency_level_rank >= lr.skill_proficiency_level_rank) AS coperte
           FROM sys.sys_position_skill_requirements psr
           LEFT JOIN sys.sys_user_skills us ON us.user_skill_skill_id = psr.skill_id AND us.user_skill_user_id = $1
           LEFT JOIN sys.sys_skill_proficiency_levels lu ON lu.skill_proficiency_level_code = us.user_skill_proficiency
           LEFT JOIN sys.sys_skill_proficiency_levels lr ON lr.skill_proficiency_level_code = psr.required_proficiency
          WHERE psr.position_id = c.pid) cop
       LEFT JOIN LATERAL (
         SELECT s.skill_name AS primo, psr.required_proficiency AS primo_livello
           FROM sys.sys_position_skill_requirements psr
           JOIN sys.sys_skills s ON s.skill_id = psr.skill_id
           LEFT JOIN sys.sys_user_skills us ON us.user_skill_skill_id = psr.skill_id AND us.user_skill_user_id = $1
           LEFT JOIN sys.sys_skill_proficiency_levels lu ON lu.skill_proficiency_level_code = us.user_skill_proficiency
           LEFT JOIN sys.sys_skill_proficiency_levels lr ON lr.skill_proficiency_level_code = psr.required_proficiency
          WHERE psr.position_id = c.pid
            AND (lu.skill_proficiency_level_rank IS NULL OR lu.skill_proficiency_level_rank < lr.skill_proficiency_level_rank)
          ORDER BY CASE psr.criticality WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
                   psr.weight DESC NULLS LAST, s.skill_name
          LIMIT 1) pp ON true
      ORDER BY c.ordine, c.passo NULLS LAST, f.mid NULLS LAST, p.position_title, p.position_code`,
    [userId, tenantId, limiteCompatibili],
  );
  const visti = new Set<string>();
  const items: MeCareerCandidatesResponse["items"] = [];
  for (const r of res.rows) {
    const titolo = r.position_title ?? r.position_code;
    const chiave = `${titolo}\u0000${r.unit_name ?? ""}`;
    if (visti.has(chiave)) continue;
    visti.add(chiave);
    items.push({
      positionId: r.position_id,
      positionTitle: titolo,
      unitName: r.unit_name,
      reason: r.motivo,
      pathStep: r.passo === null ? null : Number(r.passo),
      pathName: r.percorso,
      readiness: r.prontezza,
      score: r.score === null ? null : Number(r.score),
      toBandName: r.fascia,
      payIncreasePct: r.aumento === null ? null : Number(r.aumento),
      toSeniority: r.seniority,
      seniorityUp: r.seniority_su,
      skillsCovered: Number(r.coperte),
      skillsRequired: Number(r.richieste),
      firstStepSkill: r.primo,
      firstStepProficiency: r.primo_livello,
    });
  }
  return { fromPositionTitle: io.titolo, fromBandName: io.fascia, leadership: io.leadership, items, total: items.length };
}

/** Catalogo dei percorsi: quelli che la mia posizione richiede (obbligatori o consigliati) e
 *  quelli che sviluppano competenze che la mia posizione chiede. */
export async function listMyLearningCandidates(
  q: DbConnector, userId: string, tenantId: string,
): Promise<MeLearningCandidatesResponse> {
  const mia = await miaPosizione(q, userId);
  const res = await q.query<{
    learning_path_id: string; code: string; name: string; description: string | null;
    obbligatorio: boolean | null; competenze: string | null;
  }>(
    `WITH prim AS (${MIA_POSIZIONE_SQL}),
          req AS (
            SELECT plr.learning_path_id AS lpid, bool_or(plr.is_mandatory) AS obbligatorio
              FROM prim JOIN sys.sys_position_learning_requirements plr ON plr.position_id = prim.pid
             GROUP BY 1),
          comp AS (
            SELECT lps.learning_path_step_path_id AS lpid,
                   string_agg(DISTINCT s.skill_name, ', ' ORDER BY s.skill_name) AS competenze
              FROM prim
              JOIN sys.sys_position_skill_requirements psr ON psr.position_id = prim.pid
              JOIN sys.sys_skill_learning_mappings slm ON slm.skill_learning_mapping_skill_id = psr.skill_id
              JOIN sys.sys_learning_path_steps lps ON lps.learning_path_step_module_id = slm.skill_learning_mapping_module_id
              JOIN sys.sys_skills s ON s.skill_id = psr.skill_id
             GROUP BY 1)
     SELECT lp.learning_path_id, lp.learning_path_code AS code, lp.learning_path_name AS name,
            lp.learning_path_description AS description, req.obbligatorio, comp.competenze
       FROM sys.sys_learning_paths lp
       LEFT JOIN req ON req.lpid = lp.learning_path_id
       LEFT JOIN comp ON comp.lpid = lp.learning_path_id
      WHERE (req.lpid IS NOT NULL OR comp.lpid IS NOT NULL)
        AND (lp.learning_path_is_global OR lp.learning_path_tenant_id = $2)
      ORDER BY req.obbligatorio DESC NULLS LAST, lp.learning_path_name`,
    [userId, tenantId],
  );
  const items = res.rows.map((r) => ({
    learningPathId: r.learning_path_id, code: r.code, name: r.name, description: r.description,
    mandatory: r.obbligatorio, skills: r.competenze,
  }));
  return { fromPositionTitle: mia?.titolo ?? null, items, total: items.length };
}

/** Autovalutazione: le competenze che la mia posizione chiede (prima le più critiche) e quelle
 *  che ho già, visibili alla mia azienda come vuole `skillVisibleToTenant` per l'invio. */
export async function listMySkillCandidates(
  q: DbConnector, userId: string, tenantId: string,
): Promise<MeSkillCandidatesResponse> {
  const mia = await miaPosizione(q, userId);
  const res = await q.query<{
    skill_id: string; skill_code: string; skill_name: string;
    required_proficiency: string | null; criticality: string | null; current_proficiency: string | null;
  }>(
    `WITH prim AS (${MIA_POSIZIONE_SQL}),
          req AS (
            SELECT DISTINCT ON (psr.skill_id) psr.skill_id, psr.required_proficiency, psr.criticality
              FROM prim JOIN sys.sys_position_skill_requirements psr ON psr.position_id = prim.pid
             ORDER BY psr.skill_id, psr.weight DESC),
          mie AS (
            SELECT us.user_skill_skill_id AS skill_id, us.user_skill_proficiency
              FROM sys.sys_user_skills us WHERE us.user_skill_user_id = $1)
     SELECT s.skill_id, s.skill_code, s.skill_name,
            req.required_proficiency, req.criticality, mie.user_skill_proficiency AS current_proficiency
       FROM sys.sys_skills s
       LEFT JOIN req ON req.skill_id = s.skill_id
       LEFT JOIN mie ON mie.skill_id = s.skill_id
      WHERE (req.skill_id IS NOT NULL OR mie.skill_id IS NOT NULL)
        AND (s.skill_is_global OR s.skill_tenant_id = $2)
      ORDER BY (req.skill_id IS NULL),
               CASE req.criticality WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'LOW' THEN 3 ELSE 4 END,
               s.skill_name`,
    [userId, tenantId],
  );
  const items = res.rows.map((r) => ({
    skillId: r.skill_id, skillCode: r.skill_code, skillName: r.skill_name,
    requiredProficiency: r.required_proficiency, criticality: r.criticality,
    currentProficiency: r.current_proficiency,
  }));
  return { fromPositionTitle: mia?.titolo ?? null, items, total: items.length };
}
