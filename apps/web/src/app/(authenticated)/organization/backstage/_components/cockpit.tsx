"use client";

/**
 * Il cockpit del Capo Risorse Umane e Organizzazione (ADR-0063 D2-D3), fase 1: la vista «Oggi» in
 * sola lettura, dentro il Backstage.
 *
 * Una sola lettura viva, `GET /v1/cockpit/oggi`: il catalogo degli strumenti, il valore calcolato
 * dall'API sui dati del tenant, la soglia in vigore e la spia. Qui niente si calcola e niente si
 * scrive: la pagina mette in forma. Un valore che manca dice perché, non diventa zero.
 *
 * Finché non è approvato, il cockpit lo usa l'agente (Enzo, 28/11/2026): la scheda la vede solo il
 * mandato di piattaforma, che lo deve approvare, e lo dichiara in testa.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import type { CockpitIndicator, CockpitLight, CockpitThreshold, CockpitTodayResponse } from "@heuresys/shared";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { LavoroInCorso } from "@/components/lavoro-in-corso";
import { StatoErrore } from "@/components/stato-pagina";
import { StatusPill, type StatusTone } from "@/components/status-pill";

const TONO: Record<CockpitLight, StatusTone> = {
  NORMALE: "success",
  ATTENZIONE: "warning",
  AVVISO: "danger",
  NON_MISURATO: "neutral",
};
const ORDINE_SPIE: CockpitLight[] = ["AVVISO", "ATTENZIONE", "NORMALE", "NON_MISURATO"];

export const CHIAVE_COCKPIT = ["cockpit", "oggi"] as const;

export function useCockpitOggi(tenantId: string | null) {
  return useQuery({
    queryKey: [...CHIAVE_COCKPIT, tenantId],
    queryFn: ({ signal }) =>
      apiFetch<CockpitTodayResponse>(tenantId ? `/v1/cockpit/oggi?tenantId=${encodeURIComponent(tenantId)}` : "/v1/cockpit/oggi", { signal }),
    staleTime: 60_000,
  });
}

/** Le funzioni di messa in forma di uno strumento, nella lingua della pagina. */
function useForma() {
  const { t, i18n } = useTranslation("admin");
  const fmt = useFormat();
  const inglese = i18n.language.startsWith("en");
  const numero = (i: CockpitIndicator, v: number) => {
    switch (i.unit) {
      case "PERCENTUALE": return fmt.percento(v, "0-100", 1);
      case "PUNTEGGIO": return fmt.numeroFisso(v, 1);
      case "RAPPORTO": return fmt.numeroFisso(v, 2);
      case "GIORNI": return t("backstage.cockpit.giorni", { count: Math.round(v * 10) / 10 });
      default: return fmt.numero(v);
    }
  };
  return {
    nome: (i: CockpitIndicator) => (inglese && i.nameEn ? i.nameEn : i.name),
    definizione: (i: CockpitIndicator) => (inglese && i.definitionEn ? i.definitionEn : i.definition),
    valore: (i: CockpitIndicator) => (i.value === null ? null : numero(i, i.value)),
    base: (i: CockpitIndicator) => {
      if (i.denominator === null) return null;
      if (i.numerator === null) return t("backstage.cockpit.baseMedia", { den: fmt.numero(i.denominator) });
      return t("backstage.cockpit.base", { num: fmt.numero(i.numerator), den: fmt.numero(i.denominator, 1) });
    },
    soglia: (i: CockpitIndicator, s: CockpitThreshold | null) => {
      if (!s) return t("backstage.cockpit.soglia.nessuna");
      const parti = [
        s.redBelow !== null ? t("backstage.cockpit.soglia.rossoSotto", { v: numero(i, s.redBelow) }) : null,
        s.amberBelow !== null ? t("backstage.cockpit.soglia.ambraSotto", { v: numero(i, s.amberBelow) }) : null,
        s.amberAbove !== null ? t("backstage.cockpit.soglia.ambraSopra", { v: numero(i, s.amberAbove) }) : null,
        s.redAbove !== null ? t("backstage.cockpit.soglia.rossoSopra", { v: numero(i, s.redAbove) }) : null,
      ].filter(Boolean);
      return `${t(`backstage.cockpit.soglia.stati.${s.status}`)}: ${parti.join(" · ")}`;
    },
  };
}

export function CockpitOggi({ tenantId }: { tenantId: string | null }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const forma = useForma();
  const q = useCockpitOggi(tenantId);
  const [aperto, setAperto] = useState<CockpitIndicator | null>(null);
  const conteggi = useMemo(() => {
    const m = new Map<CockpitLight, number>();
    for (const i of q.data?.items ?? []) m.set(i.light, (m.get(i.light) ?? 0) + 1);
    return m;
  }, [q.data]);

  if (q.isLoading) {
    return <div data-testid="cockpit-caricamento"><LavoroInCorso attivo titolo={t("backstage.cockpit.caricamento")} /></div>;
  }
  if (q.isError || !q.data) {
    return <StatoErrore errore={q.error} titolo={t("backstage.cockpit.errore")} testId="cockpit-errore" onRiprova={() => void q.refetch()} />;
  }
  const d = q.data;
  const principali = d.items.filter((i) => i.isPrimary);
  const c = (k: string) => t(`backstage.cockpit.colonne.${k}`);
  const colonne: DataColumn<CockpitIndicator>[] = [
    { header: c("strumento"), cell: (i) => <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => setAperto(i)}>{forma.nome(i)}</button> },
    { header: c("squadra"), cell: (i) => t(`backstage.cockpit.squadre.${i.squad}`) },
    {
      header: c("valore"),
      align: "right",
      cell: (i) => (i.value === null
        ? <span className="text-xs text-muted-foreground">{i.missingReason ? t(`backstage.cockpit.mancanze.${i.missingReason}`) : "—"}</span>
        : <span className="tabular-nums font-medium">{forma.valore(i)}</span>),
    },
    { header: c("base"), cell: (i) => <span className="text-xs tabular-nums text-muted-foreground">{forma.base(i) ?? "—"}</span> },
    { header: c("cadenza"), cell: (i) => t(`backstage.cockpit.cadenze.${i.cadence}`) },
    { header: c("soglia"), cell: (i) => <span className="text-xs">{forma.soglia(i, i.threshold)}</span> },
    { header: c("stato"), cell: (i) => <StatusPill tone={TONO[i.light]}>{t(`backstage.cockpit.spie.${i.light}`)}</StatusPill> },
  ];

  return (
    <div className="space-y-4" data-testid="cockpit">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">{t("backstage.cockpit.titolo")}</h2>
        <span className="ml-auto text-xs text-muted-foreground" data-testid="cockpit-calcolato">
          {t("backstage.cockpit.calcolato", { quando: fmt.dataOra(d.computedAt), calcolati: fmt.numero(d.computedCount), totale: fmt.numero(d.total) })}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="cockpit-aggiorna">
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
          {q.isFetching ? t("backstage.cockpit.aggiornando") : t("backstage.cockpit.aggiorna")}
        </Button>
      </div>
      <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm" role="note" data-testid="cockpit-prova">{t("backstage.cockpit.prova")}</p>

      <div className="flex flex-wrap gap-2" data-testid="cockpit-spie">
        {ORDINE_SPIE.map((l) => (
          <StatusPill key={l} tone={TONO[l]}>{t(`backstage.cockpit.spie.${l}`)}: {fmt.numero(conteggi.get(l) ?? 0)}</StatusPill>
        ))}
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{t("backstage.cockpit.principali")}</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="cockpit-principali">
          {principali.map((i) => (
            <button
              key={i.indicatorId}
              type="button"
              onClick={() => setAperto(i)}
              data-testid="cockpit-strumento"
              data-codice={i.code}
              className="flex flex-col gap-1 rounded-md border border-border p-3 text-left hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium">{forma.nome(i)}</span>
                <StatusPill tone={TONO[i.light]}>{t(`backstage.cockpit.spie.${i.light}`)}</StatusPill>
              </span>
              <span className="text-xs text-muted-foreground">{t(`backstage.cockpit.squadre.${i.squad}`)}</span>
              {i.value === null
                ? <span className="text-sm text-muted-foreground">{i.missingReason ? t(`backstage.cockpit.mancanze.${i.missingReason}`) : "—"}</span>
                : <span className="text-2xl font-semibold tabular-nums">{forma.valore(i)}</span>}
              <span className="text-xs tabular-nums text-muted-foreground">{forma.base(i) ?? ""}</span>
              <span className="text-xs text-muted-foreground">{forma.soglia(i, i.threshold)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{t("backstage.cockpit.tutti")}</h3>
        <EntityTable
          isLoading={false}
          isError={false}
          rows={d.items}
          rowKey={(i) => i.indicatorId}
          rowTestId="cockpit-riga"
          columns={colonne}
          caption={t("backstage.cockpit.caption", { count: d.total })}
          originPath="/v1/cockpit/oggi"
          pageSize={50}
        />
      </section>

      <Dialog open={aperto !== null} onOpenChange={(o) => { if (!o) setAperto(null); }}>
        {aperto ? <SchedaStrumento i={aperto} onChiudi={() => setAperto(null)} /> : null}
      </Dialog>
    </div>
  );
}

function SchedaStrumento({ i, onChiudi }: { i: CockpitIndicator; onChiudi: () => void }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const forma = useForma();
  const s = (k: string) => t(`backstage.cockpit.scheda.${k}`);
  const righe: [string, ReactNode][] = [
    [s("valore"), i.value === null ? "—" : forma.valore(i)],
    [s("base"), forma.base(i) ?? "—"],
  ];
  if (i.missingReason) righe.push([s("perche"), t(`backstage.cockpit.mancanze.${i.missingReason}`)]);
  if (i.reference) righe.push([s("riferimento"), i.reference]);
  if (i.dataAsOf) righe.push([s("dataDato"), fmt.data(i.dataAsOf)]);
  righe.push([s("cadenza"), t(`backstage.cockpit.cadenze.${i.cadence}`)]);
  righe.push([s("soglia"), forma.soglia(i, i.threshold)]);
  if (i.threshold?.rationale) righe.push([s("motivazione"), i.threshold.rationale]);
  righe.push([s("fonti"), i.sources]);
  righe.push([s("spia"), <StatusPill key="spia" tone={TONO[i.light]}>{t(`backstage.cockpit.spie.${i.light}`)}</StatusPill>]);
  return (
    <DialogContent className={MODALE.media} data-testid="cockpit-scheda">
      <DialogTitle>{forma.nome(i)}</DialogTitle>
      <DialogDescription>{forma.definizione(i)}</DialogDescription>
      <dl className="mt-3 grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        {righe.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={onChiudi}>{s("chiudi")}</Button>
      </div>
    </DialogContent>
  );
}
