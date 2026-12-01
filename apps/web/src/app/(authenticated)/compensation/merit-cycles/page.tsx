"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { MeritCyclesResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, TD, TH } from "../../lifecycle/_comune";

/**
 * Cicli di revisione salariale (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4).
 *
 * Un ciclo è un periodo delle raccomandazioni retributive: quante proposte, con che esito, per quale importo
 * (`/v1/compensation/merit-cycles`, `compensation_intelligence:read`, perimetro organizzativo e maschera della
 * paga). Due schede: i cicli, e le proposte del ciclo scelto. Una proposta nuova si registra da Retribuzioni.
 */
const SEGNALI = ["PROPOSED", "ADJUSTED", "APPROVED", "REJECTED", "SUPPRESSED_BY_GATE"] as const;

function etichettaSegnale(t: (k: string) => string, s: string) {
  return (SEGNALI as readonly string[]).includes(s) ? t(`meritCycles.signals.${s}`) : s;
}

export default function MeritCyclesPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("compensation_intelligence:read");
  const q = useQuery({
    queryKey: ["merit-cycles"],
    queryFn: ({ signal }) => apiFetch<MeritCyclesResponse>("/v1/compensation/merit-cycles", { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });
  const cicli = q.data?.cycles ?? [];
  const [ciclo, setCiclo] = useState<string>("");
  const chiave = (x: { periodStart: string; periodEnd: string }) => `${x.periodStart}|${x.periodEnd}`;
  const scelto = ciclo || (cicli[0] ? chiave(cicli[0]) : "");
  const proposte = useMemo(() => (q.data?.proposals ?? []).filter((p) => chiave(p) === scelto), [q.data, scelto]);
  const periodo = (c: { periodStart: string; periodEnd: string }) =>
    c.periodStart === c.periodEnd ? fmt.data(c.periodStart) : `${fmt.data(c.periodStart)} – ${fmt.data(c.periodEnd)}`;
  const euro = (v: number | null) => (v === null ? "—" : fmt.importo(v, "EUR", 0));

  return (
    <div data-testid="merit-cycles-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("meritCycles.title")} description={t("meritCycles.description")} />
      {!puo ? (
        <StatoNegato testId="merit-cycles-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("meritCycles.error")} testId="merit-cycles-error" onRiprova={() => void q.refetch()} />
      ) : cicli.length === 0 ? (
        <StatoVuoto testId="merit-cycles-empty" titolo={t("meritCycles.emptyTitle")} motivo={t("meritCycles.emptyDesc")} />
      ) : (
        <SchedePagina
          schede={[
            {
              id: "cicli",
              titolo: t("meritCycles.tabs.cycles"),
              conteggio: cicli.length,
              contenuto: (
                <div className="overflow-x-auto rounded-card border border-border">
                  <table className="w-full text-sm" data-testid="merit-cycles-table">
                    <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className={TH}>{t("meritCycles.fields.period")}</th>
                        <th className={`${TH} text-right`}>{t("meritCycles.fields.people")}</th>
                        <th className={`${TH} text-right`}>{t("meritCycles.fields.proposals")}</th>
                        <th className={`${TH} text-right`}>{t("meritCycles.fields.approved")}</th>
                        <th className={`${TH} text-right`}>{t("meritCycles.fields.rejected")}</th>
                        <th className={`${TH} text-right`}>{t("meritCycles.fields.approvedAmount")}</th>
                        <th className={`${TH} text-right`}>{t("meritCycles.fields.proposedAmount")}</th>
                        <th className={TH}>{t("meritCycles.fields.status")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {cicli.map((c) => (
                        <tr key={chiave(c)} data-testid="merit-cycles-row">
                          <td className={`${TD} font-medium tabular-nums`}>{periodo(c)}</td>
                          <td className={`${TD} text-right tabular-nums`}>{fmt.numero(c.people)}</td>
                          <td className={`${TD} text-right tabular-nums`}>{fmt.numero(c.proposals)}</td>
                          <td className={`${TD} text-right tabular-nums`}>{fmt.numero(c.approved)}</td>
                          <td className={`${TD} text-right tabular-nums`}>{fmt.numero(c.rejected)}</td>
                          <td className={`${TD} text-right tabular-nums`}>{euro(c.approvedAmountEur)}</td>
                          <td className={`${TD} text-right tabular-nums`}>
                            {euro(c.proposedAmountEur)}
                            {c.maskedRows > 0 ? (
                              <span className="block text-xs text-muted-foreground">{t("meritCycles.maskedRows", { count: c.maskedRows, n: fmt.numero(c.maskedRows) })}</span>
                            ) : null}
                          </td>
                          <td className={TD}>
                            <Badge variant={c.pending > 0 ? "secondary" : "outline"}>
                              {c.pending > 0 ? t("meritCycles.open", { count: c.pending, n: fmt.numero(c.pending) }) : t("meritCycles.closed")}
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
              id: "proposte",
              titolo: t("meritCycles.tabs.proposals"),
              conteggio: proposte.length,
              contenuto: (
                <div className="space-y-4">
                  <label className="space-y-1 text-sm">
                    <span className="block">{t("meritCycles.cycle")}</span>
                    <select data-testid="merit-cycles-cycle" className={SELECT_CLASS} value={scelto} onChange={(e) => setCiclo(e.target.value)}>
                      {cicli.map((c) => <option key={chiave(c)} value={chiave(c)}>{periodo(c)}</option>)}
                    </select>
                  </label>
                  {proposte.length === 0 ? (
                    <StatoVuoto testId="merit-cycles-proposals-empty" titolo={t("meritCycles.emptyTitle")} motivo={t("meritCycles.emptyDesc")} />
                  ) : (
                    <div className="overflow-x-auto rounded-card border border-border">
                      <table className="w-full text-sm" data-testid="merit-cycles-proposals">
                        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className={TH}>{t("meritCycles.fields.person")}</th>
                            <th className={TH}>{t("meritCycles.fields.position")}</th>
                            <th className={TH}>{t("meritCycles.fields.unit")}</th>
                            <th className={`${TH} text-right`}>{t("meritCycles.fields.amount")}</th>
                            <th className={TH}>{t("meritCycles.fields.status")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {proposte.map((p) => (
                            <tr key={p.recommendationId} data-testid="merit-cycles-proposal-row">
                              <td className={`${TD} font-medium`}><NomePersona nome={p.userName} id={p.userId} /></td>
                              <td className={TD}>{p.positionId ? <Riferimento tipo="posizione" id={p.positionId}>{p.positionTitle ?? "—"}</Riferimento> : "—"}</td>
                              <td className={TD}>{p.unitId ? <Riferimento tipo="unita" id={p.unitId}>{p.unitName ?? "—"}</Riferimento> : "—"}</td>
                              <td className={`${TD} text-right tabular-nums`}>{p.masked ? t("meritCycles.hidden") : euro(p.amountEur)}</td>
                              <td className={TD}>
                                <Badge variant={p.signal === "APPROVED" ? "default" : p.signal === "REJECTED" || p.signal === "SUPPRESSED_BY_GATE" ? "destructive" : "secondary"}>
                                  {etichettaSegnale(t, p.signal)}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
