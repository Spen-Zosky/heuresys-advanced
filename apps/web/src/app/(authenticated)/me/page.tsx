"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento } from "@/components/stato-pagina";
import { ProfileTabs, type ProfileTabDef } from "../../../components/profile-tabs";
import { MeSummaryTab } from "./_components/summary-tab";
import { MeAttendanceTab } from "./_components/attendance-tab";
import { TimelinePanel } from "@/components/timeline-panel";

/**
 * My HR (the Personal-area landing) — sub-tab IA (S1010 F3a): Riepilogo + Presenze + Storia.
 * Navigazione A + C (Enzo, 7/12/2026, esempio 2C): la scheda «Prestazione» ripeteva la voce «Le mie
 * valutazioni» (stesso dato, GET /v1/me/performance) di un altro sottogruppo: è tolta, e un rimando apre
 * quella pagina nella finestra ampia senza lasciare la panoramica. «Presenze» resta: straordinari e
 * presenze importate non hanno un'altra pagina.
 */
export default function MeLandingPage() {
  const { t } = useTranslation("ess");
  const tabs: ProfileTabDef[] = [
    { id: "riepilogo", label: t("landing.tabs.summary"), testId: "myhr-tab-riepilogo", render: () => <MeSummaryTab /> },
    { id: "presenze", label: t("landing.tabs.attendance"), testId: "myhr-tab-presenze", render: () => <MeAttendanceTab /> },
    // D5 (#49): la propria storia. Stesso pannello della scheda persona, altro
    // endpoint: qui il filtro e' l'identita' di chi guarda (I17).
    {
      id: "storia",
      label: t("landing.tabs.history"),
      testId: "myhr-tab-storia",
      render: () => <TimelinePanel basePath="/v1/me/timeline" testId="me-timeline-panel" />,
    },
  ];
  return (
    <div data-testid="me-page" className="mx-auto max-w-7xl space-y-8 px-6 pb-8">
      <PageHeader
        title={t("landing.title")}
        description={t("landing.description")}
        actions={
          <Link href="/me/faldone" data-testid="me-faldone" className="text-sm underline-offset-2 hover:underline">
            {t("faldone.link")}
          </Link>
        }
      />
      <Suspense fallback={<StatoCaricamento />}>
        <ProfileTabs tabs={tabs} ariaLabel={t("landing.tabs.aria")} />
      </Suspense>
      <p className="text-sm text-muted-foreground" data-testid="me-rimando-valutazioni">
        {t("landing.rimandoValutazioni")}{" "}
        <Link href="/me/performance" className="font-medium text-primary underline-offset-2 hover:underline">{t("shell:nav.voci.me_performance")}</Link>
      </p>
    </div>
  );
}
