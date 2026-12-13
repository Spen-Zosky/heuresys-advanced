"use client";

/**
 * apps/web/src/app/(authenticated)/dashboard/[famiglia]/page.tsx — #142 F4.
 *
 * UNA pagina per otto famiglie, e non è una scorciatoia: è la conseguenza di come F2 ha
 * modellato i cruscotti. Il catalogo vive nel database (`sys_dashboards` + i suoi blocchi),
 * ogni vista dichiara le proprie classi di dato, e F3b restituisce il contenuto in TRE
 * forme discriminate — `counters`, `series`, `list`. Un componente per FORMA, non per
 * vista: così una famiglia nuova, o una vista in più, non chiede una riga di frontend.
 * Scrivere otto pagine gemelle avrebbe riportato a mano ciò che M3 esiste per derivare.
 *
 * LA FAMIGLIA SI TROVA PER ROUTE, non da una mappa segmento→codice. Dal 2026-11-04 (F-9)
 * la route È il codice (`/dashboard/company` per `company`): menu, API e giro usano la
 * stessa parola, e le vecchie route in italiano rimandano qui (`next.config.js`). La
 * pagina confronta comunque il proprio percorso con `route` del catalogo, così la
 * corrispondenza resta dichiarata dal database e non da una tabella qui.
 *
 * LE TRE MODALITÀ SI DISEGNANO TUTTE E TRE, e la mascherata NON è uno stato vuoto:
 * ADR-0032 vuole che la vista resti visibile mentre i valori sono trattenuti, con il perché
 * scritto. Una vista che sparisce senza spiegazione è indistinguibile da una che non è mai
 * esistita, e chi guarda non può nemmeno chiedersi perché.
 *
 * Nessun dato inventato: ogni numero arriva da `/v1/dashboard/catalog/:code/data`.
 */

import { useParams } from "next/navigation";
import { CruscottoDiFamiglia } from "../_components/cruscotto-di-famiglia";

export default function CruscottoDiFamigliaPage() {
  const params = useParams<{ famiglia: string }>();
  return <CruscottoDiFamiglia percorso={`/dashboard/${params.famiglia}`} />;
}
