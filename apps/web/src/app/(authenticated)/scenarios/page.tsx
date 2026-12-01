"use client";

import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { SCENARIO_DOMAIN_VALUES, type ScenarioDetail, type ScenarioDomain, type ScenarioList } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Scenari what-if (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2; ADR-0063 asse degli scenari).
 *
 * Gli scenari del tenant (`/v1/scenari`, `scenario:read`): la domanda, l'ambito, chi o quale agente
 * l'ha aperto, lo stato. Uno scenario si apre sulla riga e mostra le opzioni dell'ultima versione,
 * con i risultati calcolati, la loro banda di incertezza e quella raccomandata: la persona confronta
 * e decide, nessuna opzione si applica da qui.
 */
export default function ScenariosPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("scenario:read");
  const [ambito, setAmbito] = useState<ScenarioDomain | "">("");
  const [aperto, setAperto] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["scenari", "elenco"],
    queryFn: ({ signal }) => apiFetch<ScenarioList>("/v1/scenari", { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });

  const righe = useMemo(
    () =>
      (q.data?.items ?? [])
        .filter((s) => ambito === "" || s.domain === ambito)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [q.data, ambito],
  );

  return (
    <div data-testid="scenarios-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("scenarios.title")} description={t("scenarios.description")} />
      {!puo ? (
        <StatoNegato testId="scenarios-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("scenarios.error")} testId="scenarios-error" onRiprova={() => void q.refetch()} />
      ) : (q.data?.items ?? []).length === 0 ? (
        <StatoVuoto testId="scenarios-empty" titolo={t("scenarios.emptyTitle")} motivo={t("scenarios.emptyDesc")} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("scenarios.fields.domain")}</span>
              <select data-testid="scenarios-filter-domain" className={SELECT_CLASS} value={ambito} onChange={(e) => setAmbito(e.target.value as ScenarioDomain | "")}>
                <option value="">{t("scenarios.allDomains")}</option>
                {SCENARIO_DOMAIN_VALUES.map((d) => <option key={d} value={d}>{t(`scenarios.domain.${d}`)}</option>)}
              </select>
            </label>
            <p className="text-sm text-muted-foreground" data-testid="scenarios-count">
              {t("scenarios.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data?.total ?? 0) })}
            </p>
          </div>
          {righe.length === 0 ? (
            <StatoVuoto testId="scenarios-filtered-empty" titolo={t("scenarios.noneTitle")} motivo={t("scenarios.noneDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="scenarios-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">{t("scenarios.fields.scenario")}</th>
                    <th className="px-4 py-2">{t("scenarios.fields.domain")}</th>
                    <th className="px-4 py-2">{t("scenarios.fields.family")}</th>
                    <th className="px-4 py-2">{t("scenarios.fields.openedBy")}</th>
                    <th className="px-4 py-2">{t("scenarios.fields.updatedAt")}</th>
                    <th className="px-4 py-2">{t("scenarios.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((s) => {
                    const espanso = aperto === s.id;
                    return (
                      <Fragment key={s.id}>
                        <tr data-testid="scenario-row">
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              aria-expanded={espanso}
                              data-testid="scenario-row-open"
                              className="text-left font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
                              onClick={() => setAperto(espanso ? null : s.id)}
                            >
                              {s.title}
                            </button>
                            <div className="text-xs text-muted-foreground">{s.question}</div>
                          </td>
                          <td className="px-4 py-2">{t(`scenarios.domain.${s.domain}`)}</td>
                          <td className="px-4 py-2">{t(`scenarios.family.${s.family}`)}</td>
                          <td className="px-4 py-2">
                            {s.origin === "PERSONA" ? (s.ownerUserId ? <NomePersona nome={null} id={s.ownerUserId} /> : "—") : t(`scenarios.origin.${s.origin}`)}
                          </td>
                          <td className="px-4 py-2">{fmt.data(s.updatedAt)}</td>
                          <td className="px-4 py-2">
                            <Badge variant={s.status === "APERTO" ? "default" : "outline"} data-testid="scenario-row-status">
                              {t(`scenarios.status.${s.status}`)}
                            </Badge>
                          </td>
                        </tr>
                        {espanso && (
                          <tr>
                            <td colSpan={6} className="bg-muted/20 px-4 py-3">
                              <Opzioni id={s.id} />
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

function Opzioni({ id }: { id: string }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const q = useQuery({
    queryKey: ["scenari", "dettaglio", id],
    queryFn: ({ signal }) => apiFetch<ScenarioDetail>(`/v1/scenari/${id}`, { signal }),
    retry: 0,
  });
  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("scenarios.error")} testId="scenario-detail-error" onRiprova={() => void q.refetch()} />;
  const v = q.data?.version;
  if (!v || v.options.length === 0) return <p className="text-sm text-muted-foreground">{t("scenarios.noOptions")}</p>;
  const numero = (x: number) => fmt.numeroFisso(x, Number.isInteger(x) ? 0 : 2);
  return (
    <div className="space-y-3" data-testid="scenario-options">
      <p className="text-xs text-muted-foreground">
        {t("scenarios.versionLine", { n: fmt.numero(v.number), stato: t(`scenarios.versionStatus.${v.status}`) })}
        {v.computedAt ? ` · ${t("scenarios.computedAt", { data: fmt.data(v.computedAt) })}` : ""}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {[...v.options].sort((a, b) => a.ordinal - b.ordinal).map((o) => (
          <div key={o.id} className="space-y-2 rounded-control border border-border bg-card p-3" data-testid="scenario-option">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{o.label}</span>
              {o.isBaseline && <Badge variant="outline">{t("scenarios.baseline")}</Badge>}
              {o.recommended && <Badge>{t("scenarios.recommended")}</Badge>}
            </div>
            {o.description && <p className="text-xs text-muted-foreground">{o.description}</p>}
            {o.results.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t("scenarios.noResults")}</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {o.results.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3">
                    <span>{r.metricLabel}</span>
                    <span className="tabular-nums">
                      {numero(r.value)} {r.unit}
                      {r.low !== null && r.high !== null && (
                        <span className="text-xs text-muted-foreground"> ({t("scenarios.band", { low: numero(r.low), high: numero(r.high) })})</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
