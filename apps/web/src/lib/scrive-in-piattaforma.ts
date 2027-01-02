import { useCurrentUserPermissions } from "@/lib/api/auth";

/**
 * Chi può scrivere nei cataloghi di piattaforma (tassonomie, catalogo dei KPI di processo). Il servizio
 * accetta le scritture solo dal mandato di piattaforma (PLATFORM_ADMIN): il permesso da solo non
 * basta, e un comando che porta a un 403 è un difetto. Per ruolo, mai per persona.
 */
export function puoScrivereInPiattaforma(
  ruoli: readonly string[] | undefined,
  permessi: readonly string[] | undefined,
  permesso: string,
): boolean {
  return (ruoli ?? []).includes("PLATFORM_ADMIN") && (permessi ?? []).includes(permesso);
}

export function useScriveInPiattaforma(): (permesso: string) => boolean {
  const dati = useCurrentUserPermissions().data;
  return (permesso) => puoScrivereInPiattaforma(dati?.roles, dati?.permissions, permesso);
}

/**
 * Chi può modificare le voci GLOBALI dei cataloghi (competenze, mansioni del catalogo comune, KPI,
 * moduli formativi): il servizio le accetta solo dal mandato di piattaforma. Le voci del proprio
 * tenant le modifica chi ha il permesso di aggiornamento. Per ruolo, mai per persona.
 */
export function useHaMandatoPiattaforma(): boolean {
  return (useCurrentUserPermissions().data?.roles ?? []).includes("PLATFORM_ADMIN");
}
