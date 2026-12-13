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

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import { LayoutDashboard } from "lucide-react";
import type {
  DashboardCatalogResponse,
  DashboardDataResponse,
} from "@heuresys/shared";
import { apiFetch } from "../../../../lib/api/fetch";
import { Vista } from "../_components/vista-cruscotto";

export default function CruscottoDiFamigliaPage() {
  const { t: tr } = useTranslation("admin");
  const t = (k: string) => tr(k);
  const params = useParams<{ famiglia: string }>();
  const percorso = `/dashboard/${params.famiglia}`;

  const catalogo = useQuery({
    queryKey: ["dashboard", "catalog"],
    queryFn: () => apiFetch<DashboardCatalogResponse>("/v1/dashboard/catalog"),
  });

  // La famiglia si deriva dalla route dichiarata nel catalogo: nessuna mappa locale.
  const famiglia = useMemo(
    () => catalogo.data?.dashboards.find((d) => d.route === percorso) ?? null,
    [catalogo.data, percorso],
  );

  const dati = useQuery({
    queryKey: ["dashboard", "data", famiglia?.code],
    queryFn: () => apiFetch<DashboardDataResponse>(`/v1/dashboard/catalog/${famiglia?.code}/data`),
    enabled: famiglia !== null,
  });

  if (catalogo.isLoading) return <StatoCaricamento />;
  if (catalogo.isError) {
    return (
      <StatoErrore
        errore={catalogo.error}
        titolo={t("dashboard.famiglie.catalogoIrraggiungibile")}
        onRiprova={() => void catalogo.refetch()}
      />
    );
  }

  // Il catalogo contiene SOLO ciò a cui l'attore ha diritto: se la famiglia non c'è, o non
  // esiste o non è sua — e in entrambi i casi la risposta onesta è la stessa, senza
  // rivelare quale dei due (nessuna enumerazione).
  if (famiglia === null) {
    return (
      <StatoVuoto
        testId="cruscotto-non-disponibile"
        titolo={t("dashboard.famiglie.nonDisponibileTitolo")}
        motivo={t("dashboard.famiglie.nonDisponibileTesto")}
      />
    );
  }

  // C22: il nome della famiglia e' un dato italiano del catalogo; si traduce per codice.
  const nomeFamiglia = tr(`dashboard.catalogo.famiglie.${famiglia.code}`, { defaultValue: famiglia.name });

  return (
    <div className="space-y-6" data-testid={`cruscotto-${famiglia.code}`}>
      <PageHeader
        badges={<Badge variant="outline"><LayoutDashboard className="mr-1 h-3.5 w-3.5" />{t("dashboard.famiglie.badge")}</Badge>}
        title={nomeFamiglia}
        description={
          famiglia.maskedBlockCount > 0
            ? tr("dashboard.famiglie.visteConTrattenute", {
                count: famiglia.blockCount,
                masked: famiglia.maskedBlockCount,
              })
            : tr("dashboard.famiglie.vistePlurale", { count: famiglia.blockCount })
        }
      />

      {dati.isLoading && <StatoCaricamento />}
      {dati.isError && (
        <StatoErrore
          errore={dati.error}
          titolo={t("dashboard.famiglie.datiIrraggiungibili")}
          onRiprova={() => void dati.refetch()}
        />
      )}

      {dati.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          {dati.data.blocks.map((v) => (
            <Vista key={v.code} v={v} t={t} famiglia={famiglia.code} />
          ))}
        </div>
      )}
    </div>
  );
}
