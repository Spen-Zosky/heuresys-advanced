"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LifecycleChangesResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, SceltaFinestra, TabellaCambi, useCicloDiVita } from "../../lifecycle/_comune";

/**
 * Mobilità interna (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3).
 *
 * I passaggi fra unità organizzative nella finestra scelta: i cambi di ruolo che portano una
 * persona in un'altra unità (`/v1/lifecycle/changes`, `user:list`, perimetro organizzativo). Il
 * filtro per unità di arrivo dice dove la selezione interna ha coperto posti con persone di casa.
 */
export default function InternalMobilityPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("user:list");
  const [mesi, setMesi] = useState(12);
  const [arrivo, setArrivo] = useState("");
  const q = useCicloDiVita<LifecycleChangesResponse>("changes", mesi, puo);
  const mobilita = useMemo(() => (q.data?.items ?? []).filter((c) => c.unitChanged), [q.data]);
  const unita = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of mobilita) if (c.toUnitId) m.set(c.toUnitId, c.toUnitName ?? "—");
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "it"));
  }, [mobilita]);
  const righe = useMemo(() => mobilita.filter((c) => arrivo === "" || c.toUnitId === arrivo), [mobilita, arrivo]);

  return (
    <div data-testid="internal-mobility-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("internalMobility.title")} description={t("internalMobility.description")} />
      {!puo ? (
        <StatoNegato testId="internal-mobility-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <SceltaFinestra mesi={mesi} onChange={setMesi} da={q.data?.from} a={q.data?.to} testId="internal-mobility-window" />
            <label className="space-y-1 text-sm">
              <span className="block">{t("internalMobility.toUnit")}</span>
              <select data-testid="internal-mobility-filter-unit" className={SELECT_CLASS} value={arrivo} onChange={(e) => setArrivo(e.target.value)}>
                <option value="">{t("internalMobility.allUnits")}</option>
                {unita.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
              </select>
            </label>
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="internal-mobility-count">
                {t("internalMobility.count", { count: righe.length, n: fmt.numero(righe.length) })}
              </p>
            ) : null}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("lifecycle.error")} testId="internal-mobility-error" onRiprova={() => void q.refetch()} />
          ) : righe.length === 0 ? (
            <StatoVuoto testId="internal-mobility-empty" titolo={t("internalMobility.emptyTitle")} motivo={t("lifecycle.emptyDesc")} />
          ) : (
            <TabellaCambi righe={righe} testId="internal-mobility" />
          )}
        </>
      )}
    </div>
  );
}
