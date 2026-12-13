"use client";

/**
 * /agents/cockpit — il cockpit dell'organizzazione ghost a tutta pagina (sidebar v7, gruppo Agenti e
 * assistenti; Enzo, 2026-12-06). Riusa i due riquadri del Backstage (`CockpitRuoli`, `CockpitOggi`,
 * API `/v1/cockpit/*`): stessi dati, stessi permessi. Lo apre chi ha `ghost_unit:read` (PLATFORM_ADMIN e
 * HRMS_MANAGER, 000526); approvare o ritirare un modello resta a `cockpit:approve`. Un mandato che vede
 * più clienti sceglie il cliente come nel Backstage.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TenantListResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useCan, useCurrentUser, useCurrentUserPermissions } from "@/lib/api/auth";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoNegato } from "@/components/stato-pagina";
import { useOrganigramma } from "@/components/organigramma/dati";
import { CockpitOggi } from "../../organization/backstage/_components/cockpit";
import { CockpitRuoli } from "../../organization/backstage/_components/cockpit-ruoli";

export default function CockpitPage() {
  const { t } = useTranslation("admin");
  const richiesto = useSearchParams().get("tenantId");
  const me = useCurrentUser();
  const elenco = useQuery({
    queryKey: ["tenants", "scelta-organigramma"],
    queryFn: ({ signal }) => apiFetch<TenantListResponse>("/v1/tenants?limit=200", { signal }),
    retry: false,
    staleTime: 300_000,
  });
  const clienti = useMemo(
    () => (elenco.data?.items ?? []).filter((x) => x.tenantStatus === "ACTIVE").sort((a, b) => a.tenantName.localeCompare(b.tenantName, "it")),
    [elenco.data],
  );
  const [scelto, setScelto] = useState("");
  const predefinito = clienti.length > 1 && me.data ? (clienti.find((x) => x.tenantId !== (me.data?.tenantId ?? me.data?.homeTenantId))?.tenantId ?? null) : null;
  const tenantId = richiesto ?? (scelto || predefinito);
  const permessi = useCurrentUserPermissions();
  const puoVedere = useCan("ghost_unit:read");
  const org = useOrganigramma(tenantId, puoVedere);
  return (
    <div data-testid="cockpit-page" className="mx-auto max-w-[96rem] space-y-6 px-6 pb-8">
      <PageHeader
        title={t("cockpitPagina.titolo")}
        description={t("cockpitPagina.descrizione")}
        breadcrumbs={
          <Link href={tenantId ? `/organization/backstage?tenantId=${encodeURIComponent(tenantId)}` : "/organization/backstage"} className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            {t("cockpitPagina.backstage")}
          </Link>
        }
      />
      {permessi.isLoading ? (
        <StatoCaricamento testId="cockpit-permessi" />
      ) : !puoVedere ? (
        <StatoNegato motivo={t("backstage.negato")} testId="cockpit-negato" />
      ) : (
        <>
          {clienti.length > 1 && !richiesto ? (
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t("orgChart.cliente")}</span>
              <select value={tenantId ?? ""} onChange={(e) => setScelto(e.target.value)} className="rounded border border-border bg-background px-2 py-1" data-testid="cockpit-cliente">
                {clienti.map((x) => <option key={x.tenantId} value={x.tenantId}>{x.tenantName}</option>)}
              </select>
            </label>
          ) : null}
          <div className="space-y-4">
            <CockpitOggi tenantId={tenantId} cliente={org.data?.cliente ?? ""} />
            <CockpitRuoli tenantId={tenantId} />
          </div>
        </>
      )}
    </div>
  );
}
