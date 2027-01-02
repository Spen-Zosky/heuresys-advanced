"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { LifecycleExitsResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";
import { SceltaFinestra, TD, TH, useCicloDiVita } from "../_comune";

/**
 * Uscite (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3).
 *
 * Chi ha lasciato il tenant nella finestra scelta: nessun incarico attivo e l'ultimo finito nel
 * periodo (`/v1/lifecycle/offboarding`, `user:list`, perimetro organizzativo). Per ognuno l'ultima
 * posizione e unità, l'ultimo giorno, gli anni nel tenant e lo stato dell'utenza, che dice se
 * l'uscita è chiusa anche negli accessi.
 */
export default function OffboardingPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const puo = useCan("user:list");
  const [mesi, setMesi] = useState(12);
  const q = useCicloDiVita<LifecycleExitsResponse>("offboarding", mesi, puo);
  const righe = q.data?.items ?? [];

  return (
    <div data-testid="lifecycle-offboarding-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("lifecycle.offboarding.title")} description={t("lifecycle.offboarding.description")} />
      {!puo ? (
        <StatoNegato testId="lifecycle-offboarding-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <SceltaFinestra mesi={mesi} onChange={setMesi} da={q.data?.from} a={q.data?.to} testId="lifecycle-offboarding-window" />
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="lifecycle-offboarding-count">
                {t("lifecycle.offboarding.count", { count: q.data.total, n: fmt.numero(q.data.total) })}
              </p>
            ) : null}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("lifecycle.error")} testId="lifecycle-offboarding-error" onRiprova={() => void q.refetch()} />
          ) : righe.length === 0 ? (
            <StatoVuoto testId="lifecycle-offboarding-empty" titolo={t("lifecycle.offboarding.emptyTitle")} motivo={t("lifecycle.emptyDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="lifecycle-offboarding-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className={TH}>{t("lifecycle.fields.person")}</th>
                    <th className={TH}>{t("lifecycle.fields.lastPosition")}</th>
                    <th className={TH}>{t("lifecycle.fields.unit")}</th>
                    <th className={TH}>{t("lifecycle.fields.endDate")}</th>
                    <th className={`${TH} text-right`}>{t("lifecycle.fields.tenure")}</th>
                    <th className={TH}>{t("lifecycle.fields.accountStatus")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((r) => (
                    <tr key={r.userId} data-testid="lifecycle-offboarding-row">
                      <td className={`${TD} font-medium`}><NomePersona nome={r.userName} id={r.userId} /></td>
                      <td className={TD}>{r.positionId ? <Riferimento tipo="posizione" id={r.positionId}>{r.positionTitle ?? "—"}</Riferimento> : "—"}</td>
                      <td className={TD}>{r.unitId ? <Riferimento tipo="unita" id={r.unitId}>{r.unitName ?? "—"}</Riferimento> : "—"}</td>
                      <td className={`${TD} tabular-nums`}>{fmt.data(r.endDate)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{t("lifecycle.years", { count: r.tenureYears, n: fmt.numeroFisso(r.tenureYears, 1) })}</td>
                      <td className={TD}>
                        <Badge variant={r.userStatus === "ACTIVE" ? "default" : "outline"}>{enumLabel("userStatus", r.userStatus)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
