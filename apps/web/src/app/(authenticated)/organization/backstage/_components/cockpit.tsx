"use client";

/**
 * Il cockpit del Capo Risorse Umane e Organizzazione (ADR-0063 D2-D3), sullo schema del prototipo
 * approvato da Enzo (`cockpit-hrms.html`, 28/11/2026): un cockpit «a vetri», come quello di un aereo.
 *
 *   intestazione   — chi è il ruolo, le due spie maestre (avvisi, attenzioni), Oggi/Mese/Trimestre
 *   striscia       — l'organico: persone, posizioni, unità, riporti, età, genere, contratti a termine
 *   riga 1         — i parametri di volo (gli strumenti principali, con la barra a fasce delle soglie)
 *                    e l'elenco degli allarmi e delle spie
 *   riga 2         — i sette pannelli delle squadre del Capo agente e la coda degli interventi
 *   riga 3         — gli strumenti mancanti e i dati fermi
 *
 * Una sola lettura viva, `GET /v1/cockpit/oggi`: qui niente si calcola e niente si scrive. Un valore
 * che manca dice perché, non diventa zero. Le forme dicono lo stato anche senza colore: cerchio pieno
 * positivo, anello neutro, triangolo negativo, tratteggio strumento mancante.
 *
 * Finché non è approvato, il cockpit lo usa l'agente (Enzo, 28/11/2026): la scheda la vede solo il
 * mandato di piattaforma, che lo deve approvare, e lo dichiara in testa.
 */
import { useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import {
  COCKPIT_SQUAD_VALUES,
  type CockpitIndicator,
  type CockpitLight,
  type CockpitThreshold,
  type CockpitTodayResponse,
} from "@heuresys/shared";
import { PassiRisoluzione } from "@/components/percorso-risoluzione";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { LavoroInCorso } from "@/components/lavoro-in-corso";
import { StatoErrore } from "@/components/stato-pagina";
import { StatusPill, type StatusTone } from "@/components/status-pill";

type Squadra = (typeof COCKPIT_SQUAD_VALUES)[number];
type Forma = "POSITIVO" | "NEUTRO" | "NEGATIVO" | "MANCA";

const TONO: Record<CockpitLight, StatusTone> = { NORMALE: "success", ATTENZIONE: "warning", AVVISO: "danger", NON_MISURATO: "neutral" };
const TESTO: Record<CockpitLight, string> = {
  AVVISO: "text-red-700 dark:text-red-400",
  ATTENZIONE: "text-amber-700 dark:text-amber-400",
  NORMALE: "text-emerald-700 dark:text-emerald-400",
  NON_MISURATO: "text-muted-foreground",
};
const FASCIA: Record<CockpitLight, string> = {
  AVVISO: "bg-red-200 dark:bg-red-900/60",
  ATTENZIONE: "bg-amber-200 dark:bg-amber-900/60",
  NORMALE: "bg-emerald-200 dark:bg-emerald-900/60",
  NON_MISURATO: "bg-muted",
};
const TRATTEGGIO = { backgroundImage: "repeating-linear-gradient(135deg, currentColor 0 1.5px, transparent 1.5px 4px)" };
const ETICHETTA = "font-semibold uppercase tracking-wider text-[11px] text-muted-foreground";
const TITOLO_PANNELLO = "text-sm font-bold uppercase tracking-wider";

export const CHIAVE_COCKPIT = ["cockpit", "oggi"] as const;

export function useCockpitOggi(tenantId: string | null) {
  return useQuery({
    queryKey: [...CHIAVE_COCKPIT, tenantId],
    queryFn: ({ signal }) =>
      apiFetch<CockpitTodayResponse>(tenantId ? `/v1/cockpit/oggi?tenantId=${encodeURIComponent(tenantId)}` : "/v1/cockpit/oggi", { signal }),
    staleTime: 60_000,
  });
}

/** La spia di uno strumento, ricalcolata per un valore qualsiasi: serve a colorare le fasce della barra. */
function spiaDi(v: number, s: CockpitThreshold): CockpitLight {
  if ((s.redBelow !== null && v < s.redBelow) || (s.redAbove !== null && v > s.redAbove)) return "AVVISO";
  if ((s.amberBelow !== null && v < s.amberBelow) || (s.amberAbove !== null && v > s.amberAbove)) return "ATTENZIONE";
  return "NORMALE";
}

function formaDi(i: CockpitIndicator): Forma {
  if (i.value === null) return "MANCA";
  if (i.light === "AVVISO" || i.light === "ATTENZIONE") return "NEGATIVO";
  if (i.light === "NORMALE") return "POSITIVO";
  return "NEUTRO";
}

/** La forma di un pannello: la peggiore delle sue spie, con il colore che la porta. */
function formaPannello(items: CockpitIndicator[]): { forma: Forma; luce: CockpitLight } {
  if (items.some((i) => i.light === "AVVISO")) return { forma: "NEGATIVO", luce: "AVVISO" };
  if (items.some((i) => i.light === "ATTENZIONE")) return { forma: "NEGATIVO", luce: "ATTENZIONE" };
  if (items.some((i) => i.light === "NORMALE")) return { forma: "POSITIVO", luce: "NORMALE" };
  if (items.some((i) => i.value !== null)) return { forma: "NEUTRO", luce: "NON_MISURATO" };
  return { forma: "MANCA", luce: "NON_MISURATO" };
}

function SegnoForma({ forma, luce, piccolo = false }: { forma: Forma; luce: CockpitLight; piccolo?: boolean }) {
  const { t } = useTranslation("admin");
  const d = piccolo ? "h-2.5 w-2.5" : "h-3 w-3";
  const segno =
    forma === "POSITIVO" ? <span className={`inline-block ${d} rounded-full bg-current`} />
      : forma === "NEUTRO" ? <span className={`inline-block ${d} rounded-full border-2 border-current`} />
        : forma === "NEGATIVO" ? <span className={`inline-block ${d} bg-current [clip-path:polygon(50%_0,100%_100%,0_100%)]`} />
          : <span className={`inline-block ${d} border border-current`} style={TRATTEGGIO} />;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${forma === "NEGATIVO" ? TESTO[luce] : forma === "POSITIVO" ? TESTO.NORMALE : "text-muted-foreground"}`}>
      {segno}{t(`backstage.cockpit.forme.${forma}`)}
    </span>
  );
}

/** Le funzioni di messa in forma di uno strumento, nella lingua della pagina. */
function useForma() {
  const { t, i18n } = useTranslation("admin");
  const fmt = useFormat();
  const inglese = i18n.language.startsWith("en");
  const numero = (i: CockpitIndicator, v: number) => {
    switch (i.unit) {
      case "PERCENTUALE": return fmt.percento(v, "0-100", 1);
      case "PUNTEGGIO": return fmt.numeroFisso(v, 2);
      case "RAPPORTO": return fmt.numeroFisso(v, 1);
      case "GIORNI": return t("backstage.cockpit.giorni", { count: Math.round(v * 10) / 10 });
      default: return fmt.numero(v);
    }
  };
  return {
    numero,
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
    data: (i: CockpitIndicator, misurato: string) => fmt.data(i.dataAsOf ?? misurato),
  };
}

export function CockpitOggi({ tenantId, cliente }: { tenantId: string | null; cliente: string }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const q = useCockpitOggi(tenantId);
  const [aperto, setAperto] = useState<CockpitIndicator | null>(null);
  const allarmiRef = useRef<HTMLElement>(null);

  if (q.isLoading) {
    return <div data-testid="cockpit-caricamento"><LavoroInCorso attivo titolo={t("backstage.cockpit.caricamento")} /></div>;
  }
  if (q.isError || !q.data) {
    return <StatoErrore errore={q.error} titolo={t("backstage.cockpit.errore")} testId="cockpit-errore" onRiprova={() => void q.refetch()} />;
  }
  const d = q.data;
  const avvisi = d.items.filter((i) => i.light === "AVVISO");
  const attenzioni = d.items.filter((i) => i.light === "ATTENZIONE");
  const vaiAgliAllarmi = () => allarmiRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="space-y-3" data-testid="cockpit">
      {/* intestazione: chi è, le spie maestre, la vista, la freschezza del dato */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border bg-card p-3">
        <div className="min-w-0 flex-[1_1_18rem] space-y-1">
          <h2 className="text-lg font-bold tracking-wide">{t("backstage.cockpit.titolo")}</h2>
          <p className="text-xs text-muted-foreground">{t("backstage.cockpit.sottotitolo", { cliente })}</p>
          <span className="inline-block rounded border border-dashed border-amber-600 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400" data-testid="cockpit-prova">
            {t("backstage.cockpit.prova")}
          </span>
        </div>
        <div className="flex gap-2">
          <SpiaMaestra luce="AVVISO" quante={avvisi.length} onClick={vaiAgliAllarmi} />
          <SpiaMaestra luce="ATTENZIONE" quante={attenzioni.length} onClick={vaiAgliAllarmi} />
        </div>
        <div className="inline-flex overflow-hidden rounded border border-border" role="group" aria-label={t("backstage.cockpit.viste.oggi")}>
          <button type="button" aria-pressed="true" className="bg-muted px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-primary shadow-[inset_0_-2px_0_currentColor]">{t("backstage.cockpit.viste.oggi")}</button>
          {(["mese", "trimestre"] as const).map((v) => (
            <button key={v} type="button" aria-pressed="false" disabled title={t("backstage.cockpit.viste.prossimamente")} className="cursor-not-allowed px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground opacity-60">
              {t(`backstage.cockpit.viste.${v}`)}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground" data-testid="cockpit-calcolato">
          {t("backstage.cockpit.misurato", { quando: fmt.dataOra(d.computedAt) })}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="cockpit-aggiorna">
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
          {q.isFetching ? t("backstage.cockpit.aggiornando") : t("backstage.cockpit.aggiorna")}
        </Button>
      </header>

      <Striscia d={d} />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <ParametriDiVolo d={d} onApri={setAperto} />
        <Allarmi ref={allarmiRef} avvisi={avvisi} attenzioni={attenzioni} misurato={d.computedAt} onApri={setAperto} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {COCKPIT_SQUAD_VALUES.map((sq) => (
          <PannelloSquadra key={sq} squadra={sq} items={d.items.filter((i) => i.squad === sq)} misurato={d.computedAt} onApri={setAperto} />
        ))}
        <Interventi d={d} />
      </div>

      <Mancanti d={d} onApri={setAperto} />

      <p className="text-xs text-muted-foreground">{t("backstage.cockpit.nota", { cliente })}</p>

      <Dialog open={aperto !== null} onOpenChange={(o) => { if (!o) setAperto(null); }}>
        {aperto ? <SchedaStrumento i={aperto} misurato={d.computedAt} interventi={d.interventions} onChiudi={() => setAperto(null)} /> : null}
      </Dialog>
    </div>
  );
}

function SpiaMaestra({ luce, quante, onClick }: { luce: "AVVISO" | "ATTENZIONE"; quante: number; onClick: () => void }) {
  const { t } = useTranslation("admin");
  const accesa = quante > 0;
  const bordo = !accesa ? "border-border" : luce === "AVVISO" ? "border-red-600 bg-red-50 dark:bg-red-950/40" : "border-amber-600 bg-amber-50 dark:bg-amber-950/40";
  return (
    <button
      type="button"
      onClick={onClick}
      title={t("backstage.cockpit.maestre.vai")}
      data-testid={`cockpit-maestra-${luce}`}
      className={`grid min-w-[7.5rem] gap-0 rounded border-2 px-3 py-1.5 text-left ${bordo}`}
    >
      <span className={`flex items-center gap-1.5 text-sm font-bold uppercase tracking-widest ${accesa ? TESTO[luce] : "text-muted-foreground"}`}>
        <span className={`inline-block h-2 w-2 rounded-full ${accesa ? "bg-current motion-safe:animate-pulse" : "border border-current"}`} />
        {t(`backstage.cockpit.maestre.${luce}`)}
      </span>
      <span className="text-[11px] text-muted-foreground">{t(`backstage.cockpit.maestre.${luce}`, { count: quante })}</span>
    </button>
  );
}

function Cella({ etichetta, valore, dettaglio }: { etichetta: string; valore: ReactNode; dettaglio: ReactNode }) {
  return (
    <div className="min-w-0 flex-[1_1_8.5rem] border-border px-3 py-2 [&:not(:last-child)]:border-r">
      <div className={ETICHETTA}>{etichetta}</div>
      <div className="font-mono text-lg tabular-nums">{valore}</div>
      <div className="text-xs text-muted-foreground">{dettaglio}</div>
    </div>
  );
}

function Striscia({ d }: { d: CockpitTodayResponse }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const h = d.headcount;
  const s = (k: string, o?: Record<string, unknown>) => t(`backstage.cockpit.striscia.${k}`, o);
  return (
    <section className="flex flex-wrap rounded-md border border-border bg-card" aria-label={s("aria")} data-testid="cockpit-striscia">
      <Cella etichetta={s("persone")} valore={fmt.numero(h.activePeople)} dettaglio={s("exDipendenti", { count: h.formerEmployees })} />
      <Cella etichetta={s("posizioni")} valore={fmt.numero(h.activePositions)} dettaglio={s("vacanti", { count: h.vacantPositions })} />
      <Cella etichetta={s("unita")} valore={fmt.numero(h.activeUnits)} dettaglio={s("livelli", { count: h.unitLevels })} />
      <Cella
        etichetta={s("riporti")}
        valore={h.reportsAvg === null ? "—" : fmt.numeroFisso(h.reportsAvg, 1)}
        dettaglio={h.reportsAvg === null ? "" : s("riportiDettaglio", { mediana: fmt.numero(h.reportsMedian, 1), massimo: fmt.numero(h.reportsMax) })}
      />
      <Cella
        etichetta={s("eta")}
        valore={h.ageAvg === null ? "—" : fmt.numeroFisso(h.ageAvg, 1)}
        dettaglio={h.tenureAvg === null ? "" : s("anzianita", { count: h.tenureAvg })}
      />
      <Cella
        etichetta={s("genere")}
        valore={`${fmt.numero(h.genderMale)} · ${fmt.numero(h.genderFemale)} · ${fmt.numero(h.genderOther)}`}
        dettaglio={s("genereDettaglio")}
      />
      <Cella etichetta={s("termine")} valore={fmt.numero(h.fixedTerm)} dettaglio={s("termineDettaglio", { count: h.employments })} />
    </section>
  );
}

function Pannello({ titolo, destra, children, testId, className = "" }: { titolo: ReactNode; destra?: ReactNode; children: ReactNode; testId?: string; className?: string }) {
  return (
    <section className={`min-w-0 rounded-md border border-border bg-card ${className}`} data-testid={testId}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <h3 className={TITOLO_PANNELLO}>{titolo}</h3>
        {destra}
      </div>
      {children}
    </section>
  );
}

/** La scala della barra: le quote da 0 a 100, i punteggi da 0 a 10, il resto fino a un quarto oltre il più grande in gioco; con un negativo, simmetrica. */
function scala(i: CockpitIndicator): [number, number] {
  const s = i.threshold;
  const punti = [i.value ?? 0, s?.redAbove ?? 0, s?.amberAbove ?? 0, s?.amberBelow ?? 0, s?.redBelow ?? 0];
  // un divario può essere negativo: la barra allora è simmetrica attorno allo zero
  if (punti.some((v) => v < 0)) {
    const m = Math.ceil(Math.max(...punti.map(Math.abs), 1) * 1.25);
    return [-m, m];
  }
  if (i.unit === "PERCENTUALE") return [0, 100];
  if (i.unit === "PUNTEGGIO") return [0, 10];
  return [0, Math.ceil(Math.max(...punti, 1) * 1.25)];
}

/** L'obiettivo segnato sulla barra: dove comincia il verde. Un intervallo non ha un punto solo. */
function obiettivo(i: CockpitIndicator): number | null {
  const s = i.threshold;
  if (!s) return null;
  if (i.polarity === "HIGHER_IS_BETTER") return s.amberBelow ?? s.redBelow;
  if (i.polarity === "LOWER_IS_BETTER") return s.amberAbove ?? s.redAbove;
  return null;
}

function Barra({ i }: { i: CockpitIndicator }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const [min, max] = scala(i);
  const s = i.threshold;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100))}%`;
  const punti = [min, max, ...(s ? [s.redBelow, s.amberBelow, s.amberAbove, s.redAbove] : [])]
    .filter((v): v is number => v !== null && v >= min && v <= max)
    .sort((a, b) => a - b)
    .filter((v, k, a) => k === 0 || v !== a[k - 1]);
  const fasce = punti.slice(0, -1).map((da, k) => {
    const a = punti[k + 1]!;
    return { da, a, luce: s ? spiaDi((da + a) / 2, s) : ("NON_MISURATO" as const) };
  });
  const tgt = obiettivo(i);
  return (
    <div className="space-y-0.5">
      <div className="relative h-3.5 overflow-hidden rounded-sm" aria-hidden>
        {fasce.map((f) => (
          <div key={`${f.da}-${f.a}`} className={`absolute top-0 h-full ${FASCIA[f.luce]}`} style={{ left: pos(f.da), width: `calc(${pos(f.a)} - ${pos(f.da)})` }} />
        ))}
        {i.value !== null ? <div className="absolute left-0 top-1 h-1.5 bg-foreground" style={{ width: pos(i.value) }} /> : null}
        {tgt !== null ? <div className="absolute top-0 h-full w-0.5 bg-foreground" style={{ left: pos(tgt) }} /> : null}
      </div>
      <div className="flex justify-between font-mono text-[10.5px] text-muted-foreground">
        <span>{forma.numero(i, min)}</span>
        {tgt !== null ? <span>{t("backstage.cockpit.volo.obiettivo", { v: forma.numero(i, tgt) })}</span> : <span />}
        <span>{forma.numero(i, max)}</span>
      </div>
    </div>
  );
}

function ParametriDiVolo({ d, onApri }: { d: CockpitTodayResponse; onApri: (i: CockpitIndicator) => void }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const principali = d.items.filter((i) => i.isPrimary);
  const tutteApprovate = principali.every((i) => i.threshold?.status === "APPROVATA");
  return (
    <Pannello
      titolo={t("backstage.cockpit.volo.titolo")}
      destra={<span className={ETICHETTA}>{t(tutteApprovate ? "backstage.cockpit.volo.approvate" : "backstage.cockpit.volo.proposte")}</span>}
    >
      <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3" data-testid="cockpit-principali">
        {principali.map((i) => (
          <button
            key={i.indicatorId}
            type="button"
            onClick={() => onApri(i)}
            data-testid="cockpit-strumento"
            data-codice={i.code}
            className="grid content-start gap-1.5 bg-card p-3 text-left hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{forma.nome(i)}</span>
              <SegnoForma forma={formaDi(i)} luce={i.light} />
            </span>
            {i.value === null
              ? <span className="text-sm text-muted-foreground">{i.missingReason ? t(`backstage.cockpit.mancanze.${i.missingReason}`) : "—"}</span>
              : <span className="font-mono text-3xl leading-tight tabular-nums">{forma.valore(i)}</span>}
            <Barra i={i} />
            <span className="text-xs text-muted-foreground">{[forma.base(i), i.reference].filter(Boolean).join(" · ")}</span>
          </button>
        ))}
      </div>
    </Pannello>
  );
}

function Allarmi({ ref, avvisi, attenzioni, misurato, onApri }: {
  ref: React.Ref<HTMLElement>; avvisi: CockpitIndicator[]; attenzioni: CockpitIndicator[]; misurato: string; onApri: (i: CockpitIndicator) => void;
}) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const forma = useForma();
  const gruppo = (titolo: string, luce: "AVVISO" | "ATTENZIONE", items: CockpitIndicator[]) => (items.length === 0 ? null : (
    <div className="space-y-1">
      <div className={ETICHETTA}>{titolo}</div>
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.indicatorId}>
            <button type="button" onClick={() => onApri(i)} data-testid="cockpit-allarme" className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded px-1 py-1 text-left hover:bg-muted/50">
              <span className={`rounded-sm px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${luce === "AVVISO" ? "bg-red-600 text-white" : "border border-amber-600 text-amber-700 dark:text-amber-400"}`}>
                {t(`backstage.cockpit.maestre.${luce}`)}
              </span>
              <span className="min-w-0">
                <span className="block text-sm">{forma.nome(i)}: <span className="font-mono tabular-nums">{forma.valore(i)}</span>{forma.base(i) ? <span className="text-muted-foreground"> ({forma.base(i)})</span> : null}</span>
                <span className="block text-xs text-muted-foreground">{t(`backstage.cockpit.squadre.${i.squad}`)}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{fmt.data(i.dataAsOf ?? misurato)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  ));
  return (
    <section ref={ref} className="min-w-0 scroll-mt-4 rounded-md border border-border bg-card" data-testid="cockpit-allarmi">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <h3 className={TITOLO_PANNELLO}>{t("backstage.cockpit.allarmi.titolo")}</h3>
        <span className={`${ETICHETTA} font-mono`}>{fmt.numero(avvisi.length)} · {fmt.numero(attenzioni.length)}</span>
      </div>
      <div className="space-y-3 p-3">
        {gruppo(t("backstage.cockpit.allarmi.avvisi"), "AVVISO", avvisi)}
        {gruppo(t("backstage.cockpit.allarmi.attenzioni"), "ATTENZIONE", attenzioni)}
        {avvisi.length + attenzioni.length === 0 ? <p className="text-sm text-muted-foreground">{t("backstage.cockpit.allarmi.nessuno")}</p> : null}
      </div>
    </section>
  );
}

function PannelloSquadra({ squadra, items, misurato, onApri }: { squadra: Squadra; items: CockpitIndicator[]; misurato: string; onApri: (i: CockpitIndicator) => void }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const p = formaPannello(items);
  return (
    <Pannello titolo={t(`backstage.cockpit.squadre.${squadra}`)} destra={<SegnoForma forma={p.forma} luce={p.luce} />} testId="cockpit-pannello">
      <p className="px-3 pt-2 text-xs text-muted-foreground">{t(`backstage.cockpit.squadraDi.${squadra}`)}</p>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.indicatorId}>
            <button type="button" onClick={() => onApri(i)} data-testid="cockpit-riga" data-codice={i.code} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 px-3 py-2 text-left hover:bg-muted/50">
              <span className="text-sm">{forma.nome(i)}</span>
              <span className="text-right font-mono text-sm tabular-nums">
                {i.value === null
                  ? <span className="text-xs text-muted-foreground">{i.missingReason ? t(`backstage.cockpit.mancanze.${i.missingReason}`) : "—"}</span>
                  : forma.valore(i)}
              </span>
              <SegnoForma forma={formaDi(i)} luce={i.light} piccolo />
              <span className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">{i.value === null ? "" : forma.data(i, misurato)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Pannello>
  );
}

function Interventi({ d }: { d: CockpitTodayResponse }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  return (
    <Pannello titolo={t("backstage.cockpit.interventi.titolo")} destra={<span className={ETICHETTA}>{t("backstage.cockpit.interventi.sottotitolo")}</span>} testId="cockpit-interventi">
      {d.interventions.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">{t("backstage.cockpit.interventi.vuoto")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {d.interventions.map((x) => (
            <li key={x.interventionId} className="space-y-1 px-3 py-2" data-testid="cockpit-intervento">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium">{x.title}</span>
                <StatusPill tone={x.status === "IN_CODA" ? "warning" : "info"}>{t(`backstage.cockpit.interventi.stati.${x.status}`)}</StatusPill>
              </div>
              <p className="text-xs text-muted-foreground">{x.plan}</p>
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>{x.affectsPeople ? t("backstage.cockpit.interventi.toccaPersone") : ""}</span>
                <span className="font-mono tabular-nums">{fmt.data(x.queuedAt ?? x.createdAt)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Pannello>
  );
}

function Mancanti({ d, onApri }: { d: CockpitTodayResponse; onApri: (i: CockpitIndicator) => void }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const righe = d.items.filter((i) => i.value === null);
  const c = (k: string) => t(`backstage.cockpit.mancanti.colonne.${k}`);
  const colonne: DataColumn<CockpitIndicator>[] = [
    { header: c("strumento"), cell: (i) => <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onApri(i)}>{forma.nome(i)}</button> },
    { header: c("squadra"), cell: (i) => t(`backstage.cockpit.squadre.${i.squad}`) },
    { header: c("perche"), cell: (i) => (i.missingReason ? t(`backstage.cockpit.mancanze.${i.missingReason}`) : "—") },
    { header: c("stato"), cell: (i) => <SegnoForma forma="MANCA" luce={i.light} piccolo /> },
  ];
  return (
    <Pannello titolo={t("backstage.cockpit.mancanti.titolo")} destra={<span className={ETICHETTA}>{t("backstage.cockpit.mancanti.sottotitolo")}</span>} testId="cockpit-mancanti">
      <div className="p-3">
        <EntityTable
          isLoading={false}
          isError={false}
          rows={righe}
          rowKey={(i) => i.indicatorId}
          rowTestId="cockpit-mancante"
          columns={colonne}
          caption={t("backstage.cockpit.mancanti.caption", { count: righe.length })}
          originPath="/v1/cockpit/oggi"
          pageSize={50}
          emptyTitle={t("backstage.cockpit.mancanti.nessuno")}
        />
      </div>
    </Pannello>
  );
}

function SchedaStrumento({ i, misurato, interventi, onChiudi }: { i: CockpitIndicator; misurato: string; interventi: CockpitTodayResponse["interventions"]; onChiudi: () => void }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const s = (k: string) => t(`backstage.cockpit.scheda.${k}`);
  const righe: [string, ReactNode][] = [
    [s("valore"), i.value === null ? "—" : forma.valore(i)],
    [s("base"), forma.base(i) ?? "—"],
  ];
  if (i.missingReason) righe.push([s("perche"), t(`backstage.cockpit.mancanze.${i.missingReason}`)]);
  if (i.reference) righe.push([s("riferimento"), i.reference]);
  if (i.value !== null) righe.push([s("dataDato"), forma.data(i, misurato)]);
  righe.push([s("cadenza"), t(`backstage.cockpit.cadenze.${i.cadence}`)]);
  righe.push([s("soglia"), forma.soglia(i, i.threshold)]);
  if (i.threshold?.rationale) righe.push([s("motivazione"), i.threshold.rationale]);
  righe.push([s("fonti"), i.sources]);
  righe.push([s("spia"), <StatusPill key="spia" tone={TONO[i.light]}>{t(`backstage.cockpit.spie.${i.light}`)}</StatusPill>]);
  return (
    <DialogContent className={MODALE.media} data-testid="cockpit-scheda">
      <DialogTitle>{forma.nome(i)}</DialogTitle>
      <DialogDescription>{forma.definizione(i)}</DialogDescription>
      {i.value !== null ? <div className="mt-2"><Barra i={i} /></div> : null}
      <dl className="mt-3 grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        {righe.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {i.light === "AVVISO" || i.light === "ATTENZIONE" ? <RisoluzioneStrumento i={i} interventi={interventi} /> : null}
      <div className="mt-4 flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={onChiudi}>{s("chiudi")}</Button>
      </div>
    </DialogContent>
  );
}

/**
 * Il percorso di risoluzione di una spia non verde (stesso meccanismo degli avvisi di pagina):
 * proponi (l'agente prepara un intervento), conferma (la persona col ruolo giusto), esegui,
 * verifica (lo strumento si ricalcola). Oggi gli interventi preparati si leggono; crearli e
 * confermarli dal pannello è la funzione che manca, e il pannello lo dice.
 */
function RisoluzioneStrumento({ i, interventi }: { i: CockpitIndicator; interventi: CockpitTodayResponse["interventions"] }) {
  const { t } = useTranslation("common");
  const mie = interventi.filter((x) => x.indicatorId === i.indicatorId);
  const passi = [
    { codice: "proponi", titolo: t("risoluzione.passi.proponi"), dettaglio: t("risoluzione.passi.proponiCockpit") },
    { codice: "conferma", titolo: t("risoluzione.passi.conferma"), dettaglio: t("risoluzione.passi.confermaCockpit") },
    { codice: "esegui", titolo: t("risoluzione.passi.esegui"), dettaglio: t("risoluzione.passi.eseguiCockpit") },
    { codice: "verifica", titolo: t("risoluzione.passi.verifica"), dettaglio: t("risoluzione.passi.verificaCockpit") },
  ];
  return (
    <section className="mt-4 grid gap-2 border-t pt-3" data-testid="cockpit-risoluzione">
      <h3 className="text-sm font-semibold">{t("risoluzione.risolvi")}</h3>
      <PassiRisoluzione passi={passi} attuale={mie.length > 0 ? 1 : 0} />
      {mie.length > 0 ? (
        <ul className="grid gap-1 text-sm">
          {mie.map((x) => (
            <li key={x.interventionId} className="rounded-md border px-2 py-1.5"><span className="font-medium">{x.title}</span><span className="block text-xs text-muted-foreground">{x.plan}</span></li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-muted-foreground">{mie.length > 0 ? t("risoluzione.interventoPronto") : t("risoluzione.nessunIntervento")}</p>
      <p className="rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground" data-testid="risoluzione-mancante">{t("risoluzione.mancanteCockpit")}</p>
    </section>
  );
}
