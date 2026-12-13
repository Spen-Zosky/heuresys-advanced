"use client";

import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AuditFeed, type AuditEvent, type AuditTone, Badge } from "@heuresys/ui";
import { useFormat } from "@/lib/format";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatsCard } from "@/components/indicatori-leggibili";
import {
  Activity,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  Gauge,
  Coins,
  FileText,
  GraduationCap,
  ShieldCheck,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { DashboardCatalogResponse, DashboardDataResponse, DashboardTrendKey, DashboardWidgetsResponse, TenantListResponse } from "@heuresys/shared";
import { apiFetch } from "../../../lib/api/fetch";
import { useEnumLabel } from "../../../lib/enum-labels";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import { useCan, useCurrentUser, useCurrentUserPermissions } from "@/lib/api/auth";
import { SaluteDati, useQualita } from "./_components/salute-dati";
import { Vista } from "./_components/vista-cruscotto";
import { CockpitOggi } from "../organization/backstage/_components/cockpit";

/** Map a free-text activity kind to a branded icon + tone (no fabricated data —
 *  purely a presentation choice over the real `kind` string). */
function activityVisual(kind: string): { icon: AuditEvent["icon"]; tone: AuditTone } {
  const k = kind.toLowerCase();
  if (k.includes("learning") || k.includes("complet")) return { icon: <BookOpen className="h-3.5 w-3.5" />, tone: "success" };
  if (k.includes("gap") || k.includes("skill")) return { icon: <TriangleAlert className="h-3.5 w-3.5" />, tone: "warning" };
  if (k.includes("position") || k.includes("career")) return { icon: <Briefcase className="h-3.5 w-3.5" />, tone: "palette-1" };
  if (k.includes("cert")) return { icon: <BadgeCheck className="h-3.5 w-3.5" />, tone: "info" };
  return { icon: <Activity className="h-3.5 w-3.5" />, tone: "info" };
}

const SEVERITY_CLASS: Record<string, string> = {
  CRITICAL: "bg-danger/10 text-danger",
  HIGH: "bg-warning/15 text-warning",
};

const ICON_CLS = "h-4 w-4";

/** Il tuo ambito in cifre: i contatori con l'andamento, le scadenze e le attività (l'ex «Outlook»). */
function AmbitoInCifre() {
  const { t } = useTranslation("admin");
  const enumLabel = useEnumLabel();
  const { relativo } = useFormat();
  const widgets = useQuery({
    queryKey: ["dashboard", "widgets"],
    queryFn: () => apiFetch<DashboardWidgetsResponse>("/v1/dashboard/widgets"),
  });

  /** Counters that carry a real week-over-week trend + sparkline series. */
  const trendedCards = useMemo<ReadonlyArray<{ key: DashboardTrendKey; testId: string; label: string; icon: ReactNode }>>(
    () => [
      { key: "users", testId: "counter-users", label: t("dashboard.counters.users"), icon: <Users className={`${ICON_CLS} text-palette-2`} /> },
      { key: "positions", testId: "counter-positions", label: t("dashboard.counters.positions"), icon: <Briefcase className={`${ICON_CLS} text-palette-1`} /> },
      { key: "organizationUnits", testId: "counter-ous", label: t("dashboard.counters.organizationUnits"), icon: <Building2 className={`${ICON_CLS} text-palette-3`} /> },
      { key: "learningPaths", testId: "counter-learning", label: t("dashboard.counters.learningPaths"), icon: <GraduationCap className={`${ICON_CLS} text-palette-4`} /> },
      { key: "learningGaps", testId: "counter-gaps", label: t("dashboard.counters.learningGaps"), icon: <TriangleAlert className={`${ICON_CLS} text-warning`} /> },
    ],
    [t],
  );

  if (widgets.isLoading) {
    return <StatoCaricamento testId="dashboard-loading" />;
  }
  if (widgets.isError) {
    return <StatoErrore errore={widgets.error} titolo={t("dashboard.error")} testId="dashboard-error" onRiprova={() => void widgets.refetch()} />;
  }
  const w = widgets.data!;

  const trendByKey = new Map(w.trends.map((tr) => [tr.key, tr]));

  // Platform/tenant-only counters without a trend series — rendered as plain
  // value StatsCards (no fabricated sparkline).
  const extraCards: Array<{ testId: string; label: string; value: number; icon: ReactNode }> = [];
  if (w.counters.tenants !== null) {
    extraCards.push({ testId: "counter-tenants", label: t("dashboard.counters.tenants"), value: w.counters.tenants, icon: <Building2 className={`${ICON_CLS} text-palette-1`} /> });
  }
  if (w.counters.blueprints !== null) {
    extraCards.push({ testId: "counter-blueprints", label: t("dashboard.counters.blueprints"), value: w.counters.blueprints, icon: <FileText className={`${ICON_CLS} text-palette-2`} /> });
  }
  if (w.counters.pendingRecommendations !== null) {
    extraCards.push({ testId: "counter-recommendations", label: t("dashboard.counters.recommendations"), value: w.counters.pendingRecommendations, icon: <Coins className={`${ICON_CLS} text-info`} /> });
  }

  const activityEvents: AuditEvent[] = w.recentActivity.map((a) => {
    const v = activityVisual(a.kind);
    return { icon: v.icon, tone: v.tone, title: t(`dashboard.activityKind.${a.kind}`, { subject: a.subject }), meta: relativo(a.occurredAt) };
  });

  return (
    <div className="space-y-6" data-testid="dashboard-ambito">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold tracking-tight">{t("dashboard.ambitoTitolo")}</h2>
        <Badge variant="secondary" data-testid="dashboard-scope">
          {t("dashboard.scope", { kind: w.scope.kind, role: t(`shell:roles.${w.role}`, { defaultValue: w.role }) })}
        </Badge>
      </div>
      <section data-testid="dashboard-counters" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {trendedCards.map((def) => {
          const tr = trendByKey.get(def.key);
          const valore = w.counters[def.key];
          // D7: un contatore che per chi guarda non ha un numero onesto (per esempio i percorsi
          // formativi di un'intera azienda accanto a «4 persone») non si mostra.
          if (valore === null) return null;
          return (
            <div key={def.key} data-testid={def.testId}>
              <StatsCard
                label={def.label}
                value={valore}
                icon={def.icon}
                {...(tr
                  ? { ...(tr.deltaPct !== null ? { trend: tr.deltaPct, trendDirection: tr.direction, description: t("dashboard.trendDesc") } : {}), sparkline: tr.series }
                  : {})}
              />
            </div>
          );
        })}
        {extraCards.map((c) => (
          <div key={c.testId} data-testid={c.testId}>
            <StatsCard label={c.label} value={c.value} icon={c.icon} />
          </div>
        ))}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">{t("dashboard.gapsTitle")}</h2>
          {w.upcomingLearningDeadlines.length === 0 ? (
            <StatoVuoto
              testId="deadlines-empty"
              icona={<ShieldCheck className="h-6 w-6" />}
              titolo={t("dashboard.gapsEmptyTitle")}
              motivo={t("dashboard.gapsEmptyDesc")}
            />
          ) : (
            <ul data-testid="dashboard-deadlines" className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
              {w.upcomingLearningDeadlines.map((d) => (
                <li key={d.learningGapId} data-testid="deadline-item" className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 break-words">
                    {d.userDisplayName} — {d.skillName ?? t("dashboard.gapGeneral")}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium uppercase ${SEVERITY_CLASS[d.severity] ?? "bg-muted text-muted-foreground"}`}>
                    {enumLabel("severity", d.severity)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">{t("dashboard.activityTitle")}</h2>
          {activityEvents.length === 0 ? (
            <StatoVuoto
              icona={<Activity className="h-6 w-6" />}
              titolo={t("dashboard.activityEmptyTitle")}
              motivo={t("dashboard.activityEmptyDesc")}
            />
          ) : (
            <AuditFeed events={activityEvents} title={t("dashboard.activityTitle")} subtitle={t("dashboard.activitySubtitle", { kind: w.scope.kind })} />
          )}
        </div>
      </section>
    </div>
  );
}

/** Le viste del cruscotto Azienda (l'ex «Panoramica azienda»), per chi lo può vedere. */
function Azienda() {
  const { t: tr } = useTranslation("admin");
  const t = (k: string) => tr(k);
  const catalogo = useQuery({
    queryKey: ["dashboard", "catalog"],
    queryFn: () => apiFetch<DashboardCatalogResponse>("/v1/dashboard/catalog"),
  });
  const presente = catalogo.data?.dashboards.some((d) => d.code === "company") ?? false;
  const dati = useQuery({
    queryKey: ["dashboard", "data", "company"],
    queryFn: () => apiFetch<DashboardDataResponse>("/v1/dashboard/catalog/company/data"),
    enabled: presente,
  });
  if (!presente) return null;
  return (
    <section className="space-y-3" data-testid="panoramica-azienda">
      <h2 className="text-lg font-bold tracking-tight">{tr("dashboard.aziendaTitolo")}</h2>
      {dati.isLoading && <StatoCaricamento />}
      {dati.isError && <StatoErrore errore={dati.error} titolo={t("dashboard.famiglie.datiIrraggiungibili")} onRiprova={() => void dati.refetch()} />}
      {dati.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          {dati.data.blocks.map((v) => <Vista key={v.code} v={v} t={t} famiglia="company" titolo="h3" />)}
        </div>
      )}
    </section>
  );
}

/**
 * Il pieno controllo: il cockpit del Capo Risorse Umane e Organizzazione, lo stesso del Backstage
 * (ADR-0063), montato qui e non copiato. Si apre con un clic e solo allora legge; lo vede chi lo vede
 * nel Backstage (ghost_unit:read: Amministratore di Sistema e Responsabile HRMS).
 */
function PienoControllo({ tenantId, cliente }: { tenantId: string | null; cliente: string }) {
  const { t } = useTranslation("admin");
  const [aperto, setAperto] = useState(false);
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" data-testid="pieno-controllo">
      <button
        type="button"
        onClick={() => setAperto((x) => !x)}
        aria-expanded={aperto}
        aria-controls="pieno-controllo-corpo"
        data-testid="pieno-controllo-apri"
        className="group flex w-full items-center gap-4 bg-gradient-to-r from-primary/10 via-transparent to-palette-3/10 px-5 py-4 text-left transition hover:from-primary/20"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md transition group-hover:scale-105">
          <Gauge className="h-6 w-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold tracking-tight">{t("dashboard.pienoControllo.titolo")}</span>
          <span className="block text-sm text-muted-foreground">{t("dashboard.pienoControllo.sottotitolo")}</span>
        </span>
        <span className="hidden text-sm font-semibold text-primary sm:inline">{aperto ? t("dashboard.pienoControllo.chiudi") : t("dashboard.pienoControllo.apri")}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 transition-transform duration-300 ${aperto ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {aperto && (
        <div id="pieno-controllo-corpo" className="border-t border-border p-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2">
          <CockpitOggi tenantId={tenantId} cliente={cliente} />
        </div>
      )}
    </section>
  );
}

/**
 * La Panoramica (6/12/2026): «Outlook» e «Panoramica azienda» diventano una pagina sola. In alto la
 * salute dei dati, poi l'ambito in cifre, le viste del cruscotto Azienda e, per chi governa il
 * tenant, il cockpit apribile. Il mandato di piattaforma sceglie il cliente, come nel Backstage.
 */
export default function PanoramicaPage() {
  const { t } = useTranslation("admin");
  const permessi = useCurrentUserPermissions();
  const vedeQualita = useCan("dashboard_company:view");
  const vedeCockpit = useCan("ghost_unit:read");
  const piattaforma = permessi.data?.roles.includes("PLATFORM_ADMIN") ?? false;
  const me = useCurrentUser();
  const elenco = useQuery({
    queryKey: ["tenants", "scelta-organigramma"],
    queryFn: ({ signal }) => apiFetch<TenantListResponse>("/v1/tenants?limit=200", { signal }),
    enabled: piattaforma,
    retry: false,
    staleTime: 300_000,
  });
  const clienti = useMemo(
    () => (elenco.data?.items ?? []).filter((x) => x.tenantStatus === "ACTIVE").sort((a, b) => a.tenantName.localeCompare(b.tenantName, "it")),
    [elenco.data],
  );
  const [scelto, setScelto] = useState("");
  const predefinito = piattaforma && clienti.length > 1 && me.data
    ? (clienti.find((x) => x.tenantId !== (me.data?.tenantId ?? me.data?.homeTenantId))?.tenantId ?? null)
    : null;
  const tenantId = piattaforma ? (scelto || predefinito) : null;
  // Il nome del cliente lo dà la lettura della qualità (stessa cache della sezione), così il cockpit lo ha subito.
  // Solo chi ha il permesso legge la qualità: per gli altri la chiamata non parte (niente 403 a vuoto).
  const qualita = useQualita(tenantId, vedeQualita);
  const cliente = vedeQualita ? (qualita.data?.tenantName ?? "") : "";
  const tenantCockpit = piattaforma ? (tenantId ?? qualita.data?.tenantId ?? null) : null;

  return (
    <div data-testid="dashboard-page" className="mx-auto max-w-7xl space-y-8 px-6 pb-8">
      <PageHeader data-testid="dashboard-title" title={t("dashboard.title")} description={t("dashboard.description")} />
      {piattaforma && clienti.length > 1 ? (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("orgChart.cliente")}</span>
          <select value={tenantId ?? ""} onChange={(e) => setScelto(e.target.value)} className="rounded border border-border bg-background px-2 py-1" data-testid="panoramica-cliente">
            {clienti.map((x) => <option key={x.tenantId} value={x.tenantId}>{x.tenantName}</option>)}
          </select>
        </label>
      ) : null}
      {vedeQualita && (!piattaforma || tenantId !== null || !elenco.isLoading) ? <SaluteDati tenantId={tenantId} /> : null}
      {vedeCockpit ? <PienoControllo tenantId={tenantCockpit} cliente={cliente} /> : null}
      <AmbitoInCifre />
      <Azienda />
    </div>
  );
}
