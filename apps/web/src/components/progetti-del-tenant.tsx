"use client";

/**
 * apps/web/src/components/progetti-del-tenant.tsx — il ramo «Progetti» della sidebar v7
 * (Organizzazione › Workflows › Progetti, richiesta di Enzo del 2026-12-02: stessa sottostruttura
 * di Processi). Tre viste sugli stessi dati di /projects, dall'API reale e da nient'altro:
 *
 *   · ProgettiDelTenant  (/tenant-projects)    elenco con responsabile, date, avanzamento, stato;
 *   · PanoramicaProgetti (/dashboard/projects) stato, avanzamento e scadenze in un colpo d'occhio;
 *   · CatalogoProgetti   (/project-catalog)    le schede dei progetti: scopo e obiettivo.
 *
 * Chi vede che cosa lo decide il server (`/v1/projects`): un mandato HR vede tutto il tenant,
 * chiunque altro i progetti a cui partecipa. Il responsabile è il membro `LEAD` in corso
 * (il capo è un'appartenenza, non una colonna): si legge dal dettaglio di ciascun progetto.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Project, ProjectDetail, ProjectListResponse, ProjectStatus } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatsCard } from "@/components/indicatori-leggibili";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { Riferimento } from "@/components/scheda-rapida";
import { NomePersona } from "@/components/nome-persona";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";

const STATI: readonly ProjectStatus[] = ["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"];
const CHIUSO = (s: ProjectStatus) => s === "COMPLETED" || s === "CANCELLED";

function oggiIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** In ritardo: aperto e con la data di fine già passata. */
export function inRitardo(p: Pick<Project, "status" | "endsOn">, oggi = oggiIso()): boolean {
  return !CHIUSO(p.status) && p.endsOn !== null && p.endsOn < oggi;
}

function useProgetti() {
  return useQuery({
    queryKey: ["projects", "list"],
    queryFn: ({ signal }) => apiFetch<ProjectListResponse>("/v1/projects?limit=200", { signal }),
    staleTime: 60_000,
    retry: 0,
  });
}

function Stato({ s }: { s: ProjectStatus }) {
  const { t } = useTranslation("hr");
  return <span className="text-xs">{t(`projects.status.${s}`)}</span>;
}

function NomeProgetto({ p }: { p: Project }) {
  return (
    <Link href={`/projects/${p.projectId}`} className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary">
      {p.name}
    </Link>
  );
}

/* ── /tenant-projects ─────────────────────────────────────────────────────────── */

export function ProgettiDelTenant() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const q = useProgetti();
  const progetti = q.data?.items ?? [];
  const dettagli = useQueries({
    queries: progetti.map((p) => ({
      queryKey: ["projects", "detail", p.projectId],
      queryFn: ({ signal }: { signal: AbortSignal }) => apiFetch<ProjectDetail>(`/v1/projects/${p.projectId}`, { signal }),
      staleTime: 60_000,
      retry: 0,
    })),
  });
  const capo = new Map<string, { id: string; nome: string | null }>();
  dettagli.forEach((d) => {
    const lead = d.data?.members.find((m) => m.role === "LEAD" && m.isCurrent);
    if (d.data && lead) capo.set(d.data.projectId, { id: lead.userId, nome: lead.fullName });
  });
  const caricaCapi = dettagli.some((d) => d.isLoading);

  const colonne: DataColumn<Project>[] = [
    { header: t("progettiTenant.col.progetto"), cell: (p) => <NomeProgetto p={p} /> },
    {
      header: t("progettiTenant.col.responsabile"),
      cell: (p) => {
        const c = capo.get(p.projectId);
        if (c) return <Riferimento tipo="persona" id={c.id}><NomePersona nome={c.nome} id={c.id} /></Riferimento>;
        return <span className="text-xs text-muted-foreground">{caricaCapi ? "…" : t("progettiTenant.senzaResponsabile")}</span>;
      },
    },
    { header: t("progettiTenant.col.inizio"), cell: (p) => <span className="text-xs">{p.startsOn ? fmt.data(p.startsOn) : "—"}</span> },
    {
      header: t("progettiTenant.col.fine"),
      cell: (p) => (
        <span className={`text-xs ${inRitardo(p) ? "font-medium text-destructive" : ""}`}>
          {p.endsOn ? fmt.data(p.endsOn) : "—"}
          {inRitardo(p) ? ` · ${t("progettiTenant.inRitardo")}` : ""}
        </span>
      ),
    },
    {
      header: t("progettiTenant.col.avanzamento"),
      cell: (p) => <span className="text-xs">{p.progressPct === null ? t("projects.progressUnset") : fmt.percento(p.progressPct, "0-100")}</span>,
    },
    { header: t("progettiTenant.col.persone"), cell: (p) => <span className="text-xs">{fmt.numero(p.memberCount)}</span> },
    { header: t("progettiTenant.col.stato"), cell: (p) => <Stato s={p.status} /> },
  ];

  return (
    <div data-testid="tenant-projects-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("progettiTenant.titolo")} description={t("progettiTenant.descrizione")} />
      <EntityTable<Project>
        isLoading={q.isLoading}
        isError={q.isError}
        error={q.error}
        rows={progetti}
        rowKey={(p) => p.projectId}
        rowTestId="tenant-projects-row"
        columns={colonne}
        emptyTitle={t("projects.emptyTitle")}
        emptyDescription={t("projects.emptyDesc")}
        originPath="/v1/projects"
        caption={t("progettiTenant.titolo")}
      />
    </div>
  );
}

/* ── /dashboard/projects ──────────────────────────────────────────────────────── */

export function PanoramicaProgetti() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const q = useProgetti();
  const progetti = useMemo(() => q.data?.items ?? [], [q.data]);
  // Il giorno di riferimento si fissa al primo disegno (la pagina si ricarica con «Aggiorna» o a ogni visita).
  const [{ oggi, traSessanta }] = useState(() => ({
    oggi: oggiIso(),
    traSessanta: new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10),
  }));

  const misure = useMemo(() => {
    const aperti = progetti.filter((p) => !CHIUSO(p.status));
    const conAvanzamento = aperti.filter((p) => p.progressPct !== null);
    const medio = conAvanzamento.length
      ? conAvanzamento.reduce((s, p) => s + (p.progressPct ?? 0), 0) / conAvanzamento.length
      : null;
    const perStato = STATI.map((s) => ({ s, n: progetti.filter((p) => p.status === s).length }));
    return {
      totale: progetti.length,
      aperti: aperti.length,
      ritardo: progetti.filter((p) => inRitardo(p, oggi)).length,
      medio,
      persone: aperti.reduce((s, p) => s + p.memberCount, 0),
      perStato,
    };
  }, [progetti, oggi]);

  const scadenze = progetti
    .filter((p) => !CHIUSO(p.status) && p.endsOn !== null && p.endsOn <= traSessanta)
    .sort((a, b) => (a.endsOn ?? "").localeCompare(b.endsOn ?? ""));

  const v = (n: number | string) => (q.isLoading ? "…" : n);
  const max = Math.max(1, ...misure.perStato.map((x) => x.n));

  return (
    <div data-testid="dashboard-projects-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("panoramicaProgetti.titolo")} description={t("panoramicaProgetti.descrizione")} />
      {q.isError && <StatoErrore errore={q.error} titolo={t("projects.error")} onRiprova={() => void q.refetch()} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatsCard label={t("panoramicaProgetti.kpi.totale")} value={v(fmt.numero(misure.totale))} />
        <StatsCard label={t("panoramicaProgetti.kpi.aperti")} value={v(fmt.numero(misure.aperti))} />
        <StatsCard label={t("panoramicaProgetti.kpi.ritardo")} value={v(fmt.numero(misure.ritardo))} />
        <StatsCard label={t("panoramicaProgetti.kpi.medio")} value={v(misure.medio === null ? "—" : fmt.percento(misure.medio, "0-100"))} />
        <StatsCard label={t("panoramicaProgetti.kpi.persone")} value={v(fmt.numero(misure.persone))} />
      </div>

      <section className="rounded-card border border-border bg-card p-4 shadow-card" data-testid="dashboard-projects-stati">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("panoramicaProgetti.perStato")}</h2>
        {q.isLoading ? <StatoCaricamento /> : (
          <ul className="space-y-2">
            {misure.perStato.map(({ s, n }) => (
              <li key={s} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-3 text-sm">
                <span>{t(`projects.status.${s}`)}</span>
                <span className="h-2 rounded-full bg-muted">
                  <span className="block h-2 rounded-full bg-primary" style={{ width: `${(n / max) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{fmt.numero(n)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" data-testid="dashboard-projects-scadenze">
        <h2 className="text-sm font-semibold text-foreground">{t("panoramicaProgetti.scadenze")}</h2>
        <EntityTable<Project>
          isLoading={q.isLoading}
          isError={q.isError}
          error={q.error}
          rows={scadenze}
          rowKey={(p) => p.projectId}
          rowTestId="dashboard-projects-scadenza"
          columns={[
            { header: t("progettiTenant.col.progetto"), cell: (p) => <NomeProgetto p={p} /> },
            {
              header: t("progettiTenant.col.fine"),
              cell: (p) => (
                <span className={`text-xs ${inRitardo(p, oggi) ? "font-medium text-destructive" : ""}`}>
                  {p.endsOn ? fmt.data(p.endsOn) : "—"}
                  {inRitardo(p, oggi) ? ` · ${t("progettiTenant.inRitardo")}` : ""}
                </span>
              ),
            },
            {
              header: t("progettiTenant.col.avanzamento"),
              cell: (p) => <span className="text-xs">{p.progressPct === null ? t("projects.progressUnset") : fmt.percento(p.progressPct, "0-100")}</span>,
            },
            { header: t("progettiTenant.col.stato"), cell: (p) => <Stato s={p.status} /> },
          ]}
          emptyTitle={t("panoramicaProgetti.nessunaScadenza")}
          originPath="/v1/projects"
          caption={t("panoramicaProgetti.scadenze")}
        />
      </section>
    </div>
  );
}

/* ── /project-catalog ─────────────────────────────────────────────────────────── */

export function CatalogoProgetti() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const q = useProgetti();
  const progetti = [...(q.data?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name, "it"));
  return (
    <div data-testid="project-catalog-page" className="mx-auto max-w-6xl space-y-6 px-6 pb-8">
      <PageHeader title={t("catalogoProgetti.titolo")} description={t("catalogoProgetti.descrizione")} />
      {q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("projects.error")} onRiprova={() => void q.refetch()} />
      ) : progetti.length === 0 ? (
        <StatoVuoto titolo={t("projects.emptyTitle")} motivo={t("projects.emptyDesc")} />
      ) : (
        <section className="grid gap-4 md:grid-cols-2" data-testid="project-catalog-list">
          {progetti.map((p) => (
            <article key={p.projectId} className="space-y-2 rounded-card border border-border bg-card p-5 shadow-card" data-testid="project-catalog-card">
              <div className="flex items-start justify-between gap-3">
                <NomeProgetto p={p} />
                <Stato s={p.status} />
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-xs font-medium text-muted-foreground">{t("progettiTenant.col.inizio")}</dt>
                <dd>{p.startsOn ? fmt.data(p.startsOn) : "—"}</dd>
                <dt className="text-xs font-medium text-muted-foreground">{t("progettiTenant.col.fine")}</dt>
                <dd>{p.endsOn ? fmt.data(p.endsOn) : "—"}</dd>
                <dt className="text-xs font-medium text-muted-foreground">{t("progettiTenant.col.avanzamento")}</dt>
                <dd>{p.progressPct === null ? t("projects.progressUnset") : fmt.percento(p.progressPct, "0-100")}</dd>
                <dt className="text-xs font-medium text-muted-foreground">{t("progettiTenant.col.persone")}</dt>
                <dd>{fmt.numero(p.memberCount)}</dd>
              </dl>
              {p.purpose || p.objective ? (
                <dl className="space-y-1 border-t border-border pt-2 text-sm">
                  {p.purpose && (<><dt className="text-xs font-medium text-muted-foreground">{t("projects.purpose")}</dt><dd>{p.purpose}</dd></>)}
                  {p.objective && (<><dt className="text-xs font-medium text-muted-foreground">{t("catalogoProgetti.obiettivo")}</dt><dd>{p.objective}</dd></>)}
                </dl>
              ) : (
                <p className="border-t border-border pt-2 text-xs text-muted-foreground">{t("catalogoProgetti.senzaDescrizione")}</p>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
