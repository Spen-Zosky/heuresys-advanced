"use client";

/**
 * apps/web/src/components/processo/scheda-catalogo.tsx — la scheda del processo dal catalogo (9/12/2026,
 * vista «Scheda del processo» scelta da Enzo «come nell'esploratore»): finalità, confini, attivatori,
 * beneficiari, ingressi e uscite, decisioni con chi decide, rischi e controlli, indicatori, norme,
 * relazioni con gli altri processi, eccezioni, competenze e fonti. Tutto da `GET /v1/processes/:id/scheda`
 * (campo `card`), nella lingua della pagina; le unità citate per codice si aprono nella finestra a cascata.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { TenantProcessScheda } from "@heuresys/shared";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";
import { Riferimento } from "@/components/scheda-rapida";
import { coloreArea } from "./colori-processi";

type Card = NonNullable<TenantProcessScheda["card"]>;

function Riquadro({ titolo, children, testId }: { titolo: string; children: ReactNode; testId?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3" {...(testId ? { "data-testid": testId } : {})}>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titolo}</p>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function Elenco({ voci, vuoto }: { voci: string[]; vuoto: string }) {
  if (voci.length === 0) return <span className="text-muted-foreground">{vuoto}</span>;
  return <ul className="ml-4 list-disc space-y-0.5">{voci.map((v) => <li key={v}>{v}</li>)}</ul>;
}

function Tavola({ testId, intestazioni, righe }: { testId: string; intestazioni: string[]; righe: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm" data-testid={testId}>
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>{intestazioni.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {righe.map((r, i) => (
            <tr key={i} className="border-t border-border align-top">{r.map((c, k) => <td key={k} className="px-3 py-2">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** L'unità citata per codice: si apre se il tenant la conosce, «Filiali» se è l'insieme delle filiali. */
export function UnitaPerCodice({ scheda, codice }: { scheda: TenantProcessScheda; codice: string | null }) {
  const { t } = useTranslation("blueprints");
  if (!codice) return <span className="text-muted-foreground">—</span>;
  if (codice === "FILIALI") return <span>{t("processiDelTenant.card.filiali")}</span>;
  const u = scheda.unitsByCode?.[codice];
  return u ? <Riferimento tipo="unita" id={u.unitId}>{u.name}</Riferimento> : <span className="text-muted-foreground">—</span>;
}

export function SchedaCatalogo({ scheda, card }: { scheda: TenantProcessScheda; card: Card }) {
  const { t } = useTranslation("blueprints");
  const enumLabel = useEnumLabel();
  const fmt = useFormat();
  const c = (k: string) => t(`processiDelTenant.card.${k}`);
  const nessuna = c("nessuna");
  const att = scheda.activities;
  const area = scheda.process.area ?? null;
  const numeri: Array<[string, number]> = [
    ["sottoprocessi", scheda.subprocesses.length],
    ["attivita", att.length],
    ["decisioni", att.filter((a) => a.nature === "DECISIONE").length],
    ["controlli", card.risks.length],
    ["indicatori", card.indicators.length],
    ["agente", att.filter((a) => a.agentTask).length],
  ];
  const processo = (codice: string) => scheda.relatedProcesses?.[codice];

  return (
    <div className="space-y-5" data-testid="tenant-process-card">
      {card.purpose ? <p className="text-sm leading-relaxed" data-testid="tenant-process-card-finalita">{card.purpose}</p> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {numeri.map(([k, n]) => (
          <div key={k} className="rounded-lg border border-border bg-card px-3 py-2" style={{ borderTop: `3px solid ${coloreArea(area)}` }}>
            <p className="text-xl font-bold tabular-nums">{fmt.numero(n)}</p>
            <p className="text-xs text-muted-foreground">{c(`numeri.${k}`)}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Riquadro titolo={c("areaTipo")}>
          {[area ? enumLabel("processArea", area) : null, scheda.process.kind ? enumLabel("processKind", scheda.process.kind) : null].filter(Boolean).join(" · ") || nessuna}
        </Riquadro>
        <Riquadro titolo={`${c("inizio")} · ${c("fine")}`}>
          <p>{card.boundaries.start ?? "—"}</p>
          <p className="mt-1 text-muted-foreground">{card.boundaries.end ?? "—"}</p>
        </Riquadro>
        <Riquadro titolo={c("attivatori")}><Elenco voci={card.triggers} vuoto={nessuna} /></Riquadro>
        <Riquadro titolo={c("nonComprende")}><Elenco voci={card.boundaries.excludes} vuoto={nessuna} /></Riquadro>
        <Riquadro titolo={c("ingressi")}><Elenco voci={card.inputs} vuoto={nessuna} /></Riquadro>
        <Riquadro titolo={c("uscite")}><Elenco voci={card.outputs} vuoto={nessuna} /></Riquadro>
        <Riquadro titolo={c("beneficiari")}><Elenco voci={card.beneficiaries} vuoto={nessuna} /></Riquadro>
        <Riquadro titolo={c("competenze")}><Elenco voci={card.skills} vuoto={nessuna} /></Riquadro>
      </div>
      {card.decisions.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{c("decisioni")}</h2>
          <Tavola testId="tenant-process-card-decisioni" intestazioni={[c("decisioni"), c("chiDecide"), c("inBaseA")]}
            righe={card.decisions.map((d) => [d.decision, <span key="c"><UnitaPerCodice scheda={scheda} codice={d.unitCode} />{d.position ? <span className="block text-xs text-muted-foreground">{d.position}</span> : null}</span>, d.basis ?? "—"])} />
        </section>
      ) : null}
      {card.risks.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{c("rischi")}</h2>
          <Tavola testId="tenant-process-card-rischi" intestazioni={[c("rischio"), c("controllo"), c("livello"), c("chi")]}
            righe={card.risks.map((r) => [r.risk, r.control, r.level ? enumLabel("processControlLevel", r.level) : "—", <UnitaPerCodice key="u" scheda={scheda} codice={r.unitCode} />])} />
        </section>
      ) : null}
      {card.indicators.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{c("indicatori")}</h2>
          <Tavola testId="tenant-process-card-indicatori" intestazioni={[c("indicatore"), c("formula"), c("misura"), c("frequenza"), c("direzione")]}
            righe={card.indicators.map((k) => [<span key="n" className="font-medium">{k.name}</span>, k.formula ?? "—", k.measure ?? "—",
              k.frequency ? enumLabel("processFrequency", k.frequency) : "—", k.direction ? enumLabel("processIndicatorDirection", k.direction) : "—"])} />
        </section>
      ) : null}
      {card.norms.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{c("norme")}</h2>
          <Tavola testId="tenant-process-card-norme" intestazioni={[c("riferimento"), c("cheCosaImpone")]} righe={card.norms.map((n) => [n.reference, n.requirement ?? "—"])} />
        </section>
      ) : null}
      {card.relations.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{c("relazioni")}</h2>
          <ul className="flex flex-wrap gap-2" data-testid="tenant-process-card-relazioni">
            {card.relations.map((r) => {
              const p = processo(r.processCode);
              const nome = p?.name ?? r.processCode;
              return (
                <li key={`${r.kind}-${r.processCode}`} className="rounded-md border border-border bg-card px-2 py-1 text-xs">
                  <span className="font-semibold">{enumLabel("processRelationKind", r.kind)}</span>{" "}
                  {p ? <Link href={`/tenant-processes/${p.processId}`} className="underline underline-offset-2">{nome}</Link> : nome}
                  {r.what ? <span className="text-muted-foreground">: {r.what}</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Riquadro titolo={c("eccezioni")}><Elenco voci={card.exceptions} vuoto={nessuna} /></Riquadro>
        <Riquadro titolo={c("fonti")}>
          {card.sources.length === 0 ? <span className="text-muted-foreground">{nessuna}</span> : (
            <ul className="ml-4 list-disc space-y-0.5">{card.sources.map((f) => <li key={f.reference}>{f.kind ? <span className="text-muted-foreground">{enumLabel("processSourceKind", f.kind)}: </span> : null}{f.reference}</li>)}</ul>
          )}
        </Riquadro>
      </div>
    </div>
  );
}
