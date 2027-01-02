"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { JobOfferStatus } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";
import { Leggibile } from "@/lib/leggibile";
import { OFFER_STATUSES, useAllOffers, useCandidatureLeggibili } from "@/lib/recruiting";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Offerte (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1).
 *
 * Tutte le offerte del perimetro: a chi, per quale annuncio, l'importo annuo lordo, il contratto,
 * le date e lo stato in ultima colonna. L'importo può arrivare mascherato (ADR-0036, quarta
 * modalità): la riga si mostra e si dice che l'importo non è visibile con quel mandato, senza
 * inventare un numero. Si decide nella candidatura, che si apre dal nome. Lettura con `offer:manage`.
 */
export default function OffersPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const puo = useCan("offer:manage");
  const q = useAllOffers(puo);
  const leggibili = useCandidatureLeggibili();
  const [stato, setStato] = useState<JobOfferStatus | "">("");

  const righe = useMemo(() => {
    const tutte = q.data?.items ?? [];
    const chiave = (id: string) => leggibili.mappa.get(id)?.chiave ?? "~";
    return tutte
      .filter((o) => stato === "" || o.status === stato)
      .sort((a, b) => chiave(a.applicationId).localeCompare(chiave(b.applicationId), "it"));
  }, [q.data, stato, leggibili.mappa]);

  return (
    <div data-testid="offers-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("recruiting.offers.title")} description={t("recruiting.offers.description")} />

      {!puo ? (
        <StatoNegato testId="offers-denied" />
      ) : q.isLoading || leggibili.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("recruiting.error")} testId="offers-error" onRiprova={() => void q.refetch()} />
      ) : (q.data?.items ?? []).length === 0 ? (
        <StatoVuoto testId="offers-empty" titolo={t("recruiting.offers.emptyTitle")} motivo={t("recruiting.offers.emptyDesc")} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("recruiting.fields.status")}</span>
              <select data-testid="offers-filter-status" className={SELECT_CLASS} value={stato} onChange={(e) => setStato(e.target.value as JobOfferStatus | "")}>
                <option value="">{t("recruiting.filters.all")}</option>
                {OFFER_STATUSES.map((s) => <option key={s} value={s}>{t(`recruiting.offerStatus.${s}`)}</option>)}
              </select>
            </label>
            <p className="text-sm text-muted-foreground" data-testid="offers-count">
              {t("recruiting.offers.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data?.total ?? 0) })}
            </p>
          </div>

          {righe.length === 0 ? (
            <StatoVuoto testId="offers-filtered-empty" titolo={t("recruiting.filters.noneTitle")} motivo={t("recruiting.filters.noneDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="offers-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">{t("recruiting.fields.candidate")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.posting")}</th>
                    <th className="px-4 py-2 text-right">{t("recruiting.fields.grossAnnualSalary")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.contractType")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.startDate")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.sentOn")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.respondedOn")}</th>
                    <th className="px-4 py-2">{t("recruiting.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border"><Leggibile>
                  {righe.map((o) => {
                    const c = leggibili.mappa.get(o.applicationId);
                    return (
                      <tr key={o.offerId} data-testid="offer-list-row">
                        <td className="px-4 py-2">
                          <Link href={`/recruiting/applications/${o.applicationId}`} className="font-medium hover:underline">
                            {c?.candidato ?? t("recruiting.interviews.openApplication")}
                          </Link>
                        </td>
                        <td className="px-4 py-2">{c?.annuncio ?? "—"}</td>
                        <td className="px-4 py-2 text-right">
                          {o.masked?.includes("grossAnnualSalary")
                            ? <em data-testid="offer-list-salary-masked">{t("recruiting.application.salaryMasked")}</em>
                            : (o.grossAnnualSalary ?? null) !== null ? fmt.importo(o.grossAnnualSalary, "EUR", 0) : "—"}
                        </td>
                        <td className="px-4 py-2">{o.contractType ? enumLabel("contractType", o.contractType) : "—"}</td>
                        <td className="px-4 py-2">{o.startDate ? fmt.data(o.startDate) : "—"}</td>
                        <td className="px-4 py-2">{o.sentOn ? fmt.data(o.sentOn) : "—"}</td>
                        <td className="px-4 py-2">{o.respondedOn ? fmt.data(o.respondedOn) : "—"}</td>
                        <td className="px-4 py-2"><Badge data-testid="offer-list-status">{t(`recruiting.offerStatus.${o.status}`)}</Badge></td>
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
