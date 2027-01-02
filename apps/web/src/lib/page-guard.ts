/**
 * apps/web/src/lib/page-guard.ts
 *
 * S-1 del piano interfacce (docs/piani/PIANO_interfacce_20261103.md): la guardia di pagina.
 *
 * Fino a qui il proxy controllava solo che esistesse il cookie di sessione, quindi chi
 * digitava l'indirizzo di una pagina non sua la vedeva a metà, con i riquadri vuoti e gli
 * errori 403 delle chiamate negate (V2 INC-05, INC-09; V4 D-15..D-17). Ora il layout chiede a
 * questa funzione se la pagina corrente si può aprire, con la stessa regola del menu
 * (`GET /v1/me/interfaces`, campo `routes`).
 *
 * La regola: vince la rotta del registro più lunga che contiene l'indirizzo, con il confine
 * di segmento (`/analytics/skills` non contiene `/analytics/skills-by-category`). Se più righe
 * hanno la stessa rotta, basta che una sia aperta. Un indirizzo che il registro non
 * conosce resta aperto: la guardia nega solo ciò che il registro dichiara negato, e l'API resta
 * l'autorità su ogni dato.
 */

export interface RouteAccess {
  route: string;
  allowed: boolean;
}

export type PageVerdict =
  | { kind: "allowed"; route: string | null }
  | { kind: "denied"; route: string };

/** true se `pathname` è `route` o una sua sotto-pagina, con il confine di segmento. */
export function routeContains(route: string, pathname: string): boolean {
  if (route === "/") return pathname === "/";
  return pathname === route || pathname.startsWith(`${route}/`);
}

function normalize(pathname: string): string {
  // D-25: `/mfa-policy/` e `/mfa-policy` sono la stessa pagina.
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.replace(/\/+$/, "") || "/";
  return pathname;
}

function bestMatch(pathname: string, routes: ReadonlyArray<RouteAccess>): PageVerdict | null {
  let best: string | null = null;
  for (const r of routes) {
    if (!routeContains(r.route, pathname)) continue;
    if (best === null || r.route.length > best.length) best = r.route;
  }
  if (best === null) return null;
  const allowed = routes.some((r) => r.route === best && r.allowed);
  return allowed ? { kind: "allowed", route: best } : { kind: "denied", route: best };
}

/**
 * Verdetto per la pagina corrente.
 *
 * Navigazione A + C (Enzo, 2026-12-07): ogni scheda è una voce del registro, quindi la guardia non
 * conosce più gruppi di schede né permessi delle schede (le pagine «assorbite» di S1009, le regole
 * K30 e S-02): vale la sola riga del registro, la stessa che decide la voce della barra.
 */
export function pageVerdict(rawPathname: string, routes: ReadonlyArray<RouteAccess>): PageVerdict {
  const pathname = normalize(rawPathname);
  return bestMatch(pathname, routes) ?? { kind: "allowed", route: null };
}

const chiaveVoce = (route: string) => `shell:nav.voci.${route.replace(/^\//, "").replace(/\//g, "_")}`;

/**
 * K29 (forense 23/11): le chiavi i18n con cui nominare una pagina negata, in ordine di
 * preferenza. Prima la voce di menu della pagina richiesta; la rotta del verdetto solo se contiene
 * la pagina richiesta (il dettaglio di una pagina negata). Se nessuna chiave ha un testo, la pagina
 * usa la frase generica.
 */
export function chiaviNomePaginaNegata(rawPathname: string, verdict: PageVerdict): string[] {
  const pathname = normalize(rawPathname);
  const chiavi = [chiaveVoce(pathname)];
  if (verdict.route !== null && verdict.route !== pathname && routeContains(verdict.route, pathname)) chiavi.push(chiaveVoce(verdict.route));
  return chiavi;
}
