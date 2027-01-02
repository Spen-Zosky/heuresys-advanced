"use client";

/**
 * apps/web/src/components/processo/mappa-processi.tsx — le due viste d'insieme della pagina Processi
 * (scelte da Enzo il 9/12/2026, «come nell'esploratore» del catalogo dei 21 processi di RTL):
 *   · la MAPPA D'INSIEME: una fascia per area, un riquadro per processo con chi ne risponde, quanti
 *     sottoprocessi, attività e indicatori ha, e una barra dei sottoprocessi larghi quanto le loro attività;
 *   · il GRAFO DELLE RELAZIONI: i processi in cerchio, con le frecce «alimenta» (piene) e «controlla»
 *     (tratteggiate) della scheda del catalogo; un clic sceglie un processo e ne accende i legami.
 * Tutto da `GET /v1/processes/mappa`, nella lingua della pagina. Stessa area navigabile degli altri
 * disegni (adatta, rotella e +/−, trascinamento, doppio clic per aprire) e l'esportazione in SVG.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TenantProcessMapResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { useEnumLabel } from "@/lib/enum-labels";
import { SCALA_MIN_LEGGIBILE } from "@/lib/navigazione-area";
import { AreaNavigabile, ATTR_OGGETTO } from "@/components/organigramma/area-navigabile";
import { Esporta, useEsporta } from "@/components/progetto/gantt";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { dueRighe, nomeAccessibile, propsApribili, unaRiga } from "./corsie-fasi";
import { Legenda, ORDINE_AREE, coloreArea } from "./colori-processi";

type Processo = TenantProcessMapResponse["processes"][number];

export function useMappaProcessi(tenantId: string | undefined) {
  return useQuery({
    queryKey: ["processes", "mappa", tenantId ?? null],
    queryFn: ({ signal }) => apiFetch<TenantProcessMapResponse>(`/v1/processes/mappa${tenantId ? `?tenantId=${tenantId}` : ""}`, { signal }),
    staleTime: 60_000,
  });
}

const SP = " ";
const apribile = (visibili: string[], completo: string, f: () => void) => ({ [ATTR_OGGETTO]: "", ...propsApribili(nomeAccessibile(visibili, completo), f) });

/* ------------------------------------------------------------------ mappa d'insieme */

const CW = 280, CH = 136, G = 16, PER_RIGA = 6, TESTA_AREA = 46;

export function MappaProcessi({ tenantId }: { tenantId?: string }) {
  const { t } = useTranslation("blueprints");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const router = useRouter();
  const q = useMappaProcessi(tenantId);
  const { ref, esporta } = useEsporta("mappa_processi");
  const v = (k: string, o?: Record<string, unknown>) => t(`processiDelTenant.viste.${k}`, o);

  const d = useMemo(() => {
    const ps = q.data?.processes ?? [];
    const aree = [...ORDINE_AREE.filter((a) => ps.some((p) => p.area === a)), ...(ps.some((p) => !p.area || !(ORDINE_AREE as readonly string[]).includes(p.area)) ? [""] : [])];
    let y = 0;
    const fasce = aree.map((a) => {
      const qui = ps.filter((p) => (a === "" ? !p.area || !(ORDINE_AREE as readonly string[]).includes(p.area) : p.area === a));
      const righe = Math.ceil(qui.length / PER_RIGA);
      const h = TESTA_AREA + righe * (CH + G) + 4;
      const f = { area: a, y, h, processi: qui };
      y += h + 18;
      return f;
    });
    return { fasce, larghezza: PER_RIGA * (CW + G) + 16, altezza: Math.max(y, 200) };
  }, [q.data]);

  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError || !q.data) return <StatoErrore errore={q.error} titolo={v("errore")} onRiprova={() => void q.refetch()} />;
  if (q.data.processes.length === 0) return <p className="rounded-lg border border-dashed border-border bg-card p-3 text-sm" data-testid="mappa-processi-vuota">{v("vuota")}</p>;

  const apri = (p: Processo) => router.push(`/tenant-processes/${p.processId}`);

  return (
    <section className="space-y-2" data-testid="mappa-processi">
      <p className="text-xs text-muted-foreground">{v("mappaNota")}</p>
      <Legenda voci={d.fasce.map((f) => ({ testo: f.area ? enumLabel("processArea", f.area) : v("senzaArea"), colore: coloreArea(f.area) }))} />
      <AreaNavigabile scalaMinFit={SCALA_MIN_LEGGIBILE} larghezza={d.larghezza} altezza={d.altezza} altezzaMax="75vh" ariaLabel={v("ariaMappa")} testId="mappa-processi-area" strumenti={<Esporta onClick={esporta} />}>
        <svg ref={ref} role="group" aria-label={v("ariaMappa")} width={d.larghezza} height={d.altezza} viewBox={`0 0 ${d.larghezza} ${d.altezza}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block">
          {d.fasce.map((f) => {
            const colore = coloreArea(f.area);
            return (
              <g key={f.area || "senza"} data-testid="mappa-area">
                <rect x={2} y={f.y} width={d.larghezza - 4} height={f.h} rx={14} style={{ fill: colore, fillOpacity: 0.08, stroke: colore, strokeOpacity: 0.45 }} />
                <text x={18} y={f.y + 29} fontSize={16} fontWeight={700} style={{ fill: colore }}>{f.area ? enumLabel("processArea", f.area) : v("senzaArea")}</text>
                {f.processi.map((p, i) => {
                  const x = 10 + (i % PER_RIGA) * (CW + G), y = f.y + TESTA_AREA + Math.floor(i / PER_RIGA) * (CH + G);
                  const nome = dueRighe(p.name, 30);
                  const chi = p.ownerUnitName ?? p.ownerPositionTitle ?? "";
                  const conti = v("conteggi", { sotto: fmt.numero(p.subprocesses.length), attivita: fmt.numero(p.activityCount), indicatori: fmt.numero(p.indicatorCount) });
                  const tot = Math.max(1, p.subprocesses.reduce((s, x) => s + x.activityCount, 0));
                  let bx = x + 16;
                  return (
                    <g key={p.processId}>
                      <title>{`${p.name}${chi ? ` — ${chi}` : ""}`}</title>
                      <g data-testid="mappa-processo" {...apribile([...nome, unaRiga(chi, 40), conti], `${p.name}. ${chi}. ${conti}`, () => apri(p))}>
                        <rect x={x} y={y} width={CW} height={CH} rx={10} style={{ fill: "var(--card)", stroke: colore, strokeOpacity: 0.7 }} />
                        <rect x={x} y={y} width={6} height={CH} rx={3} style={{ fill: colore }} />
                        {nome.map((r, k) => <text key={k} x={x + 16} y={y + 24 + k * 18} fontSize={14} fontWeight={700} style={{ fill: "var(--foreground)" }}>{r}{SP}</text>)}
                        <text x={x + 16} y={y + 72} fontSize={12} style={{ fill: "var(--foreground)" }}>{unaRiga(chi, 40)}{SP}</text>
                        <text x={x + 16} y={y + 92} fontSize={12} style={{ fill: "var(--muted-foreground)" }}>{conti}</text>
                      </g>
                      {p.subprocesses.map((s) => {
                        const w = ((CW - 32) * s.activityCount) / tot;
                        const r = <rect key={s.processId} x={bx} y={y + 106} width={Math.max(w - 2, 2)} height={14} rx={2} style={{ fill: colore, fillOpacity: 0.75 }}><title>{v("sottoprocessoBarra", { nome: s.name, count: s.activityCount })}</title></rect>;
                        bx += w;
                        return r;
                      })}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </AreaNavigabile>
    </section>
  );
}

/* ------------------------------------------------------------------ grafo delle relazioni */

export function GrafoRelazioni({ tenantId }: { tenantId?: string }) {
  const { t } = useTranslation("blueprints");
  const enumLabel = useEnumLabel();
  const router = useRouter();
  const q = useMappaProcessi(tenantId);
  const { ref, esporta } = useEsporta("relazioni_processi");
  const [scelto, setScelto] = useState<string | null>(null);
  const v = (k: string, o?: Record<string, unknown>) => t(`processiDelTenant.viste.${k}`, o);

  const d = useMemo(() => {
    const ps = [...(q.data?.processes ?? [])].sort((a, b) => a.code.localeCompare(b.code));
    const n = Math.max(ps.length, 1);
    const R = Math.max(320, n * 27);
    const perCodice = new Map(ps.map((p) => [p.code, p]));
    const grado = new Map(ps.map((p) => [p.code, 0]));
    const archi: { da: Processo; a: Processo; kind: string; what: string | null }[] = [];
    const visti = new Set<string>();
    for (const p of ps) {
      for (const r of p.relations) {
        if (r.kind !== "ALIMENTA" && r.kind !== "CONTROLLA") continue; // gli inversi dicono la stessa freccia
        const a = perCodice.get(r.processCode);
        const k = `${p.code}>${r.processCode}>${r.kind}`;
        if (!a || a.code === p.code || visti.has(k)) continue;
        visti.add(k);
        archi.push({ da: p, a, kind: r.kind, what: r.what });
        grado.set(p.code, (grado.get(p.code) ?? 0) + 1);
        grado.set(a.code, (grado.get(a.code) ?? 0) + 1);
      }
    }
    const M = 300;
    const pos = new Map(ps.map((p, i) => {
      const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
      return [p.code, { x: M + R + R * Math.cos(ang), y: 60 + R + R * Math.sin(ang), r: 22 + Math.min(14, (grado.get(p.code) ?? 0) * 1.2) }] as const;
    }));
    return { ps, archi, pos, cx: M + R, cy: 60 + R, larghezza: 2 * (M + R), altezza: 2 * R + 120 };
  }, [q.data]);

  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError || !q.data) return <StatoErrore errore={q.error} titolo={v("errore")} onRiprova={() => void q.refetch()} />;
  if (q.data.processes.length === 0) return <p className="rounded-lg border border-dashed border-border bg-card p-3 text-sm">{v("vuota")}</p>;

  return (
    <section className="space-y-2" data-testid="grafo-relazioni">
      <p className="text-xs text-muted-foreground">{v("grafoNota")}</p>
      <Legenda voci={[
        ...ORDINE_AREE.filter((a) => d.ps.some((p) => p.area === a)).map((a) => ({ testo: enumLabel("processArea", a), colore: coloreArea(a) })),
        { testo: v("legendaAlimenta"), colore: "var(--muted-foreground)" },
        { testo: v("legendaControlla"), colore: "var(--info)", tratteggio: true },
        { testo: v("legendaScelto"), colore: "var(--primary)" },
      ]} />
      <AreaNavigabile scalaMinFit={SCALA_MIN_LEGGIBILE} larghezza={d.larghezza} altezza={d.altezza} altezzaMax="75vh" ariaLabel={v("ariaGrafo")} testId="grafo-relazioni-area" strumenti={<Esporta onClick={esporta} />}>
        <svg ref={ref} role="group" aria-label={v("ariaGrafo")} width={d.larghezza} height={d.altezza} viewBox={`0 0 ${d.larghezza} ${d.altezza}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block">
          <defs>
            {["tenue", "acceso", "controllo"].map((m) => (
              <marker key={m} id={`freccia-rel-${m}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" style={{ fill: m === "acceso" ? "var(--primary)" : m === "controllo" ? "var(--info)" : "var(--muted-foreground)" }} />
              </marker>
            ))}
          </defs>
          {d.archi.map((e) => {
            const a = d.pos.get(e.da.code)!, b = d.pos.get(e.a.code)!;
            const mx = d.cx + ((a.x + b.x) / 2 - d.cx) * 0.55, my = d.cy + ((a.y + b.y) / 2 - d.cy) * 0.55;
            const dx = b.x - mx, dy = b.y - my, l = Math.hypot(dx, dy) || 1;
            const ex = b.x - (dx / l) * (b.r + 3), ey = b.y - (dy / l) * (b.r + 3);
            const acceso = scelto !== null && (e.da.code === scelto || e.a.code === scelto);
            const ctl = e.kind === "CONTROLLA";
            const testo = `${v("relazione", { da: e.da.name, tipo: enumLabel("processRelationKind", e.kind).toLowerCase(), a: e.a.name })}${e.what ? `: ${e.what}` : ""}`;
            return (
              <path key={`${e.da.code}-${e.a.code}-${e.kind}`} d={`M${a.x},${a.y} Q${mx},${my} ${ex},${ey}`} fill="none"
                markerEnd={`url(#freccia-rel-${acceso ? "acceso" : ctl ? "controllo" : "tenue"})`} strokeDasharray={ctl ? "5 4" : undefined}
                style={{ stroke: acceso ? "var(--primary)" : ctl ? "var(--info)" : "var(--muted-foreground)", strokeWidth: acceso ? 2.4 : 1.1, strokeOpacity: acceso ? 1 : scelto ? 0.18 : ctl ? 0.5 : 0.55 }}>
                <title>{testo}</title>
              </path>
            );
          })}
          {d.ps.map((p) => {
            const c = d.pos.get(p.code)!;
            const sel = p.code === scelto;
            const destra = c.x >= d.cx;
            const nome = dueRighe(p.name, 28);
            return (
              <g key={p.processId}>
                <title>{p.name}</title>
                <g data-testid="grafo-relazioni-processo" onClick={(ev) => { ev.stopPropagation(); setScelto(sel ? null : p.code); }}
                  {...apribile([p.code, ...nome], `${p.code} ${p.name}`, () => router.push(`/tenant-processes/${p.processId}`))}>
                  <circle cx={c.x} cy={c.y} r={c.r} style={{ fill: "var(--card)", stroke: sel ? "var(--primary)" : coloreArea(p.area), strokeWidth: sel ? 3.5 : 2.2 }} />
                  <text x={c.x} y={c.y + 5} fontSize={14} fontWeight={700} textAnchor="middle" style={{ fill: "var(--foreground)" }}>{p.code}{SP}</text>
                  {nome.map((r, k) => (
                    <text key={k} x={c.x + (destra ? c.r + 8 : -c.r - 8)} y={c.y + 4 + (k - (nome.length - 1) / 2) * 16} fontSize={13} textAnchor={destra ? "start" : "end"}
                      fontWeight={sel ? 700 : 500} style={{ fill: "var(--foreground)" }}>{r}{SP}</text>
                  ))}
                </g>
              </g>
            );
          })}
        </svg>
      </AreaNavigabile>
    </section>
  );
}
