"use client";

/**
 * apps/web/src/app/(authenticated)/dashboard/_components/cruscotto-di-famiglia.tsx — il cruscotto di una
 * famiglia del catalogo, estratto da `[famiglia]/page.tsx` il 2026-12-07 perché la Dashboard delle Filiali
 * lo porta come scheda accanto alla sezione Risorse Umane. Il perché delle scelte è nella pagina.
 */
import { useMemo } from "react";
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
import { apiFetch } from "@/lib/api/fetch";
import { Vista } from "./vista-cruscotto";

export function CruscottoDiFamiglia({ percorso, senzaIntestazione = false }: { percorso: string; senzaIntestazione?: boolean }) {
  const { t: tr } = useTranslation("admin");
  const t = (k: string) => tr(k);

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
      {senzaIntestazione ? null : <PageHeader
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
      />}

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
