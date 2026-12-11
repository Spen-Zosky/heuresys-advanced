"use client";

/**
 * apps/web/src/components/cruscotto-unita.tsx — le tre Dashboard per tipo di unità della sidebar v6
 * (Divisioni, Direzioni, Staff del vertice; Enzo, 2026-12-06).
 *
 * Non sono famiglie nuove del catalogo `sys_dashboards`: leggono l'organigramma vivo
 * (`GET /v1/me/organigramma`, già nel perimetro di chi guarda) e ne mostrano le unità di un tipo, con chi
 * le guida, le persone, le posizioni e le scoperte. Ogni unità e ogni persona apre la sua scheda a
 * cascata; «Aggiorna» ricalcola. Un mandato che vede più clienti sceglie il cliente come
 * nell'organigramma (senza scelta, il primo cliente diverso dal proprio tenant).
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import type { OrganigrammaUnita, TenantListResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useCurrentUser } from "@/lib/api/auth";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatsCard } from "@/components/indicatori-leggibili";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { Riferimento, useScheda } from "@/components/scheda-rapida";
import { NomePersona } from "@/components/nome-persona";
import { useOrganigramma } from "@/components/organigramma/dati";
import { formati } from "@/lib/format";

export type TipoCruscottoUnita = "divisioni" | "direzioni" | "staff";

/** Quali unità dell'organigramma appartengono a ciascuna Dashboard. */
export function unitaDelTipo(unita: readonly OrganigrammaUnita[], tipo: TipoCruscottoUnita): OrganigrammaUnita[] {
  if (tipo === "divisioni") return unita.filter((u) => u.tipo === "DIVISION");
  if (tipo === "direzioni") return unita.filter((u) => u.tipo === "DEPARTMENT");
  return unita.filter((u) => u.relazione === "STAFF");
}

interface Riga {
  u: OrganigrammaUnita;
  padre: OrganigrammaUnita | null;
  sotto: number;
}

export function CruscottoUnita({ tipo }: { tipo: TipoCruscottoUnita }) {
  const { t, i18n } = useTranslation("admin");
  const f = formati(i18n.language);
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
  const org = useOrganigramma(tenantId);
  const scheda = useScheda();

  const righe = useMemo<Riga[]>(() => {
    const tutte = org.data?.unita ?? [];
    const perId = new Map(tutte.map((u) => [u.id, u]));
    return unitaDelTipo(tutte, tipo)
      .map((u) => ({ u, padre: u.padreId ? perId.get(u.padreId) ?? null : null, sotto: tutte.filter((x) => x.padreId === u.id).length }))
      .sort((a, b) => b.u.addettiTotali - a.u.addettiTotali || a.u.nome.localeCompare(b.u.nome, "it"));
  }, [org.data, tipo]);

  const totali = useMemo(() => ({
    unita: righe.length,
    persone: righe.reduce((s, r) => s + r.u.addettiTotali, 0),
    posizioni: righe.reduce((s, r) => s + r.u.posizioni, 0),
    scoperte: righe.reduce((s, r) => s + r.u.scoperte, 0),
    senzaGuida: righe.filter((r) => !r.u.responsabileId).length,
  }), [righe]);

  const colonne: DataColumn<Riga>[] = [
    { header: t("cruscottoUnita.col.unita"), cell: (r) => <Riferimento tipo="unita" id={r.u.id}>{r.u.nome}</Riferimento> },
    {
      header: t("cruscottoUnita.col.responsabile"),
      cell: (r) => (r.u.responsabileId
        ? <Riferimento tipo="persona" id={r.u.responsabileId}><NomePersona nome={r.u.responsabile} id={r.u.responsabileId} /></Riferimento>
        : <span className="text-muted-foreground">{t("cruscottoUnita.senzaResponsabile")}</span>),
    },
    { header: t("cruscottoUnita.col.dipende"), cell: (r) => (r.padre ? <Riferimento tipo="unita" id={r.padre.id}>{r.padre.nome}</Riferimento> : "—"), secondaria: true },
    { header: t("cruscottoUnita.col.persone"), cell: (r) => f.numero(r.u.addettiTotali), align: "right" },
    { header: t("cruscottoUnita.col.posizioni"), cell: (r) => f.numero(r.u.posizioni), align: "right" },
    { header: t("cruscottoUnita.col.scoperte"), cell: (r) => f.numero(r.u.scoperte), align: "right" },
    { header: t("cruscottoUnita.col.sotto"), cell: (r) => f.numero(r.sotto), align: "right", secondaria: true },
    {
      header: t("cruscottoUnita.col.stato"),
      cell: (r) => (!r.u.responsabileId
        ? <span className="text-danger">{t("cruscottoUnita.stato.senzaGuida")}</span>
        : r.u.scoperte > 0
          ? <span className="text-warning">{t("cruscottoUnita.stato.scoperte")}</span>
          : <span className="text-success">{t("cruscottoUnita.stato.coperta")}</span>),
    },
  ];

  return (
    <div data-testid={`cruscotto-unita-${tipo}`} className="mx-auto max-w-[96rem] space-y-6 px-6 pb-8">
      <PageHeader
        title={t(`cruscottoUnita.${tipo}.titolo`)}
        description={t(`cruscottoUnita.${tipo}.descrizione`)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {clienti.length > 1 && !richiesto ? (
              <select
                aria-label={t("cruscottoUnita.cliente")}
                className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                value={tenantId ?? ""}
                onChange={(e) => setScelto(e.target.value)}
              >
                {clienti.map((c) => <option key={c.tenantId} value={c.tenantId}>{c.tenantName}</option>)}
              </select>
            ) : null}
            <button
              type="button"
              data-testid="cruscotto-unita-aggiorna"
              onClick={() => void org.refetch()}
              disabled={org.isFetching}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${org.isFetching ? "animate-spin" : ""}`} aria-hidden />{t("cruscottoUnita.aggiorna")}
            </button>
            <Link href={tenantId ? `/organization/org-chart?tenantId=${encodeURIComponent(tenantId)}` : "/organization/org-chart"} className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              {t("cruscottoUnita.organigramma")}
            </Link>
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="cruscotto-unita-indicatori">
        <StatsCard label={t(`cruscottoUnita.${tipo}.quante`)} value={org.isLoading ? "…" : totali.unita} />
        <StatsCard label={t("cruscottoUnita.kpi.persone")} value={org.isLoading ? "…" : totali.persone} />
        <StatsCard label={t("cruscottoUnita.kpi.posizioni")} value={org.isLoading ? "…" : totali.posizioni} />
        <StatsCard label={t("cruscottoUnita.kpi.scoperte")} value={org.isLoading ? "…" : totali.scoperte} />
        <StatsCard label={t("cruscottoUnita.kpi.senzaGuida")} value={org.isLoading ? "…" : totali.senzaGuida} />
      </div>
      <EntityTable<Riga>
        isLoading={org.isLoading}
        isError={org.isError}
        error={org.error}
        rows={righe}
        rowKey={(r) => r.u.id}
        rowTestId="cruscotto-unita-riga"
        onRowClick={scheda ? (r) => scheda.apri("unita", r.u.id) : undefined}
        columns={colonne}
        emptyTitle={t(`cruscottoUnita.${tipo}.vuoto`)}
        emptyDescription={t("cruscottoUnita.vuotoPerche")}
        originPath="/v1/me/organigramma"
        caption={t(`cruscottoUnita.${tipo}.titolo`)}
      />
    </div>
  );
}
