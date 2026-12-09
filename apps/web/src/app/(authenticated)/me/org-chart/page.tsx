"use client";

/**
 * /me/org-chart — «La mia posizione» (Il mio spazio › Il mio lavoro).
 *
 * Fino al 7/12/2026 rimandava all'organigramma di Struttura (#752). Enzo, 7/12: la voce deve dire dove
 * sta chi è collegato, non ridisegnare l'organigramma del cliente. Bozza C scelta: la catena delle
 * unità dalla Direzione Generale alla propria e la linea di riporto delle posizioni fino alla propria,
 * affiancate, con le regole degli organigrammi (`components/organigramma/mia-posizione.tsx`).
 */
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { MiaPosizione } from "@/components/organigramma/mia-posizione";

export default function MeOrgChartPage() {
  const { t } = useTranslation("common");
  return (
    <div data-testid="me-org-chart-page" className="mx-auto max-w-[96rem] space-y-6 px-6 pb-8">
      <PageHeader title={t("miaPosizione.title")} description={t("miaPosizione.description")} />
      <Card>
        <CardContent className="pt-6">
          <MiaPosizione />
        </CardContent>
      </Card>
    </div>
  );
}
