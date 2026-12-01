"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { SHIFTS_WINDOW_MONTHS, type ShiftsResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, TD, TH } from "../lifecycle/_comune";

/**
 * Turni e orari (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4).
 *
 * I turni non si pianificano ancora: si ricavano dalle presenze registrate (`/v1/shifts`, `leave:read`,
 * perimetro organizzativo), con entrata e uscita arrotondate alla mezz'ora. Due schede: i turni ricorrenti e
 * l'orario di ogni persona, con ore medie, straordinari, ore notturne e festive nella finestra scelta.
 */
export default function ShiftsPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("leave:read");
  const [mesi, setMesi] = useState(3);
  const q = useQuery({
    queryKey: ["shifts", mesi],
    queryFn: ({ signal }) => apiFetch<ShiftsResponse>(`/v1/shifts?months=${mesi}`, { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });
  const turni = q.data?.patterns ?? [];
  const persone = q.data?.people ?? [];
  const giorniTotali = turni.reduce((n, p) => n + p.days, 0);
  const ore = (v: number) => t("shifts.hours", { count: v, n: fmt.numeroFisso(v, 1) });

  return (
    <div data-testid="shifts-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("shifts.title")} description={t("shifts.description")} />
      {!puo ? (
        <StatoNegato testId="shifts-denied" />
      ) : (
        <>
          <label className="space-y-1 text-sm">
            <span className="block">{t("shifts.window")}</span>
            <select data-testid="shifts-window" className={SELECT_CLASS} value={mesi} onChange={(e) => setMesi(Number(e.target.value))}>
              {SHIFTS_WINDOW_MONTHS.map((m) => <option key={m} value={m}>{t("shifts.windowOption", { count: m })}</option>)}
            </select>
            {q.data ? <span className="block text-xs text-muted-foreground">{t("shifts.period", { da: fmt.data(q.data.from), a: fmt.data(q.data.to) })}</span> : null}
          </label>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("shifts.error")} testId="shifts-error" onRiprova={() => void q.refetch()} />
          ) : persone.length === 0 ? (
            <StatoVuoto testId="shifts-empty" titolo={t("shifts.emptyTitle")} motivo={t("shifts.emptyDesc")} />
          ) : (
            <SchedePagina
              schede={[
                {
                  id: "orari",
                  titolo: t("shifts.tabs.people"),
                  conteggio: persone.length,
                  contenuto: (
                    <div className="overflow-x-auto rounded-card border border-border">
                      <table className="w-full text-sm" data-testid="shifts-people">
                        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className={TH}>{t("shifts.fields.person")}</th>
                            <th className={TH}>{t("shifts.fields.unit")}</th>
                            <th className={TH}>{t("shifts.fields.usualShift")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.daysWorked")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.averageHours")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.overtime")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.night")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.holiday")}</th>
                            <th className={TH}>{t("shifts.fields.status")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {persone.map((o) => (
                            <tr key={o.userId} data-testid="shifts-person-row">
                              <td className={`${TD} font-medium`}><NomePersona nome={o.userName} id={o.userId} /></td>
                              <td className={TD}>{o.unitId ? <Riferimento tipo="unita" id={o.unitId}>{o.unitName ?? "—"}</Riferimento> : "—"}</td>
                              <td className={`${TD} tabular-nums`}>{o.usualStart ? `${o.usualStart} – ${o.usualEnd}` : "—"}</td>
                              <td className={`${TD} text-right tabular-nums`}>
                                {fmt.numero(o.daysWorked)}
                                {o.remoteDays > 0 ? <span className="block text-xs text-muted-foreground">{t("shifts.remote", { count: o.remoteDays, n: fmt.numero(o.remoteDays) })}</span> : null}
                              </td>
                              <td className={`${TD} text-right tabular-nums`}>{o.averageHours === null ? "—" : fmt.numeroFisso(o.averageHours, 1)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{ore(o.overtimeHours)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{ore(o.nightHours)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{ore(o.holidayHours)}</td>
                              <td className={TD}>
                                <Badge variant={o.otherShiftDays > 0 ? "secondary" : "outline"}>
                                  {o.otherShiftDays > 0 ? t("shifts.variable", { count: o.otherShiftDays, n: fmt.numero(o.otherShiftDays) }) : t("shifts.regular")}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                },
                {
                  id: "turni",
                  titolo: t("shifts.tabs.patterns"),
                  conteggio: turni.length,
                  contenuto: (
                    <div className="overflow-x-auto rounded-card border border-border">
                      <table className="w-full text-sm" data-testid="shifts-patterns">
                        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className={TH}>{t("shifts.fields.start")}</th>
                            <th className={TH}>{t("shifts.fields.end")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.people")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.days")}</th>
                            <th className={`${TH} text-right`}>{t("shifts.fields.share")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {turni.map((p) => (
                            <tr key={`${p.start}-${p.end}`} data-testid="shifts-pattern-row">
                              <td className={`${TD} tabular-nums font-medium`}>{p.start}</td>
                              <td className={`${TD} tabular-nums`}>{p.end}</td>
                              <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.people)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.days)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{giorniTotali ? fmt.percento(p.days / giorniTotali, "0-1", 1) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
