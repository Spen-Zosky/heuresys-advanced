"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { ArrowLeftRight, Briefcase, UserMinus, UserPlus } from "lucide-react";
import type { WorkforcePlanResponse, WorkforcePlanUnit } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatsCard } from "@/components/indicatori-leggibili";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, SceltaFinestra, TD, TH, useCicloDiVita } from "../../lifecycle/_comune";

type Filtro = "" | "vacanti" | "calo";

/** La copertura di un'unità, detta in parole: tutte le posizioni coperte, alcune vacanti, nessuna. */
function copertura(u: WorkforcePlanUnit): "full" | "partial" | "none" | "noPositions" {
  if (u.positions === 0) return "noPositions";
  if (u.vacant === 0) return "full";
  return u.filled === 0 ? "none" : "partial";
}

/**
 * Pianificazione della forza lavoro (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3).
 *
 * Per ogni unità organizzativa attiva: le posizioni, quante sono coperte e quante vacanti oggi, le
 * persone in forza, e come l'unità si è mossa nella finestra scelta (ingressi, uscite,
 * trasferimenti in entrata e in uscita, saldo) — `/v1/lifecycle/plan`, `user:list`, perimetro
 * organizzativo. È il punto di partenza degli scenari what-if sull'organico: dove mancano persone,
 * dove l'unità si svuota, dove la mobilità interna ha già spostato.
 */
export default function WorkforcePlanningPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("user:list");
  const [mesi, setMesi] = useState(12);
  const [filtro, setFiltro] = useState<Filtro>("");
  const q = useCicloDiVita<WorkforcePlanResponse>("plan", mesi, puo);
  const tutte = q.data?.items;
  const righe = useMemo(
    () => (tutte ?? []).filter((u) => filtro === "" || (filtro === "vacanti" ? u.vacant > 0 : u.net < 0)),
    [tutte, filtro],
  );
  const somma = (k: keyof Pick<WorkforcePlanUnit, "positions" | "vacant" | "entries" | "exits" | "transfersIn">) =>
    (tutte ?? []).reduce((n, u) => n + u[k], 0);

  return (
    <div data-testid="workforce-planning-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("workforcePlanning.title")} description={t("workforcePlanning.description")} />
      {!puo ? (
        <StatoNegato testId="workforce-planning-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <SceltaFinestra mesi={mesi} onChange={setMesi} da={q.data?.from} a={q.data?.to} testId="workforce-planning-window" />
            <label className="space-y-1 text-sm">
              <span className="block">{t("workforcePlanning.show")}</span>
              <select data-testid="workforce-planning-filter" className={SELECT_CLASS} value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
                <option value="">{t("workforcePlanning.showAll")}</option>
                <option value="vacanti">{t("workforcePlanning.showVacant")}</option>
                <option value="calo">{t("workforcePlanning.showShrinking")}</option>
              </select>
            </label>
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="workforce-planning-count">
                {t("workforcePlanning.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data.total) })}
              </p>
            ) : null}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("lifecycle.error")} testId="workforce-planning-error" onRiprova={() => void q.refetch()} />
          ) : (tutte ?? []).length === 0 ? (
            <StatoVuoto testId="workforce-planning-empty" titolo={t("workforcePlanning.emptyTitle")} motivo={t("workforcePlanning.emptyDesc")} />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="workforce-planning-stats">
                <StatsCard label={t("workforcePlanning.stats.vacant")} value={fmt.numero(somma("vacant"))}
                  description={t("workforcePlanning.stats.vacantDesc", { totale: fmt.numero(somma("positions")) })}
                  icon={<Briefcase className="h-4 w-4 text-palette-2" />} />
                <StatsCard label={t("workforcePlanning.stats.entries")} value={fmt.numero(somma("entries"))}
                  description={t("workforcePlanning.stats.inWindow")} icon={<UserPlus className="h-4 w-4 text-palette-2" />} />
                <StatsCard label={t("workforcePlanning.stats.exits")} value={fmt.numero(somma("exits"))}
                  description={t("workforcePlanning.stats.inWindow")} icon={<UserMinus className="h-4 w-4 text-palette-2" />} />
                <StatsCard label={t("workforcePlanning.stats.transfers")} value={fmt.numero(somma("transfersIn"))}
                  description={t("workforcePlanning.stats.inWindow")} icon={<ArrowLeftRight className="h-4 w-4 text-palette-2" />} />
              </div>
              {righe.length === 0 ? (
                <StatoVuoto testId="workforce-planning-empty-filter" titolo={t("workforcePlanning.emptyFilter")} />
              ) : (
                <div className="overflow-x-auto rounded-card border border-border">
                  <table className="w-full text-sm" data-testid="workforce-planning-table">
                    <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className={TH}>{t("workforcePlanning.fields.unit")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.positions")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.vacant")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.headcount")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.entries")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.exits")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.transfersIn")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.transfersOut")}</th>
                        <th className={`${TH} text-right`}>{t("workforcePlanning.fields.net")}</th>
                        <th className={TH}>{t("workforcePlanning.fields.coverage")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {righe.map((u) => {
                        const c = copertura(u);
                        return (
                          <tr key={u.unitId} data-testid="workforce-planning-row">
                            <td className={`${TD} font-medium`}><Riferimento tipo="unita" id={u.unitId}>{u.unitName}</Riferimento></td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.positions)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.vacant)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.headcount)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.entries)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.exits)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.transfersIn)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(u.transfersOut)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{u.net > 0 ? `+${fmt.numero(u.net)}` : fmt.numero(u.net)}</td>
                            <td className={TD}>
                              <Badge variant={c === "full" ? "default" : "outline"} data-testid="workforce-planning-coverage">
                                {t(`workforcePlanning.coverage.${c}`)}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
