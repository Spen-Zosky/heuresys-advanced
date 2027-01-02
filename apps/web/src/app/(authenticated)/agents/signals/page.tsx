"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { AgentSignalStatusSchema, type AgentSignal, type AgentSignalList, type AgentSignalStatus } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const GRAVITA: Record<AgentSignal["severity"], number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, INFO: 3 };

/**
 * Segnalazioni degli agenti (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2; ADR-0063 voce F4a).
 *
 * Ciò che i segnalatori dell'organizzazione ghost hanno trovato e mandato a chi guarda: una
 * posizione critica senza successore, un'ampiezza di controllo oltre la soglia, una posizione
 * scoperta. Ognuno vede solo le sue (`/v1/agent-signals`, `notification:read:self`): per catena,
 * perché dirige l'unità o una che le sta sopra, o per mandato HR. Gli agenti segnalano e basta:
 * la pagina porta alla fonte, dove la persona decide.
 */
export default function AgentSignalsPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const puo = useCan("notification:read:self");
  const [stato, setStato] = useState<AgentSignalStatus>("APERTA");
  const q = useQuery({
    queryKey: ["agent-signals", stato],
    queryFn: ({ signal }) => apiFetch<AgentSignalList>(`/v1/agent-signals?status=${stato}`, { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });

  const righe = useMemo(
    () =>
      [...(q.data?.items ?? [])].sort(
        (a, b) => GRAVITA[a.severity] - GRAVITA[b.severity] || b.lastSeenAt.localeCompare(a.lastSeenAt),
      ),
    [q.data],
  );

  return (
    <div data-testid="agent-signals-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("agentSignals.title")} description={t("agentSignals.description")} />
      {!puo ? (
        <StatoNegato testId="agent-signals-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("agentSignals.fields.status")}</span>
              <select data-testid="agent-signals-filter-status" className={SELECT_CLASS} value={stato} onChange={(e) => setStato(e.target.value as AgentSignalStatus)}>
                {AgentSignalStatusSchema.options.map((s) => <option key={s} value={s}>{t(`agentSignals.status.${s}`)}</option>)}
              </select>
            </label>
            {q.data && (
              <p className="text-sm text-muted-foreground" data-testid="agent-signals-count">
                {t("agentSignals.count", { count: righe.length, n: fmt.numero(righe.length) })}
              </p>
            )}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("agentSignals.error")} testId="agent-signals-error" onRiprova={() => void q.refetch()} />
          ) : righe.length === 0 ? (
            <StatoVuoto testId="agent-signals-empty" titolo={t("agentSignals.emptyTitle")} motivo={t("agentSignals.emptyDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="agent-signals-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">{t("agentSignals.fields.what")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.subject")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.why")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.severity")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.basis")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.lastSeen")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.expires")}</th>
                    <th className="px-4 py-2">{t("agentSignals.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((s) => (
                    <tr key={s.id} data-testid="agent-signal-row">
                      <td className="px-4 py-2 font-medium">{t(`agentSignals.signaler.${s.signalerCode}`)}</td>
                      <td className="px-4 py-2">
                        {s.sourceUrl ? (
                          <Link href={s.sourceUrl} className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary">
                            {s.subjectPersonName ?? s.positionTitle ?? s.unitName ?? "—"}
                          </Link>
                        ) : (s.subjectPersonName ?? s.positionTitle ?? s.unitName ?? "—")}
                        {s.positionTitle && s.unitName && <div className="text-xs text-muted-foreground">{s.unitName}</div>}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground"><Perche s={s} /></td>
                      <td className="px-4 py-2">{enumLabel("notificationPriority", s.severity)}</td>
                      <td className="px-4 py-2">{t(`agentSignals.basis.${s.recipientBasis}`)}</td>
                      <td className="px-4 py-2">{fmt.data(s.lastSeenAt)}</td>
                      <td className="px-4 py-2">{fmt.data(s.expiresOn)}</td>
                      <td className="px-4 py-2">
                        <Badge variant={s.status === "APERTA" ? "default" : "outline"} data-testid="agent-signal-row-status">
                          {t(`agentSignals.status.${s.status}`)}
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

/** I numeri che reggono la segnalazione, con le stesse frasi dell'avviso nella Posta in arrivo. */
function Perche({ s }: { s: AgentSignal }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const e = s.evidence;
  const num = (v: unknown) => (typeof v === "number" ? fmt.numero(v) : "—");
  const base = { position: s.positionTitle ?? "—", unit: s.unitName ?? "—" };
  switch (s.signalerCode) {
    case "POSIZIONE_CRITICA_SENZA_SUCCESSORE":
      return <>{t("inbox.messages.AGENT_SIGNAL_POSIZIONE_CRITICA_SENZA_SUCCESSORE.body", { ...base, candidates: num(e.candidates), ready6Months: num(e.ready6Months) })}</>;
    case "AMPIEZZA_DI_CONTROLLO":
      return <>{t("inbox.messages.AGENT_SIGNAL_AMPIEZZA_DI_CONTROLLO.body", { ...base, reports: num(e.directReports), threshold: num(e.threshold) })}</>;
    case "POSIZIONE_SCOPERTA":
      return <>{t("inbox.messages.AGENT_SIGNAL_POSIZIONE_SCOPERTA.body", { ...base, count: typeof e.days === "number" ? e.days : 0 })}</>;
    case "COMPETENZE_NON_RILEVATE":
      return <>{t("inbox.messages.AGENT_SIGNAL_COMPETENZE_NON_RILEVATE.body", { person: s.subjectPersonName ?? "—", position: typeof e.position === "string" ? e.position : "—", count: typeof e.notAssessed === "number" ? e.notAssessed : 0, required: num(e.required) })}</>;
    case "OBIETTIVO_DI_CARRIERA_IN_ATTESA":
      return <>{t("inbox.messages.AGENT_SIGNAL_OBIETTIVO_DI_CARRIERA_IN_ATTESA.body", { person: s.subjectPersonName ?? "—", count: typeof e.pending === "number" ? e.pending : 0, days: num(e.days) })}</>;
    case "BUCO_A_CATENA":
      return <>{t("inbox.messages.AGENT_SIGNAL_BUCO_A_CATENA.body", { ...base, target: typeof e.target === "string" ? e.target : "—" })}</>;
  }
}
