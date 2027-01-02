/**
 * apps/api/src/modules/auth/service.ts
 * Business logic for the auth module. Composed by routes.ts; the service is
 * a factory that takes its dependencies (jwt signer, mailer, logger, env)
 * so it stays unit-testable in isolation.
 *
 * Per AUTH_SECURITY_PLAN §3, §4, §5, §9, §13.
 */

import { randomUUID } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";

import { env } from "../../config/env.js";
import {
  REFRESH_TOKEN_TTL_SECONDS,
  type RoleCode,
} from "../../config/constants.js";
import { UnauthorizedError, NotFoundError, ForbiddenError, ApiError } from "../../errors/index.js";
import { pool, withTransaction } from "../../db/client.js";
import { aziendaChiusa } from "../../lib/accesso.js";
import { puoAmministrareRuoliDi, ruoliHannoMandatoPiattaforma, ruoliPortanoMandato } from "../../lib/scope/mandati.js";

import { hashPassword, verifyPassword } from "./password.js";
import { generateOpaqueToken, sha256Hex } from "./tokens.js";
import type { IMailer } from "./mailer.js";
import * as repo from "./repository.js";
import { profiliDi, profiloEffettivo, ruoliDelProfilo, tenantDelProfilo } from "./profili.js";
import {
  type EmailRateLimiter,
  sharedEmailRateLimiter,
} from "./email-rate-limit.js";
import { type MfaService, sharedMfaService } from "./mfa-service.js";
import { tenantRichiedeSecondoFattore } from "../../lib/secondo-fattore-tenant.js";

/* === Public types ======================================================== */

export interface LoginInput {
  email: string;
  password: string;
  ip: string | null;
  userAgent: string | null;
  /** MFA second-step: opaque challenge handle from the first-step response. */
  challengeToken?: string | undefined;
  /** MFA second-step: 6-digit TOTP code. */
  mfaCode?: string | undefined;
}

export interface LoginSuccess {
  status: "success";
  accessJwt: string;
  refreshToken: string;
  csrfToken: string;
  user: { userId: string; email: string };
  roles: RoleCode[];
  jwtTenantId: string | null;
  /** ADR-0066: il profilo della sessione (null = la persona ha solo USER). */
  activeRole: RoleCode | null;
}

/**
 * ADR-0066 D2: la persona ha più profili e deve sceglierne uno. Si emette una sessione di sola
 * scelta (claim `psel`, roles []), senza token di rinnovo, valida solo per leggere i propri
 * profili e sceglierne uno (`POST /v1/auth/active-role`).
 */
export interface LoginRoleSelectionRequired {
  status: "role_selection_required";
  accessJwt: string;
  csrfToken: string;
  user: { userId: string; email: string };
  profiles: RoleCode[];
  lastRoleCode: RoleCode | null;
}

/**
 * First-step result when the account has a verified MFA factor. No tokens are
 * issued; the caller must re-submit /login with `challengeToken` + `mfaCode`.
 */
export interface LoginMfaRequired {
  status: "mfa_required";
  challengeToken: string;
  availableKinds: string[];
}

/**
 * First-step result when the tenant's mandatory-MFA policy is enabled, the user
 * is in scope, and they have NO verified factor (MVP-4 par.2.5 #4). A RESTRICTED
 * enrollment-only access JWT is issued (claim `enr`, roles []) so the client can
 * reach ONLY the MFA self-service enrollment surface; no refresh token is created.
 */
export interface LoginEnrollmentRequired {
  status: "mfa_enrollment_required";
  accessJwt: string;
  csrfToken: string;
  /** Factor kinds the user may enroll (UI hint). */
  allowedKinds: string[];
}

export type LoginResult = LoginSuccess | LoginMfaRequired | LoginEnrollmentRequired | LoginRoleSelectionRequired;

export interface RefreshInput {
  refreshToken: string;
  ip: string | null;
  userAgent: string | null;
}

export interface RefreshSuccess extends LoginSuccess {}

export interface LogoutInput {
  refreshToken: string | undefined;
  userId: string | undefined;
  tenantId: string | undefined;
  ip: string | null;
  userAgent: string | null;
}

export interface PasswordResetRequestInput {
  email: string;
  ip: string | null;
}

export interface PasswordResetCompleteInput {
  token: string;
  newPassword: string;
  ip: string | null;
}

export interface AdminRevokeInput {
  actorUserId: string;
  actorTenantId: string | null;
  actorRoles: RoleCode[];
  targetUserId: string;
}

export interface AdminListSessionsInput {
  actorUserId: string;
  actorTenantId: string | null;
  actorRoles: RoleCode[];
  targetUserId: string;
}

export interface AdminListSessionsOutput {
  items: Array<{
    familyId: string;
    tenantId: string;
    firstIssuedAt: string;
    lastIssuedAt: string;
    expiresAt: string;
    ip: string | null;
    userAgent: string | null;
  }>;
  total: number;
}

/* === Dependencies ======================================================== */

export interface AuthServiceDeps {
  jwtSign: (payload: {
    sub: string;
    tenant_id: string | null;
    roles: RoleCode[];
    jti: string;
    fam: string;
    /** Enrollment-only restricted session (mandatory-MFA gate, MVP-4 par.2.5 #4). */
    enr?: boolean;
    /** ADR-0050 D5: ultima verifica del secondo fattore della sessione, secondi epoch. */
    sua?: number;
    /** ADR-0066 D3: il profilo della sessione. */
    ar?: RoleCode;
    /** ADR-0066 D2: sessione di sola scelta del profilo. */
    psel?: boolean;
  }) => Promise<string> | string;
  mailer: IMailer;
  log: FastifyBaseLogger;
  /**
   * Base URL used to build the password-reset link sent in the email.
   * Defaults to env.ADMIN_ORIGIN. Override useful for tests.
   */
  resetBaseUrl?: string;
  /** Overridable for tests. */
  now?: () => Date;
  /**
   * Per-email rate limiter for /login. Defaults to the module-singleton; tests
   * can pass their own to isolate state (each integration test seeds its own).
   */
  emailRateLimiter?: EmailRateLimiter;
  /**
   * MFA service used to gate login. Defaults to the module singleton
   * (`sharedMfaService`); tests can inject a service bound to an isolated
   * in-memory challenge store.
   */
  mfaService?: MfaService;
  /**
   * Mandatory-MFA login enforcement (S989 neutralization seam). When false the
   * §3b login gate is bypassed ENTIRELY (no mfa_required / mfa_enrollment_required)
   * so dev/test can proceed without a second factor — the MFA capability, enrolled
   * factors and per-tenant policy data are untouched. Defaults to
   * env.MFA_ENFORCEMENT_ENABLED (true). buildTestApp pins it true so existing
   * suites are unaffected; the dedicated bypass test passes false.
   */
  mfaEnforcement?: boolean;
}

/* === Service factory ===================================================== */

export interface AuthService {
  login(input: LoginInput): Promise<LoginResult>;
  /**
   * Completes a login whose second factor was verified OUT-OF-BAND of /login
   * (today: the WebAuthn authentication ceremony, which consumes the login
   * challengeToken itself). Issues the full session bundle for the user.
   */
  completeMfaLogin(input: {
    userId: string;
    ip: string | null;
    userAgent: string | null;
  }): Promise<LoginSuccess | LoginRoleSelectionRequired>;
  refresh(input: RefreshInput): Promise<RefreshSuccess>;
  /**
   * ADR-0066 D2/D4: sceglie (da una sessione di sola scelta) o cambia (da una sessione piena) il
   * profilo. Un cambio revoca la famiglia della sessione di prima con `ROLE_SWITCH`.
   */
  selectActiveRole(input: {
    userId: string;
    roleCode: RoleCode;
    /** Sessione piena da cui si cambia profilo: la sua famiglia deve essere ancora viva. */
    currentFamilyId: string | null;
    /** Sessione di sola scelta: si usa una volta, e non sopravvive a una revoca d'autorità. */
    selection: { familyId: string | null; issuedAt: number | null } | null;
    fromRole: RoleCode | null;
    stepUpAt: number | null;
    ip: string | null;
    userAgent: string | null;
  }): Promise<LoginSuccess>;
  logout(input: LogoutInput): Promise<void>;
  getMe(
    userId: string,
    session: { roles: RoleCode[]; tenantId: string | null; activeRole: RoleCode | null; pending: boolean },
  ): Promise<{
    userId: string;
    email: string;
    roles: RoleCode[];
    activeRole: RoleCode | null;
    profiles: RoleCode[];
    roleSelectionPending: boolean;
    lastRoleCode: RoleCode | null;
    tenantId: string | null;
    homeTenantId: string | null;
    firstName: string | null;
    lastName: string | null;
    displayName: string | null;
  }>;
  requestPasswordReset(input: PasswordResetRequestInput): Promise<void>;
  completePasswordReset(input: PasswordResetCompleteInput): Promise<void>;
  adminRevokeUser(input: AdminRevokeInput): Promise<void>;
  adminListSessions(input: AdminListSessionsInput): Promise<AdminListSessionsOutput>;
  listRolePermissions(): Promise<{
    items: Array<{
      roleCode: string;
      permissionCode: string;
      permissionResource: string;
      permissionAction: string;
    }>;
    total: number;
  }>;
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const now = deps.now ?? (() => new Date());
  const resetBaseUrl = deps.resetBaseUrl ?? env.ADMIN_ORIGIN;
  const emailRateLimiter = deps.emailRateLimiter ?? sharedEmailRateLimiter;
  const mfaService = deps.mfaService ?? sharedMfaService;
  const mfaEnforcementGlobale = deps.mfaEnforcement ?? env.MFA_ENFORCEMENT_ENABLED;

  /** ADR-0050 D1/D2: la persona porta un mandato forte (letto dalle sue concessioni attive). */
  async function portaMandato(userId: string): Promise<boolean> {
    const grants = await repo.getUserRoleGrants(pool, userId);
    return ruoliPortanoMandato(grants.map((g) => g.roleCode));
  }

  /**
   * Le concessioni che valgono oggi: in un'azienda sospesa o archiviata restano solo quelle di
   * piattaforma, con cui la si può riattivare. Nessuna: la persona non entra.
   */
  async function concessioniDiOggi(userId: string, tenantId: string): Promise<repo.UserRoleGrant[]> {
    const grants = await repo.getUserRoleGrants(pool, userId);
    if (!(await aziendaChiusa(pool, tenantId))) return grants;
    return grants.filter((g) => g.isPlatform && g.tenantId === null);
  }

  const aziendaSospesa = () =>
    new ForbiddenError("The company is suspended: its people cannot sign in until it is reactivated", "TENANT_SUSPENDED");

  async function issueLoginBundle(args: {
    userId: string;
    userEmail: string;
    userTenantId: string;
    grants: repo.UserRoleGrant[];
    /** ADR-0066: il profilo della sessione, già verificato (null = la persona ha solo USER). */
    activeRole: RoleCode | null;
    familyId: string | null; // null → start a new family
    previousRefreshId: string | null;
    ip: string | null;
    userAgent: string | null;
    /**
     * ADR-0050 D5: l'ultima verifica del secondo fattore della sessione. Al login è adesso se
     * il login ci è passato; al rinnovo è quella che la famiglia portava. Va nel claim `sua`
     * dell'access token e sulla riga di rinnovo, che la passa al rinnovo successivo.
     */
    secondoFattoreAt?: Date | null;
  }): Promise<LoginSuccess> {
    // ADR-0066 D1: la sessione porta il profilo e USER, mai l'unione delle concessioni.
    const jwtTenantId = tenantDelProfilo(args.grants, args.activeRole, args.userTenantId);
    const roleCodes = ruoliDelProfilo(args.grants, args.activeRole);

    const jti = randomUUID();
    const familyId = args.familyId ?? randomUUID();
    const accessJwt = await deps.jwtSign({
      sub: args.userId,
      tenant_id: jwtTenantId,
      roles: roleCodes,
      jti,
      fam: familyId,
      ...(args.secondoFattoreAt ? { sua: Math.floor(args.secondoFattoreAt.getTime() / 1000) } : {}),
      ...(args.activeRole ? { ar: args.activeRole } : {}),
    });

    const refreshToken = generateOpaqueToken();
    const refreshHash = sha256Hex(refreshToken);
    const expiresAt = new Date(now().getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000);

    await repo.insertRefreshToken(pool, {
      userId: args.userId,
      tenantId: args.userTenantId,
      familyId,
      previousId: args.previousRefreshId,
      tokenHash: refreshHash,
      expiresAt,
      ip: args.ip,
      userAgent: args.userAgent,
      secondoFattoreAt: args.secondoFattoreAt ?? null,
      activeRoleCode: args.activeRole,
    } satisfies repo.InsertRefreshTokenParams);

    const csrfToken = generateOpaqueToken();

    return {
      status: "success",
      accessJwt,
      refreshToken,
      csrfToken,
      user: { userId: args.userId, email: args.userEmail },
      roles: roleCodes,
      jwtTenantId,
      activeRole: args.activeRole,
    };
  }

  /**
   * ADR-0066 D2: dopo password e secondo fattore. Chi ha un solo profilo riceve la sessione piena;
   * chi ne ha più d'uno riceve la sessione di sola scelta, senza token di rinnovo.
   */
  async function sessioneOScelta(args: {
    userId: string;
    userEmail: string;
    userTenantId: string;
    grants: repo.UserRoleGrant[];
    ip: string | null;
    userAgent: string | null;
    secondoFattoreAt: Date | null;
  }): Promise<LoginSuccess | LoginRoleSelectionRequired> {
    const { profilo, daScegliere } = profiloEffettivo(args.grants, null);
    if (!daScegliere) {
      return issueLoginBundle({ ...args, activeRole: profilo, familyId: null, previousRefreshId: null });
    }
    const accessJwt = await deps.jwtSign({
      sub: args.userId,
      tenant_id: args.userTenantId,
      roles: [],
      jti: randomUUID(),
      fam: randomUUID(), // solo uno spazio di nomi: nessuna riga di rinnovo
      psel: true,
      ...(args.secondoFattoreAt ? { sua: Math.floor(args.secondoFattoreAt.getTime() / 1000) } : {}),
    });
    const profili = profiliDi(args.grants);
    const ultimo = await ultimoProfiloValido(args.userId, profili);
    return {
      status: "role_selection_required",
      accessJwt,
      csrfToken: generateOpaqueToken(),
      user: { userId: args.userId, email: args.userEmail },
      profiles: profili,
      lastRoleCode: ultimo,
    };
  }

  /** ADR-0066 D2: il profilo usato l'ultima volta, se la persona lo ha ancora. */
  async function ultimoProfiloValido(userId: string, profili: readonly RoleCode[]): Promise<RoleCode | null> {
    const ultimo = await repo.lastChosenRole(pool, userId);
    return ultimo && profili.includes(ultimo) ? ultimo : null;
  }

  return {
    /* --- login -------------------------------------------------------- */
    async login(input) {
      // 0. Per-email rate limit (defense vs credential stuffing across IPs).
      //    Throws TooManyRequestsError → 429 with Retry-After. The /login
      //    route also has a per-IP rate limit (10/5min, see routes.ts).
      emailRateLimiter.check(input.email);

      // 1. Lookup candidate(s). Generic 401 for 0 or >1 to avoid enumeration
      //    of email existence or multi-tenant collision.
      const candidates = await repo.findLoginCandidatesByEmail(
        pool,
        input.email,
      );

      if (candidates.length === 0) {
        emailRateLimiter.recordFailure(input.email);
        await repo.insertLoginEvent(pool, {
          userId: null,
          tenantId: null,
          type: "LOGIN_UNKNOWN_USER",
          ip: input.ip,
          userAgent: input.userAgent,
          details: { email: input.email },
        });
        throw new UnauthorizedError("Invalid email or password", "LOGIN_INVALID");
      }
      if (candidates.length > 1) {
        emailRateLimiter.recordFailure(input.email);
        deps.log.warn(
          { email: input.email, matches: candidates.length },
          "Login email matched multiple tenants — rejecting as ambiguous",
        );
        throw new UnauthorizedError("Invalid email or password", "LOGIN_INVALID");
      }

      const candidate = candidates[0]!;

      // 2. Verify password (constant-time via argon2.verify).
      const { ok, needsRehash } = await verifyPassword(
        candidate.credentialHash,
        input.password,
      );

      if (!ok) {
        emailRateLimiter.recordFailure(input.email);
        await repo.insertLoginEvent(pool, {
          userId: candidate.userId,
          tenantId: candidate.userTenantId,
          type: "LOGIN_FAILED",
          ip: input.ip,
          userAgent: input.userAgent,
        });
        throw new UnauthorizedError("Invalid email or password", "LOGIN_INVALID");
      }

      // Successful credential verification → reset the per-email counter.
      emailRateLimiter.recordSuccess(input.email);

      // 3. Rehash transparently if Argon2 params have evolved.
      if (needsRehash) {
        const newHash = await hashPassword(input.password);
        await withTransaction(async (tx) => {
          await repo.markCredentialNotCurrent(tx, candidate.credentialId);
          await repo.insertCredential(tx, {
            identityId: candidate.identityId,
            hash: newHash,
          });
        });
      }

      // Dopo la parola d'ordine, così chi non la sa non scopre lo stato dell'azienda.
      const grants = await concessioniDiOggi(candidate.userId, candidate.userTenantId);
      if (grants.length === 0) {
        await repo.insertLoginEvent(pool, {
          userId: candidate.userId,
          tenantId: candidate.userTenantId,
          type: "LOGIN_FAILED",
          ip: input.ip,
          userAgent: input.userAgent,
          details: { reason: "TENANT_SUSPENDED" },
        });
        throw aziendaSospesa();
      }

      // 3b. MFA gate (MVP-3 Tappa E). Composed AFTER password verification so
      //     the second factor only applies to otherwise-valid credentials.
      //     - First step (no challengeToken): if the account has a verified
      //       MFA factor, return `mfa_required` WITHOUT issuing tokens.
      //     - Second step (challengeToken + mfaCode): verify the TOTP challenge
      //       (single-use, short-TTL) before falling through to token issuance.
      //     Accounts with no verified factor skip the gate entirely.
      //     DEV/TEST NEUTRALIZATION (S989): when mfaEnforcement is false (env
      //     MFA_ENFORCEMENT_ENABLED=false) the WHOLE gate is bypassed — login
      //     falls straight through to token issuance, no second factor. PROD
      //     keeps it true (default); enrolled factors + the per-tenant policy
      //     are untouched, only login-time enforcement is suspended.
      // ADR-0050 D1/D2: letto una volta, serve sia all'esenzione sia all'iscrizione obbligatoria.
      // ADR-0050 D9: un tenant che dichiara di non richiedere il secondo fattore (tenant demo)
      // salta l'intero cancello, mandato forte compreso; per tutti gli altri nulla cambia.
      const mfaEnforcement = mfaEnforcementGlobale && (await tenantRichiedeSecondoFattore(candidate.userTenantId));
      const mandato = mfaEnforcement && !input.challengeToken ? await portaMandato(candidate.userId) : false;
      if (mfaEnforcement && input.challengeToken) {
        if (!input.mfaCode) {
          throw new UnauthorizedError("MFA code required", "MFA_CODE_REQUIRED");
        }
        let verified: { userId: string };
        try {
          verified = await mfaService.verifyLoginChallenge({
            challengeToken: input.challengeToken,
            code: input.mfaCode,
          });
        } catch (err) {
          // QW-SEC5 (ASVS V7.1.3/4): audit the second-factor failure (wrong/
          // expired/invalid TOTP challenge). NEVER persist the submitted code —
          // only the typed failure reason. Control flow preserved (re-throw).
          await repo.insertLoginEvent(pool, {
            userId: candidate.userId,
            tenantId: candidate.userTenantId,
            type: "MFA_FAIL",
            ip: input.ip,
            userAgent: input.userAgent,
            details: { reason: err instanceof ApiError ? err.code : "MFA_CHALLENGE_ERROR" },
          });
          throw err;
        }
        if (verified.userId !== candidate.userId) {
          // Challenge token resolved to a different identity → reject + audit (QW-SEC5).
          await repo.insertLoginEvent(pool, {
            userId: candidate.userId,
            tenantId: candidate.userTenantId,
            type: "MFA_FAIL",
            ip: input.ip,
            userAgent: input.userAgent,
            details: { reason: "IDENTITY_MISMATCH" },
          });
          throw new UnauthorizedError("Invalid MFA challenge", "MFA_INVALID");
        }
      } else if (
        mfaEnforcement &&
        // ADR-0050 D2: chi porta un mandato forte non salta mai il secondo fattore, nemmeno
        // con un'esenzione (che il database comunque rifiuta di creare per lui, mig. 000473).
        (mandato || !(await repo.isUserMfaExempt(pool, candidate.userId)))
      ) {
        // #9 WI-A: a user with an ACTIVE MFA exemption (headless service account,
        // sys_auth_mfa_exemptions / mig 000116) skips the WHOLE gate (no
        // mfa_required, no mfa_enrollment_required) and falls through to full
        // token issuance. Empty table = no exemptions = behaviour identical to
        // pre-000116. Invariant I7: exemption is an auth-only table.
        const challenge = await mfaService.beginLoginChallenge(candidate.userId);
        if (challenge) {
          return {
            status: "mfa_required",
            challengeToken: challenge.challengeToken,
            availableKinds: challenge.availableKinds,
          };
        }
        // Mandatory-MFA policy gate (MVP-4 par.2.5 #4): the user has NO verified
        // factor. If the tenant policy is enabled and the user's roles are in
        // scope, issue a RESTRICTED enrollment-only session instead of tokens.
        // KNOWN LIMIT (trust-on-first-use): a password-only attacker hitting a
        // never-enrolled in-scope account can enroll THEIR OWN factor through
        // this gate — same exposure as pre-#4 (then they got a full session
        // outright), but the gate adds an auditable LOGIN_MFA_ENROLLMENT_REQUIRED
        // event. Out-of-band confirmation on first enrollment is the v2 hardening.
        // (claim `enr`, roles [] -> every requirePermission() denies; the only
        // usable surface is /v1/auth/mfa self-service). Default OFF: with no
        // policy row (or enabled=false) behaviour is identical to pre-#4.
        // ADR-0050 D2: per chi porta un mandato forte l'iscrizione al secondo fattore è
        // obbligatoria anche senza una politica del tenant che la chieda.
        const policy = await repo.findMfaPolicyForTenant(pool, candidate.userTenantId);
        if (mandato || policy?.enabled) {
          const roleCodes = [...new Set(grants.map((g) => g.roleCode))];
          const inScope =
            mandato ||
            (policy?.enabled === true &&
              (policy.roleCodes === null || roleCodes.some((r) => policy.roleCodes!.includes(r))));
          if (inScope) {
            const accessJwt = await deps.jwtSign({
              sub: candidate.userId,
              tenant_id: candidate.userTenantId,
              roles: [],
              jti: randomUUID(),
              fam: randomUUID(), // namespace only - no refresh row is created
              enr: true,
            });
            const csrfToken = generateOpaqueToken();
            await repo.insertLoginEvent(pool, {
              userId: candidate.userId,
              tenantId: candidate.userTenantId,
              type: "LOGIN_MFA_ENROLLMENT_REQUIRED",
              ip: input.ip,
              userAgent: input.userAgent,
            });
            return {
              status: "mfa_enrollment_required",
              accessJwt,
              csrfToken,
              // Enrollable kinds are provider-aware (SMS_OTP appears only when
              // a production-capable SMS sender is configured).
              allowedKinds: mfaService.enrollableKinds(),
            };
          }
        }
      }

      // 4. Resolve roles + issue tokens.
      const bundle = await sessioneOScelta({
        userId: candidate.userId,
        userEmail: candidate.userEmail,
        userTenantId: candidate.userTenantId,
        grants,
        ip: input.ip,
        userAgent: input.userAgent,
        // ADR-0050 D5: qui si arriva con un challengeToken solo dopo averlo verificato.
        secondoFattoreAt: mfaEnforcement && input.challengeToken ? now() : null,
      });

      await repo.insertLoginEvent(pool, {
        userId: candidate.userId,
        tenantId: candidate.userTenantId,
        type: "LOGIN_SUCCESS",
        ip: input.ip,
        userAgent: input.userAgent,
      });

      return bundle;
    },

    /* --- complete MFA login out-of-band (WebAuthn ceremony) ----------- */
    async completeMfaLogin(input) {
      const me = await repo.findUserForMe(pool, input.userId);
      if (!me) {
        throw new UnauthorizedError("User no longer active", "USER_INACTIVE");
      }
      const grants = await concessioniDiOggi(me.userId, me.userTenantId);
      if (grants.length === 0) throw aziendaSospesa();
      const bundle = await sessioneOScelta({
        userId: me.userId,
        userEmail: me.email,
        userTenantId: me.userTenantId,
        grants,
        ip: input.ip,
        userAgent: input.userAgent,
        secondoFattoreAt: now(), // ADR-0050 D5: la cerimonia WebAuthn è il secondo fattore
      });
      await repo.insertLoginEvent(pool, {
        userId: me.userId,
        tenantId: me.userTenantId,
        type: "LOGIN_SUCCESS",
        ip: input.ip,
        userAgent: input.userAgent,
        details: { method: "WEBAUTHN" },
      });
      return bundle;
    },

    /* --- refresh ------------------------------------------------------ */
    async refresh(input) {
      const tokenHash = sha256Hex(input.refreshToken);
      const row = await repo.findRefreshTokenByHash(pool, tokenHash);

      if (!row) {
        throw new UnauthorizedError("Refresh token invalid", "REFRESH_INVALID");
      }

      // Replay detection: token already used → revoke whole family.
      if (row.usedAt !== null) {
        await withTransaction(async (tx) => {
          await repo.revokeRefreshFamily(tx, row.familyId, "REPLAY_DETECTED");
          await repo.insertLoginEvent(tx, {
            userId: row.userId,
            tenantId: row.tenantId,
            type: "REFRESH_REPLAY_DETECTED",
            ip: input.ip,
            userAgent: input.userAgent,
            details: { familyId: row.familyId, replayedTokenId: row.refreshTokenId },
          });
        });
        throw new UnauthorizedError(
          "Refresh token replay detected",
          "REFRESH_REPLAY_DETECTED",
        );
      }

      if (row.revokedAt !== null || row.expiresAt <= now()) {
        await repo.insertLoginEvent(pool, {
          userId: row.userId,
          tenantId: row.tenantId,
          type: "REFRESH_EXPIRED",
          ip: input.ip,
          userAgent: input.userAgent,
        });
        throw new UnauthorizedError("Refresh token expired", "REFRESH_EXPIRED");
      }

      // Atomically mark used; if race lost (concurrent refresh) treat as replay.
      const marked = await repo.tryMarkRefreshTokenUsed(
        pool,
        row.refreshTokenId,
      );
      if (!marked) {
        await withTransaction(async (tx) => {
          await repo.revokeRefreshFamily(tx, row.familyId, "REPLAY_DETECTED");
          await repo.insertLoginEvent(tx, {
            userId: row.userId,
            tenantId: row.tenantId,
            type: "REFRESH_REPLAY_DETECTED",
            ip: input.ip,
            userAgent: input.userAgent,
            details: { familyId: row.familyId, raceLost: true },
          });
        });
        throw new UnauthorizedError(
          "Refresh token replay detected",
          "REFRESH_REPLAY_DETECTED",
        );
      }

      // Look up user + roles to rebuild the JWT.
      const me = await repo.findUserForMe(pool, row.userId);
      if (!me) {
        // User deactivated since the refresh was issued — block.
        await repo.revokeRefreshFamily(
          pool,
          row.familyId,
          "USER_INACTIVE",
        );
        throw new UnauthorizedError("User no longer active", "USER_INACTIVE");
      }
      const grants = await concessioniDiOggi(me.userId, me.userTenantId);
      if (grants.length === 0) {
        await repo.revokeRefreshFamily(pool, row.familyId, "TENANT_SUSPENDED");
        throw new UnauthorizedError("The company is suspended", "TENANT_SUSPENDED");
      }

      // ADR-0066 D3: il rinnovo porta avanti il profilo della sessione dopo aver ricontrollato
      // che la concessione ci sia ancora. Se manca (revocata, o sessione nata prima di 000549 per
      // chi ha più profili), la sessione si chiude e si riparte dal login e dalla scelta: mai un
      // profilo scelto da sé, mai l'unione dei ruoli.
      const { profilo, daScegliere } = profiloEffettivo(grants, row.activeRoleCode);
      // Anche quando resta un solo altro profilo: la sessione era di quel profilo, e non passa
      // da sé a un altro (D3).
      const perso = row.activeRoleCode !== null && profilo !== row.activeRoleCode;
      if (daScegliere || perso) {
        await repo.revokeRefreshFamily(pool, row.familyId, "ROLE_UNAVAILABLE");
        throw new UnauthorizedError(
          "The session profile is no longer available: choose a profile again",
          "ROLE_SELECTION_REQUIRED",
        );
      }

      const bundle = await issueLoginBundle({
        userId: me.userId,
        userEmail: me.email,
        userTenantId: me.userTenantId,
        grants,
        activeRole: profilo,
        familyId: row.familyId,
        previousRefreshId: row.refreshTokenId,
        ip: input.ip,
        userAgent: input.userAgent,
        secondoFattoreAt: row.stepUpAt, // ADR-0050 D5: il rinnovo non conferma, porta avanti
      });

      await repo.insertLoginEvent(pool, {
        userId: row.userId,
        tenantId: row.tenantId,
        type: "REFRESH_OK",
        ip: input.ip,
        userAgent: input.userAgent,
        details: { familyId: row.familyId },
      });

      return bundle;
    },

    /* --- ADR-0066: scelta e cambio del profilo ------------------------ */
    async selectActiveRole(input) {
      const me = await repo.findUserForMe(pool, input.userId);
      if (!me) throw new UnauthorizedError("User no longer active", "USER_INACTIVE");
      const grants = await concessioniDiOggi(me.userId, me.userTenantId);
      if (grants.length === 0) throw aziendaSospesa();
      if (!profiliDi(grants).includes(input.roleCode)) {
        throw new ForbiddenError("This profile is not among your roles", "ROLE_NOT_GRANTED");
      }
      // Un gettone di accesso non deve mai diventare una sessione di 30 giorni se la sessione da
      // cui viene non c'è più (revoca dell'amministratore, uscita, reset della password).
      let familyId: string | null = null;
      if (input.currentFamilyId) {
        // D4: il cambio chiude la sessione di prima, e con lei i gettoni d'agente nati da lei.
        // La revoca è legata alla persona e deve trovare la famiglia viva: 0 righe = già chiusa.
        const chiuse = await repo.revokeRefreshFamilyForUser(
          pool, input.currentFamilyId, input.userId, "ROLE_SWITCH",
        );
        if (chiuse === 0) throw new UnauthorizedError("Session no longer active", "SESSION_REVOKED");
      } else {
        // D2: la sessione di sola scelta si usa una volta (la famiglia nuova prende il suo `fam`,
        // e un secondo uso la trova già esistente) e cade se dopo la sua emissione le sessioni
        // della persona sono state chiuse d'autorità.
        const sel = input.selection;
        if (!sel?.familyId || sel.issuedAt === null) {
          throw new UnauthorizedError("Profile selection session required", "ROLE_SELECTION_REQUIRED");
        }
        if (await repo.familyExists(pool, sel.familyId)) {
          throw new UnauthorizedError("Profile selection already used", "SESSION_REVOKED");
        }
        if (await repo.sessionsInvalidatedSince(pool, input.userId, new Date(sel.issuedAt * 1000))) {
          throw new UnauthorizedError("Session no longer active", "SESSION_REVOKED");
        }
        familyId = sel.familyId;
      }
      const bundle = await issueLoginBundle({
        userId: me.userId,
        userEmail: me.email,
        userTenantId: me.userTenantId,
        grants,
        activeRole: input.roleCode,
        familyId,
        previousRefreshId: null,
        ip: input.ip,
        userAgent: input.userAgent,
        // ADR-0050 D5: un cambio di profilo non è una conferma e non la azzera.
        secondoFattoreAt: input.stepUpAt !== null ? new Date(input.stepUpAt * 1000) : null,
      });
      await repo.insertLoginEvent(pool, {
        userId: me.userId,
        tenantId: me.userTenantId,
        type: input.currentFamilyId ? "ROLE_SWITCHED" : "ROLE_SELECTED",
        ip: input.ip,
        userAgent: input.userAgent,
        details: { from: input.fromRole, to: input.roleCode },
      });
      return bundle;
    },

    /* --- logout ------------------------------------------------------- */
    async logout(input) {
      if (input.refreshToken) {
        const tokenHash = sha256Hex(input.refreshToken);
        const row = await repo.findRefreshTokenByHash(pool, tokenHash);
        if (row) {
          await repo.revokeRefreshFamily(pool, row.familyId, "LOGOUT");
        }
      }
      // Always log even without a refresh cookie — best-effort forensics.
      await repo.insertLoginEvent(pool, {
        userId: input.userId ?? null,
        tenantId: input.tenantId ?? null,
        type: "LOGOUT",
        ip: input.ip,
        userAgent: input.userAgent,
      });
    },

    /* --- /auth/me ----------------------------------------------------- */
    async getMe(userId, session) {
      const me = await repo.findUserForMe(pool, userId);
      if (!me) throw new NotFoundError("User");
      const grants = await repo.getUserRoleGrants(pool, userId);
      // ADR-0066 D3: i ruoli e il tenant sono quelli della SESSIONE, non le concessioni della
      // persona; i profili fra cui può scegliere sono le sue concessioni.
      // F-forense S-01: il nome della persona per l'intestazione («Cognome, Nome» lo compone il web).
      return {
        userId: me.userId,
        email: me.email,
        roles: session.roles,
        activeRole: session.activeRole,
        profiles: profiliDi(grants),
        roleSelectionPending: session.pending,
        lastRoleCode: session.pending ? await ultimoProfiloValido(userId, profiliDi(grants)) : null,
        tenantId: session.tenantId,
        homeTenantId: me.userTenantId,
        firstName: me.firstName,
        lastName: me.lastName,
        displayName: me.displayName,
      };
    },

    /* --- password reset request -------------------------------------- */
    async requestPasswordReset(input) {
      const users = await repo.findUsersByEmailForReset(pool, input.email);
      // Always return 204 regardless of match count to prevent enumeration.
      for (const u of users) {
        const plain = generateOpaqueToken();
        const hash = sha256Hex(plain);
        const expiresAt = new Date(now().getTime() + 15 * 60 * 1000); // 15 min
        await repo.insertPasswordResetToken(pool, {
          userId: u.userId,
          tokenHash: hash,
          expiresAt,
          requesterIp: input.ip,
        });
        const resetUrl = `${resetBaseUrl}/reset?token=${plain}`;
        await deps.mailer.sendPasswordResetEmail(input.email, resetUrl);
        await repo.insertLoginEvent(pool, {
          userId: u.userId,
          tenantId: u.tenantId,
          type: "PASSWORD_RESET_REQUESTED",
          ip: input.ip,
          userAgent: null,
        });
      }
    },

    /* --- password reset complete ------------------------------------- */
    async completePasswordReset(input) {
      const hash = sha256Hex(input.token);
      const rec = await repo.findActivePasswordResetByHash(pool, hash);
      if (!rec) {
        throw new UnauthorizedError("Reset token invalid or expired", "RESET_INVALID");
      }

      const marked = await repo.tryMarkPasswordResetUsed(
        pool,
        rec.tokenId,
      );
      if (!marked) {
        throw new UnauthorizedError("Reset token invalid or expired", "RESET_INVALID");
      }

      const identity = await repo.findLocalIdentityForUser(
        pool,
        rec.userId,
      );
      if (!identity) {
        throw new UnauthorizedError("Reset target identity missing", "RESET_INVALID");
      }

      const newHash = await hashPassword(input.newPassword);
      await withTransaction(async (tx) => {
        await repo.markAllCredentialsNotCurrentForUser(tx, rec.userId);
        await repo.insertCredential(tx, {
          identityId: identity.identityId,
          hash: newHash,
        });
        await repo.revokeAllRefreshTokensForUser(tx, rec.userId, "PASSWORD_RESET");
        await repo.insertLoginEvent(tx, {
          userId: rec.userId,
          tenantId: null,
          type: "PASSWORD_RESET_COMPLETED",
          ip: input.ip,
          userAgent: null,
        });
      });
    },

    /* --- admin revoke user ------------------------------------------- */
    async adminRevokeUser(input) {
      // AUTH §6 matrix: PLATFORM_ADMIN may revoke any user; TENANT_ADMIN
      // may only revoke users in their own tenant. The route preHandler
      // already gates by 'auth:revoke_user' permission — here we enforce
      // the per-target tenant scope filter.
      const isPlatform = ruoliHannoMandatoPiattaforma(input.actorRoles);
      if (!isPlatform) {
        if (input.actorTenantId === null) {
          throw new ForbiddenError("Tenant context required to revoke users");
        }
        const target = await repo.findUserForMe(pool, input.targetUserId);
        if (!target) throw new NotFoundError("User");
        if (target.userTenantId !== input.actorTenantId) {
          throw new ForbiddenError("Cannot revoke users outside your tenant");
        }
      }
      // Revisione Fable della #641 (2026-11-29): le sessioni di chi ha un grado pari o superiore non si
      // chiudono da qui (stessa regola dell'amministrazione delle utenze); le proprie sì.
      if (input.targetUserId !== input.actorUserId) {
        const ruoliBersaglio = (await repo.getUserRoleGrants(pool, input.targetUserId)).map((g) => g.roleCode as RoleCode);
        if (!puoAmministrareRuoliDi(input.actorRoles, ruoliBersaglio, "sessioni")) {
          throw new ForbiddenError(
            "The sessions of a holder of an equal or higher role cannot be closed here",
            "TARGET_RANK_FORBIDDEN",
          );
        }
      }
      await withTransaction(async (tx) => {
        await repo.revokeAllRefreshTokensForUser(tx, input.targetUserId, "REVOKED_BY_ADMIN");
        await repo.insertLoginEvent(tx, {
          userId: input.targetUserId,
          tenantId: null,
          type: "REVOKED_BY_ADMIN",
          ip: null,
          userAgent: null,
          details: { actorUserId: input.actorUserId },
        });
      });
    },

    /* --- admin list sessions (MVP-3 Tappa E) ------------------------- */
    async adminListSessions(input) {
      // Same tenant-scope policy as adminRevokeUser: PLATFORM_ADMIN sees every
      // user's sessions; TENANT_ADMIN only own-tenant users. Route preHandler
      // already gates by 'auth:revoke_user' permission (reusing the perm —
      // see AUTH_SECURITY_PLAN §6 matrix; viewing sessions is a strict subset
      // of being able to revoke them, so no new permission code is needed).
      const isPlatform = ruoliHannoMandatoPiattaforma(input.actorRoles);
      if (!isPlatform) {
        if (input.actorTenantId === null) {
          throw new ForbiddenError("Tenant context required to list sessions");
        }
        const target = await repo.findUserForMe(pool, input.targetUserId);
        if (!target) throw new NotFoundError("User");
        if (target.userTenantId !== input.actorTenantId) {
          throw new ForbiddenError("Cannot list sessions outside your tenant");
        }
      }
      const rows = await repo.listActiveRefreshTokenFamiliesForUser(
        pool,
        input.targetUserId,
      );
      const items = rows.map((r) => ({
        familyId: r.familyId,
        tenantId: r.tenantId,
        firstIssuedAt: r.firstIssuedAt.toISOString(),
        lastIssuedAt: r.lastIssuedAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        ip: r.ip,
        userAgent: r.userAgent,
      }));
      return { items, total: items.length };
    },

    /* --- role-permission matrix (read-only) -------------------------- */
    async listRolePermissions() {
      const items = await repo.listRolePermissions(pool);
      return { items, total: items.length };
    },
  };
}

