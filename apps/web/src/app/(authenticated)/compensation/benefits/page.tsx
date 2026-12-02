"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { BenefitPlan, BenefitsResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { NomePersona } from "@/components/nome-persona";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, TD, TH } from "../../lifecycle/_comune";

/**
 * Welfare e benefit (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4c).
 *
 * Il catalogo dei piani del tenant con le adesioni e il costo per l'azienda, le adesioni persona per persona e
 * le segnalazioni dell'agente (`/v1/compensation/benefits`, `compensation_intelligence:read`, perimetro
 * organizzativo e maschera della paga). L'agente legge e segnala; un'adesione si registra dall'amministrazione
 * del personale, non da qui.
 */
export default function BenefitsPage() {
  const { t, i18n } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("compensation_intelligence:read");
  const q = useQuery({
    queryKey: ["compensation-benefits"],
    queryFn: ({ signal }) => apiFetch<BenefitsResponse>("/v1/compensation/benefits", { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });
  const inglese = (i18n.resolvedLanguage ?? i18n.language ?? "it").startsWith("en");
  const piani = useMemo(() => q.data?.plans ?? [], [q.data]);
  const perId = useMemo(() => new Map(piani.map((p) => [p.planId, p])), [piani]);
  const nome = (p: BenefitPlan | undefined) => (p ? (inglese ? p.nameEn ?? p.name : p.name) : "—");
  const euro = (v: number | null) => (v === null ? "—" : fmt.importo(v, "EUR", 0));
  const [piano, setPiano] = useState("");
  const [stato, setStato] = useState("ATTIVA");
  const adesioni = useMemo(
    () => (q.data?.enrollments ?? []).filter((e) => (!piano || e.planId === piano) && (!stato || e.status === stato)),
    [q.data, piano, stato],
  );
  const quota = (p: BenefitPlan) => {
    const parti: string[] = [];
    if (p.employerAnnualEur !== null) parti.push(euro(p.employerAnnualEur));
    if (p.employerSalaryPct !== null) parti.push(t("benefits.salaryPct", { pct: fmt.numero(p.employerSalaryPct) }));
    return parti.length ? parti.join(" + ") : "—";
  };
  const tot = q.data?.totals;

  return (
    <div data-testid="benefits-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("benefits.title")} description={t("benefits.description")} />
      {!puo ? (
        <StatoNegato testId="benefits-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("benefits.error")} testId="benefits-error" onRiprova={() => void q.refetch()} />
      ) : piani.length === 0 || !tot ? (
        <StatoVuoto testId="benefits-empty" titolo={t("benefits.emptyTitle")} motivo={t("benefits.emptyDesc")} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="benefits-totals">
            {[
              [t("benefits.totals.underContract"), fmt.numero(tot.peopleUnderContract)],
              [t("benefits.totals.enrolled"), fmt.numero(tot.enrolledPeople)],
              [t("benefits.totals.activeEnrollments"), fmt.numero(tot.activeEnrollments)],
              [t("benefits.totals.cost"), euro(tot.employerCostEur)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-card border border-border p-3">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="text-lg font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {tot.maskedRows > 0 ? (
            <p className="text-xs text-muted-foreground">{t("benefits.maskedRows", { count: tot.maskedRows, n: fmt.numero(tot.maskedRows) })}</p>
          ) : null}
          <SchedePagina
            schede={[
              {
                id: "piani",
                titolo: t("benefits.tabs.plans"),
                conteggio: piani.length,
                contenuto: (
                  <div className="overflow-x-auto rounded-card border border-border">
                    <table className="w-full text-sm" data-testid="benefits-plans">
                      <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className={TH}>{t("benefits.fields.plan")}</th>
                          <th className={TH}>{t("benefits.fields.category")}</th>
                          <th className={TH}>{t("benefits.fields.provider")}</th>
                          <th className={TH}>{t("benefits.fields.rule")}</th>
                          <th className={`${TH} text-right`}>{t("benefits.fields.employerShare")}</th>
                          <th className={`${TH} text-right`}>{t("benefits.fields.employeeShare")}</th>
                          <th className={`${TH} text-right`}>{t("benefits.fields.enrolled")}</th>
                          <th className={`${TH} text-right`}>{t("benefits.fields.cost")}</th>
                          <th className={TH}>{t("benefits.fields.status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {piani.map((p) => (
                          <tr key={p.planId} data-testid="benefits-plan-row">
                            <td className={`${TD} font-medium`}>
                              {nome(p)}
                              {p.validTo ? <span className="block text-xs text-muted-foreground">{t("benefits.until", { date: fmt.data(p.validTo) })}</span> : null}
                            </td>
                            <td className={TD}>{t(`benefits.categories.${p.category}`)}</td>
                            <td className={TD}>{(inglese ? p.providerEn ?? p.provider : p.provider) ?? "—"}</td>
                            <td className={TD}>{t(`benefits.rules.${p.enrollmentRule}`)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{quota(p)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{euro(p.employeeAnnualEur)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.activeEnrollments)}</td>
                            <td className={`${TD} text-right tabular-nums`}>
                              {euro(p.employerCostEur)}
                              {p.maskedRows > 0 ? (
                                <span className="block text-xs text-muted-foreground">{t("benefits.maskedRows", { count: p.maskedRows, n: fmt.numero(p.maskedRows) })}</span>
                              ) : null}
                            </td>
                            <td className={TD}>
                              <Badge variant={p.status === "ATTIVO" ? "default" : "outline"}>{t(`benefits.planStates.${p.status}`)}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ),
              },
              {
                id: "adesioni",
                titolo: t("benefits.tabs.enrollments"),
                conteggio: adesioni.length,
                contenuto: (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-4">
                      <label className="space-y-1 text-sm">
                        <span className="block">{t("benefits.fields.plan")}</span>
                        <select data-testid="benefits-filter-plan" className={SELECT_CLASS} value={piano} onChange={(e) => setPiano(e.target.value)}>
                          <option value="">{t("benefits.all")}</option>
                          {piani.map((p) => <option key={p.planId} value={p.planId}>{nome(p)}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1 text-sm">
                        <span className="block">{t("benefits.fields.status")}</span>
                        <select data-testid="benefits-filter-status" className={SELECT_CLASS} value={stato} onChange={(e) => setStato(e.target.value)}>
                          <option value="">{t("benefits.all")}</option>
                          {(["ATTIVA", "CESSATA", "RINUNCIATA"] as const).map((s) => <option key={s} value={s}>{t(`benefits.enrollmentStates.${s}`)}</option>)}
                        </select>
                      </label>
                    </div>
                    {adesioni.length === 0 ? (
                      <StatoVuoto testId="benefits-enrollments-empty" titolo={t("benefits.noEnrollments")} motivo={t("benefits.noEnrollmentsDesc")} />
                    ) : (
                      <div className="overflow-x-auto rounded-card border border-border">
                        <table className="w-full text-sm" data-testid="benefits-enrollments">
                          <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                            <tr>
                              <th className={TH}>{t("benefits.fields.person")}</th>
                              <th className={TH}>{t("benefits.fields.unit")}</th>
                              <th className={TH}>{t("benefits.fields.plan")}</th>
                              <th className={TH}>{t("benefits.fields.from")}</th>
                              <th className={TH}>{t("benefits.fields.to")}</th>
                              <th className={`${TH} text-right`}>{t("benefits.fields.cost")}</th>
                              <th className={TH}>{t("benefits.fields.status")}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {adesioni.map((e) => (
                              <tr key={e.enrollmentId} data-testid="benefits-enrollment-row">
                                <td className={`${TD} font-medium`}><NomePersona nome={e.userName} id={e.userId} /></td>
                                <td className={TD}>{e.unitName ?? "—"}</td>
                                <td className={TD}>{nome(perId.get(e.planId))}</td>
                                <td className={`${TD} tabular-nums`}>{fmt.data(e.startDate)}</td>
                                <td className={`${TD} tabular-nums`}>{e.endDate ? fmt.data(e.endDate) : "—"}</td>
                                <td className={`${TD} text-right tabular-nums`}>{e.masked ? t("benefits.hidden") : euro(e.employerCostEur)}</td>
                                <td className={TD}>
                                  <Badge variant={e.status === "ATTIVA" ? "default" : "outline"}>{t(`benefits.enrollmentStates.${e.status}`)}</Badge>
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
              {
                id: "segnalazioni",
                titolo: t("benefits.tabs.signals"),
                conteggio: q.data?.signals.length ?? 0,
                contenuto: (q.data?.signals.length ?? 0) === 0 ? (
                  <StatoVuoto testId="benefits-signals-empty" titolo={t("benefits.noSignals")} motivo={t("benefits.noSignalsDesc")} />
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">{t("benefits.signalsIntro")}</p>
                    <div className="overflow-x-auto rounded-card border border-border">
                      <table className="w-full text-sm" data-testid="benefits-signals">
                        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className={TH}>{t("benefits.fields.person")}</th>
                            <th className={TH}>{t("benefits.fields.unit")}</th>
                            <th className={TH}>{t("benefits.fields.plan")}</th>
                            <th className={TH}>{t("benefits.fields.since")}</th>
                            <th className={TH}>{t("benefits.fields.signal")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {(q.data?.signals ?? []).map((s) => (
                            <tr key={`${s.kind}|${s.userId}|${s.planId}`} data-testid="benefits-signal-row">
                              <td className={`${TD} font-medium`}><NomePersona nome={s.userName} id={s.userId} /></td>
                              <td className={TD}>{s.unitName ?? "—"}</td>
                              <td className={TD}>{nome(perId.get(s.planId))}</td>
                              <td className={`${TD} tabular-nums`}>{s.since ? fmt.data(s.since) : "—"}</td>
                              <td className={TD}><Badge variant="secondary">{t(`benefits.signalKinds.${s.kind}`)}</Badge></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
