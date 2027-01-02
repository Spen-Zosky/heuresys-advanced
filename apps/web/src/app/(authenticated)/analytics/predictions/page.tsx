"use client";

import { useMemo, useState } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { ModelPrediction, PredictiveModel } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { SchedePagina } from "@/components/schede-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";
import { useRubrica } from "@/lib/leggibile";
import { etichettaDaRubrica } from "@/lib/person-label";

const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Gli stessi tre di `PredictionTypeEnum` (packages/shared/src/schemas/predictions.ts). */
const TIPI = ["TURNOVER", "PERFORMANCE", "GENERIC"] as const satisfies readonly ModelPrediction["type"][];

type Lista<T> = { items: T[]; total: number };

/**
 * Previsioni (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1).
 *
 * Le previsioni calcolate dai modelli del tenant (rischio di uscita, prestazione attesa) per le
 * persone del perimetro, e i modelli che le producono. È il materiale che gli agenti leggono per
 * segnalare: la pagina lo mette sotto gli occhi della persona con gli stessi permessi
 * (`predictions:read`, l'unico che le rotte chiedono). I valori che il perimetro maschera arrivano
 * assenti e si dice, senza inventare un numero (ADR-0036).
 */
export default function PredictionsPage() {
  const { t } = useTranslation("analytics");
  const puo = useCan("predictions:read");
  const previsioni = useQuery({
    queryKey: ["predictions", "elenco"],
    queryFn: ({ signal }) => apiFetch<Lista<ModelPrediction>>("/v1/predictions?limit=500", { signal }),
    enabled: puo, retry: 0, staleTime: 60_000,
  });
  const modelli = useQuery({
    queryKey: ["predictions", "modelli"],
    queryFn: ({ signal }) => apiFetch<Lista<PredictiveModel>>("/v1/predictions/models?limit=200", { signal }),
    enabled: puo, retry: 0, staleTime: 60_000,
  });

  return (
    <div data-testid="predictions-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("predictions.title")} description={t("predictions.description")} />
      {!puo ? (
        <StatoNegato testId="predictions-denied" />
      ) : (
        <SchedePagina
          schede={[
            {
              id: "previsioni",
              titolo: t("predictions.tabs.predictions"),
              conteggio: previsioni.data?.total ?? null,
              contenuto: <ElencoPrevisioni q={previsioni} modelli={modelli.data?.items ?? []} />,
            },
            {
              id: "modelli",
              titolo: t("predictions.tabs.models"),
              conteggio: modelli.data?.total ?? null,
              contenuto: <ElencoModelli q={modelli} />,
            },
          ]}
        />
      )}
    </div>
  );
}

function ElencoPrevisioni({ q, modelli }: { q: UseQueryResult<Lista<ModelPrediction>>; modelli: PredictiveModel[] }) {
  const { t } = useTranslation("analytics");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const rubrica = useRubrica();
  const [tipo, setTipo] = useState<ModelPrediction["type"] | "">("");
  const nomeModello = useMemo(() => new Map(modelli.map((m) => [m.modelId, m.name] as const)), [modelli]);
  // «scaduta» rispetto al momento della lettura: un istante del dato, non dell'orologio a ogni render
  const adesso = q.dataUpdatedAt;

  const righe = useMemo(() => {
    const nome = (id: string | null) => (etichettaDaRubrica(rubrica.data, id) ?? "~").toLocaleLowerCase("it");
    return (q.data?.items ?? [])
      .filter((p) => tipo === "" || p.type === tipo)
      .sort((a, b) => nome(a.subjectUserId).localeCompare(nome(b.subjectUserId), "it") || a.type.localeCompare(b.type));
  }, [q.data, tipo, rubrica.data]);

  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("error")} testId="predictions-error" onRiprova={() => void q.refetch()} />;
  if ((q.data?.items ?? []).length === 0) {
    return <StatoVuoto testId="predictions-empty" titolo={t("predictions.emptyTitle")} motivo={t("predictions.emptyDesc")} />;
  }

  const valore = (p: ModelPrediction): string => {
    if (p.masked?.includes("value")) return t("predictions.masked");
    if (p.value === null || p.value === undefined) return "—";
    // il rischio di uscita è una probabilità (0-1); la prestazione attesa è un punteggio
    return p.type === "TURNOVER" ? fmt.percento(p.value, "0-1", 0) : fmt.numeroFisso(p.value, 2);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <label className="space-y-1 text-sm">
          <span className="block">{t("predictions.fields.type")}</span>
          <select data-testid="predictions-filter-type" className={SELECT_CLASS} value={tipo} onChange={(e) => setTipo(e.target.value as ModelPrediction["type"] | "")}>
            <option value="">{t("predictions.all")}</option>
            {TIPI.map((x) => <option key={x} value={x}>{enumLabel("predictionType", x)}</option>)}
          </select>
        </label>
        <p className="text-sm text-muted-foreground" data-testid="predictions-count">
          {t("predictions.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data?.total ?? 0) })}
        </p>
      </div>
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm" data-testid="predictions-table">
          <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-2">{t("predictions.fields.person")}</th>
              <th className="px-4 py-2">{t("predictions.fields.type")}</th>
              <th className="px-4 py-2">{t("predictions.fields.model")}</th>
              <th className="px-4 py-2 text-right">{t("predictions.fields.value")}</th>
              <th className="px-4 py-2">{t("predictions.fields.label")}</th>
              <th className="px-4 py-2 text-right">{t("predictions.fields.confidence")}</th>
              <th className="px-4 py-2">{t("predictions.fields.computedAt")}</th>
              <th className="px-4 py-2">{t("predictions.fields.validUntil")}</th>
              <th className="px-4 py-2">{t("predictions.fields.status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {righe.map((p) => {
              const scaduta = p.validUntil !== null && Date.parse(p.validUntil) < adesso;
              return (
                <tr key={p.predictionId} data-testid="prediction-row">
                  <td className="px-4 py-2">{p.subjectUserId ? <NomePersona nome={null} id={p.subjectUserId} /> : "—"}</td>
                  <td className="px-4 py-2">{enumLabel("predictionType", p.type)}</td>
                  <td className="px-4 py-2">{p.modelId ? (nomeModello.get(p.modelId) ?? "—") : "—"}</td>
                  <td className="px-4 py-2 text-right">{valore(p)}</td>
                  <td className="px-4 py-2">{p.label ? enumLabel("predictionLabel", p.label) : "—"}</td>
                  <td className="px-4 py-2 text-right">
                    {p.confidence === null || p.confidence === undefined ? "—" : fmt.percento(p.confidence, "0-1", 0)}
                  </td>
                  <td className="px-4 py-2">{p.computedAt ? fmt.data(p.computedAt) : "—"}</td>
                  <td className="px-4 py-2">{p.validUntil ? fmt.data(p.validUntil) : "—"}</td>
                  <td className="px-4 py-2">
                    <Badge variant={scaduta ? "outline" : "default"} data-testid="prediction-row-status">
                      {scaduta ? t("predictions.expired") : t("predictions.valid")}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ElencoModelli({ q }: { q: UseQueryResult<Lista<PredictiveModel>> }) {
  const { t } = useTranslation("analytics");
  const enumLabel = useEnumLabel();
  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("error")} testId="models-error" onRiprova={() => void q.refetch()} />;
  const items = [...(q.data?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name, "it"));
  if (items.length === 0) {
    return <StatoVuoto testId="models-empty" titolo={t("predictions.modelsEmptyTitle")} motivo={t("predictions.modelsEmptyDesc")} />;
  }
  return (
    <div className="overflow-x-auto rounded-card border border-border">
      <table className="w-full text-sm" data-testid="models-table">
        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-2">{t("predictions.fields.model")}</th>
            <th className="px-4 py-2">{t("predictions.fields.modelType")}</th>
            <th className="px-4 py-2">{t("predictions.fields.version")}</th>
            <th className="px-4 py-2">{t("predictions.fields.algorithm")}</th>
            <th className="px-4 py-2">{t("predictions.fields.target")}</th>
            <th className="px-4 py-2">{t("predictions.fields.status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((m) => (
            <tr key={m.modelId} data-testid="model-row">
              <td className="px-4 py-2 font-medium">{m.name}</td>
              <td className="px-4 py-2">{enumLabel("predictiveModelType", m.type)}</td>
              <td className="px-4 py-2">{m.version}</td>
              <td className="px-4 py-2">{m.algorithm ? enumLabel("predictiveAlgorithm", m.algorithm) : "—"}</td>
              <td className="px-4 py-2">{m.targetVariable ? enumLabel("predictiveTarget", m.targetVariable) : "—"}</td>
              <td className="px-4 py-2"><Badge data-testid="model-row-status">{enumLabel("predictiveModelStatus", m.status)}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
