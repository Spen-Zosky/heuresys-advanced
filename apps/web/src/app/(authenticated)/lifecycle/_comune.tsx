"use client";

/**
 * Pezzi comuni delle viste del ciclo di vita (ingressi, cambi di ruolo, uscite, mobilità interna,
 * piano della forza lavoro): la scelta della finestra e la lettura di `/v1/lifecycle/*`.
 * Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { LIFECYCLE_WINDOW_MONTHS, type LifecycleChange } from "@heuresys/shared";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";

export const SELECT_CLASS =
  "rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const TH = "px-4 py-2";
export const TD = "px-4 py-2";

export type Vista = "onboarding" | "changes" | "offboarding" | "plan";

/** La lettura di una vista nella finestra scelta; `user:list` lo controlla la pagina. */
export function useCicloDiVita<T>(vista: Vista, mesi: number, enabled: boolean) {
  return useQuery({
    queryKey: ["lifecycle", vista, mesi],
    queryFn: ({ signal }) => apiFetch<T>(`/v1/lifecycle/${vista}?months=${mesi}`, { signal }),
    enabled,
    retry: 0,
    staleTime: 60_000,
  });
}

/** La finestra, in mesi fino a oggi; il periodo in date arriva dall'API (il suo «oggi»). */
export function SceltaFinestra({
  mesi, onChange, da, a, testId,
}: { mesi: number; onChange: (m: number) => void; da?: string; a?: string; testId: string }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  return (
    <label className="space-y-1 text-sm">
      <span className="block">{t("lifecycle.window")}</span>
      <select data-testid={testId} className={SELECT_CLASS} value={mesi} onChange={(e) => onChange(Number(e.target.value))}>
        {LIFECYCLE_WINDOW_MONTHS.map((m) => <option key={m} value={m}>{t("lifecycle.windowOption", { count: m })}</option>)}
      </select>
      {da && a ? <span className="block text-xs text-muted-foreground">{t("lifecycle.period", { da: fmt.data(da), a: fmt.data(a) })}</span> : null}
    </label>
  );
}

/** La tabella dei cambi di ruolo, comune a «Cambi di ruolo» e a «Mobilità interna». */
export function TabellaCambi({ righe, testId }: { righe: LifecycleChange[]; testId: string }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const posto = (id: string | null, titolo: string | null) =>
    id ? <Riferimento tipo="posizione" id={id}>{titolo ?? "—"}</Riferimento> : "—";
  const unita = (id: string | null, nome: string | null) =>
    id ? <Riferimento tipo="unita" id={id}>{nome ?? "—"}</Riferimento> : "—";
  return (
    <div className="overflow-x-auto rounded-card border border-border">
      <table className="w-full text-sm" data-testid={`${testId}-table`}>
        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className={TH}>{t("lifecycle.fields.person")}</th>
            <th className={TH}>{t("lifecycle.fields.fromPosition")}</th>
            <th className={TH}>{t("lifecycle.fields.fromUnit")}</th>
            <th className={TH}>{t("lifecycle.fields.toPosition")}</th>
            <th className={TH}>{t("lifecycle.fields.toUnit")}</th>
            <th className={TH}>{t("lifecycle.fields.changeDate")}</th>
            <th className={TH}>{t("lifecycle.fields.status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {righe.map((r) => (
            <tr key={`${r.userId}-${r.changeDate}-${r.toPositionId ?? ""}`} data-testid={`${testId}-row`}>
              <td className={`${TD} font-medium`}><NomePersona nome={r.userName} id={r.userId} /></td>
              <td className={TD}>{posto(r.fromPositionId, r.fromPositionTitle)}</td>
              <td className={TD}>{unita(r.fromUnitId, r.fromUnitName)}</td>
              <td className={TD}>{posto(r.toPositionId, r.toPositionTitle)}</td>
              <td className={TD}>{r.unitChanged ? unita(r.toUnitId, r.toUnitName) : t("lifecycle.sameUnit")}</td>
              <td className={`${TD} tabular-nums`}>{fmt.data(r.changeDate)}</td>
              <td className={TD}>
                <Badge variant={r.current ? "default" : "outline"}>{r.current ? t("lifecycle.current") : t("lifecycle.superseded")}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
