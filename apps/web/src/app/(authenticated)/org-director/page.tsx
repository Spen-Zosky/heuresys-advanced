"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Badge, Button, CapabilityRadar } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import type {
  CapabilityMaturityScore,
  EssentialCapabilityItem,
  EssentialCapabilityRanking,
  MaturityCriterion,
} from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { RicalcolaCapacita } from "./ricalcola";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { StatusPill } from "@/components/status-pill";
import { NomeOppure } from "@/components/senza-nome";
import { useFormat, type Formati } from "@/lib/format";
import { maiuscolaIniziale } from "@/lib/testi";
import { SezioneRisorseUmane } from "@/components/sezione-risorse-umane";
import { SceltaCliente, useClienteDellaPagina } from "@/components/cruscotto-unita";

// Gap#1 Porta 2 — Org-Director console. Live capability/maturity per org-unit,
// driven by the MLCE composite (/v1/capability/composition) + the Maturity engine
// (/v1/capability/maturity). Gap#1 follow-up: selecting an org-unit opens a
// CapabilityRadar (@heuresys/ui) of its live Maturity dimensions — the gate metrics
// the engine already derives (composite, skill coverage, KPI achievement, readiness,
// gap-freeness), normalized 0-100. No mock data: real empty-states throughout.
interface CompositionItem { subjectId: string; label: string | null; value: number; coverage: number; childCount: number }
interface OrgRow { ouId: string; name: string; capability: number; coverage: number; positions: number; level: string | null; levelLabel: string | null; criteria: MaturityCriterion[] | null }

interface SelectedOu { ouId: string; name: string; criteria: MaturityCriterion[] }

function toneForLevel(level: string | null): "info" | "success" | "warning" | "danger" | "neutral" {
  if (level === "L5" || level === "L4") return "success";
  if (level === "L3") return "info";
  if (level === "L2") return "warning";
  if (level === "L1" || level === "L0") return "danger";
  return "neutral";
}

// The Maturity engine's gate metrics live in criteria[] (metric/value). composite is
// 0-100; skill/kpi/readiness/majorGap are 0-1 ratios → ×100. majorGapRatio is inverted
// to "gap-freeness" so every radar axis reads higher-is-better.
function metricValue(criteria: MaturityCriterion[], metric: string): number {
  const c = criteria.find((x) => x.metric === metric);
  return c?.value ?? 0;
}
function radarValues(criteria: MaturityCriterion[]): number[] {
  return [
    Math.round(metricValue(criteria, "composite")),
    Math.round(metricValue(criteria, "skillCoverage") * 100),
    Math.round(metricValue(criteria, "kpiAchievement") * 100),
    Math.round(metricValue(criteria, "readinessCoverage") * 100),
    Math.round((1 - metricValue(criteria, "majorGapRatio")) * 100),
  ];
}

function buildColumns(t: TFunction, onSelect: (o: SelectedOu) => void, selectedId: string | null, fmt: Formati): DataColumn<OrgRow>[] {
  return [
    { header: t("orgDirector.cols.unit"), cell: (r) => <span className="font-medium text-foreground"><NomeOppure nome={r.name} id={r.ouId} /></span> },
    { header: t("orgDirector.cols.capability"), cell: (r) => <span className="text-xs text-muted-foreground">{fmt.percento(r.capability, "0-100")}</span> },
    { header: t("orgDirector.cols.coverage"), cell: (r) => <span className="text-xs text-muted-foreground">{fmt.percento(r.coverage, "0-100")}</span> },
    { header: t("orgDirector.cols.positions"), cell: (r) => <span className="text-xs text-muted-foreground">{r.positions}</span> },
    { header: t("orgDirector.cols.maturity"), cell: (r) => (r.level ? <StatusPill tone={toneForLevel(r.level)}>{`${r.level} · ${t(`orgDirector.maturityLevels.${r.level}`, { defaultValue: r.levelLabel ?? "" })}`}</StatusPill> : <span className="text-xs text-muted-foreground">—</span>) },
    {
      header: t("orgDirector.cols.actions"), align: "right",
      cell: (r) => (
        <Button
          type="button" size="sm" variant={selectedId === r.ouId ? "secondary" : "outline"}
          data-testid="org-director-radar-btn" disabled={!r.criteria}
          onClick={() => { if (r.criteria) onSelect({ ouId: r.ouId, name: r.name, criteria: r.criteria }); }}
        >
          {t("orgDirector.radar.view")}
        </Button>
      ),
    },
  ];
}

export default function OrgDirectorPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const [selected, setSelected] = useState<SelectedOu | null>(null);
  // Contesto Generale (Enzo, 2026-12-07): la sezione Risorse Umane dell'intero tenant. Un mandato che vede
  // più clienti sceglie il cliente; le schede di capacità leggono il tenant di chi guarda, come prima.
  const cliente = useClienteDellaPagina();

  const composition = useQuery({
    queryKey: ["capability", "composition", "ORG_UNIT"],
    queryFn: () => apiFetch<{ items: CompositionItem[] }>("/v1/capability/composition?subjectType=ORG_UNIT"),
  });
  const maturity = useQuery({
    queryKey: ["capability", "maturity", "list"],
    queryFn: () => apiFetch<{ items: CapabilityMaturityScore[] }>("/v1/capability/maturity"),
  });
  // #55 F1 — Essential Capability Ranker: declared-formula ranking (weights in the response)
  const essential = useQuery({
    queryKey: ["capability", "essential-ranking"],
    queryFn: () => apiFetch<EssentialCapabilityRanking>("/v1/capability/composition/essential-ranking"),
  });

  const rows = useMemo<OrgRow[]>(() => {
    const matByOu = new Map((maturity.data?.items ?? []).map((m) => [m.orgUnitId, m]));
    return (composition.data?.items ?? [])
      .map((c) => {
        const m = matByOu.get(c.subjectId);
        return {
          ouId: c.subjectId, name: c.label ?? "", capability: c.value, coverage: c.coverage,
          positions: c.childCount, level: m?.level ?? null, levelLabel: m?.levelLabel ?? null,
          criteria: m?.criteria ?? null,
        };
      })
      .sort((a, b) => b.capability - a.capability);
  }, [composition.data, maturity.data]);

  const columns = useMemo(() => buildColumns(t, setSelected, selected?.ouId ?? null, fmt), [t, selected, fmt]);
  const isLoading = composition.isLoading || maturity.isLoading;
  const isError = composition.isError || maturity.isError;

  // Drill columns: every score component is shown, never just the blend (no black box).
  // C17 (giro qa-web 18/11): le colonne che non dicono niente non si disegnano. Se tutte le righe hanno la stessa
  // maturità (oggi 0 %), la priorità d'investimento è uguale all'essenzialità: restano la priorità e la maturità
  // comune, dette una volta nel sottotitolo. Le posizioni e quelle critiche stanno in una cella sola, in parole.
  const righeEssenziali = essential.data?.items ?? [];
  const maturitaComune = righeEssenziali.length > 1 && righeEssenziali.every((r) => r.maturity === righeEssenziali[0]!.maturity);
  const prioritaUgualeEssenzialita = righeEssenziali.length > 0 && righeEssenziali.every((r) => r.investmentPriority === r.essentialityScore);
  const essentialColumns = useMemo<DataColumn<EssentialCapabilityItem>[]>(() => [
    { header: t("orgDirector.essential.cols.skill"), cell: (r) => <span className="font-medium text-foreground">{maiuscolaIniziale(r.skillName)}</span> },
    { header: t("orgDirector.essential.cols.priority"), align: "right", cell: (r) => <span className="font-semibold tabular-nums text-foreground">{fmt.numeroFisso(r.investmentPriority, 1)}</span> },
    ...(prioritaUgualeEssenzialita ? [] : [{ header: t("orgDirector.essential.cols.essentiality"), align: "right" as const, cell: (r: EssentialCapabilityItem) => <span className="tabular-nums text-xs text-muted-foreground">{fmt.numeroFisso(r.essentialityScore, 1)}</span> }]),
    { header: t("orgDirector.essential.cols.econ"), align: "right", cell: (r) => <span className="tabular-nums text-xs text-muted-foreground">{fmt.percento(r.econ, "0-1")}</span> },
    { header: t("orgDirector.essential.cols.crit"), align: "right", cell: (r) => <span className="tabular-nums text-xs text-muted-foreground">{fmt.percento(r.crit, "0-1")}</span> },
    { header: t("orgDirector.essential.cols.scarcity"), align: "right", cell: (r) => <span className="tabular-nums text-xs text-muted-foreground">{fmt.percento(r.scarcity, "0-1")}</span> },
    ...(maturitaComune ? [] : [{ header: t("orgDirector.essential.cols.maturity"), align: "right" as const, cell: (r: EssentialCapabilityItem) => <span className="tabular-nums text-xs text-muted-foreground">{fmt.percento(r.maturity, "0-1")}</span> }]),
    { header: t("orgDirector.essential.cols.demand"), align: "right", cell: (r) => <span className="tabular-nums text-xs text-muted-foreground">{t("orgDirector.essential.demandValue", { n: r.positionsRequiring, critical: r.criticalPositions })}</span> },
    { header: t("orgDirector.essential.cols.holders"), align: "right", cell: (r) => <span className="tabular-nums text-xs text-muted-foreground">{r.holders}</span> },
  ], [t, fmt, maturitaComune, prioritaUgualeEssenzialita]);

  const radarAxes = useMemo(() => [
    { id: "composite", label: t("orgDirector.radar.axes.composite") },
    { id: "skill", label: t("orgDirector.radar.axes.skill") },
    { id: "kpi", label: t("orgDirector.radar.axes.kpi") },
    { id: "readiness", label: t("orgDirector.radar.axes.readiness") },
    { id: "gapFree", label: t("orgDirector.radar.axes.gapFree") },
  ], [t]);

  return (
    <div data-testid="org-director-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid="org-director-title"
        title={t("orgDirector.title")}
        description={t("orgDirector.description")}
        badges={composition.data ? <Badge variant="secondary" data-testid="org-director-count">{t("orgDirector.count", { count: rows.length })}</Badge> : undefined}
        actions={<SceltaCliente {...cliente} />}
      />
      <RicalcolaCapacita />
      {/* C5: unità (con il loro profilo) e capacità essenziali in due schede. */}
      <SchedePagina
        schede={[
          { id: "risorse-umane", titolo: t("orgDirector.tabs.risorseUmane"), contenuto: <SezioneRisorseUmane contesto="generale" tenantId={cliente.tenantId} /> },
          { id: "unita", titolo: t("orgDirector.tabs.units"), contenuto: (
      <div className="space-y-6">
      <EntityTable<OrgRow> originPath={"/v1/capability/composition"}
        isLoading={isLoading} isError={isError} errorMessage={t("orgDirector.errorMessage")}
        rows={rows} rowKey={(r) => r.ouId} rowTestId="org-director-row" columns={columns}
        emptyTestId="org-director-empty" emptyTitle={t("orgDirector.emptyTitle")} emptyDescription={t("orgDirector.emptyDescription")} caption={t("orgDirector.caption")}
      />

      <section data-testid="org-director-radar" className="space-y-3">
        <PageHeader senzaQuadro
          data-testid="org-director-radar-title"
          title={selected ? t("orgDirector.radar.title", { unit: selected.name }) : t("orgDirector.radar.titleIdle")}
          description={t("orgDirector.radar.subtitle")}
        />
        {selected === null ? (
          <div data-testid="org-director-radar-hint" className="rounded-card border border-dashed border-border bg-card px-4 py-6 text-sm text-muted-foreground">
            {t("orgDirector.radar.hint")}
          </div>
        ) : (
          <div data-testid="org-director-radar-chart" className="flex justify-center rounded-card border border-border bg-card p-6 shadow-card">
            <CapabilityRadar
              axes={radarAxes}
              series={[{ id: selected.ouId, label: selected.name, values: radarValues(selected.criteria) }]}
              max={100} showLegend
            />
          </div>
        )}
      </section>
      </div>
          ) },
          { id: "essenziali", titolo: t("orgDirector.tabs.essential"), contenuto: (
      // #55 F1 — Essential Capability Ranker (declared formula, drillable components)
      <section data-testid="org-director-essential" className="space-y-3">
        <PageHeader senzaQuadro
          data-testid="org-director-essential-title"
          title={t("orgDirector.essential.title")}
          description={
            essential.data
              ? t("orgDirector.essential.subtitle", {
                  econ: Math.round(essential.data.weights.econ * 100),
                  crit: Math.round(essential.data.weights.crit * 100),
                  scarcity: Math.round(essential.data.weights.scarcity * 100),
                }) + (maturitaComune ? ` ${t("orgDirector.essential.maturityCommon", { value: fmt.percento(righeEssenziali[0]!.maturity, "0-1") })}` : "")
              : t("orgDirector.essential.subtitleIdle")
          }
        />
        <EntityTable<EssentialCapabilityItem> originPath={"/v1/capability/composition/essential-ranking"}
          isLoading={essential.isLoading}
          isError={essential.isError}
          error={essential.error}
          errorMessage={t("orgDirector.essential.errorMessage")}
          rows={essential.data?.items ?? []}
          rowKey={(r) => r.skillId}
          rowTestId="org-director-essential-row"
          columns={essentialColumns}
          emptyTestId="org-director-essential-empty"
          emptyTitle={t("orgDirector.essential.emptyTitle")}
          emptyDescription={t("orgDirector.essential.emptyDescription")}
          caption={t("orgDirector.essential.caption")}
        />
      </section>
          ) },
        ]}
      />
    </div>
  );
}
