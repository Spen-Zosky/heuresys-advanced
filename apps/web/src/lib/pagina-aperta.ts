import { useMyInterfaces } from "@/lib/api/auth";
import { pageVerdict } from "@/lib/page-guard";
import { SECTION_TAB_GROUPS } from "@/components/section-tabs";

/**
 * Se la persona può aprire la pagina `href`, con la stessa regola della guardia di pagina e del
 * menu (registro `GET /v1/me/interfaces`). Un collegamento verso una pagina negata è un difetto:
 * lo si mostra solo a chi la pagina la apre. Finché il registro non è caricato si mostra (come la
 * guardia, che non nega ciò che non sa).
 */
export function usePuoAprire(href: string): boolean {
  const routes = useMyInterfaces().data?.routes ?? [];
  return pageVerdict(href, routes, SECTION_TAB_GROUPS).kind !== "denied";
}
