"use client";

import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { TeamDetail, TeamListResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { useRubrica } from "@/lib/leggibile";
import { etichettaDaRubrica } from "@/lib/person-label";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type Filtro = "" | "attivi" | "chiusi";

/**
 * Team (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2).
 *
 * I team del perimetro (`/v1/teams`, `team:list`; chi guida o fa parte di un team vede i suoi, i
 * mandati HR tutti quelli del tenant): l'unità da cui nascono, chi li guida, quante persone e lo
 * stato. Un team si apre sulla riga e mostra i suoi componenti (`/v1/teams/:id`, `team:read`).
 */
export default function TeamsPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("team:list");
  const puoDettaglio = useCan("team:read");
  const rubrica = useRubrica();
  const [filtro, setFiltro] = useState<Filtro>("attivi");
  const [aperto, setAperto] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["teams", "elenco"],
    queryFn: ({ signal }) => apiFetch<TeamListResponse>("/v1/teams?limit=200", { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });

  const unita = useMemo(() => new Map((rubrica.data?.unita ?? []).map((u) => [u.id, u] as const)), [rubrica.data]);
  const righe = useMemo(
    () =>
      (q.data?.items ?? [])
        .filter((x) => filtro === "" || (filtro === "attivi" ? x.isActive : !x.isActive))
        .sort((a, b) => a.name.localeCompare(b.name, "it")),
    [q.data, filtro],
  );

  return (
    <div data-testid="teams-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("teams.title")} description={t("teams.description")} />
      {!puo ? (
        <StatoNegato testId="teams-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("teams.error")} testId="teams-error" onRiprova={() => void q.refetch()} />
      ) : (q.data?.items ?? []).length === 0 ? (
        <StatoVuoto testId="teams-empty" titolo={t("teams.emptyTitle")} motivo={t("teams.emptyDesc")} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("teams.fields.status")}</span>
              <select data-testid="teams-filter-status" className={SELECT_CLASS} value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
                <option value="">{t("teams.filter.all")}</option>
                <option value="attivi">{t("teams.filter.active")}</option>
                <option value="chiusi">{t("teams.filter.inactive")}</option>
              </select>
            </label>
            <p className="text-sm text-muted-foreground" data-testid="teams-count">
              {t("teams.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data?.total ?? 0) })}
            </p>
          </div>
          {righe.length === 0 ? (
            <StatoVuoto testId="teams-filtered-empty" titolo={t("teams.noneTitle")} motivo={t("teams.noneDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="teams-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">{t("teams.fields.team")}</th>
                    <th className="px-4 py-2">{t("teams.fields.unit")}</th>
                    <th className="px-4 py-2">{t("teams.fields.lead")}</th>
                    <th className="px-4 py-2 text-right">{t("teams.fields.members")}</th>
                    <th className="px-4 py-2">{t("teams.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((x) => {
                    const u = x.organizationUnitId ? unita.get(x.organizationUnitId) : undefined;
                    const espanso = aperto === x.teamId;
                    return (
                      <Fragment key={x.teamId}>
                        <tr data-testid="team-row">
                          <td className="px-4 py-2 font-medium">
                            {puoDettaglio ? (
                              <button
                                type="button"
                                aria-expanded={espanso}
                                data-testid="team-row-open"
                                className="text-left font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
                                onClick={() => setAperto(espanso ? null : x.teamId)}
                              >
                                {x.name}
                              </button>
                            ) : x.name}
                          </td>
                          <td className="px-4 py-2">{u ? <Riferimento tipo="unita" id={u.id}>{u.nome}</Riferimento> : "—"}</td>
                          <td className="px-4 py-2">{x.leadUserId ? <NomePersona nome={null} id={x.leadUserId} /> : "—"}</td>
                          <td className="px-4 py-2 text-right">{fmt.numero(x.memberCount)}</td>
                          <td className="px-4 py-2">
                            <Badge variant={x.isActive ? "default" : "outline"} data-testid="team-row-status">
                              {x.isActive ? t("teams.active") : t("teams.inactive")}
                            </Badge>
                          </td>
                        </tr>
                        {espanso && (
                          <tr>
                            <td colSpan={5} className="bg-muted/20 px-4 py-3">
                              <Componenti teamId={x.teamId} rubrica={rubrica.data} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Componenti({ teamId, rubrica }: { teamId: string; rubrica: ReturnType<typeof useRubrica>["data"] }) {
  const { t } = useTranslation("hr");
  const q = useQuery({
    queryKey: ["teams", "dettaglio", teamId],
    queryFn: ({ signal }) => apiFetch<TeamDetail>(`/v1/teams/${teamId}`, { signal }),
    retry: 0,
  });
  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("teams.error")} testId="team-members-error" onRiprova={() => void q.refetch()} />;
  const persone = [...(q.data?.members ?? [])].sort((a, b) =>
    (etichettaDaRubrica(rubrica, a.userId) ?? a.fullName ?? "~").localeCompare(etichettaDaRubrica(rubrica, b.userId) ?? b.fullName ?? "~", "it"),
  );
  if (persone.length === 0) return <p className="text-sm text-muted-foreground">{t("teams.noMembers")}</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="team-members">
      {persone.map((m) => (
        <li key={m.userId} className="flex items-center justify-between gap-2 rounded-control border border-border bg-card px-3 py-2 text-sm">
          <NomePersona nome={m.fullName} id={m.userId} />
          <Badge variant="outline">{m.role === "LEAD" ? t("teams.roleLead") : t("teams.roleMember")}</Badge>
        </li>
      ))}
    </ul>
  );
}
