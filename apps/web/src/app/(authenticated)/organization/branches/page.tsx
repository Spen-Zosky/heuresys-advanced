"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { BranchListResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { useRubrica } from "@/lib/leggibile";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Filiali e sedi (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2).
 *
 * Le sedi del tenant (`/v1/branches`, `branch:list`): l'unità organizzativa che ciascuna ospita,
 * chi la dirige, l'indirizzo, e se l'unità è attiva. Il nome dell'unità e del responsabile vengono
 * dalla rubrica e si aprono nella loro scheda. È la vista che il capo filiale ghost e la Direzione
 * Rete leggono per sapere dove stanno le persone.
 */
export default function BranchesPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("branch:list");
  const rubrica = useRubrica();
  const [citta, setCitta] = useState("");
  const q = useQuery({
    queryKey: ["branches", "elenco"],
    queryFn: ({ signal }) => apiFetch<BranchListResponse>("/v1/branches?limit=200", { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });

  const unita = useMemo(() => new Map((rubrica.data?.unita ?? []).map((u) => [u.id, u] as const)), [rubrica.data]);
  const tutte = q.data?.items;
  const cittaElenco = useMemo(
    () => [...new Set((tutte ?? []).map((b) => b.city).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "it")),
    [tutte],
  );
  const righe = useMemo(() => {
    const nome = (id: string) => unita.get(id)?.nome ?? "~";
    return (tutte ?? [])
      .filter((b) => citta === "" || b.city === citta)
      .sort((a, b) => nome(a.organizationUnitId).localeCompare(nome(b.organizationUnitId), "it"));
  }, [tutte, citta, unita]);

  return (
    <div data-testid="branches-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("branches.title")} description={t("branches.description")} />
      {!puo ? (
        <StatoNegato testId="branches-denied" />
      ) : q.isLoading || rubrica.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("branches.error")} testId="branches-error" onRiprova={() => void q.refetch()} />
      ) : (tutte ?? []).length === 0 ? (
        <StatoVuoto testId="branches-empty" titolo={t("branches.emptyTitle")} motivo={t("branches.emptyDesc")} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("branches.fields.city")}</span>
              <select data-testid="branches-filter-city" className={SELECT_CLASS} value={citta} onChange={(e) => setCitta(e.target.value)}>
                <option value="">{t("branches.allCities")}</option>
                {cittaElenco.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <p className="text-sm text-muted-foreground" data-testid="branches-count">
              {t("branches.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data?.total ?? 0) })}
            </p>
          </div>
          <div className="overflow-x-auto rounded-card border border-border">
            <table className="w-full text-sm" data-testid="branches-table">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">{t("branches.fields.branch")}</th>
                  <th className="px-4 py-2">{t("branches.fields.head")}</th>
                  <th className="px-4 py-2">{t("branches.fields.address")}</th>
                  <th className="px-4 py-2">{t("branches.fields.postalCode")}</th>
                  <th className="px-4 py-2">{t("branches.fields.city")}</th>
                  <th className="px-4 py-2">{t("branches.fields.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {righe.map((b) => {
                  const u = unita.get(b.organizationUnitId);
                  const indirizzo = [b.addressLine1, b.addressLine2].filter(Boolean).join(", ");
                  return (
                    <tr key={b.branchId} data-testid="branch-row">
                      <td className="px-4 py-2 font-medium">
                        {u ? <Riferimento tipo="unita" id={u.id}>{u.nome}</Riferimento> : t("branches.unitNotVisible")}
                      </td>
                      <td className="px-4 py-2">{u?.responsabileId ? <NomePersona nome={null} id={u.responsabileId} /> : "—"}</td>
                      <td className="px-4 py-2">{indirizzo || "—"}</td>
                      <td className="px-4 py-2">{b.postalCode ?? "—"}</td>
                      <td className="px-4 py-2">{b.city ?? "—"}</td>
                      <td className="px-4 py-2">
                        <Badge variant={u?.attiva === false ? "outline" : "default"} data-testid="branch-row-status">
                          {u?.attiva === false ? t("branches.closed") : t("branches.open")}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
