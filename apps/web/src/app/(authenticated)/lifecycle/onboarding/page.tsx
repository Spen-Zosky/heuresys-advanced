"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { LifecycleEntriesResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SceltaFinestra, TD, TH, useCicloDiVita } from "../_comune";

/**
 * Inserimento (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3).
 *
 * Chi è entrato nel tenant nella finestra scelta: il primo incarico di ogni persona, letto dalla
 * storia degli incarichi (`/v1/lifecycle/onboarding`, `user:list`, perimetro organizzativo). Per
 * ognuno la posizione e l'unità d'ingresso, il giorno, e se è ancora in forza oggi. È la lista
 * che il Capo della Direzione Risorse Umane ghost scorre per seguire i nuovi ingressi.
 */
export default function OnboardingPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("user:list");
  const [mesi, setMesi] = useState(12);
  const q = useCicloDiVita<LifecycleEntriesResponse>("onboarding", mesi, puo);
  const righe = q.data?.items ?? [];

  return (
    <div data-testid="lifecycle-onboarding-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("lifecycle.onboarding.title")} description={t("lifecycle.onboarding.description")} />
      {!puo ? (
        <StatoNegato testId="lifecycle-onboarding-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <SceltaFinestra mesi={mesi} onChange={setMesi} da={q.data?.from} a={q.data?.to} testId="lifecycle-onboarding-window" />
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="lifecycle-onboarding-count">
                {t("lifecycle.onboarding.count", { count: q.data.total, n: fmt.numero(q.data.total) })}
              </p>
            ) : null}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("lifecycle.error")} testId="lifecycle-onboarding-error" onRiprova={() => void q.refetch()} />
          ) : righe.length === 0 ? (
            <StatoVuoto testId="lifecycle-onboarding-empty" titolo={t("lifecycle.onboarding.emptyTitle")} motivo={t("lifecycle.emptyDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="lifecycle-onboarding-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className={TH}>{t("lifecycle.fields.person")}</th>
                    <th className={TH}>{t("lifecycle.fields.position")}</th>
                    <th className={TH}>{t("lifecycle.fields.unit")}</th>
                    <th className={TH}>{t("lifecycle.fields.startDate")}</th>
                    <th className={TH}>{t("lifecycle.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((r) => (
                    <tr key={r.userId} data-testid="lifecycle-onboarding-row">
                      <td className={`${TD} font-medium`}><NomePersona nome={r.userName} id={r.userId} /></td>
                      <td className={TD}>{r.positionId ? <Riferimento tipo="posizione" id={r.positionId}>{r.positionTitle ?? "—"}</Riferimento> : "—"}</td>
                      <td className={TD}>{r.unitId ? <Riferimento tipo="unita" id={r.unitId}>{r.unitName ?? "—"}</Riferimento> : "—"}</td>
                      <td className={`${TD} tabular-nums`}>{fmt.data(r.startDate)}</td>
                      <td className={TD}>
                        <Badge variant={r.stillActive ? "default" : "outline"}>
                          {r.stillActive ? t("lifecycle.inForce") : t("lifecycle.left")}
                        </Badge>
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
