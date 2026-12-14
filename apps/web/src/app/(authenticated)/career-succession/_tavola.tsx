"use client";

/**
 * La tavola della successione (giro 3, voce G3-13, vista 3; bozza scelta da Enzo il 14/12/2026).
 *
 * Chi copre i posti che contano quando si liberano, e che cosa succede a catena. Solo conteggi per
 * prontezza dichiarata dalla Direzione Risorse Umane: nessun nome di candidato, e la prontezza
 * calcolata resta spenta finché non supera il confronto cieco. Il perimetro lo decide l'API
 * (`/v1/successione/tavola`): il mandato HR vede l'azienda, chi guida una struttura le sue unità.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { RigaTavola, TavolaSuccessione } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import { StatusPill } from "@/components/status-pill";

type Perimetro = "tutto" | "vertice";
type Filtro = "tutte" | "critiche" | "senza";

/** Una riga della tavola mostrata: una posizione, oppure più posti uguali senza candidati. */
interface Riga {
  chiave: string;
  unita: string;
  posizione: string;
  riga: RigaTavola;
  posti: number;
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
      out.push({ chiave: r.positionId, unita: r.unitName ?? "—", posizione: r.positionTitle, riga: r, posti: 1 });
      continue;
    }
    const k = `${r.unitType ?? ""}|${r.positionTitle}|${r.criticality ?? ""}`;
    const g = gruppi.get(k);
    if (g) {
      g.posti += 1;
      continue;
    }
    const nuova: Riga = { chiave: k, unita: r.unitName ?? "—", posizione: r.positionTitle, riga: r, posti: 1 };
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
  if (x.chainGaps > 0) return { testo: t("successione.stato.buchi", { count: x.chainGaps }), tono: "warning" };
  if (x.readyNow > 0) return { testo: t("successione.stato.coperto"), tono: "success" };
  if (x.withinYear > 0) return { testo: t("successione.stato.nessunoOra"), tono: "warning" };
  return { testo: t("successione.stato.nessunoAnno"), tono: "warning" };
}

function Riquadro({ titolo, valore, nota, testId }: { titolo: string; valore: string; nota: string; testId: string }) {
  return (
    <div data-testid={testId} className="rounded-card border border-border bg-card p-4 shadow-card">
      <p className="text-xs text-muted-foreground">{titolo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{valore}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>
    </div>
  );
}

export function TavolaSuccessioneVista() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const [perimetro, setPerimetro] = useState<Perimetro>("tutto");
  const [filtro, setFiltro] = useState<Filtro>("tutte");
  const q = useQuery({
    queryKey: ["successione", "tavola", perimetro],
    queryFn: () => apiFetch<TavolaSuccessione>(`/v1/successione/tavola?perimetro=${perimetro}`),
  });
  const righe = useMemo(() => {
    const items = (q.data?.items ?? []).filter((r) =>
      filtro === "critiche" ? r.criticality === "REGISTRO" : filtro === "senza" ? r.candidates === 0 : true);
    return raggruppa(items, t);
  }, [q.data, filtro, t]);

  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} onRiprova={() => void q.refetch()} />;
  const d = q.data;
  if (!d) return null;
  const s = d.summary;
  const n = (v: number) => fmt.numero(v);
  const crit = (c: RigaTavola["criticality"]) =>
    c === null ? "—" : t(`successione.criticita.${c}`);

  // Il primo passo segue il calendario dell'anno: prima della revisione retributiva si rivedono le
  // prontezze dei posti critici senza un pronto ora e di quelli con un buco a catena.
  const daRivedere = d.items.filter((r) => r.criticality === "REGISTRO" && (r.readyNow === 0 || r.chainGaps > 0)).length;

  return (
    <div data-testid="successione-tavola" className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Riquadro testId="successione-critiche" titolo={t("successione.riquadri.critiche")} valore={n(s.critical)}
          nota={s.critical > 0 && s.criticalWithPlan === s.critical ? t("successione.riquadri.tutteConPiano") : t("successione.riquadri.conPiano", { n: n(s.criticalWithPlan) })} />
        <Riquadro testId="successione-pronti-ora" titolo={t("successione.riquadri.prontiOra")} valore={n(s.criticalReadyNow)}
          nota={t("successione.riquadri.su", { n: n(s.critical) })} />
        <Riquadro testId="successione-entro-anno" titolo={t("successione.riquadri.entroAnno")} valore={n(s.criticalWithinYear)}
          nota={t("successione.riquadri.su", { n: n(s.critical) })} />
        <Riquadro testId="successione-alta-scoperte" titolo={t("successione.riquadri.altaScoperte")} valore={n(s.highWithoutCandidates)}
          nota={t("successione.riquadri.diFiliale", { n: n(s.highWithoutCandidatesBranch) })} />
        <Riquadro testId="successione-buchi" titolo={t("successione.riquadri.buchi")} valore={n(s.chainGaps)}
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
                  return (
                    <tr key={r.chiave} data-testid="successione-riga" className="border-b border-border/60 last:border-0">
                      <td className="py-2 pr-3 text-muted-foreground">{r.unita}</td>
                      <td className="py-2 pr-3 font-medium text-foreground">{r.posizione}</td>
                      <td className="py-2 pr-3 text-foreground">{crit(r.riga.criticality)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{n(r.riga.candidates)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{n(r.riga.readyNow)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{n(r.riga.withinYear)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{n(r.riga.chainGaps)}</td>
                      <td className="py-2"><StatusPill tone={st.tono}>{st.testo}</StatusPill></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">{t("successione.tavola.legenda")}</p>
      </section>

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
    </div>
  );
}
