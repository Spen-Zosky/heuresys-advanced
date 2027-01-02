"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { InterviewKind, InterviewStatus } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { Leggibile } from "@/lib/leggibile";
import {
  INTERVIEW_KINDS, INTERVIEW_STATUSES, useAllInterviews, useCandidatureLeggibili,
} from "@/lib/recruiting";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Colloqui (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1).
 *
 * Tutti i colloqui del perimetro in un elenco solo, dal più recente: chi, per quale annuncio,
 * quando, dove, e lo stato in ultima colonna. Si decide nella candidatura (programmare, valutare,
 * cambiare stato), che si apre dal nome: qui si guarda l'insieme, e l'assistente lo legge con i
 * permessi di chi guarda. La lettura chiede `interview:feedback`, come la rotta.
 */
export default function InterviewsPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("interview:feedback");
  const q = useAllInterviews(puo);
  const leggibili = useCandidatureLeggibili();
  const [stato, setStato] = useState<InterviewStatus | "">("");
  const [tipo, setTipo] = useState<InterviewKind | "">("");

  const righe = useMemo(() => {
    const tutte = q.data?.items ?? [];
    return tutte
      .filter((i) => (stato === "" || i.status === stato) && (tipo === "" || i.kind === tipo))
      .sort((a, b) => (b.scheduledAt ?? "").localeCompare(a.scheduledAt ?? ""));
  }, [q.data, stato, tipo]);

  return (
    <div data-testid="interviews-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("recruiting.interviews.title")} description={t("recruiting.interviews.description")} />

      {!puo ? (
        <StatoNegato testId="interviews-denied" />
      ) : q.isLoading || leggibili.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("recruiting.error")} testId="interviews-error" onRiprova={() => void q.refetch()} />
      ) : (q.data?.items ?? []).length === 0 ? (
        <StatoVuoto testId="interviews-empty" titolo={t("recruiting.interviews.emptyTitle")} motivo={t("recruiting.interviews.emptyDesc")} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("recruiting.fields.kind")}</span>
              <select data-testid="interviews-filter-kind" className={SELECT_CLASS} value={tipo} onChange={(e) => setTipo(e.target.value as InterviewKind | "")}>
                <option value="">{t("recruiting.filters.all")}</option>
                {INTERVIEW_KINDS.map((k) => <option key={k} value={k}>{t(`recruiting.interviewKind.${k}`)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block">{t("recruiting.fields.status")}</span>
              <select data-testid="interviews-filter-status" className={SELECT_CLASS} value={stato} onChange={(e) => setStato(e.target.value as InterviewStatus | "")}>
                <option value="">{t("recruiting.filters.all")}</option>
                {INTERVIEW_STATUSES.map((s) => <option key={s} value={s}>{t(`recruiting.interviewStatus.${s}`)}</option>)}
              </select>
            </label>
            <p className="text-sm text-muted-foreground" data-testid="interviews-count">
              {t("recruiting.interviews.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data?.total ?? 0) })}
            </p>
          </div>

          {righe.length === 0 ? (
            <StatoVuoto testId="interviews-filtered-empty" titolo={t("recruiting.filters.noneTitle")} motivo={t("recruiting.filters.noneDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="interviews-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">{t("recruiting.fields.candidate")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.posting")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.kind")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.scheduledAt")}</th>
                    <th className="px-4 py-2 text-right">{t("recruiting.fields.durationMin")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.location")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border"><Leggibile>
                  {righe.map((i) => {
                    const c = leggibili.mappa.get(i.applicationId);
                    return (
                      <tr key={i.interviewId} data-testid="interview-list-row">
                        <td className="px-4 py-2">
                          <Link href={`/recruiting/applications/${i.applicationId}`} className="font-medium hover:underline">
                            {c?.candidato ?? t("recruiting.interviews.openApplication")}
                          </Link>
                        </td>
                        <td className="px-4 py-2">{c?.annuncio ?? "—"}</td>
                        <td className="px-4 py-2">{t(`recruiting.interviewKind.${i.kind}`)}</td>
                        <td className="px-4 py-2">{i.scheduledAt ? fmt.dataOra(i.scheduledAt) : "—"}</td>
                        <td className="px-4 py-2 text-right">{i.durationMin !== null ? fmt.numero(i.durationMin) : "—"}</td>
                        <td className="px-4 py-2">{i.location ?? "—"}</td>
                        <td className="px-4 py-2"><Badge data-testid="interview-list-status">{t(`recruiting.interviewStatus.${i.status}`)}</Badge></td>
                      </tr>
                    );
                  })}
                </Leggibile></tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
