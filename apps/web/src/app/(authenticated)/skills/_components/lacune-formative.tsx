"use client";

/**
 * Le lacune formative delle persone e i piani per chiuderle: sezione «Lacune formative» del
 * Catalogo competenze (/skills). Prima era la pagina /gaps, scheda senza voce nella barra accanto
 * al Catalogo; decisione di Enzo del 2026-12-07: sezione interna della pagina madre, e l'indirizzo
 * vecchio porta qui. La madre scelta il 7/12 era /insights/skill-gap, che l'8/12 è stata spenta
 * con il divario di competenze (giro 1 del ragionamento): le lacune non sono spente, quindi
 * stanno nella madre che le affiancava già nelle schede, il Catalogo competenze.
 */

import { SchedePagina } from "@/components/schede-pagina";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, type KpiCardData } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { KPIStrip } from "@/components/indicatori-leggibili";
import type { LearningGap, LearningGapSummaryResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { usePaginatedList } from "@/lib/hooks/use-paginated-list";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { EnumStatusBadge } from "@/components/enum-badge";
import { GapClosurePanel } from "@/components/gap-closure-panel";
import { NomePersona } from "@/components/nome-persona";

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const SEV_TONE: Record<(typeof SEVERITIES)[number], KpiCardData["iconTone"]> = {
  CRITICAL: "danger",
  HIGH: "warning",
  MEDIUM: "palette-4",
  LOW: "info",
};

export function LacuneFormative() {
  const { t } = useTranslation("hr");

  // C4 (#42): the table is one SERVER page…
  const gaps = usePaginatedList<LearningGap>({
    queryKey: ["learning-gaps", "list"],
    path: "/v1/learning-gaps",
  });

  // …and the severity strip comes from a SERVER-side aggregate over the whole
  // visible set. Previously both were derived from a single `?limit=200` fetch:
  // the badge showed the real total while the strip counted at most 200 gaps, so
  // the two numbers on this screen disagreed by construction whenever a tenant
  // had more than 200 gaps. Same ADR-0027 scope on both endpoints.
  const summary = useQuery({
    queryKey: ["learning-gaps", "summary"],
    queryFn: () => apiFetch<LearningGapSummaryResponse>("/v1/learning-gaps/summary"),
  });

  const sevItems: KpiCardData[] = SEVERITIES.map((s) => ({
    label: s,
    value: (
      <span data-testid={`gaps-severity-${s}`}>
        {summary.data?.items.find((i) => i.severity === s)?.count ?? 0}
      </span>
    ),
    iconTone: SEV_TONE[s],
  }));

  const columns = useMemo<DataColumn<LearningGap>[]>(
    () => [
      {
        header: t("gaps.cols.user"),
        cell: (g) => <span className="text-xs text-foreground"><NomePersona nome={g.userName} id={g.userId} /></span>,
      },
      {
        header: t("gaps.cols.position"),
        // #188. La colonna RESTA — l'API la scrive, la filtra e la legge — ma smetteva di
        // dire la verità in due modi. (1) Su tutte le righe storiche `positionId` è NULL,
        // e un «—» muto non distingue «nessuno l'ha rilevata» da «c'è ma non te la mostro».
        // (2) Quando l'id c'era senza il titolo, si mostravano **8 caratteri di un UUID**:
        // per chi legge non è un'informazione, è rumore che sembra un codice.
        cell: (g) => {
          if (g.positionTitle) {
            return <span className="text-xs text-foreground">{g.positionTitle}</span>;
          }
          const chiave = g.positionId ? "gaps.positionUnresolved" : "gaps.positionNotDetected";
          return (
            <span className="text-xs italic text-muted-foreground" title={t(`${chiave}Hint`)}>
              {t(chiave)}
            </span>
          );
        },
      },
      {
        header: t("gaps.cols.skill"),
        // Misurato 2026-08-14: `skillId` è NULL su tutte le 270 righe vive, quindi questa
        // colonna mostrava «—» sempre. I nomi stanno in `skillGaps`, normalizzati dall'API
        // dai due dialetti del dato. Si mostra il primo e si dichiara quanti altri ce ne
        // sono: una riga ne ha da 2 a 6, e mostrarne uno solo senza dirlo sarebbe una mezza
        // verità dell'esatto tipo che questa colonna aveva già.
        cell: (g) => {
          const nomi = g.skillGaps.map((s) => s.skillName);
          if (nomi.length === 0) {
            // #188, stessa medicina della colonna accanto: niente troncone di UUID.
            if (g.skillName) {
              return <span className="text-xs text-foreground">{g.skillName}</span>;
            }
            const chiave = g.skillId ? "gaps.skillUnresolved" : "gaps.skillNotDetected";
            return (
              <span className="text-xs italic text-muted-foreground" title={t(`${chiave}Hint`)}>
                {t(chiave)}
              </span>
            );
          }
          return (
            <span className="text-xs text-foreground" title={nomi.join(" · ")}>
              {nomi[0]}
              {nomi.length > 1 && (
                <span className="ml-1 text-muted-foreground">+{nomi.length - 1}</span>
              )}
            </span>
          );
        },
      },
      { header: t("gaps.cols.severity"), cell: (g) => <EnumStatusBadge domain="severity" value={g.severity} /> },
      { header: t("gaps.cols.required"), cell: (g) => <span className="text-xs">{g.requiredProficiency ?? "—"}</span> },
      { header: t("gaps.cols.current"), cell: (g) => <span className="text-xs">{g.currentProficiency ?? "—"}</span> },
    ],
    [t],
  );

  return (
    <div data-testid="gaps-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid="gaps-title"
        title={t("gaps.title")}
        description={t("gaps.description")}
        badges={
          <Badge variant="secondary" data-testid="gaps-count">
            {gaps.query.data ? t("gaps.count", { count: gaps.total }) : "…"}
          </Badge>
        }
      />

      <section data-testid="gaps-summary">
        <KPIStrip items={sevItems} />
      </section>

      {/* C5: le lacune e i piani per chiuderle stanno in due schede */}
      <SchedePagina
        schede={[
          { id: "lacune", titolo: t("gaps.tabs.gaps"), conteggio: gaps.query.data ? gaps.total : null, contenuto: (
          <div data-testid="gaps-list">
            <EntityTable<LearningGap>
              isLoading={gaps.query.isLoading}
              isError={gaps.query.isError}
              error={gaps.query.error}
              errorTestId="gaps-error"
              errorMessage={t("gaps.error")}
              rows={gaps.rows}
              server={gaps.server}
              rowKey={(g) => g.learningGapId}
              rowTestId="gaps-row"
              columns={columns}
              emptyTestId="gaps-empty"
              emptyTitle={t("gaps.emptyTitle")}
              emptyDescription={t("gaps.emptyDescription")}
              caption={t("gaps.caption")}
            />
          </div>
          ) },
          { id: "piani", titolo: t("gaps.tabs.closure"), contenuto: <GapClosurePanel /> },
        ]}
      />
    </div>
  );
}
