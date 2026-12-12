/**
 * apps/web/src/lib/api/sessione-nota.ts — c'è traccia di una sessione utilizzabile in questo browser?
 *
 * Il token CSRF (cookie `hrx_csrf`, leggibile) nasce con l'accesso e muore con l'uscita: senza di
 * esso non c'è sessione da rinnovare né da riconoscere. È la stessa regola con cui `fetch.ts` decide
 * se tentare il rinnovo su un 401 (L7). La pagina di accesso la usa per non chiedere niente a un
 * visitatore anonimo: la risposta sarebbe sempre un 401 «Authentication required».
 *
 * Il token CSRF nasce però anche con la sessione di sola iscrizione all'MFA (login che risponde
 * `mfa_enrollment_required`): quella sessione raggiunge solo `/v1/auth/mfa/*`, il login e l'uscita,
 * quindi anche la sonda della pagina di accesso (`GET /v1/auth/me`) sarebbe un 401 sicuro. Il cookie
 * non dice di che sessione si tratta (il gettone d'accesso è HttpOnly): lo ricorda questo segno,
 * nel `localStorage` perché i cookie valgono per tutte le schede. Lo mettono il login e un 401
 * `MFA_ENROLLMENT_ONLY`; lo tolgono un accesso completo, la scelta del profilo, un rinnovo riuscito
 * e l'uscita. Un segno rimasto per sbaglio costa solo una sonda non fatta: la persona rientra.
 */
import { csrfStore } from "./csrf-store";

const SEGNO_ISCRIZIONE = "hrx-sessione-iscrizione-mfa";

function archivio(): Storage | null {
  try {
    return typeof globalThis.localStorage === "undefined" ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

/** La sessione del browser è (true) o non è più (false) di sola iscrizione all'MFA. */
export function segnaSessioneDiIscrizione(si: boolean): void {
  const s = archivio();
  if (!s) return;
  try {
    if (si) s.setItem(SEGNO_ISCRIZIONE, "1");
    else s.removeItem(SEGNO_ISCRIZIONE);
  } catch {
    /* archivio negato: la sonda resta com'era */
  }
}

function sessioneDiIscrizione(): boolean {
  try {
    return archivio()?.getItem(SEGNO_ISCRIZIONE) === "1";
  } catch {
    return false;
  }
}

/** Esito di un passo d'accesso (login, passkey, scelta del profilo): aggiorna il segno. */
export function registraEsitoAccesso(status: string): void {
  if (status === "mfa_enrollment_required") segnaSessioneDiIscrizione(true);
  else if (status === "success" || status === "role_selection_required") segnaSessioneDiIscrizione(false);
  // `mfa_required`: nessun cookie emesso, la sessione del browser resta quella di prima.
}

export function haUnaSessioneNota(): boolean {
  return csrfStore.get() !== null && !sessioneDiIscrizione();
}
