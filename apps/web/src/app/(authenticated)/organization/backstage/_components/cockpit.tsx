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
import { ArrowLeft, RefreshCw } from "lucide-react";
import {
  COCKPIT_SQUAD_VALUES,
  type CockpitIndicator,
  type CockpitLight,
  type CockpitRole,
  type CockpitThreshold,
  type CockpitTodayResponse,
  type CockpitUnitKpi,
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

/** Il cockpit di oggi: quello del Capo HR senza `ghost`, quello del ruolo ghost con il suo codice. */
export function useCockpitOggi(tenantId: string | null, ghost: string | null = null, persona: string | null = null) {
  const parametri = new URLSearchParams();
  if (tenantId) parametri.set("tenantId", tenantId);
  if (ghost) parametri.set("ghost", ghost);
  if (ghost && persona) parametri.set("persona", persona);
  const qs = parametri.toString();
  return useQuery({
    queryKey: [...CHIAVE_COCKPIT, tenantId, ghost, persona],
    queryFn: ({ signal }) => apiFetch<CockpitTodayResponse>(qs ? `/v1/cockpit/oggi?${qs}` : "/v1/cockpit/oggi", { signal }),
    staleTime: 60_000,
  });
}

/**
 * Le squadre del cockpit, nell'ordine del modello (000564), con il nome nella lingua della pagina.
 * Un ruolo senza modello non ha squadre proprie: allora si raggruppano gli strumenti per la squadra
 * in cui il catalogo li mette, nell'ordine delle squadre del Capo HR.
 */
function useSquadre(d: CockpitTodayResponse) {
  const { t, i18n } = useTranslation("admin");
  const inglese = i18n.language.startsWith("en");
  const hr = COCKPIT_SQUAD_VALUES as readonly string[];
  const codici = d.squads.length > 0
    ? d.squads.map((s) => s.code)
    : [...new Set(d.items.map((i) => i.squad))].sort((a, b) => hr.indexOf(a) - hr.indexOf(b));
  const unita = d.ghost?.scoped ?? false;
  return {
    codici,
    nome: (code: string) => {
      const s = d.squads.find((x) => x.code === code);
      if (s) return inglese && s.nameEn ? s.nameEn : s.name;
      return hr.includes(code) ? t(`backstage.cockpit.squadre.${code}`) : code;
    },
    descrizione: (code: string) => (!unita && hr.includes(code) ? t(`backstage.cockpit.squadraDi.${code}`) : t("backstage.cockpit.unita.squadraDi")),
  };
}

type Squadre = ReturnType<typeof useSquadre>;

function formaObiettivo(k: CockpitUnitKpi): Forma {
  if (k.value === null) return "MANCA";
  if (k.light === "AVVISO" || k.light === "ATTENZIONE") return "NEGATIVO";
  if (k.light === "NORMALE") return "POSITIVO";
  return "NEUTRO";
}

/**
 * Le unità di misura degli obiettivi arrivano dai dati del tenant, scritte in italiano: quelle note
 * hanno la loro traduzione, le altre (%, NPS, FTE) si mostrano come sono (collaudo del 13/12/2026).
 */
const UNITA_MISURA: Record<string, string> = {
  "percent": "percentuale",
  "numero": "numero",
  "giorni": "giorni",
  "giorni lavorativi": "giorniLavorativi",
  "giorni di ritardo": "giorniRitardo",
  "euro": "euro",
  "minuti": "minuti",
  "seconds": "secondi",
  "secondi": "secondi",
  "conti deposito per addetto": "contiDepositoAddetto",
  "conti deposito": "contiDeposito",
  "contatti": "contatti",
  "chiamate": "chiamate",
  "punti indice (-100/+100)": "puntiIndice",
  "punti (scala -100/+100)": "puntiScala",
  "punti nps": "puntiNps",
  "rapporto (prodotti/cliente)": "rapportoProdottiCliente",
  "prodotti/cliente": "prodottiCliente",
  "rapporto": "rapporto",
  "pratiche/addetto": "praticheAddetto",
  "pratiche/fte": "praticheFte",
  "euro per 1.000 euro di ricavo": "euroPerMilleRicavi",
  "euro per 1.000 euro di ricavi": "euroPerMilleRicavi",
  "dollari usd": "dollariUsd",
  "valute estere": "valuteEstere",
  "% del valore del portafoglio": "percentualePortafoglio",
  "equivalenti a tempo pieno": "equivalentiTempoPieno",
  "ore": "ore",
  "rapine per 100 filiali": "rapinePer100Filiali",
  "test case": "testCase",
  "richieste": "richieste",
  "difetti per kloc": "difettiPerKloc",
  "richieste di break/fix": "richiesteBreakFix",
  "settimane": "settimane",
  "richieste payroll": "richiestePayroll",
  "ordini/fte": "ordiniFte",
};

/** Un obiettivo da mantenere dentro una forchetta dichiarata, con i due estremi. */
const forchetta = (k: CockpitUnitKpi) => k.polarity === "TARGET_RANGE" && k.minimum !== null && k.stretch !== null;

/** Le funzioni di messa in forma di un obiettivo di business: il numero con la sua unità, il mese della misura. */
function useFormaObiettivo() {
  const { t, i18n } = useTranslation("admin");
  const fmt = useFormat();
  const inglese = i18n.language.startsWith("en");
  const unitaDi = (u: string) => {
    const chiave = UNITA_MISURA[u.toLowerCase()];
    return chiave ? t(`backstage.cockpit.unitaMisura.${chiave}`) : u;
  };
  const numero = (k: CockpitUnitKpi, v: number) => (k.unit?.trim() ? `${fmt.numero(v, 2)} ${unitaDi(k.unit.trim())}` : fmt.numero(v, 2));
  const mese = (p: string) => {
    const d = new Date(`${p}-01T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? p : new Intl.DateTimeFormat(inglese ? "en-GB" : "it-IT", { month: "short", year: "numeric", timeZone: "UTC" }).format(d);
  };
  return {
    numero,
    mese,
    nome: (k: CockpitUnitKpi) => (inglese && k.nameEn ? k.nameEn : k.name),
    valore: (k: CockpitUnitKpi) => (k.value === null ? null : numero(k, k.value)),
    obiettivo: (k: CockpitUnitKpi) => [
      t("backstage.cockpit.unita.obiettivo", { valore: numero(k, k.target) }),
      // un obiettivo da mantenere ha una forchetta, minimo e massimo insieme (collaudo del 13/12/2026)
      forchetta(k)
        ? t("backstage.cockpit.unita.forchetta", {
            da: numero(k, Math.min(k.minimum ?? 0, k.stretch ?? 0)), a: numero(k, Math.max(k.minimum ?? 0, k.stretch ?? 0)),
          })
        // per chi deve scendere la soglia accettabile è un tetto, non un minimo
        : k.minimum !== null
        ? t(k.polarity === "LOWER_IS_BETTER" ? "backstage.cockpit.unita.massimo" : "backstage.cockpit.unita.minimo", { valore: numero(k, k.minimum) })
        : null,
    ].filter(Boolean).join(" · "),
    misura: (k: CockpitUnitKpi) => (k.measuredPeriod ? t("backstage.cockpit.unita.misuraDi", { mese: mese(k.measuredPeriod) }) : ""),
    mancanza: (k: CockpitUnitKpi) => (k.missingReason ? t(`backstage.cockpit.mancanze.${k.missingReason}`) : "—"),
  };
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

/** Una riga dell'elenco degli allarmi: uno strumento o un obiettivo di business, con la sua spia. */
type RigaAllarme = { chiave: string; luce: "AVVISO" | "ATTENZIONE"; testo: ReactNode; squadra: string; quando: string; apri: () => void };

export function CockpitOggi({ tenantId, cliente, ruolo = null, onTorna }: {
  tenantId: string | null;
  cliente: string;
  /** Il ruolo ghost scelto nell'elenco dei cockpit; null per il cockpit del Capo HR. */
  ruolo?: CockpitRole | null;
  onTorna?: () => void;
}) {
  const { t } = useTranslation("admin");
  // «come lo vede» (C5): la persona che tiene il ruolo; null = tutto il ruolo
  const [persona, setPersona] = useState<string | null>(null);
  const q = useCockpitOggi(tenantId, ruolo?.ghostCode ?? null, persona);
  const [aperto, setAperto] = useState<CockpitIndicator | null>(null);
  const [obiettivoAperto, setObiettivoAperto] = useState<CockpitUnitKpi | null>(null);
  const allarmiRef = useRef<HTMLElement>(null);

  if (q.isLoading) {
    return <div data-testid="cockpit-caricamento"><LavoroInCorso attivo titolo={t("backstage.cockpit.caricamento")} /></div>;
  }
  if (q.isError || !q.data) {
    return <StatoErrore errore={q.error} titolo={t("backstage.cockpit.errore")} testId="cockpit-errore" onRiprova={() => void q.refetch()} />;
  }
  return (
    <CockpitVista
      d={q.data}
      cliente={cliente}
      ruolo={ruolo}
      aggiornando={q.isFetching}
      onAggiorna={() => void q.refetch()}
      onTorna={onTorna}
      onPersona={setPersona}
      onApri={setAperto}
      onApriObiettivo={setObiettivoAperto}
      allarmiRef={allarmiRef}
    >
      <Dialog open={aperto !== null} onOpenChange={(o) => { if (!o) setAperto(null); }}>
        {aperto ? <SchedaStrumento i={aperto} misurato={q.data.computedAt} interventi={q.data.interventions} onChiudi={() => setAperto(null)} /> : null}
      </Dialog>
      <Dialog open={obiettivoAperto !== null} onOpenChange={(o) => { if (!o) setObiettivoAperto(null); }}>
        {obiettivoAperto ? <SchedaObiettivo k={obiettivoAperto} onChiudi={() => setObiettivoAperto(null)} /> : null}
      </Dialog>
    </CockpitVista>
  );
}

function CockpitVista({ d, cliente, ruolo, aggiornando, onAggiorna, onTorna, onPersona, onApri, onApriObiettivo, allarmiRef, children }: {
  d: CockpitTodayResponse;
  cliente: string;
  ruolo: CockpitRole | null;
  aggiornando: boolean;
  onAggiorna: () => void;
  onTorna: (() => void) | undefined;
  onPersona: (userId: string | null) => void;
  onApri: (i: CockpitIndicator) => void;
  onApriObiettivo: (k: CockpitUnitKpi) => void;
  allarmiRef: React.RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation("admin");
  const fmt = useFormat();
  const forma = useForma();
  const fo = useFormaObiettivo();
  const squadre = useSquadre(d);
  const g = d.ghost;
  const diUnita = g?.scoped ?? false;
  const inglese = i18n.language.startsWith("en");
  const modello = ruolo ? (inglese ? ruolo.modelNameEn ?? ruolo.modelName : ruolo.modelName) : null;

  const righe: RigaAllarme[] = [
    ...d.items.filter((i): i is CockpitIndicator & { light: "AVVISO" | "ATTENZIONE" } => i.light === "AVVISO" || i.light === "ATTENZIONE").map((i) => ({
      chiave: i.indicatorId,
      luce: i.light,
      testo: <>{forma.nome(i)}: <span className="font-mono tabular-nums">{forma.valore(i)}</span>{forma.base(i) ? <span className="text-muted-foreground"> ({forma.base(i)})</span> : null}</>,
      squadra: squadre.nome(i.squad),
      quando: fmt.data(i.dataAsOf ?? d.computedAt),
      apri: () => onApri(i),
    })),
    ...d.unitKpis.filter((k): k is CockpitUnitKpi & { light: "AVVISO" | "ATTENZIONE" } => k.light === "AVVISO" || k.light === "ATTENZIONE").map((k) => ({
      chiave: k.targetId,
      luce: k.light,
      testo: <>{fo.nome(k)}: <span className="font-mono tabular-nums">{fo.valore(k)}</span><span className="text-muted-foreground"> ({fo.obiettivo(k)})</span></>,
      squadra: squadre.nome(k.squad),
      quando: k.measuredPeriod ? fo.mese(k.measuredPeriod) : "",
      apri: () => onApriObiettivo(k),
    })),
  ];
  const avvisi = righe.filter((r) => r.luce === "AVVISO");
  const attenzioni = righe.filter((r) => r.luce === "ATTENZIONE");
  const vaiAgliAllarmi = () => allarmiRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const inProva = !g || g.deploymentStatus !== "APPROVATO";

  return (
    <div className="space-y-3" data-testid="cockpit" data-ghost={g?.ghostCode ?? ""}>
      {/* intestazione: chi è, le spie maestre, la vista, la freschezza del dato */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border bg-card p-3">
        <div className="min-w-0 flex-[1_1_18rem] space-y-1">
          {onTorna ? (
            <Button type="button" variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-xs" onClick={onTorna} data-testid="cockpit-torna">
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />{t("backstage.cockpit.unita.torna")}
            </Button>
          ) : null}
          <h2 className="text-lg font-bold tracking-wide" data-testid="cockpit-titolo">
            {g && ruolo ? t("backstage.cockpit.unita.titolo", { ruolo: g.ghostName }) : t("backstage.cockpit.titolo")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {g && ruolo
              ? t("backstage.cockpit.unita.sottotitolo", { modello: modello ?? t("backstage.cockpitRuoli.nessunModello"), unita: fmt.numero(g.unitCount), cliente })
              : t("backstage.cockpit.sottotitolo", { cliente })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {g && ruolo ? <StatusPill tone={STATO_TONO[g.deploymentStatus]}>{t(`backstage.cockpitRuoli.stati.${g.deploymentStatus}`)}</StatusPill> : null}
            {inProva ? (
              <span className="inline-block rounded border border-dashed border-amber-600 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400" data-testid="cockpit-prova">
                {t("backstage.cockpit.prova")}
              </span>
            ) : null}
          </div>
          {g && g.modelCode === null ? <p className="text-xs text-muted-foreground" data-testid="cockpit-senza-modello">{t("backstage.cockpit.unita.senzaModello")}</p> : null}
          {g && ruolo && diUnita && g.holders.length > 0 ? (
            <label className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className={ETICHETTA}>{t("backstage.cockpit.comeLoVede.etichetta")}</span>
              <select
                className="max-w-full rounded-control border border-border bg-card px-2 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={g.viewedAs?.userId ?? ""}
                onChange={(e) => onPersona(e.target.value === "" ? null : e.target.value)}
                disabled={aggiornando}
                data-testid="cockpit-come-lo-vede"
              >
                <option value="">{t("backstage.cockpit.comeLoVede.tutto", { count: g.holders.length })}</option>
                {g.holders.map((h) => <option key={h.userId} value={h.userId}>{`${h.name} · ${h.unitName}`}</option>)}
              </select>
            </label>
          ) : null}
          {g?.viewedAs ? <p className="text-xs text-muted-foreground" data-testid="cockpit-visto-da">{t("backstage.cockpit.comeLoVede.nota", { persona: g.viewedAs.name, unita: g.viewedAs.unitName })}</p> : null}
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
        <Button type="button" variant="outline" size="sm" onClick={onAggiorna} disabled={aggiornando} data-testid="cockpit-aggiorna">
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${aggiornando ? "animate-spin" : ""}`} />
          {aggiornando ? t("backstage.cockpit.aggiornando") : t("backstage.cockpit.aggiorna")}
        </Button>
      </header>

      <Striscia d={d} />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <ParametriDiVolo d={d} onApri={onApri} onApriObiettivo={onApriObiettivo} />
        <Allarmi ref={allarmiRef} avvisi={avvisi} attenzioni={attenzioni} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {squadre.codici.map((sq) => (
          <PannelloSquadra
            key={sq}
            codice={sq}
            squadre={squadre}
            items={d.items.filter((i) => i.squad === sq)}
            obiettivi={d.unitKpis.filter((k) => k.squad === sq)}
            misurato={d.computedAt}
            onApri={onApri}
            onApriObiettivo={onApriObiettivo}
          />
        ))}
        <Interventi d={d} />
      </div>

      <Mancanti d={d} squadre={squadre} onApri={onApri} />

      <p className="text-xs text-muted-foreground">{diUnita ? t("backstage.cockpit.unita.nota", { cliente }) : t("backstage.cockpit.nota", { cliente })}</p>

      {children}
    </div>
  );
}

const STATO_TONO: Record<NonNullable<CockpitTodayResponse["ghost"]>["deploymentStatus"], StatusTone> = {
  DA_PREPARARE: "neutral",
  PROTOTIPO: "info",
  IN_PROVA: "warning",
  APPROVATO: "success",
};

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

function ParametriDiVolo({ d, onApri, onApriObiettivo }: { d: CockpitTodayResponse; onApri: (i: CockpitIndicator) => void; onApriObiettivo: (k: CockpitUnitKpi) => void }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const fo = useFormaObiettivo();
  const principali = d.items.filter((i) => i.isPrimary);
  // gli obiettivi di business che l'aggancio del tenant ha fatto parametri di volo vengono per primi
  const obiettivi = d.unitKpis.filter((k) => k.isPrimary);
  const tutteApprovate = principali.every((i) => i.threshold?.status === "APPROVATA");
  return (
    <Pannello
      titolo={t("backstage.cockpit.volo.titolo")}
      destra={<span className={ETICHETTA}>{t(tutteApprovate ? "backstage.cockpit.volo.approvate" : "backstage.cockpit.volo.proposte")}</span>}
    >
      <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3" data-testid="cockpit-principali">
        {obiettivi.map((k) => (
          <button
            key={k.targetId}
            type="button"
            onClick={() => onApriObiettivo(k)}
            data-testid="cockpit-obiettivo-principale"
            data-codice={k.kpiCode}
            className="grid content-start gap-1.5 bg-card p-3 text-left hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{fo.nome(k)}</span>
              <SegnoForma forma={formaObiettivo(k)} luce={k.light} />
            </span>
            {k.value === null
              ? <span className="text-sm text-muted-foreground">{fo.mancanza(k)}</span>
              : <span className="font-mono text-3xl leading-tight tabular-nums">{fo.valore(k)}</span>}
            <span className="text-xs text-muted-foreground">{fo.obiettivo(k)}</span>
            <span className="text-xs text-muted-foreground">{[k.positionTitle, fo.misura(k)].filter(Boolean).join(" · ")}</span>
          </button>
        ))}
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

function Allarmi({ ref, avvisi, attenzioni }: { ref: React.Ref<HTMLElement>; avvisi: RigaAllarme[]; attenzioni: RigaAllarme[] }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const gruppo = (titolo: string, luce: "AVVISO" | "ATTENZIONE", righe: RigaAllarme[]) => (righe.length === 0 ? null : (
    <div className="space-y-1">
      <div className={ETICHETTA}>{titolo}</div>
      <ul className="space-y-1">
        {righe.map((r) => (
          <li key={r.chiave}>
            <button type="button" onClick={r.apri} data-testid="cockpit-allarme" className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded px-1 py-1 text-left hover:bg-muted/50">
              <span className={`rounded-sm px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${luce === "AVVISO" ? "bg-red-600 text-white" : "border border-amber-600 text-amber-700 dark:text-amber-400"}`}>
                {t(`backstage.cockpit.maestre.${luce}`)}
              </span>
              <span className="min-w-0">
                <span className="block text-sm">{r.testo}</span>
                <span className="block text-xs text-muted-foreground">{r.squadra}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{r.quando}</span>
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

function PannelloSquadra({ codice, squadre, items, obiettivi, misurato, onApri, onApriObiettivo }: {
  codice: string;
  squadre: Squadre;
  items: CockpitIndicator[];
  obiettivi: CockpitUnitKpi[];
  misurato: string;
  onApri: (i: CockpitIndicator) => void;
  onApriObiettivo: (k: CockpitUnitKpi) => void;
}) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const fo = useFormaObiettivo();
  // la forma del pannello guarda anche gli obiettivi: la loro spia vale quanto quella di uno strumento
  const p = formaPannello([...items, ...obiettivi.map((k) => ({ light: k.light, value: k.value }) as CockpitIndicator)]);
  const vuoto = items.length + obiettivi.length === 0;
  return (
    <Pannello titolo={squadre.nome(codice)} destra={<SegnoForma forma={p.forma} luce={p.luce} />} testId="cockpit-pannello">
      <p className="px-3 pt-2 text-xs text-muted-foreground">{squadre.descrizione(codice)}</p>
      <ul className="divide-y divide-border" data-squadra={codice}>
        {obiettivi.map((k) => (
          <li key={k.targetId}>
            <button type="button" onClick={() => onApriObiettivo(k)} data-testid="cockpit-obiettivo" data-codice={k.kpiCode} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 px-3 py-2 text-left hover:bg-muted/50">
              <span className="text-sm">{fo.nome(k)}</span>
              <span className="text-right font-mono text-sm tabular-nums">
                {k.value === null ? <span className="text-xs text-muted-foreground">{fo.mancanza(k)}</span> : fo.valore(k)}
              </span>
              <span className="flex flex-wrap items-center gap-x-2">
                <SegnoForma forma={formaObiettivo(k)} luce={k.light} piccolo />
                <span className="text-[11px] text-muted-foreground">{fo.obiettivo(k)}</span>
              </span>
              <span className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">{k.measuredPeriod ? fo.mese(k.measuredPeriod) : ""}</span>
            </button>
          </li>
        ))}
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
      {vuoto ? <p className="px-3 pb-3 text-sm text-muted-foreground">{t("backstage.cockpit.unita.obiettiviVuoti")}</p> : null}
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

function Mancanti({ d, squadre, onApri }: { d: CockpitTodayResponse; squadre: Squadre; onApri: (i: CockpitIndicator) => void }) {
  const { t } = useTranslation("admin");
  const forma = useForma();
  const righe = d.items.filter((i) => i.value === null);
  const c = (k: string) => t(`backstage.cockpit.mancanti.colonne.${k}`);
  const colonne: DataColumn<CockpitIndicator>[] = [
    { header: c("strumento"), cell: (i) => <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onApri(i)}>{forma.nome(i)}</button> },
    { header: c("squadra"), cell: (i) => squadre.nome(i.squad) },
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

/** La scheda di un obiettivo di business: chi lo porta, il traguardo, l'ultima misura e la storia dei 12 mesi. */
function SchedaObiettivo({ k, onChiudi }: { k: CockpitUnitKpi; onChiudi: () => void }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const fo = useFormaObiettivo();
  const s = (x: string) => t(`backstage.cockpit.scheda.${x}`);
  const u = (x: string, o?: Record<string, unknown>) => t(`backstage.cockpit.unita.${x}`, o);
  const traguardo = [fo.obiettivo(k), k.stretch !== null && !forchetta(k) ? u("stretch", { valore: fo.numero(k, k.stretch) }) : null].filter(Boolean).join(" · ");
  const righe: [string, ReactNode][] = [
    [s("valore"), k.value === null ? "—" : fo.valore(k)],
    [t("backstage.cockpit.unita.scheda"), traguardo],
    [u("periodo"), `${fmt.data(k.periodStart)} – ${fmt.data(k.periodEnd)}`],
    [u("posizione", { posizione: "" }).replace(/:\s*$/, ""), k.positionTitle],
  ];
  if (k.unitName) righe.push([u("unitaOrg"), k.unitName]);
  if (k.missingReason) righe.push([s("perche"), fo.mancanza(k)]);
  if (k.measuredPeriod) righe.push([s("dataDato"), fo.mese(k.measuredPeriod)]);
  righe.push([s("spia"), <StatusPill key="spia" tone={TONO[k.light]}>{t(`backstage.cockpit.spie.${k.light}`)}</StatusPill>]);
  return (
    <DialogContent className={MODALE.media} data-testid="cockpit-scheda-obiettivo">
      <DialogTitle>{fo.nome(k)}</DialogTitle>
      <DialogDescription>{u("posizione", { posizione: k.positionTitle })}</DialogDescription>
      <dl className="mt-3 grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        {righe.map(([x, v]) => (
          <div key={x} className="contents">
            <dt className="text-muted-foreground">{x}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-4 space-y-1 border-t pt-3">
        <h3 className="text-sm font-semibold">{u("storia")}</h3>
        {k.history.length === 0 ? <p className="text-xs text-muted-foreground">{u("storiaVuota")}</p> : (
          <ol className="grid grid-cols-3 gap-x-4 gap-y-1 text-xs sm:grid-cols-4" data-testid="cockpit-obiettivo-storia">
            {k.history.map((h) => (
              <li key={h.period} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{fo.mese(h.period)}</span>
                <span className="font-mono tabular-nums">{fo.numero(k, h.value)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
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
