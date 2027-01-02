/**
 * packages/shared/src/schemas/users.ts
 * Zod request/response schemas for /v1/users/*. Mirrors sys.sys_users +
 * sys.sys_user_auth_roles CHECK constraints.
 *
 * Per API_IMPLEMENTATION_PLAN §6 + AUTH_SECURITY_PLAN §6 matrix.
 */

import { z } from "zod";
import { paginationFields } from "./_pagination.js";
import { RoleCodeSchema } from "./role-codes.js";

export const USER_STATUS_VALUES = [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "PENDING_VERIFICATION",
  "DEACTIVATED",
] as const;
export type UserStatus = (typeof USER_STATUS_VALUES)[number];
export const UserStatusSchema = z.enum(USER_STATUS_VALUES);

export const USER_TYPE_VALUES = [
  "STANDARD",
  "GENERATED_INCUMBENT",
  "SERVICE",
] as const;
export type UserType = (typeof USER_TYPE_VALUES)[number];
export const UserTypeSchema = z.enum(USER_TYPE_VALUES);

/* --- read shape -------------------------------------------------------- */

export const UserSchema = z.object({
  userId: z.uuid(),
  tenantId: z.uuid(),
  email: z.email(),
  displayName: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  externalCode: z.string().nullable(),
  status: UserStatusSchema,
  type: UserTypeSchema,
  locale: z.string().nullable(),
  timezone: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type User = z.infer<typeof UserSchema>;

/* --- POST /v1/users ---------------------------------------------------- */

export const CreateUserBodySchema = z.object({
  email: z.email().max(254),
  displayName: z.string().min(1).max(255),
  /**
   * Target tenant for the new user. Optional and only honored for PLATFORM_
   * ADMIN actors (cross-tenant create). For TENANT_ADMIN, the service forces
   * the actor's own tenantId regardless of what's sent here.
   */
  tenantId: z.uuid().optional(),
  firstName: z.string().max(128).nullable().optional(),
  lastName: z.string().max(128).nullable().optional(),
  externalCode: z.string().max(64).nullable().optional(),
  status: UserStatusSchema.optional().default("PENDING_VERIFICATION"),
  type: UserTypeSchema.optional().default("STANDARD"),
  locale: z.string().max(16).nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});
export type CreateUserBody = z.infer<typeof CreateUserBodySchema>;

/* --- PATCH /v1/users/:id ----------------------------------------------- */

export const UpdateUserBodySchema = z.object({
  email: z.email().max(254).optional(),
  displayName: z.string().min(1).max(255).optional(),
  firstName: z.string().max(128).nullable().optional(),
  lastName: z.string().max(128).nullable().optional(),
  externalCode: z.string().max(64).nullable().optional(),
  status: UserStatusSchema.optional(),
  type: UserTypeSchema.optional(),
  locale: z.string().max(16).nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type UpdateUserBody = z.infer<typeof UpdateUserBodySchema>;

/**
 * Fields MANAGER and USER can submit when updating in their scope. Anything
 * else returns 403 from the service. Enforced at the service layer.
 */
export const NON_PRIVILEGED_UPDATABLE_FIELDS = [
  "displayName",
  "firstName",
  "lastName",
  "locale",
  "timezone",
  "metadata",
] as const satisfies ReadonlyArray<keyof UpdateUserBody>;

/* --- GET /v1/users (list) ---------------------------------------------- */

export const UserListQuerySchema = z.object({
  status: UserStatusSchema.optional(),
  type: UserTypeSchema.optional(),
  /** C4 (#42): ILIKE on display name OR email — lets approver/assignee pickers
   *  search server-side instead of filtering a `?limit=200` bulk fetch. */
  search: z.string().min(1).max(255).optional(),
  /** Regola R5 del repertorio interfacce (docs/kb/xtras/INTERFACCE_INTELLIGENTI.md):
   *  un mandato di piattaforma filtra per tenant; per chi ha un tenant e' ignorato,
   *  perche' il perimetro lo decide il servizio, non la richiesta. */
  tenantId: z.uuid().optional(),
  /** F3c: «IN_FORZA» = le persone che oggi lavorano nell'organizzazione (non disattivate, cessazione
   *  non ancora arrivata); «USCITI» = gli ex dipendenti, che restano nel tenant con la loro storia.
   *  Assente = tutte le utenze, come prima. */
  presenza: z.enum(["IN_FORZA", "USCITI"]).optional(),
  ...paginationFields(200, 50),
});
export type UserListQuery = z.infer<typeof UserListQuerySchema>;

/**
 * Una riga dell'elenco: la persona piu' il contesto che serve per riconoscerla
 * (regola R2 del repertorio interfacce): il ruolo che ricopre (titolo della posizione
 * primaria attiva), l'unita' in cui sta, la sede in cui opera (la filiale della prima
 * unita' antenata che ne ha una) e, per chi vede piu' tenant, il nome del tenant.
 * I campi sono null quando il dato non c'e': mai inventati.
 */
export const UserListItemSchema = UserSchema.extend({
  positionTitle: z.string().nullable(),
  organizationUnitName: z.string().nullable(),
  siteName: z.string().nullable(),
  siteCity: z.string().nullable(),
  tenantName: z.string().nullable(),
});
export type UserListItem = z.infer<typeof UserListItemSchema>;

export const UserListResponseSchema = z.object({
  items: z.array(UserListItemSchema),
  total: z.number().int().min(0),
});
export type UserListResponse = z.infer<typeof UserListResponseSchema>;

/* --- :id param --------------------------------------------------------- */

export const UserIdParamSchema = z.object({
  id: z.uuid(),
});
export type UserIdParam = z.infer<typeof UserIdParamSchema>;

/* --- role grants ------------------------------------------------------- */

export const RoleGrantSchema = z.object({
  grantId: z.uuid(),
  roleCode: RoleCodeSchema,
  tenantId: z.uuid().nullable(),
  grantedAt: z.iso.datetime(),
  grantedBy: z.uuid().nullable(),
  /** ADR-0050 D4 (mig 000475): l'atto approvato che regge la concessione di un mandato. */
  actId: z.uuid().nullable(),
  /** ADR-0050 D4: la data di revisione del mandato; null sui ruoli che non sono mandati. */
  reviewBy: z.iso.date().nullable(),
});
export type RoleGrant = z.infer<typeof RoleGrantSchema>;

export const RoleGrantListResponseSchema = z.object({
  items: z.array(RoleGrantSchema),
});
export type RoleGrantListResponse = z.infer<typeof RoleGrantListResponseSchema>;

export const GrantRoleBodySchema = z.object({
  roleCode: RoleCodeSchema,
  /**
   * For TENANT_ADMIN grants: ignored — service forces actor.tenantId.
   * For PLATFORM_ADMIN: optional — null grants platform-wide; otherwise
   * scopes to the supplied tenantId.
   */
  tenantId: z.uuid().nullable().optional(),
});
export type GrantRoleBody = z.infer<typeof GrantRoleBodySchema>;

export const GrantIdParamSchema = z.object({
  id: z.uuid(),
  grantId: z.uuid(),
});
export type GrantIdParam = z.infer<typeof GrantIdParamSchema>;

/* --- POST /v1/users/:id/access/remove · restore ------------------------ */

/** Togliere subito gli accessi, o ridarli: sempre con un motivo, che resta nella traccia. */
export const AccessChangeBodySchema = z.object({ reason: z.string().trim().min(3).max(500) });
export type AccessChangeBody = z.infer<typeof AccessChangeBodySchema>;

export const UserAccessSchema = z.object({
  status: UserStatusSchema,
  /** Se chi guarda può togliere o ridare gli accessi a questa persona: la pagina offre il comando solo allora. */
  canChange: z.boolean(),
  /** Dal più recente; vuoto per chi non amministra le utenze. */
  items: z.array(z.object({
    action: z.enum(["REMOVED", "RESTORED"]),
    reason: z.string(),
    at: z.iso.datetime(),
    byName: z.string().nullable(),
  })),
});
export type UserAccess = z.infer<typeof UserAccessSchema>;
