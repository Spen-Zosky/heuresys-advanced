"use client";

/**
 * La tavola della successione (giro 3, voce G3-13, vista 3; bozza scelta da Enzo il 14/12/2026).
 *
 * Chi copre i posti che contano quando si liberano, e che cosa succede a catena. Nella tavola solo
 * conteggi per prontezza dichiarata dalla Direzione Risorse Umane; la prontezza calcolata resta
 * spenta finché non supera il confronto cieco. Il perimetro lo decide l'API
 * (`/v1/successione/tavola`): il mandato HR vede l'azienda, chi guida una struttura le sue unità.
 *
 * Ogni dato si apre (Enzo, 19/12/2026): i riquadri filtrano la tavola; unità e posizioni aprono la
 * scheda rapida o il dettaglio del posto; i conteggi e lo stato aprono il dettaglio del posto, con i
 * candidati e il posto che lascerebbero (`components/successione/dettaglio-posto.tsx`).
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { RigaTavola, TavolaSuccessione } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import { StatusPill } from "@/components/status-pill";
import { MaskedCell } from "@/components/masked-cell";
import { Riferimento } from "@/components/scheda-rapida";
import { ApriPosto, DettaglioPostoProvider, useDettaglioPosto, type PassoPosto } from "@/components/successione/dettaglio-posto";

type Perimetro = "tutto" | "vertice";
type Filtro = "tutte" | "critiche" | "critiche-pronte" | "critiche-non-pronte" | "critiche-entro-anno" | "alta-senza" | "buchi" | "senza";

const FILTRI: Record<Filtro, (r: RigaTavola) => boolean> = {
  tutte: () => true,
  critiche: (r) => r.criticality === "REGISTRO",
  "critiche-pronte": (r) => r.criticality === "REGISTRO" && (r.readyNow ?? 0) > 0,
  "critiche-non-pronte": (r) => r.criticality === "REGISTRO" && r.readyNow === 0,
  "critiche-entro-anno": (r) => r.criticality === "REGISTRO" && (r.withinYear ?? 0) > 0,
  "alta-senza": (r) => r.criticality === "HIGH" && r.candidates === 0,
  buchi: (r) => (r.chainGaps ?? 0) > 0,
  senza: (r) => r.candidates === 0,
};

/** Una riga della tavola mostrata: una posizione, oppure più posti uguali senza candidati. */
interface Riga {
  chiave: string;
  unita: string;
  posizione: string;
  riga: RigaTavola;
  posti: number;
  /** Le posizioni raggruppate nella riga (una sola se la riga non è un gruppo). */
  membri: RigaTavola[];
}

/** Il passo della cascata che una riga apre: il suo posto, o l'elenco dei posti del gruppo. */
function passoDi(r: Riga): PassoPosto {
  return r.posti > 1
    ? { tipo: "gruppo", titolo: `${r.posizione} · ${r.unita}`, righe: r.membri }
    : { tipo: "posto", id: r.riga.positionId, titolo: r.posizione };
}

/**
 * I posti senza candidati con lo stesso titolo nello stesso tipo di unità (le filiali, le
 * direzioni) diventano una riga sola con il numero dei posti: dieci righe uguali non dicono di
 * più di una.
 */
function raggruppa(items: RigaTavola[], t: TFunction): Riga[] {
  const out: Riga[] = [];
  const gruppi = new Map<string, Riga>();
  for (const r of items) {
    if (r.candidates > 0 || r.hasPlan) {
      out.push({ chiave: r.positionId, unita: r.unitName ?? "—", posizione: r.positionTitle, riga: r, posti: 1, membri: [r] });
      continue;
    }
    const k = `${r.unitType ?? ""}|${r.positionTitle}|${r.criticality ?? ""}`;
    const g = gruppi.get(k);
    if (g) {
      g.posti += 1;
      g.membri.push(r);
      continue;
    }
    const nuova: Riga = { chiave: k, unita: r.unitName ?? "—", posizione: r.positionTitle, riga: r, posti: 1, membri: [r] };
    gruppi.set(k, nuova);
    out.push(nuova);
  }
  for (const g of gruppi.values()) {
    if (g.posti > 1) g.unita = t("successione.tavola.unitaRaggruppate", { tipo: t(`successione.tipiUnita.${g.riga.unitType ?? "ALTRO"}`, { defaultValue: t("successione.tipiUnita.ALTRO") }), n: g.posti });
  }
  return out;
}

function stato(r: Riga, t: TFunction): { testo: string; tono: "success" | "warning" | "danger" | "neutral" } {
  const x = r.riga;
  if (x.candidates === 0) {
    return { testo: r.posti > 1 ? t("successione.stato.senzaPianoPosti", { n: r.posti }) : t("successione.stato.senzaPiano"), tono: "danger" };
  }
  // La prontezza trattenuta (`masked`) non si legge come «nessuno pronto»: si dice solo che i candidati ci sono.
  if (x.readyNow === undefined || x.withinYear === undefined || x.chainGaps === undefined) return { testo: t("successione.stato.conCandidati"), tono: "neutral" };
  if (x.chainGaps > 0) return { testo: t("successione.stato.buchi", { count: x.chainGaps }), tono: "warning" };
  if (x.readyNow > 0) return { testo: t("successione.stato.coperto"), tono: "success" };
  if (x.withinYear > 0) return { testo: t("successione.stato.nessunoOra"), tono: "warning" };
  return { testo: t("successione.stato.nessunoAnno"), tono: "warning" };
}

/** Un riquadro che, al clic, mostra nella tavola le righe che conta. */
function Riquadro({ titolo, valore, nota, testId, acceso, onApri, aiuto }: {
  titolo: string; valore: ReactNode; nota: string; testId: string; acceso: boolean; onApri: () => void; aiuto: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={acceso}
      title={aiuto}
      onClick={onApri}
      className={`rounded-card border bg-card p-4 text-left shadow-card transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${acceso ? "border-primary" : "border-border"}`}
    >
      <p className="text-xs text-muted-foreground">{titolo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{valore}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>
    </button>
  );
}

export function TavolaSuccessioneVista() {
  return (
    <DettaglioPostoProvider>
      <Tavola />
    </DettaglioPostoProvider>
  );
}

function Tavola() {
  const dettaglio = useDettaglioPosto();
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const [perimetro, setPerimetro] = useState<Perimetro>("tutto");
  const [filtro, setFiltro] = useState<Filtro>("tutte");
  const q = useQuery({
    queryKey: ["successione", "tavola", perimetro],
    queryFn: () => apiFetch<TavolaSuccessione>(`/v1/successione/tavola?perimetro=${perimetro}`),
  });
  const righe = useMemo(() => {
    const items = (q.data?.items ?? []).filter(FILTRI[filtro]);
    return raggruppa(items, t);
  }, [q.data, filtro, t]);

  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} onRiprova={() => void q.refetch()} />;
  const d = q.data;
  if (!d) return null;
  const s = d.summary;
  const n = (v: number) => fmt.numero(v);
  const trattenuta = s.criticalReadyNow === undefined;
  const nm = (v: number | undefined) => (v === undefined ? <MaskedCell /> : n(v));
  const crit = (c: RigaTavola["criticality"]) =>
    c === null ? "—" : t(`successione.criticita.${c}`);

  // Il primo passo segue il calendario dell'anno: prima della revisione retributiva si rivedono le
  // prontezze dei posti critici senza un pronto ora e di quelli con un buco a catena.
  const mostra = (f: Filtro) => {
    setFiltro((x) => (x === f ? "tutte" : f));
    document.querySelector("[data-testid='successione-tavola-righe']")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const daRivedere = d.items.filter((r) => r.criticality === "REGISTRO" && (r.readyNow === 0 || (r.chainGaps ?? 0) > 0)).length;

  return (
    <div data-testid="successione-tavola" className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Riquadro testId="successione-critiche" acceso={filtro === "critiche"} onApri={() => mostra("critiche")} aiuto={t("successione.riquadri.aiuto")}
          titolo={t("successione.riquadri.critiche")} valore={n(s.critical)}
          nota={s.critical > 0 && s.criticalWithPlan === s.critical ? t("successione.riquadri.tutteConPiano") : t("successione.riquadri.conPiano", { n: n(s.criticalWithPlan) })} />
        <Riquadro testId="successione-pronti-ora" acceso={filtro === "critiche-pronte"} onApri={() => { if (!trattenuta) mostra("critiche-pronte"); }} aiuto={t("successione.riquadri.aiuto")}
          titolo={t("successione.riquadri.prontiOra")} valore={nm(s.criticalReadyNow)}
          nota={t("successione.riquadri.su", { n: n(s.critical) })} />
        <Riquadro testId="successione-entro-anno" acceso={filtro === "critiche-entro-anno"} onApri={() => { if (!trattenuta) mostra("critiche-entro-anno"); }} aiuto={t("successione.riquadri.aiuto")}
          titolo={t("successione.riquadri.entroAnno")} valore={nm(s.criticalWithinYear)}
          nota={t("successione.riquadri.su", { n: n(s.critical) })} />
        <Riquadro testId="successione-alta-scoperte" acceso={filtro === "alta-senza"} onApri={() => mostra("alta-senza")} aiuto={t("successione.riquadri.aiuto")}
          titolo={t("successione.riquadri.altaScoperte")} valore={n(s.highWithoutCandidates)}
          nota={t("successione.riquadri.diFiliale", { n: n(s.highWithoutCandidatesBranch) })} />
        <Riquadro testId="successione-buchi" acceso={filtro === "buchi"} onApri={() => { if (!trattenuta) mostra("buchi"); }} aiuto={t("successione.riquadri.aiuto")}
          titolo={t("successione.riquadri.buchi")} valore={nm(s.chainGaps)}
          nota={t("successione.riquadri.buchiNota")} />
      </div>

      <section className="rounded-card border border-border bg-card p-4 shadow-card" data-testid="successione-tavola-righe">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-medium text-foreground">{t("successione.tavola.titolo")}</h2>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t("successione.tavola.vista")}
            <select
              data-testid="successione-perimetro"
              value={perimetro}
              onChange={(e) => setPerimetro(e.target.value as Perimetro)}
              className="rounded-control border border-border bg-card px-2 py-1 text-xs text-foreground"
            >
              <option value="tutto">{d.scope === "TENANT" ? t("successione.tavola.vistaHr") : t("successione.tavola.vistaUnita")}</option>
              <option value="vertice">{t("successione.tavola.vistaVertice")}</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t("successione.tavola.filtro")}
            <select
              data-testid="successione-filtro"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as Filtro)}
              className="rounded-control border border-border bg-card px-2 py-1 text-xs text-foreground"
            >
              <option value="tutte">{t("successione.tavola.filtroTutte")}</option>
              <option value="critiche">{t("successione.tavola.filtroCritiche")}</option>
              {trattenuta ? null : <option value="critiche-pronte">{t("successione.tavola.filtroCritichePronte")}</option>}
              {trattenuta ? null : <option value="critiche-non-pronte">{t("successione.tavola.filtroCriticheNonPronte")}</option>}
              {trattenuta ? null : <option value="critiche-entro-anno">{t("successione.tavola.filtroCriticheEntroAnno")}</option>}
              <option value="alta-senza">{t("successione.tavola.filtroAltaSenza")}</option>
              {trattenuta ? null : <option value="buchi">{t("successione.tavola.filtroBuchi")}</option>}
              <option value="senza">{t("successione.tavola.filtroSenza")}</option>
            </select>
          </label>
        </div>
        <p className="mb-3 text-xs text-muted-foreground" data-testid="successione-prontezza-dichiarata">
          {d.al ? t("successione.tavola.prontezzaAl", { data: fmt.data(d.al) }) : t("successione.tavola.prontezzaMai")}
        </p>
        {righe.length === 0 ? (
          <StatoVuoto compatto titolo={t("successione.tavola.vuota")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("successione.tavola.titolo")}</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">{t("successione.col.unita")}</th>
                  <th className="py-2 pr-3 font-medium">{t("successione.col.posizione")}</th>
                  <th className="py-2 pr-3 font-medium">{t("successione.col.criticita")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("successione.col.candidati")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("successione.col.prontiOra")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("successione.col.entroAnno")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("successione.col.buchi")}</th>
                  <th className="py-2 font-medium">{t("successione.col.stato")}</th>
                </tr>
              </thead>
              <tbody>
                {righe.map((r) => {
                  const st = stato(r, t);
                  const passo = passoDi(r);
                  const numero = (v: number | undefined, id: string) => v === undefined ? <MaskedCell /> : (
                    <ApriPosto passo={passo} testId={id} className="tabular-nums text-primary">{n(v)}</ApriPosto>
                  );
                  return (
                    <tr key={r.chiave} data-testid="successione-riga" tabIndex={0} title={t("successione.tavola.apriRiga")}
                      // Clic o doppio clic in un punto qualunque della riga apre il dettaglio (Enzo, 19/12/2026);
                      // i collegamenti dentro la riga fermano l'evento e aprono ciò che nominano.
                      onClick={() => dettaglio?.apri(passo)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dettaglio?.apri(passo); } }}
                      className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                      <td className="py-2 pr-3 text-muted-foreground">
                        {r.posti === 1 && r.riga.unitId
                          ? <Riferimento tipo="unita" id={r.riga.unitId}>{r.unita}</Riferimento>
                          : <ApriPosto passo={passo} testId="successione-apri-gruppo" className="text-primary">{r.unita}</ApriPosto>}
                      </td>
                      <td className="py-2 pr-3">
                        <ApriPosto passo={passo} testId="successione-apri-posto" className="font-medium text-primary">{r.posizione}</ApriPosto>
                      </td>
                      <td className="py-2 pr-3 text-foreground">{crit(r.riga.criticality)}</td>
                      <td className="py-2 pr-3 text-right">{numero(r.riga.candidates, "successione-apri-candidati")}</td>
                      <td className="py-2 pr-3 text-right">{numero(r.riga.readyNow, "successione-apri-pronti")}</td>
                      <td className="py-2 pr-3 text-right">{numero(r.riga.withinYear, "successione-apri-anno")}</td>
                      <td className="py-2 pr-3 text-right">{numero(r.riga.chainGaps, "successione-apri-buchi")}</td>
                      <td className="py-2">
                        <ApriPosto passo={passo} testId="successione-apri-stato" className="no-underline">
                          <StatusPill tone={st.tono}>{st.testo}</StatusPill>
                        </ApriPosto>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">{t("successione.tavola.legenda")}</p>
      </section>

      {trattenuta ? null : (
      <section className="rounded-card border border-border bg-card p-4 shadow-card" data-testid="successione-primo-passo">
        <h2 className="text-sm font-medium text-foreground">{t("successione.primoPasso.titolo")}</h2>
        <p className="mt-1 text-sm text-foreground">
          {s.critical === 0
            ? t("successione.primoPasso.nessunaCritica")
            : daRivedere > 0
              ? t("successione.primoPasso.rivedi", { n: n(daRivedere), critiche: n(s.critical) })
              : t("successione.primoPasso.tuttoCoperto")}
        </p>
      </section>
      )}
    </div>
  );
}
