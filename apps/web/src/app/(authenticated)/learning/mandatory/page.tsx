"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { AlarmClock, CheckCircle2, Hourglass, Users } from "lucide-react";
import { MANDATORY_TRAINING_STATES, type MandatoryTrainingResponse, type MandatoryTrainingState } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatsCard } from "@/components/indicatori-leggibili";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, TD, TH } from "../../lifecycle/_comune";

/**
 * Formazione obbligatoria (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4).
 *
 * Le assegnazioni formative obbligatorie delle persone del perimetro, con lo stato rispetto alla scadenza
 * calcolato a oggi (`/v1/mandatory-training`, `learning:read`, perimetro organizzativo). In testa i
 * conteggi; sotto le voci, prima quelle che scadono prima, filtrabili per stato.
 */
const VARIANTE: Record<MandatoryTrainingState, "default" | "secondary" | "outline" | "destructive"> = {
  SCADUTA: "destructive",
  IN_SCADENZA: "secondary",
  IN_CORSO: "outline",
  DA_INIZIARE: "outline",
  COMPLETATA: "default",
  ESONERATA: "outline",
};

export default function MandatoryTrainingPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("learning:read");
  const [vista, setVista] = useState<"open" | "all">("open");
  const [stato, setStato] = useState<MandatoryTrainingState | "">("");
  const q = useQuery({
    queryKey: ["mandatory-training", vista],
    queryFn: ({ signal }) => apiFetch<MandatoryTrainingResponse>(`/v1/mandatory-training?view=${vista}`, { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });
  const righe = useMemo(
    () => (q.data?.items ?? []).filter((r) => stato === "" || r.state === stato),
    [q.data, stato],
  );
  const n = q.data?.totals.byState;
  const statiDellaVista = MANDATORY_TRAINING_STATES.filter((s) => vista === "all" || (s !== "COMPLETATA" && s !== "ESONERATA"));

  return (
    <div data-testid="mandatory-training-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("mandatoryTraining.title")} description={t("mandatoryTraining.description")} />
      {!puo ? (
        <StatoNegato testId="mandatory-training-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("mandatoryTraining.error")} testId="mandatory-training-error" onRiprova={() => void q.refetch()} />
      ) : q.data && n ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="mandatory-training-stats">
            <StatsCard label={t("mandatoryTraining.stats.overdue")} value={fmt.numero(n.SCADUTA)}
              description={t("mandatoryTraining.stats.overdueDesc")} icon={<AlarmClock className="h-4 w-4 text-palette-2" />} />
            <StatsCard label={t("mandatoryTraining.stats.dueSoon")} value={fmt.numero(n.IN_SCADENZA)}
              description={t("mandatoryTraining.stats.dueSoonDesc")} icon={<Hourglass className="h-4 w-4 text-palette-2" />} />
            <StatsCard label={t("mandatoryTraining.stats.completed")} value={fmt.numero(n.COMPLETATA)}
              description={t("mandatoryTraining.stats.completedDesc", { totale: fmt.numero(q.data.totals.all) })}
              icon={<CheckCircle2 className="h-4 w-4 text-palette-2" />} />
            <StatsCard label={t("mandatoryTraining.stats.people")} value={fmt.numero(q.data.totals.people)}
              description={t("mandatoryTraining.stats.peopleDesc")} icon={<Users className="h-4 w-4 text-palette-2" />} />
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("mandatoryTraining.view")}</span>
              <select data-testid="mandatory-training-view" className={SELECT_CLASS} value={vista}
                onChange={(e) => { setVista(e.target.value as "open" | "all"); setStato(""); }}>
                <option value="open">{t("mandatoryTraining.views.open")}</option>
                <option value="all">{t("mandatoryTraining.views.all")}</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block">{t("mandatoryTraining.fields.status")}</span>
              <select data-testid="mandatory-training-state" className={SELECT_CLASS} value={stato}
                onChange={(e) => setStato(e.target.value as MandatoryTrainingState | "")}>
                <option value="">{t("mandatoryTraining.allStates")}</option>
                {statiDellaVista.map((s) => <option key={s} value={s}>{t(`mandatoryTraining.states.${s}`)}</option>)}
              </select>
            </label>
            <p className="text-sm text-muted-foreground" data-testid="mandatory-training-count">
              {t("mandatoryTraining.count", { count: righe.length, n: fmt.numero(righe.length) })}
            </p>
          </div>

          {righe.length === 0 ? (
            <StatoVuoto testId="mandatory-training-empty" titolo={t("mandatoryTraining.emptyTitle")} motivo={t("mandatoryTraining.emptyDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="mandatory-training-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className={TH}>{t("mandatoryTraining.fields.person")}</th>
                    <th className={TH}>{t("mandatoryTraining.fields.unit")}</th>
                    <th className={TH}>{t("mandatoryTraining.fields.training")}</th>
                    <th className={TH}>{t("mandatoryTraining.fields.kind")}</th>
                    <th className={TH}>{t("mandatoryTraining.fields.deadline")}</th>
                    <th className={`${TH} text-right`}>{t("mandatoryTraining.fields.daysLeft")}</th>
                    <th className={TH}>{t("mandatoryTraining.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((r) => (
                    <tr key={r.assignmentId} data-testid="mandatory-training-row">
                      <td className={`${TD} font-medium`}><NomePersona nome={r.userName} id={r.userId} /></td>
                      <td className={TD}>{r.unitId ? <Riferimento tipo="unita" id={r.unitId}>{r.unitName ?? "—"}</Riferimento> : "—"}</td>
                      <td className={TD}>{r.title ?? "—"}</td>
                      <td className={TD}>{t(`mandatoryTraining.kinds.${r.kind}`)}</td>
                      <td className={`${TD} tabular-nums`}>{r.deadline ? fmt.data(r.deadline) : t("mandatoryTraining.noDeadline")}</td>
                      <td className={`${TD} text-right tabular-nums`}>
                        {r.daysLeft === null || r.state === "COMPLETATA" || r.state === "ESONERATA" ? "—" : t("mandatoryTraining.days", { count: r.daysLeft, n: fmt.numero(r.daysLeft) })}
                      </td>
                      <td className={TD}><Badge variant={VARIANTE[r.state]}>{t(`mandatoryTraining.states.${r.state}`)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
