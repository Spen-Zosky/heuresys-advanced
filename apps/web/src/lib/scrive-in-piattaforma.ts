import { useCurrentUserPermissions } from "@/lib/api/auth";

/**
 * Chi può scrivere nei cataloghi di piattaforma (tassonomie, catalogo dei KPI di processo). Il servizio accetta le scritture solo dal mandato di piattaforma
 * (PLATFORM_ADMIN): il permesso da solo non basta, e un comando che porta a un 403 è un difetto.
 * Per ruolo, mai per persona.
 */
export function useScriveInPiattaforma(): (permesso: string) => boolean {
  const dati = useCurrentUserPermissions().data;
  const permessi = dati?.permissions ?? [];
  const piattaforma = dati?.roles?.includes("PLATFORM_ADMIN") ?? false;
  return (permesso) => piattaforma && permessi.includes(permesso);
}
