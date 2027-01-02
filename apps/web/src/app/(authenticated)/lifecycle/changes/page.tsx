"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LifecycleChangesResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, SceltaFinestra, TabellaCambi, useCicloDiVita } from "../_comune";

type Filtro = "" | "stessa" | "altra";

/**
 * Cambi di ruolo (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3).
 *
 * Chi è passato da una posizione a un'altra nella finestra scelta, sull'incarico principale
 * (`/v1/lifecycle/changes`, `user:list`, perimetro organizzativo): da dove a dove, il giorno, e se
 * l'incarico nuovo è ancora quello di oggi. Il filtro separa i cambi dentro la stessa unità da
 * quelli che portano in un'altra (la mobilità interna, che ha anche la sua pagina nella selezione).
 */
export default function ChangesPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("user:list");
  const [mesi, setMesi] = useState(12);
  const [filtro, setFiltro] = useState<Filtro>("");
  const q = useCicloDiVita<LifecycleChangesResponse>("changes", mesi, puo);
  const righe = useMemo(
    () => (q.data?.items ?? []).filter((c) => filtro === "" || (filtro === "altra") === c.unitChanged),
    [q.data, filtro],
  );

  return (
    <div data-testid="lifecycle-changes-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("lifecycle.changes.title")} description={t("lifecycle.changes.description")} />
      {!puo ? (
        <StatoNegato testId="lifecycle-changes-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <SceltaFinestra mesi={mesi} onChange={setMesi} da={q.data?.from} a={q.data?.to} testId="lifecycle-changes-window" />
            <label className="space-y-1 text-sm">
              <span className="block">{t("lifecycle.changes.kind")}</span>
              <select data-testid="lifecycle-changes-filter" className={SELECT_CLASS} value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
                <option value="">{t("lifecycle.changes.kindAll")}</option>
                <option value="stessa">{t("lifecycle.changes.kindSame")}</option>
                <option value="altra">{t("lifecycle.changes.kindOther")}</option>
              </select>
            </label>
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="lifecycle-changes-count">
                {t("lifecycle.changes.count", { count: righe.length, n: fmt.numero(righe.length), totale: fmt.numero(q.data.total) })}
              </p>
            ) : null}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("lifecycle.error")} testId="lifecycle-changes-error" onRiprova={() => void q.refetch()} />
          ) : righe.length === 0 ? (
            <StatoVuoto testId="lifecycle-changes-empty" titolo={t("lifecycle.changes.emptyTitle")} motivo={t("lifecycle.emptyDesc")} />
          ) : (
            <TabellaCambi righe={righe} testId="lifecycle-changes" />
          )}
        </>
      )}
    </div>
  );
}
