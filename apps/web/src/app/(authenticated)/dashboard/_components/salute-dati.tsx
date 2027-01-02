"use client";

/**
 * La salute dei dati della Panoramica (6/12/2026, richiesta di Enzo: la prima pagina che si apre deve
 * dire subito, con una grafica viva, se i dati della piattaforma sono buoni).
 *
 *   in alto      — l'indice complessivo, una lancetta che si riempie, e i quattro assi come anelli
 *   completezza  — barre che crescono una dopo l'altra, una per misura
 *   coerenza     — una spia per controllo: verde ferma se il controllo è pulito, rossa che pulsa se no
 *   freschezza   — una mappa a riquadri: l'area è il peso del dominio, il colore da quanto non si aggiorna
 *   agenti       — una raggiera: segnalatore dentro, stato fuori
 *
 * Ogni numero viene da `GET /v1/dashboard/qualita`: niente si calcola qui. Ogni misura con righe fuori
 * posto si apre in una finestra con l'elenco (`/qualita/dettaglio/:code`), e ogni riga porta alla sua
 * pagina. Le forme dicono lo stato anche senza colore: cerchio pieno buono, anello da guardare,
 * triangolo critico, tratteggio non misurato.
 */
import { useMemo, useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import {
  AnimatedNumber,
  AuroraBackground,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  KpiRing,
  StaggerChildren,
  StaggerItem,
} from "@heuresys/ui";
import type {
  DashboardQualitaAsse,
  DashboardQualitaDettaglioResponse,
  DashboardQualitaMisura,
  DashboardQualitaResponse,
  DashboardQualitaTone,
} from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { EntityTable } from "@/components/data-table-panel";
import { LavoroInCorso } from "@/components/lavoro-in-corso";
import { StatoErrore } from "@/components/stato-pagina";
import { EChartsCard } from "../../_charts-client";

const COLORE: Record<DashboardQualitaTone, string> = {
  BUONO: "var(--success)",
  ATTENZIONE: "var(--warning)",
  CRITICO: "var(--danger)",
  NON_MISURATO: "var(--muted-foreground)",
};
const TESTO: Record<DashboardQualitaTone, string> = {
  BUONO: "text-emerald-700 dark:text-emerald-400",
  ATTENZIONE: "text-amber-700 dark:text-amber-400",
  CRITICO: "text-red-700 dark:text-red-400",
  NON_MISURATO: "text-muted-foreground",
};
const TONO_ANELLO: Record<DashboardQualitaTone, "success" | "warning" | "destructive" | "primary"> = {
  BUONO: "success",
  ATTENZIONE: "warning",
  CRITICO: "destructive",
  NON_MISURATO: "primary",
};
/** Le opzioni si scrivono come oggetti semplici e si consegnano a ECharts con il suo tipo. */
type Opzione = ComponentProps<typeof EChartsCard>["option"];
const opzione = (o: object): Opzione => o as Opzione;
const ETICHETTA = "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground";

/** La forma dello stato, per chi non distingue i colori. */
function Forma({ tone }: { tone: DashboardQualitaTone }) {
  const cls = `inline-block h-2.5 w-2.5 shrink-0 ${TESTO[tone]}`;
  if (tone === "BUONO") return <span aria-hidden className={`${cls} rounded-full bg-current`} />;
  if (tone === "ATTENZIONE") return <span aria-hidden className={`${cls} rounded-full border-2 border-current`} />;
  if (tone === "CRITICO") {
    return <span aria-hidden className={`${cls} bg-current`} style={{ clipPath: "polygon(50% 0, 100% 100%, 0 100%)" }} />;
  }
  return <span aria-hidden className={`${cls} rounded-full border border-dashed border-current`} />;
}

export function useQualita(tenantId: string | null, attiva = true) {
  return useQuery({
    enabled: attiva,
    queryKey: ["dashboard", "qualita", tenantId],
    queryFn: ({ signal }) =>
      apiFetch<DashboardQualitaResponse>(
        tenantId ? `/v1/dashboard/qualita?tenantId=${encodeURIComponent(tenantId)}` : "/v1/dashboard/qualita",
        { signal },
      ),
    staleTime: 60_000,
  });
}

export function SaluteDati({ tenantId }: { tenantId: string | null }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const router = useRouter();
  const q = useQualita(tenantId);
  const [aperta, setAperta] = useState<DashboardQualitaMisura | null>(null);

  const nomeMisura = (m: DashboardQualitaMisura) => t(`dashboard.qualita.misure.${m.code}`, { defaultValue: m.code });
  const nomeAsse = (a: DashboardQualitaAsse) => t(`dashboard.qualita.assi.${a}.nome`);

  const d = q.data;
  const perAsse = useMemo(() => {
    const m = new Map<DashboardQualitaAsse, DashboardQualitaMisura[]>();
    for (const x of d?.misure ?? []) m.set(x.asse, [...(m.get(x.asse) ?? []), x]);
    return m;
  }, [d]);

  if (q.isLoading) {
    return <div data-testid="qualita-caricamento"><LavoroInCorso attivo titolo={t("dashboard.qualita.caricamento")} /></div>;
  }
  if (q.isError || !d) {
    return <StatoErrore errore={q.error} titolo={t("dashboard.qualita.errore")} testId="qualita-errore" onRiprova={() => void q.refetch()} />;
  }

  const completezza = perAsse.get("COMPLETEZZA") ?? [];
  const coerenza = perAsse.get("COERENZA") ?? [];
  const toneIndice: DashboardQualitaTone = d.indice === null ? "NON_MISURATO" : d.indice >= 95 ? "BUONO" : d.indice >= 80 ? "ATTENZIONE" : "CRITICO";

  /* ---- l'indice: una lancetta a fascia che si riempie in un secondo e mezzo ---- */
  const lancetta = {
    series: [{
      type: "gauge",
      startAngle: 215,
      endAngle: -35,
      min: 0,
      max: 100,
      radius: "96%",
      center: ["50%", "56%"],
      progress: { show: true, roundCap: true, width: 16, itemStyle: { color: COLORE[toneIndice], shadowBlur: 14, shadowColor: COLORE[toneIndice] } },
      axisLine: { roundCap: true, lineStyle: { width: 16, color: [[1, "var(--muted)"]] } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { show: false },
      pointer: { show: false },
      anchor: { show: false },
      title: { show: true, offsetCenter: [0, "34%"], fontSize: 12, color: "var(--muted-foreground)" },
      detail: {
        valueAnimation: true,
        offsetCenter: [0, "-4%"],
        fontSize: 44,
        fontWeight: 800,
        color: "var(--foreground)",
        formatter: (v: number) => fmt.numero(v, 1),
      },
      data: [{ value: d.indice ?? 0, name: t("dashboard.qualita.indiceSu100") }],
      animationDuration: 1600,
      animationEasing: "cubicOut",
    }],
  };

  /* ---- completezza: barre orizzontali che crescono in sequenza ---- */
  const completezzaOrdinata = [...completezza].sort((a, b) => (a.percento ?? 101) - (b.percento ?? 101));
  const barre = {
    grid: { left: 8, right: 64, top: 8, bottom: 8, containLabel: true },
    xAxis: { type: "value", max: 100, show: false },
    yAxis: {
      type: "category",
      inverse: true,
      data: completezzaOrdinata.map(nomeMisura),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "var(--foreground)", fontSize: 12 },
    },
    tooltip: {
      trigger: "item",
      formatter: (p: { dataIndex: number }) => {
        const m = completezzaOrdinata[p.dataIndex];
        return m ? t("dashboard.qualita.suggerimentoBarra", { nome: nomeMisura(m), buone: fmt.numero(m.buone), totale: fmt.numero(m.totale) }) : "";
      },
    },
    series: [{
      type: "bar",
      barWidth: 14,
      showBackground: true,
      backgroundStyle: { color: "var(--muted)", borderRadius: 7 },
      itemStyle: { borderRadius: 7 },
      label: {
        show: true,
        position: "right",
        color: "var(--foreground)",
        fontWeight: 700,
        formatter: (p: { dataIndex: number }) => {
          const m = completezzaOrdinata[p.dataIndex];
          return m?.percento === null || m === undefined ? "—" : `${fmt.numero(m.percento, 1)}%`;
        },
      },
      data: completezzaOrdinata.map((m) => ({ value: m.percento ?? 0, itemStyle: { color: COLORE[m.tone] } })),
      animationDuration: 1100,
      animationDelay: (i: number) => i * 120,
      animationEasing: "cubicOut",
    }],
  };

  /* ---- freschezza: mappa a riquadri, area = peso del dominio, colore = giorni dall'ultimo aggiornamento ---- */
  const riquadri = {
    tooltip: {
      formatter: (p: { data: { dominio: string; righe: number; giorni: number | null } }) =>
        t("dashboard.qualita.suggerimentoDominio", {
          dominio: p.data.dominio,
          righe: fmt.numero(p.data.righe),
          quando: p.data.giorni === null ? t("dashboard.qualita.mai") : t("dashboard.qualita.giorniFa", { count: p.data.giorni }),
        }),
    },
    series: [{
      type: "treemap",
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      width: "100%",
      height: "100%",
      top: 0,
      left: 0,
      itemStyle: { borderColor: "var(--card)", borderWidth: 3, gapWidth: 3, borderRadius: 8 },
      label: {
        show: true,
        color: "#fff",
        fontWeight: 600,
        fontSize: 12,
        formatter: (p: { data: { dominio: string; giorni: number | null } }) =>
          `${p.data.dominio}\n${p.data.giorni === null ? "—" : t("dashboard.qualita.giorniFa", { count: p.data.giorni })}`,
      },
      data: d.domini.map((x) => ({
        name: x.code,
        dominio: t(`dashboard.qualita.domini.${x.code}`, { defaultValue: x.code }),
        righe: x.righe,
        giorni: x.giorni,
        link: x.link,
        // l'area cresce col logaritmo delle righe: le presenze (centomila righe) non schiacciano il resto
        value: Math.max(1, Math.log10(x.righe + 1)),
        itemStyle: { color: COLORE[x.tone] },
      })),
      animationDuration: 1200,
      animationEasing: "quarticOut",
    }],
  };

  /* ---- agenti: raggiera, segnalatore dentro, stato fuori ---- */
  const perSegnalatore = new Map<string, Map<string, number>>();
  for (const s of d.segnalazioni) {
    const m = perSegnalatore.get(s.signalerCode) ?? new Map<string, number>();
    m.set(s.status, (m.get(s.status) ?? 0) + s.n);
    perSegnalatore.set(s.signalerCode, m);
  }
  const PALETTE = ["var(--palette-1)", "var(--palette-2)", "var(--palette-3)", "var(--palette-4)"];
  const raggiera = {
    tooltip: { formatter: (p: { name: string; value: number }) => `${p.name}: ${fmt.numero(p.value)}` },
    series: [{
      type: "sunburst",
      radius: ["18%", "96%"],
      sort: undefined,
      nodeClick: false,
      itemStyle: { borderColor: "var(--card)", borderWidth: 2, borderRadius: 6 },
      label: { color: "#fff", fontSize: 11, minAngle: 14 },
      levels: [{}, { r0: "18%", r: "62%", label: { rotate: "tangential" } }, { r0: "64%", r: "96%", label: { rotate: 0, position: "inside" } }],
      data: [...perSegnalatore.entries()].map(([codice, stati], i) => ({
        name: t(`dashboard.qualita.segnalatori.${codice}`, { defaultValue: codice }),
        itemStyle: { color: PALETTE[i % PALETTE.length] },
        children: [...stati.entries()].map(([stato, n]) => ({
          name: t(`dashboard.qualita.stati.${stato}`, { defaultValue: stato }),
          value: n,
          itemStyle: { color: stato === "APERTA" ? "var(--danger)" : "var(--success)", opacity: 0.9 },
        })),
      })),
      animationDuration: 1400,
      animationEasing: "cubicOut",
    }],
  };
  const agenti = perAsse.get("AGENTI")?.[0] ?? null;

  return (
    <section className="space-y-4" data-testid="qualita" aria-label={t("dashboard.qualita.titolo")}>
      {/* ---- testata: indice, quattro assi, la base misurata ---- */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="pointer-events-none absolute inset-0 opacity-50 dark:opacity-30" aria-hidden>
          <AuroraBackground />
        </div>
        <div className="relative grid gap-4 p-5 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
          <div className="flex flex-col items-center justify-center">
            <p className={ETICHETTA}>{t("dashboard.qualita.indice")}</p>
            <div className="w-full" data-testid="qualita-indice">
              <EChartsCard option={opzione(lancetta)} height={230} className="border-0 bg-transparent p-0" ariaLabel={t("dashboard.qualita.indiceAria", { v: d.indice === null ? "—" : fmt.numero(d.indice, 1) })} />
            </div>
            <p className="-mt-2 text-center text-xs text-muted-foreground">
              {t("dashboard.qualita.tenant", { nome: d.tenantName })} · {t("dashboard.qualita.misurato", { quando: fmt.dataOra(d.computedAt) })}
            </p>
          </div>
          <div className="flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold tracking-tight">{t("dashboard.qualita.titolo")}</h2>
                <p className="max-w-prose text-sm text-muted-foreground">{t("dashboard.qualita.sottotitolo")}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="qualita-aggiorna">
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
                {q.isFetching ? t("dashboard.qualita.aggiornando") : t("dashboard.qualita.aggiorna")}
              </Button>
            </div>
            <StaggerChildren className="grid grid-cols-2 gap-3 md:grid-cols-4" stagger={0.12}>
              {d.assi.map((a) => (
                <StaggerItem key={a.asse}>
                  <a
                    href={`#asse-${a.asse}`}
                    data-testid={`asse-${a.asse}`}
                    className="flex flex-col items-center rounded-xl border border-border bg-background/70 p-3 backdrop-blur transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <KpiRing
                      value={a.indice ?? 0}
                      max={100}
                      unit="%"
                      label={nomeAsse(a.asse)}
                      tone={TONO_ANELLO[a.tone]}
                      size={104}
                      thickness={10}
                    />
                    <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Forma tone={a.tone} />
                      {a.indice === null ? t("dashboard.qualita.nonMisurato") : t(`dashboard.qualita.toni.${a.tone}`)}
                    </span>
                  </a>
                </StaggerItem>
              ))}
            </StaggerChildren>
            <div className="grid grid-cols-3 gap-3 text-center">
              {(["persone", "posizioni", "unita"] as const).map((k) => (
                <div key={k} className="rounded-lg bg-muted/50 px-2 py-2">
                  <div className="text-2xl font-extrabold tabular-nums" data-testid={`base-${k}`}>
                    <AnimatedNumber value={d.base[k]} duration={1200} />
                  </div>
                  <div className={ETICHETTA}>{t(`dashboard.qualita.base.${k}`)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* ---- completezza ---- */}
        <Pannello id="asse-COMPLETEZZA" titolo={nomeAsse("COMPLETEZZA")} sottotitolo={t("dashboard.qualita.assi.COMPLETEZZA.spiega")}>
          <div data-testid="completezza-barre">
            <EChartsCard
              option={opzione(barre)}
              height={Math.max(220, completezzaOrdinata.length * 34)}
              className="border-0 bg-transparent p-0"
              ariaLabel={nomeAsse("COMPLETEZZA")}
              onEvents={{ click: (p: unknown) => {
                const m = completezzaOrdinata[(p as { dataIndex: number }).dataIndex];
                if (m?.dettaglio) setAperta(m);
              } }}
            />
          </div>
          <ul className="mt-2 flex flex-wrap gap-2">
            {completezzaOrdinata.filter((m) => m.dettaglio).map((m) => (
              <li key={m.code}>
                <button
                  type="button"
                  onClick={() => setAperta(m)}
                  data-testid={`apri-${m.code}`}
                  className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs hover:bg-muted"
                >
                  <Forma tone={m.tone} />
                  {t("dashboard.qualita.daSistemare", { nome: nomeMisura(m), n: fmt.numero(m.anomalie) })}
                </button>
              </li>
            ))}
          </ul>
        </Pannello>

        {/* ---- coerenza ---- */}
        <Pannello id="asse-COERENZA" titolo={nomeAsse("COERENZA")} sottotitolo={t("dashboard.qualita.assi.COERENZA.spiega", { n: coerenza.length, puliti: coerenza.filter((m) => m.anomalie === 0).length })}>
          <StaggerChildren className="grid grid-cols-1 gap-2 sm:grid-cols-2" stagger={0.05}>
            {coerenza.map((m) => (
              <StaggerItem key={m.code}>
                <button
                  type="button"
                  disabled={!m.dettaglio}
                  onClick={() => setAperta(m)}
                  data-testid={`controllo-${m.code}`}
                  className="flex w-full items-center gap-3 rounded-lg border border-border bg-background px-3 py-2 text-left text-sm transition enabled:hover:border-red-400 enabled:hover:shadow-sm disabled:cursor-default"
                >
                  <span className="relative flex h-3 w-3 shrink-0">
                    {m.anomalie > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" aria-hidden />}
                    <span className={`relative inline-flex h-3 w-3 rounded-full ${m.anomalie > 0 ? "bg-red-600" : "bg-emerald-500"}`} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight">{t(`dashboard.qualita.controlli.${m.code}`, { defaultValue: m.code })}</span>
                    {m.piattaforma && <span className="text-[11px] text-muted-foreground">{t("dashboard.qualita.tuttaLaPiattaforma")}</span>}
                  </span>
                  <span className={`shrink-0 font-bold tabular-nums ${m.anomalie > 0 ? TESTO.CRITICO : TESTO.BUONO}`}>
                    {m.anomalie > 0 ? fmt.numero(m.anomalie) : t("dashboard.qualita.pulito")}
                  </span>
                </button>
              </StaggerItem>
            ))}
          </StaggerChildren>
        </Pannello>

        {/* ---- freschezza ---- */}
        <Pannello id="asse-FRESCHEZZA" titolo={nomeAsse("FRESCHEZZA")} sottotitolo={t("dashboard.qualita.assi.FRESCHEZZA.spiega")}>
          <div data-testid="freschezza-riquadri">
            <EChartsCard
              option={opzione(riquadri)}
              height={288}
              className="border-0 bg-transparent p-0"
              ariaLabel={nomeAsse("FRESCHEZZA")}
              onEvents={{ click: (p: unknown) => {
                const link = (p as { data?: { link?: string | null } }).data?.link;
                if (link) router.push(link);
              } }}
            />
          </div>
          <Legenda />
        </Pannello>

        {/* ---- agenti ---- */}
        <Pannello id="asse-AGENTI" titolo={nomeAsse("AGENTI")} sottotitolo={d.ultimoGiroAgenti ? t("dashboard.qualita.assi.AGENTI.spiega", { quando: fmt.relativo(d.ultimoGiroAgenti) }) : t("dashboard.qualita.assi.AGENTI.maiGirati")}>
          {d.segnalazioni.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("dashboard.qualita.nessunaSegnalazione")}</p>
          ) : (
            <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto]">
              <div data-testid="agenti-raggiera">
                <EChartsCard option={opzione(raggiera)} height={256} className="border-0 bg-transparent p-0" ariaLabel={nomeAsse("AGENTI")} />
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <div>
                  <div className={`text-4xl font-extrabold tabular-nums ${TESTO.CRITICO}`}><AnimatedNumber value={agenti?.anomalie ?? 0} /></div>
                  <div className={ETICHETTA}>{t("dashboard.qualita.aperte")}</div>
                </div>
                <div>
                  <div className={`text-2xl font-bold tabular-nums ${TESTO.BUONO}`}><AnimatedNumber value={agenti?.buone ?? 0} /></div>
                  <div className={ETICHETTA}>{t("dashboard.qualita.chiuse")}</div>
                </div>
                {agenti?.dettaglio && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setAperta(agenti)} data-testid="apri-segnalazioni">
                    {t("dashboard.qualita.vediAperte")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </Pannello>
      </div>

      <Dettaglio misura={aperta} tenantId={d.tenantId} titolo={aperta ? (aperta.asse === "COERENZA" ? t(`dashboard.qualita.controlli.${aperta.code}`, { defaultValue: aperta.code }) : aperta.asse === "AGENTI" ? t("dashboard.qualita.vediAperte") : nomeMisura(aperta)) : ""} onChiudi={() => setAperta(null)} />
    </section>
  );
}

function Pannello({ id, titolo, sottotitolo, children }: { id: string; titolo: string; sottotitolo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-border bg-card p-4 shadow-sm" aria-label={titolo}>
      <h3 className="text-sm font-bold uppercase tracking-wider">{titolo}</h3>
      <p className="mb-3 text-xs text-muted-foreground">{sottotitolo}</p>
      {children}
    </section>
  );
}

function Legenda() {
  const { t } = useTranslation("admin");
  return (
    <ul className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
      {(["BUONO", "ATTENZIONE", "CRITICO"] as const).map((tone) => (
        <li key={tone} className="flex items-center gap-1.5"><Forma tone={tone} />{t(`dashboard.qualita.legendaFreschezza.${tone}`)}</li>
      ))}
    </ul>
  );
}

function Dettaglio({ misura, tenantId, titolo, onChiudi }: { misura: DashboardQualitaMisura | null; tenantId: string; titolo: string; onChiudi: () => void }) {
  const { t } = useTranslation("admin");
  const router = useRouter();
  const code = misura?.dettaglio ?? null;
  const q = useQuery({
    queryKey: ["dashboard", "qualita", "dettaglio", tenantId, code],
    queryFn: ({ signal }) =>
      apiFetch<DashboardQualitaDettaglioResponse>(
        `/v1/dashboard/qualita/dettaglio/${encodeURIComponent(code!)}?tenantId=${encodeURIComponent(tenantId)}`,
        { signal },
      ),
    enabled: code !== null,
  });
  type Riga = Record<string, string | number | boolean | null> & { __i: number };
  const righe: Riga[] = (q.data?.righe ?? []).map((r, i) => ({ ...r, __i: i }));
  const colonna = (k: string) => t(`dashboard.qualita.colonne.${k}`, { defaultValue: k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) });
  return (
    <Dialog open={misura !== null} onOpenChange={(o) => { if (!o) onChiudi(); }}>
      <DialogContent className={MODALE.grande} data-testid="qualita-dettaglio">
        <DialogTitle>{titolo}</DialogTitle>
        <DialogDescription>
          {q.data ? t("dashboard.qualita.righeDettaglio", { count: q.data.totale }) : t("dashboard.qualita.caricamento")}
        </DialogDescription>
        {q.isLoading ? (
          <LavoroInCorso attivo titolo={t("dashboard.qualita.caricamento")} />
        ) : (
          <EntityTable
            originPath="/v1/dashboard/qualita/dettaglio"
            isLoading={false}
            isError={q.isError}
            error={q.error}
            rows={righe}
            rowKey={(r) => String(r.__i)}
            caption={titolo}
            onRowClick={(r) => {
              const link = q.data?.link[r.__i];
              if (link) router.push(link);
            }}
            columns={(q.data?.colonne ?? []).map((k) => ({
              header: colonna(k),
              cell: (r: Riga) => {
                const v = r[k];
                if (v === null || v === undefined || v === "") return "—";
                if (typeof v === "boolean") return v ? t("dashboard.qualita.si") : t("dashboard.qualita.no");
                return typeof v === "string" ? t(`dashboard.qualita.valori.${v}`, { defaultValue: v }) : v;
              },
            }))}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
