/**
 * apps/web/src/lib/api/auth.ts
 *
 * TanStack Query hooks for the auth flow:
 *   useCurrentUser() — GET /v1/auth/me (sessionful)
 *   useLogin()       — POST /v1/auth/login → seeds csrfStore + invalidates user
 *   useLogout()      — POST /v1/auth/logout → clears caches
 *
 * All call sites use apiFetch() so cookies + CSRF + silent refresh are
 * handled transparently.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserPreference, UpdateUserPreferenceBody } from "@heuresys/shared";
import { apiFetch } from "./fetch";
import { csrfStore } from "./csrf-store";
import { riprovaLetturaDiSessione } from "./errors";
import { haUnaSessioneNota, registraEsitoAccesso, segnaSessioneDiIscrizione } from "./sessione-nota";
import { FRESCHEZZA_MS, leggiCopia, scriviCopia, svuotaCopiaDiSessione } from "./session-cache";

export interface AuthMeUser {
  userId: string;
  email: string;
  /** S-01 (forense 15/11): /v1/auth/me restituisce il nome; il login no, quindi sono facoltativi. */
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  tenantId: string | null;
  /** Il tenant della persona anche con un mandato di piattaforma (`tenantId` vuoto); assente nel login. */
  homeTenantId?: string | null;
  /** ADR-0066: i ruoli della SESSIONE (il profilo scelto e USER). */
  roles: string[];
  /** ADR-0066 D3: il profilo con cui lavora la sessione; assente nel login. */
  activeRole?: string | null;
  /** ADR-0066 D1: i profili fra cui la persona può scegliere; assente nel login. */
  profiles?: string[];
  /** ADR-0066 D2: la sessione aspetta la scelta del profilo. */
  roleSelectionPending?: boolean;
  /** ADR-0066 D2: il profilo usato l'ultima volta, solo mentre si sceglie. */
  lastRoleCode?: string | null;
}

export interface LoginSuccessResponse {
  status: "success";
  user: AuthMeUser;
  roles: string[];
  /** #116: resolved RBAC permission codes — the landing decision reads these. */
  permissions: string[];
  csrfToken: string;
}

export interface LoginMfaRequiredResponse {
  status: "mfa_required";
  challengeToken: string;
  availableKinds: string[];
}

/** Mandatory-MFA gate (MVP-4 par.2.5 #4): a restricted enrollment-only session
 * was issued (cookie-side); the client must enroll+verify a factor, then
 * re-submit /login from scratch. */
export interface LoginEnrollmentRequiredResponse {
  status: "mfa_enrollment_required";
  csrfToken: string;
  allowedKinds: string[];
}

/** ADR-0066 D2: la persona ha più profili; la sessione aspetta la scelta. */
export interface LoginRoleSelectionRequiredResponse {
  status: "role_selection_required";
  user: { userId: string; email: string };
  profiles: string[];
  lastRoleCode: string | null;
  csrfToken: string;
}

/** /login 200 body — success, MFA challenge, mandatory-MFA enrollment gate, or profile choice. */
export type LoginResult =
  | LoginSuccessResponse
  | LoginMfaRequiredResponse
  | LoginEnrollmentRequiredResponse
  | LoginRoleSelectionRequiredResponse;

/** ADR-0066 D2: dove va chi deve scegliere il profilo (il `next` resta per dopo la scelta). */
export const PAGINA_SCELTA_PROFILO = "/scegli-profilo";

export interface LoginBody {
  email: string;
  password: string;
  /** MFA second-step handle returned by a prior `mfa_required` response. */
  challengeToken?: string;
  /** MFA second-step 6-digit TOTP code. */
  mfaCode?: string;
}

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

/**
 * V-12: le tre letture di sessione partono dalla copia della scheda, se e' fresca, e restano
 * fresche per FRESCHEZZA_MS: aprire una pagina non le richiede piu'.
 */
function daCopia<T>(chiave: string) {
  const c = leggiCopia<T>(chiave);
  return {
    staleTime: FRESCHEZZA_MS,
    ...(c ? { initialData: c.data, initialDataUpdatedAt: c.savedAt } : {}),
  };
}

export function useCurrentUser(opzioni?: { abilitata?: boolean }) {
  return useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    enabled: opzioni?.abilitata ?? true,
    queryFn: async ({ signal }) => scriviCopia("auth-me", await apiFetch<AuthMeUser>("/v1/auth/me", { signal })),
    // V-12: una lettura per sessione, non una per pagina (vedi session-cache.ts).
    ...daCopia<AuthMeUser>("auth-me"),
    // 401 is handled by apiFetch silent-refresh; if it still bubbles up here,
    // the user is genuinely unauthenticated — render the login redirect.
    retry: riprovaLetturaDiSessione,
  });
}

/**
 * ADR-0066 D2: la sessione è pronta quando `GET /v1/auth/me` dice che il profilo è scelto. Prima
 * della scelta la sessione raggiunge solo l'identità, la scelta e l'uscita: ogni altra lettura di
 * sessione (permessi, menu, preferenze, struttura) sarebbe un 401 ROLE_SELECTION_REQUIRED sicuro,
 * quindi aspetta questo segnale invece di partire in parallelo all'identità. `attiva` falso non
 * chiede l'identità all'API (la pagina di accesso senza traccia di sessione).
 */
export function useSessionePronta(attiva = true): boolean {
  const me = useCurrentUser({ abilitata: attiva });
  return attiva && !!me.data && me.data.roleSelectionPending !== true;
}

export interface MePermissions {
  roles: string[];
  permissions: string[];
}

export const ME_PERMISSIONS_QUERY_KEY = ["me", "permissions"] as const;

/**
 * The caller's own flattened RBAC permission codes (GET /v1/me/permissions).
 * Drives per-item sidebar gating so the UI mirrors the API's requirePermission gate.
 */
export function useCurrentUserPermissions(opzioni?: { abilitata?: boolean }) {
  const attiva = opzioni?.abilitata ?? true;
  const pronta = useSessionePronta(attiva);
  return useQuery({
    queryKey: ME_PERMISSIONS_QUERY_KEY,
    queryFn: async ({ signal }) => scriviCopia("me-permissions", await apiFetch<MePermissions>("/v1/me/permissions", { signal })),
    ...daCopia<MePermissions>("me-permissions"),
    // Parte solo a profilo scelto (ADR-0066 D2). La pagina di accesso la usa come sonda («ho già
    // una sessione?») e la spegne del tutto quando non c'è traccia di sessione (useSondaDiSessione).
    enabled: pronta,
    retry: riprovaLetturaDiSessione,
  });
}

/**
 * La sonda della pagina di accesso: «c'è già una sessione, e a che punto è?». Si decide una volta,
 * all'apertura della pagina: senza traccia di sessione non parte niente (un 401 sicuro), e un
 * accesso fatto da questa stessa pagina non la riaccende (il token CSRF che arriva col login non
 * deve far partire letture mentre la persona sta ancora scegliendo il profilo o iscrivendo l'MFA).
 */
export function useSondaDiSessione() {
  const [traccia] = useState(haUnaSessioneNota);
  const me = useCurrentUser({ abilitata: traccia });
  const permessi = useCurrentUserPermissions({ abilitata: traccia });
  return {
    inScelta: traccia && me.data?.roleSelectionPending === true,
    permessi: traccia ? permessi.data?.permissions : undefined,
  };
}

/**
 * S-5 (piano interfacce 2026-11-03): true se chi chiama ha il permesso. Una pagina mostra un
 * pulsante o un modulo di scrittura solo se l'API accetterà la scrittura, e non fa partire le
 * letture di supporto a un modulo che non mostra: niente pulsanti che finiscono in 403.
 * Mentre i permessi si caricano la risposta è false, quindi il pulsante compare dopo, non prima.
 */
export function useCan(permission: string): boolean {
  const perms = useCurrentUserPermissions();
  return perms.data?.permissions.includes(permission) ?? false;
}

export interface MyInterface {
  code: string;
  label: string;
  route: string;
  icon: string | null;
  sidebarGroup: string;
  order: number;
}
export interface MyPerspective {
  code: "OVERVIEW" | "GOVERNANCE" | "WORKFORCE" | "INTELLIGENCE" | "PERSONAL";
  label: string;
  interfaces: MyInterface[];
}
export interface MyInterfaces {
  perspectives: MyPerspective[];
  /** S-1: ogni rotta del registro con il verdetto per chi chiama (guardia di pagina). */
  routes: { route: string; allowed: boolean }[];
}

export const ME_INTERFACES_QUERY_KEY = ["me", "interfaces"] as const;

/**
 * The caller's DB-driven sidebar registry (GET /v1/me/interfaces), grouped by the 3 PET
 * perspectives. Gating (per-permission + admin-class hybrid) is applied server-side, so the
 * UI renders exactly what this returns — no client-side role/permission filtering needed.
 */
export function useMyInterfaces() {
  const pronta = useSessionePronta();
  return useQuery({
    queryKey: ME_INTERFACES_QUERY_KEY,
    enabled: pronta,
    queryFn: async ({ signal }) => scriviCopia("me-interfaces", await apiFetch<MyInterfaces>("/v1/me/interfaces", { signal })),
    ...daCopia<MyInterfaces>("me-interfaces"),
    retry: riprovaLetturaDiSessione,
  });
}

/* --- UI preferences (WS-4 P1) — server source-of-truth ---------------- */

export type { UserPreference, UpdateUserPreferenceBody } from "@heuresys/shared";

export const ME_PREFERENCES_QUERY_KEY = ["me", "preferences"] as const;

/**
 * The caller's stored UI preferences (GET /v1/me/preferences). Server is the source of truth:
 * theme is re-applied on every session (incl. a new device) by the layout's
 * PreferencesApplier. The API returns the brand defaults (dark / balanced) when no row exists yet.
 */
export function useMyPreferences() {
  const pronta = useSessionePronta();
  return useQuery({
    queryKey: ME_PREFERENCES_QUERY_KEY,
    enabled: pronta,
    queryFn: ({ signal }) => apiFetch<UserPreference>("/v1/me/preferences", { signal }),
    staleTime: 60_000,
    retry: 0,
  });
}

/**
 * Persist a partial preference update (PATCH /v1/me/preferences). On success the server response
 * (the full resolved preference) is written into the query cache so the applier re-runs immediately.
 */
export function useUpdateMyPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["me", "preferences", "update"],
    mutationFn: (body: UpdateUserPreferenceBody) =>
      apiFetch<UserPreference>("/v1/me/preferences", { method: "PATCH", body }),
    onSuccess: (pref) => {
      qc.setQueryData(ME_PREFERENCES_QUERY_KEY, pref);
    },
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["auth", "login"],
    mutationFn: async (body: LoginBody) => {
      const res = await apiFetch<LoginResult>("/v1/auth/login", {
        method: "POST",
        body,
      });
      // MFA-required: no tokens issued yet — caller drives the second step.
      if (res.status === "success" || res.status === "mfa_enrollment_required" || res.status === "role_selection_required") {
        // The enrollment gate also returns a csrfToken: the restricted session
        // must be able to POST the (CSRF-protected) enrollment endpoints.
        csrfStore.set(res.csrfToken);
      }
      registraEsitoAccesso(res.status);
      return res;
    },
    onSuccess: async (res) => {
      // V-12: chi entra non eredita la copia di sessione di chi c'era prima nella scheda.
      svuotaCopiaDiSessione();
      if (res.status !== "success") return;
      // The login response splits `user` (profile fields) from `roles`. The
      // /v1/auth/me endpoint returns them merged — mirror that shape so the
      // layout's hasAdminRole check sees the roles immediately, no refetch.
      qc.setQueryData(AUTH_ME_QUERY_KEY, { ...res.user, roles: res.roles });
      // S-01: il login non porta il nome della persona; /v1/auth/me sì. Si rilegge subito,
      // così l'intestazione scrive «Cognome, Nome» e non l'email.
      void qc.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
    },
  });
}

/**
 * ADR-0066 D2: sceglie il profilo della sessione (POST /v1/auth/active-role). La risposta è
 * quella di un login riuscito: nuovi cookie, nuovo CSRF; le copie della sessione di prima si
 * buttano, perché sidebar, permessi e cockpit dipendono dal profilo.
 */
export function useSelectProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["auth", "active-role"],
    mutationFn: async (roleCode: string) => {
      const res = await apiFetch<LoginSuccessResponse>("/v1/auth/active-role", {
        method: "POST",
        body: { roleCode },
      });
      csrfStore.set(res.csrfToken);
      registraEsitoAccesso(res.status);
      return res;
    },
    onSuccess: (res) => {
      svuotaCopiaDiSessione();
      qc.clear();
      // Come dopo il login: l'identità del profilo scelto è già nella risposta, così le letture
      // di sessione (che aspettano il profilo scelto) partono subito; il nome arriva rileggendo.
      qc.setQueryData(AUTH_ME_QUERY_KEY, { ...res.user, roles: res.roles });
      void qc.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["auth", "logout"],
    mutationFn: async () => {
      await apiFetch("/v1/auth/logout", { method: "POST" });
      csrfStore.clear();
      segnaSessioneDiIscrizione(false);
    },
    onSettled: () => {
      svuotaCopiaDiSessione();
      qc.clear();
    },
  });
}
