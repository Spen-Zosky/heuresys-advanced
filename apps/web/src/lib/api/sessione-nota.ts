/**
 * apps/web/src/lib/api/sessione-nota.ts — c'è traccia di una sessione in questo browser?
 *
 * Il token CSRF (cookie `hrx_csrf`, leggibile) nasce con l'accesso e muore con l'uscita: senza di
 * esso non c'è sessione da rinnovare né da riconoscere. È la stessa regola con cui `fetch.ts` decide
 * se tentare il rinnovo su un 401 (L7). La pagina di accesso la usa per non chiedere i permessi a un
 * visitatore anonimo: la risposta sarebbe sempre un 401 «Authentication required».
 */
import { csrfStore } from "./csrf-store";

export function haUnaSessioneNota(): boolean {
  return csrfStore.get() !== null;
}
