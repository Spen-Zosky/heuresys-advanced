"use client";

/**
 * apps/web/src/components/processo/tempi.tsx — la distribuzione nel tempo di un processo: le attività nella
 * loro sequenza, ognuna lunga quanto le ore tipiche per ciclo che il modello dichiara, una dopo l'altra.
 * Non è un calendario: il processo non ha date, ha una sequenza e un lavoro per ciclo. Le attività senza
 * ore dichiarate si vedono con un segno vuoto (e si contano nella nota), invece di una durata inventata.
 * Stessa area navigabile degli altri disegni; doppio clic su una barra apre l'attività. Dal 9/12 la barra
 * porta il colore della natura dell'attività (operativa, decisione, controllo, comunicazione), con la legenda.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { TenantProcessScheda } from "@heuresys/shared";
import { AreaNavigabile, ATTR_OGGETTO } from "@/components/organigramma/area-navigabile";
import { SCALA_APERTURA_PROCESSO } from "@/lib/navigazione-area";
import { useFormat } from "@/lib/format";
import { Esporta, useEsporta } from "@/components/progetto/gantt";
import { attivitaInOrdine, propsApribili, unaRiga } from "./corsie-fasi";
import { useEnumLabel } from "@/lib/enum-labels";
import { Legenda, NATURE, coloreNatura } from "./colori-processi";

const LW = 360, RH = 36, PX = 26, TESTA = 44;

export function TempiProcesso({ scheda, onApriAttivita, nomeFile, ariaLabel, testId }: {
  scheda: TenantProcessScheda; onApriAttivita: (id: string) => void; nomeFile: string; ariaLabel: string; testId?: string;
}) {
  const { t } = useTranslation("blueprints");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const nature = NATURE.filter((n) => scheda.activities.some((a) => a.nature === n));
  const { ref, esporta } = useEsporta(nomeFile);
  const d = useMemo(() => {
    const att = attivitaInOrdine(scheda);
    let ora = 0;
    const righe: { a: (typeof att)[number]; i: number; da: number; ore: number }[] = [];
    for (const [i, a] of att.entries()) { const ore = a.typicalHoursPerCycle ?? 0; righe.push({ a, i, da: ora, ore }); ora += ore; }
    const tot = Math.max(ora, 1);
    const passo = tot <= 12 ? 1 : tot <= 40 ? 4 : tot <= 100 ? 8 : 20;
    return { righe, tot, passo, larghezza: LW + tot * PX + 160, altezza: TESTA + righe.length * RH + 30, senzaOre: att.filter((a) => a.typicalHoursPerCycle === null).length };
  }, [scheda]);
  const ticks = [] as number[];
  for (let h = 0; h <= d.tot; h += d.passo) ticks.push(h);

  return (
    <div className="space-y-2">
      {nature.length > 0 ? <Legenda voci={nature.map((n) => ({ testo: enumLabel("processStepNature", n), colore: coloreNatura(n) }))} /> : null}
      {d.senzaOre > 0 ? <p className="text-xs text-muted-foreground" data-testid="tempi-senza-ore">{t("processiDelTenant.scheda.tempiSenzaOre", { count: d.senzaOre })}</p> : null}
      <AreaNavigabile scalaMinFit={SCALA_APERTURA_PROCESSO} larghezza={d.larghezza} altezza={d.altezza} ariaLabel={ariaLabel} {...(testId ? { testId } : {})} strumenti={<Esporta onClick={esporta} />}>
        <svg ref={ref} role="group" aria-label={ariaLabel} width={d.larghezza} height={d.altezza} viewBox={`0 0 ${d.larghezza} ${d.altezza}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block">
          {ticks.map((h) => (
            <g key={h}>
              <line x1={LW + h * PX} x2={LW + h * PX} y1={TESTA - 8} y2={TESTA + d.righe.length * RH} style={{ stroke: "var(--border)" }} />
              <text x={LW + h * PX} y={TESTA - 14} textAnchor="middle" fontSize={11} style={{ fill: "var(--muted-foreground)" }}>{fmt.numero(h, 0)}</text>
            </g>
          ))}
          <text x={LW} y={14} fontSize={11} style={{ fill: "var(--muted-foreground)" }}>{t("processiDelTenant.scheda.tempiAsse")}</text>
          {d.righe.map(({ a, i, da, ore }) => {
            const y = TESTA + i * RH;
            const nome = `${a.ordinal}. ${a.name}`;
            return (
              <g key={a.activityId} data-testid="tempi-attivita" {...{ [ATTR_OGGETTO]: "" }} {...propsApribili(nome, () => onApriAttivita(a.activityId))}>
                <title>{nome}</title>
                {i % 2 === 0 ? <rect x={0} y={y} width={d.larghezza} height={RH} style={{ fill: "var(--muted)", fillOpacity: 0.35 }} /> : null}
                <text x={8} y={y + 15} fontSize={12} fontWeight={600} style={{ fill: "var(--foreground)" }}>{unaRiga(nome, 46)}</text>
                <text x={8} y={y + 29} fontSize={11} style={{ fill: "var(--muted-foreground)" }}>{unaRiga(a.unitName ?? a.executorName ?? "", 52)}</text>
                {a.typicalHoursPerCycle === null
                  ? <rect x={LW + da * PX} y={y + 9} width={14} height={18} rx={3} strokeDasharray="3 2" style={{ fill: "none", stroke: "var(--muted-foreground)", strokeWidth: 1.2 }} />
                  : <rect x={LW + da * PX} y={y + 9} width={Math.max(3, ore * PX - 2)} height={18} rx={3} style={{ fill: a.nature ? coloreNatura(a.nature) : "var(--primary)", fillOpacity: 0.8, stroke: "var(--foreground)", strokeWidth: 1 }} />}
                <text x={LW + (da + ore) * PX + 8} y={y + 22} fontSize={11} style={{ fill: "var(--muted-foreground)" }}>
                  {a.typicalHoursPerCycle === null ? t("processiDelTenant.scheda.tempiNonDichiarate") : t("processiDelTenant.scheda.tempiOre", { ore: fmt.numero(ore, 1) })}
                </text>
              </g>
            );
          })}
        </svg>
      </AreaNavigabile>
    </div>
  );
}
