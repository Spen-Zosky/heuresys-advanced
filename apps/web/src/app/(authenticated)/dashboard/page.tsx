"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { ChevronDown, Gauge } from "lucide-react";
import type { DashboardCatalogResponse, DashboardDataResponse, TenantListResponse } from "@heuresys/shared";
import { apiFetch } from "../../../lib/api/fetch";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { useCan, useCurrentUser, useCurrentUserPermissions } from "@/lib/api/auth";
import { SaluteDati, useQualita } from "./_components/salute-dati";
import { Vista } from "./_components/vista-cruscotto";
import { CockpitOggi } from "../organization/backstage/_components/cockpit";
import { ScoperteInBreve } from "@/components/sezione-risorse-umane";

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
 * salute dei dati, poi, per chi governa il tenant, il cockpit apribile, le scoperte degli agenti
 * sull'intera azienda e le viste del cruscotto Azienda. Il mandato di piattaforma sceglie il cliente,
 * come nel Backstage. Dal 7/12/2026 (Enzo) qui stanno solo i contesti generali: «Il tuo ambito in
 * cifre», che mescolava l'azienda con i dati di chi guarda, è uscito.
 */
export default function PanoramicaPage() {
  const { t } = useTranslation("admin");
  const permessi = useCurrentUserPermissions();
  const vedeQualita = useCan("dashboard_company:view");
  const vedeCockpit = useCan("ghost_unit:read");
  // Le scoperte degli agenti sull'intera azienda, per chi apre almeno un Contesto (stessi permessi del servizio).
  const vedeContesti = [useCan("dashboard_org:view"), useCan("dashboard_hr:view"), useCan("org_director:read"), useCan("dashboard_branch:view")].some(Boolean);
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
      {vedeContesti ? <ScoperteInBreve tenantId={tenantId} /> : null}
      <Azienda />
    </div>
  );
}
