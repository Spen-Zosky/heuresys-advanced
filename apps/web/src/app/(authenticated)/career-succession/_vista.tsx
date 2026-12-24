"use client";

import { LISTA_SCHEDE_INTERNE, schedaInterna } from "@/lib/stile-schede-interne";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoVuoto } from "@/components/stato-pagina";
import type { CareerPath, SuccessionPool, SuccessorCandidate } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useCurrentUser } from "@/lib/api/auth";
import { usePaginatedList } from "@/lib/hooks/use-paginated-list";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { EnumStatusBadge } from "@/components/enum-badge";
import { EChartsCard } from "../_charts-client";
import { NomeOppure } from "@/components/senza-nome";
import { useEnumLabel } from "@/lib/enum-labels";
import { GestioneBacini, GestioneCandidati, GestionePercorsi } from "./gestione";
import { TavolaSuccessioneVista } from "./_tavola";

/** L'orizzonte di prontezza va dal piu' vicino al piu' lontano, non in ordine alfabetico (D11). */
const ORDINE_PRONTEZZA = ["READY_NOW", "READY_6_MONTHS", "READY_1_YEAR", "READY_2_YEARS", "NOT_READY"];
const posto = (livello: string) => {
  const i = ORDINE_PRONTEZZA.indexOf(livello);
  return i === -1 ? ORDINE_PRONTEZZA.length : i;
};

interface ReadinessDistItem {
  readinessLevel: string;
  count: number;
}

export type SchedaCarriera = "tavola" | "paths" | "pools" | "candidates";
type Tab = SchedaCarriera;

function buildTabs(t: TFunction): ReadonlyArray<{ key: Tab; label: string }> {
  return [
    { key: "tavola", label: t("career.tabs.tavola") },
    { key: "paths", label: t("career.tabs.paths") },
    { key: "pools", label: t("career.tabs.pools") },
    { key: "candidates", label: t("career.tabs.candidates") },
  ];
}

/** D12: un nome che e' un codice interno («LEGACY_SPLAN::uuid», «CAR-TJB-001») non si mostra (R4). */
const eCodiceInterno = (nome: string) => /::|^[A-Z0-9]+(?:[-_][A-Z0-9]+)+$/.test(nome);
const nomeLeggibile = (nome: string, t: TFunction) => (eCodiceInterno(nome) ? t("career.nomeInterno") : nome);

function buildPathsCols(t: TFunction): DataColumn<CareerPath>[] {
  return [
    { header: t("career.pathsCols.name"), cell: (p) => <span className="font-medium text-foreground">{nomeLeggibile(p.name, t)}</span> },
    { header: t("career.pathsCols.kind"), cell: (p) => <EnumStatusBadge domain="careerPathKind" value={p.kind} /> },
  ];
}
function buildPoolsCols(t: TFunction): DataColumn<SuccessionPool>[] {
  return [
    { header: t("career.poolsCols.name"), cell: (p) => <span className="font-medium text-foreground">{nomeLeggibile(p.name, t)}</span> },
    { header: t("career.poolsCols.status"), cell: (p) => <EnumStatusBadge domain="successionPoolStatus" value={p.status} /> },
  ];
}
function buildCandidatesCols(t: TFunction): DataColumn<SuccessorCandidate>[] {
  return [
    { header: t("career.candidatesCols.user"), cell: (c) => <span className="text-xs text-foreground"><NomeOppure nome={c.userName} id={c.userId} /></span> },
    { header: t("career.candidatesCols.pool"), cell: (c) => <span className="text-xs text-muted-foreground"><NomeOppure nome={c.poolName} id={c.poolId} /></span> },
    { header: t("career.candidatesCols.readiness"), cell: (c) => <EnumStatusBadge domain="readinessLevel" value={c.readinessLevel} /> },
    { header: t("career.candidatesCols.status"), cell: (c) => <EnumStatusBadge domain="successorCandidateStatus" value={c.status} /> },
  ];
}

/**
 * Il corpo di /career-succession, riusato da /career-paths e /succession/pools (voci «da creare»
 * della sidebar v7): stesse API, stesse tabelle, solo le schede che la voce nomina.
 */
export function VistaCarriera({
  schede: soloSchede,
  titolo,
  descrizione,
}: {
  schede?: Tab[];
  titolo?: string;
  descrizione?: string;
}) {
  const { t } = useTranslation("hr");
  // La tavola è di un tenant: a una sessione di piattaforma senza tenant risponderebbe 403, quindi non si offre.
  const senzaTenant = useCurrentUser().data?.tenantId === null;
  const tabs = useMemo(
    () => buildTabs(t).filter((x) => (!soloSchede || soloSchede.includes(x.key)) && !(senzaTenant && x.key === "tavola")),
    [t, soloSchede, senzaTenant],
  );
  const pathsCols = useMemo(() => buildPathsCols(t), [t]);
  const poolsCols = useMemo(() => buildPoolsCols(t), [t]);
  const candidatesCols = useMemo(() => buildCandidatesCols(t), [t]);
  const [scelta, setTab] = useState<Tab>(soloSchede?.[0] ?? "paths");
  const tab: Tab = tabs.some((x) => x.key === scelta) ? scelta : (tabs[0]?.key ?? "pools");

  // C4 (#42): server-side pagination (was `?limit=200`).
  const paths = usePaginatedList<CareerPath>({
    queryKey: ["career-paths"],
    path: "/v1/career-paths",
    enabled: tab === "paths",
  });
  const pools = usePaginatedList<SuccessionPool>({
    queryKey: ["succession-pools"],
    path: "/v1/succession-pools",
    enabled: tab === "pools",
  });
  const candidates = usePaginatedList<SuccessorCandidate>({
    queryKey: ["successor-candidates"],
    path: "/v1/successor-candidates",
    enabled: tab === "candidates",
  });
  // Readiness pipeline — server-side GROUP BY aggregate (API-first, F4).
  const readinessDist = useQuery({
    queryKey: ["successor-candidates", "readiness-distribution"],
    queryFn: () =>
      apiFetch<{ items: ReadinessDistItem[]; total: number }>(
        "/v1/successor-candidates/readiness-distribution",
      ),
    enabled: tab === "candidates",
  });

  const enumLabel = useEnumLabel();
  const prontezza = [...(readinessDist.data?.items ?? [])].sort((a, b) => posto(a.readinessLevel) - posto(b.readinessLevel));
  const readinessOption = {
    tooltip: { trigger: "axis" as const, axisPointer: { type: "shadow" as const } },
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: "category" as const,
      data: prontezza.map((i) => enumLabel("readinessLevel", i.readinessLevel)),
      axisLabel: { color: "hsl(var(--muted-foreground))", fontSize: 11, interval: 0, rotate: 20 },
      // K17: le linee nei colori del tema le mette EChartsCard (#334155 e #1e293b erano del solo tema scuro)
    },
    yAxis: {
      type: "value" as const,
      minInterval: 1,
      axisLabel: { color: "hsl(var(--muted-foreground))", fontSize: 11 },
    },
    series: [
      {
        type: "bar" as const,
        data: prontezza.map((i) => i.count),
        itemStyle: { color: "var(--palette-1)", borderRadius: [4, 4, 0, 0] as [number, number, number, number] },
        barMaxWidth: 48,
      },
    ],
  };

  return (
    <div data-testid="career-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader data-testid="career-title" title={titolo ?? t("career.title")} description={descrizione ?? t("career.description")} />

      {tabs.length > 1 && <nav className={LISTA_SCHEDE_INTERNE} data-testid="career-tabs">
        {tabs.map((tabItem) => (
          <button
            key={tabItem.key}
            type="button"
            onClick={() => setTab(tabItem.key)}
            data-testid={`career-tab-${tabItem.key}`}
            aria-pressed={tab === tabItem.key}
            className={schedaInterna(tab === tabItem.key)}
          >
            {tabItem.label}
          </button>
        ))}
      </nav>}

      {tab === "tavola" && (
        <div data-testid="career-content-tavola">
          <TavolaSuccessioneVista />
        </div>
      )}
      {tab === "paths" && (
        <div data-testid="career-content-paths" className="space-y-4">
          <EntityTable<CareerPath>
            isLoading={paths.query.isLoading}
            isError={paths.query.isError}
            error={paths.query.error}
            rows={paths.rows}
            server={paths.server}
            rowKey={(p) => p.careerPathId}
            rowTestId="career-paths-row"
            columns={pathsCols}
            emptyTestId="career-paths-empty"
            emptyTitle={t("career.pathsEmpty")}
            caption={t("career.pathsCaption")}
          />
          <GestionePercorsi percorsi={paths.rows} />
        </div>
      )}
      {tab === "pools" && (
        <div data-testid="career-content-pools" className="space-y-4">
          <EntityTable<SuccessionPool>
            isLoading={pools.query.isLoading}
            isError={pools.query.isError}
            error={pools.query.error}
            rows={pools.rows}
            server={pools.server}
            rowKey={(p) => p.successionPoolId}
            rowTestId="career-pools-row"
            columns={poolsCols}
            emptyTestId="career-pools-empty"
            emptyTitle={t("career.poolsEmpty")}
            caption={t("career.poolsCaption")}
          />
          <GestioneBacini bacini={pools.rows} />
        </div>
      )}
      {tab === "candidates" && (
        <div data-testid="career-content-candidates" className="space-y-4">
          <div
            data-testid="career-readiness-chart"
            className="rounded-card border border-border bg-card p-4 shadow-card"
          >
            <h2 className="mb-2 text-sm font-medium text-foreground">{t("career.pipelineTitle")}</h2>
            {readinessDist.data && readinessDist.data.total > 0 ? (
              <EChartsCard
                option={readinessOption}
                height={240}
                ariaLabel={t("career.pipelineAria")}
              />
            ) : readinessDist.isLoading ? (
              <StatoCaricamento />
            ) : (
              <StatoVuoto titolo={t("career.pipelineEmpty")} />
            )}
          </div>
          <EntityTable<SuccessorCandidate>
            isLoading={candidates.query.isLoading}
            isError={candidates.query.isError}
            error={candidates.query.error}
            rows={candidates.rows}
            server={candidates.server}
            rowKey={(c) => c.successorCandidateId}
            rowTestId="career-candidates-row"
            columns={candidatesCols}
            emptyTestId="career-candidates-empty"
            emptyTitle={t("career.candidatesEmpty")}
            caption={t("career.candidatesCaption")}
          />
          <GestioneCandidati candidati={candidates.rows} />
        </div>
      )}
    </div>
  );
}
