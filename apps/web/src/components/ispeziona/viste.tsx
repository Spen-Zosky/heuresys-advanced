"use client";

/**
 * apps/web/src/components/ispeziona/viste.tsx — le quattro viste di un processo o di un progetto, le stesse
 * dell'artefatto di esempio approvato da Enzo il 2026-12-02, con i dati vivi:
 *   1. diagramma a blocchi (la linea scende per passo; lo staff sta in un gruppo laterale tratteggiato);
 *   2. grafo a nodi (le unità raggruppano i nodi; lo staff ha il gruppo tratteggiato);
 *   3. workflow a corsie per unità, con i passaggi fra unità in evidenza;
 *   4. distribuzione nel tempo, nella sequenza delle precedenze.
 * Tutte nell'area navigabile degli organigrammi (adatta, zoom, spostamento) e con l'esportazione SVG; doppio
 * clic (o Invio) su una voce ne apre il dettaglio. Unità distinte da trama oltre che dal nome, perché si
 * leggano anche in bianco e nero.
 */
import { useMemo, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { AreaNavigabile, ATTR_OGGETTO } from "@/components/organigramma/area-navigabile";
import { dueRighe, propsApribili } from "@/components/processo/corsie-fasi";
import { Esporta, useEsporta } from "@/components/progetto/gantt";
import { useFormat } from "@/lib/format";
import { SCALA_MIN_LEGGIBILE } from "@/lib/navigazione-area";
import { chiaveUnita, dataDiGiorno, livelli, passaggio, unitaDelle, type Soggetto, type Voce } from "./modello";

const C = { card: "var(--card)", fascia: "var(--muted)", testo: "var(--foreground)", tenue: "var(--muted-foreground)", forte: "var(--primary)", bordo: "var(--border)" };
type Props = { soggetto: Soggetto; onApri: (id: string) => void; nomeFile: string; ariaLabel: string; testId: string };

/** Le trame che distinguono le unità: la quinta e le seguenti ricominciano. */
function Trame({ p }: { p: string }) {
  const l = { stroke: C.testo, strokeOpacity: 0.3, strokeWidth: 1 };
  return (
    <defs>
      <pattern id={`${p}-0`} width={8} height={8} patternUnits="userSpaceOnUse"><rect width={8} height={8} style={{ fill: C.fascia, fillOpacity: 0.5 }} /></pattern>
      <pattern id={`${p}-1`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={7} height={7} style={{ fill: C.card }} /><line x1={0} y1={0} x2={0} y2={7} style={l} /></pattern>
      <pattern id={`${p}-2`} width={8} height={8} patternUnits="userSpaceOnUse"><rect width={8} height={8} style={{ fill: C.card }} /><circle cx={4} cy={4} r={1.1} style={{ fill: C.testo, fillOpacity: 0.35 }} /></pattern>
      <pattern id={`${p}-3`} width={8} height={8} patternUnits="userSpaceOnUse"><rect width={8} height={8} style={{ fill: C.fascia, fillOpacity: 0.5 }} /><path d="M0 0H8M0 0V8" fill="none" style={l} /></pattern>
      <pattern id={`${p}-4`} width={6} height={6} patternUnits="userSpaceOnUse"><rect width={6} height={6} style={{ fill: C.card }} /><line x1={0} y1={3} x2={6} y2={3} style={l} /></pattern>
      <marker id={`${p}-s`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={7} markerHeight={7} orient="auto"><path d="M0,0 L10,5 L0,10 z" style={{ fill: C.tenue }} /></marker>
      <marker id={`${p}-f`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={8} markerHeight={8} orient="auto"><path d="M0,0 L10,5 L0,10 z" style={{ fill: C.testo }} /></marker>
    </defs>
  );
}

function useUnita(voci: Voce[]) {
  const { t } = useTranslation("hr");
  const senza = t("ispeziona.senzaUnita");
  const unita = useMemo(() => unitaDelle(voci, senza), [voci, senza]);
  const idx = (v: Voce) => Math.max(0, unita.findIndex((u) => u.chiave === chiaveUnita(v)));
  return { unita, idx, senza };
}

const apri = (onApri: Props["onApri"], v: Voce) => ({ [ATTR_OGGETTO]: "", ...propsApribili(v.nome, () => onApri(v.id)) });
const Num = ({ x, y, v }: { x: number; y: number; v: Voce }) => (v.n === null ? null : <text x={x} y={y} fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{v.n}{v.fase ? ` · ${v.fase}` : ""}</text>);

function Cornice({ children, id, w, h, ariaLabel, testId, esporta, svgRef }: { children: ReactNode; id: string; w: number; h: number; ariaLabel: string; testId: string; esporta: () => void; svgRef: RefObject<SVGSVGElement | null> }) {
  return (
    <AreaNavigabile scalaMinFit={SCALA_MIN_LEGGIBILE} larghezza={w} altezza={h} ariaLabel={ariaLabel} testId={testId} strumenti={<Esporta onClick={esporta} />}>
      <svg ref={svgRef as RefObject<SVGSVGElement>} id={id} role="group" aria-label={ariaLabel} width={w} height={h} viewBox={`0 0 ${w} ${h}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block">{children}</svg>
    </AreaNavigabile>
  );
}

/* ------------------------------------------------------------------ 1. blocchi */
export function VistaBlocchi({ soggetto, onApri, nomeFile, ariaLabel, testId }: Props) {
  const { t } = useTranslation("hr");
  const { ref, esporta } = useEsporta(nomeFile);
  const { idx } = useUnita(soggetto.voci);
  const W = 220, H = 74, GX = 30, GY = 56;
  const d = useMemo(() => {
    const voci = soggetto.voci, lv = livelli(voci), righe = Math.max(0, ...voci.map((v) => lv.get(v.id) ?? 0)) + 1;
    const del = (r: number, staff: boolean) => voci.filter((v) => (lv.get(v.id) ?? 0) === r && v.staff === staff && !(v.tappa && staff));
    const linea = [...Array(righe)].map((_, r) => del(r, false)), staff = [...Array(righe)].map((_, r) => del(r, true));
    const mc = Math.max(1, ...linea.map((r) => r.length)), lw = mc * (W + GX) - GX, ha = staff.some((r) => r.length), sx = lw + 110;
    const pos = new Map<string, { x: number; y: number }>();
    linea.forEach((r, i) => { const x0 = (lw - (r.length * (W + GX) - GX)) / 2; r.forEach((v, j) => pos.set(v.id, { x: x0 + j * (W + GX), y: 44 + i * (H + GY) })); });
    staff.forEach((r, i) => r.forEach((v, j) => pos.set(v.id, { x: sx + j * (W + GX), y: 44 + i * (H + GY) })));
    const cs = Math.max(1, ...staff.map((r) => r.length)), ys = staff.map((r, i) => (r.length ? i : -1)).filter((i) => i >= 0);
    return { voci, pos, righe, lw, sx, ha, cs, ys, w: (ha ? sx + cs * (W + GX) : lw) + 40, h: righe * (H + GY) + 50 };
  }, [soggetto.voci]);
  const per = new Map(d.voci.map((v) => [v.id, v]));
  return (
    <Cornice id="isp-blocchi" w={d.w} h={d.h} ariaLabel={ariaLabel} testId={testId} esporta={esporta} svgRef={ref}>
      <Trame p="ib" />
      <g transform="translate(20 0)">
        <rect x={-14} y={6} width={d.lw + 28} height={d.righe * (H + GY) + 30} rx={8} style={{ fill: "none", stroke: C.bordo }} />
        <text x={-4} y={22} fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{t("ispeziona.linea")}</text>
        {d.ha && d.ys.length ? (
          <g>
            <rect x={d.sx - 16} y={44 + d.ys[0]! * (H + GY) - 30} width={d.cs * (W + GX) - GX + 32} height={(d.ys.at(-1)! - d.ys[0]!) * (H + GY) + H + 46} rx={8} strokeDasharray="6 5" style={{ fill: C.fascia, fillOpacity: 0.3, stroke: C.tenue }} />
            <text x={d.sx - 6} y={44 + d.ys[0]! * (H + GY) - 14} fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{t("ispeziona.supporto")}</text>
          </g>
        ) : null}
        {d.voci.flatMap((b) => b.deps.map((a) => ({ a: per.get(a), b }))).map(({ a, b }) => {
          const p = a && d.pos.get(a.id), q = d.pos.get(b.id);
          if (!a || !p || !q) return null;
          const x1 = p.x + W / 2, y1 = p.y + H, x2 = q.x + W / 2, y2 = q.y, k = Math.abs(y2 - y1) * 0.5, tra = passaggio(a, b);
          return <path key={`${a.id}>${b.id}`} d={`M${x1},${y1} C${x1},${y1 + k} ${x2},${y2 - k} ${x2},${y2 - 2}`} fill="none" markerEnd={`url(#ib-${tra ? "f" : "s"})`} strokeDasharray={a.staff || b.staff ? "6 5" : undefined} style={{ stroke: tra ? C.testo : C.tenue, strokeWidth: tra ? 2 : 1.3 }} />;
        })}
        {d.voci.map((v) => {
          const p = d.pos.get(v.id);
          if (!p) return null;
          if (v.tappa) return (
            <g key={v.id} data-testid="isp-blocco" {...apri(onApri, v)}><title>{v.nome}</title>
              <rect x={p.x} y={p.y + 16} width={W} height={H - 32} rx={(H - 32) / 2} style={{ fill: C.forte }} />
              <text x={p.x + W / 2} y={p.y + H / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={600} style={{ fill: "var(--primary-foreground)" }}>{dueRighe(v.nome, 26)[0]}</text>
            </g>
          );
          return (
            <g key={v.id} data-testid="isp-blocco" {...apri(onApri, v)}><title>{v.nome}</title>
              <rect x={p.x} y={p.y} width={W} height={H} rx={5} strokeDasharray={v.staff ? "6 4" : undefined} style={{ fill: `url(#ib-${idx(v) % 5})`, stroke: C.testo, strokeWidth: 1.3 }} />
              <Num x={p.x + 10} y={p.y + 15} v={v} />
              {dueRighe(v.nome, 28).map((r, k) => <text key={k} x={p.x + 10} y={p.y + 32 + k * 14} fontSize={12.5} fontWeight={600} style={{ fill: C.testo }}>{r}</text>)}
              <text x={p.x + 10} y={p.y + H - 7} fontSize={10.5} style={{ fill: C.tenue }}>{(v.unitaNome ?? "").slice(0, 36)}</text>
            </g>
          );
        })}
      </g>
    </Cornice>
  );
}

/* ------------------------------------------------------------------ 2. grafo */
export function VistaGrafo({ soggetto, onApri, nomeFile, ariaLabel, testId }: Props) {
  const { ref, esporta } = useEsporta(nomeFile);
  const { unita, idx } = useUnita(soggetto.voci);
  const d = useMemo(() => {
    const voci = soggetto.voci, lv = livelli(voci), U = unita.map((u) => u.chiave);
    const pos = new Map<string, { x: number; y: number; vx: number; vy: number }>();
    voci.forEach((v, i) => { const ui = Math.max(0, U.indexOf(chiaveUnita(v))), a = (ui / (U.length + 1)) * 6.283 + i * 0.31; pos.set(v.id, { x: 450 + 210 * Math.cos(a), y: 300 + 160 * Math.sin(a), vx: 0, vy: 0 }); });
    const archi = voci.flatMap((b) => b.deps.map((a) => [a, b.id] as const)).filter(([a]) => pos.has(a));
    for (let it = 0; it < 500; it++) {
      const cool = 1 - it / 500, cen = new Map<string, { x: number; y: number }>();
      for (const u of ["tappe", ...U]) { const g = voci.filter((v) => chiaveUnita(v) === u); if (g.length) cen.set(u, { x: g.reduce((s, v) => s + pos.get(v.id)!.x, 0) / g.length, y: g.reduce((s, v) => s + pos.get(v.id)!.y, 0) / g.length }); }
      for (const a of voci) for (const b of voci) {
        if (a === b) continue;
        const p = pos.get(a.id)!, q = pos.get(b.id)!, dx = p.x - q.x, dy = p.y - q.y, dd = Math.hypot(dx, dy) || 1, f = 24000 / (dd * dd) + (dd < 200 ? (200 - dd) * 0.22 : 0);
        p.vx += (dx / dd) * f; p.vy += (dy / dd) * f;
      }
      for (const [a, b] of archi) {
        const p = pos.get(a)!, q = pos.get(b)!, dx = q.x - p.x, dy = q.y - p.y, dd = Math.hypot(dx, dy) || 1, f = (dd - 170) * 0.03;
        p.vx += (dx / dd) * f; p.vy += (dy / dd) * f; q.vx -= (dx / dd) * f; q.vy -= (dy / dd) * f;
      }
      for (const v of voci) {
        const p = pos.get(v.id)!, c = cen.get(chiaveUnita(v)) ?? { x: p.x, y: p.y };
        p.vx += (c.x - p.x) * 0.007 + (70 + (lv.get(v.id) ?? 0) * 150 - p.x) * 0.012; p.vy += (c.y - p.y) * 0.007;
        p.x += Math.max(-12, Math.min(12, p.vx)) * cool; p.y += Math.max(-12, Math.min(12, p.vy)) * cool; p.vx *= 0.6; p.vy *= 0.6;
      }
    }
    const xs = [...pos.values()].map((p) => p.x), ys = [...pos.values()].map((p) => p.y);
    const x0 = Math.min(...xs) - 120, y0 = Math.min(...ys) - 90;
    return { voci, pos, archi, x0, y0, w: Math.max(...xs) - x0 + 120, h: Math.max(...ys) - y0 + 130 };
  }, [soggetto.voci, unita]);
  const per = new Map(d.voci.map((v) => [v.id, v]));
  return (
    <Cornice id="isp-grafo" w={d.w} h={d.h} ariaLabel={ariaLabel} testId={testId} esporta={esporta} svgRef={ref}>
      <Trame p="ig" />
      <g transform={`translate(${-d.x0} ${-d.y0})`}>
        {unita.filter((u) => u.staff).map((u) => {
          const g = d.voci.filter((v) => chiaveUnita(v) === u.chiave).map((v) => d.pos.get(v.id)!);
          if (!g.length) return null;
          const xs = g.map((p) => p.x), ys = g.map((p) => p.y), x = Math.min(...xs) - 50, y = Math.min(...ys) - 42;
          return (
            <g key={u.chiave}>
              <rect x={x} y={y} width={Math.max(...xs) - Math.min(...xs) + 100} height={Math.max(...ys) - Math.min(...ys) + 120} rx={22} strokeDasharray="7 5" style={{ fill: C.fascia, fillOpacity: 0.3, stroke: C.tenue }} />
              <text x={x + 12} y={y + 17} fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{u.nome}</text>
            </g>
          );
        })}
        {d.archi.map(([a, b]) => {
          const p = d.pos.get(a)!, q = d.pos.get(b)!, A = per.get(a)!, B = per.get(b)!, dx = q.x - p.x, dy = q.y - p.y, dd = Math.hypot(dx, dy) || 1, tra = passaggio(A, B);
          return <path key={`${a}>${b}`} d={`M${p.x + (dx / dd) * 24},${p.y + (dy / dd) * 24} L${q.x - (dx / dd) * 27},${q.y - (dy / dd) * 27}`} markerEnd={`url(#ig-${tra ? "f" : "s"})`} strokeDasharray={A.staff || B.staff ? "6 5" : undefined} style={{ stroke: tra ? C.testo : C.tenue, strokeWidth: tra ? 2.2 : 1.3 }} />;
        })}
        {d.voci.map((v) => {
          const p = d.pos.get(v.id)!;
          return (
            <g key={v.id} data-testid="isp-nodo" {...apri(onApri, v)}><title>{v.nome}</title>
              {v.tappa
                ? <path d={`M${p.x},${p.y - 22} L${p.x + 22},${p.y} L${p.x},${p.y + 22} L${p.x - 22},${p.y} z`} style={{ fill: C.forte }} />
                : <circle cx={p.x} cy={p.y} r={22} strokeDasharray={v.staff ? "5 3" : undefined} style={{ fill: `url(#ig-${idx(v) % 5})`, stroke: C.testo, strokeWidth: 1.4 }} />}
              {v.n !== null ? <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize={14} fontWeight={700} style={{ fill: C.testo }}>{v.n}</text> : null}
              {dueRighe(v.nome, 18).slice(0, 3).map((r, k) => <text key={k} x={p.x} y={p.y + 40 + k * 13} textAnchor="middle" fontSize={11.5} style={{ fill: C.testo, paintOrder: "stroke", stroke: C.card, strokeWidth: 3 }}>{r}</text>)}
            </g>
          );
        })}
      </g>
    </Cornice>
  );
}

/* ------------------------------------------------------------------ 3. corsie */
export function VistaCorsie({ soggetto, onApri, nomeFile, ariaLabel, testId }: Props) {
  const { t } = useTranslation("hr");
  const { ref, esporta } = useEsporta(nomeFile);
  const { unita, idx } = useUnita(soggetto.voci);
  const LW = 200, CW = 250, W = 210, H = 64, PAD = 14;
  const d = useMemo(() => {
    const voci = soggetto.voci, lv = livelli(voci), passi = Math.max(0, ...voci.map((v) => lv.get(v.id) ?? 0)) + 1;
    const lane = [...(voci.some((v) => v.tappa) ? [{ chiave: "tappe", nome: t("ispeziona.tappe"), staff: false }] : []), ...unita];
    const pos = new Map<string, { x: number; y: number }>(), geo: { chiave: string; nome: string; staff: boolean; y: number; h: number }[] = [];
    let y = 34;
    for (const L of lane) {
      const cont = new Map<number, number>();
      for (const v of voci.filter((x) => chiaveUnita(x) === L.chiave)) { const c = lv.get(v.id) ?? 0, k = cont.get(c) ?? 0; cont.set(c, k + 1); pos.set(v.id, { x: LW + c * CW + (CW - W) / 2, y: y + PAD + k * (H + 10) }); }
      const h = Math.max(1, ...cont.values()) * (H + 10) + PAD * 2;
      geo.push({ chiave: L.chiave, nome: L.nome, staff: L.staff, y, h }); y += h;
    }
    return { voci, pos, geo, passi, w: LW + passi * CW + 20, h: y + 20 };
  }, [soggetto.voci, unita, t]);
  const per = new Map(d.voci.map((v) => [v.id, v]));
  return (
    <Cornice id="isp-corsie" w={d.w} h={d.h} ariaLabel={ariaLabel} testId={testId} esporta={esporta} svgRef={ref}>
      <Trame p="ic" />
      {[...Array(d.passi)].map((_, c) => <text key={c} x={LW + c * CW + CW / 2} y={18} textAnchor="middle" fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{t("ispeziona.passo", { n: c + 1 })}</text>)}
      {d.geo.map((g) => (
        <g key={g.chiave}>
          <rect x={0} y={g.y} width={d.w - 20} height={g.h} strokeDasharray={g.staff ? "7 5" : undefined} style={{ fill: g.staff ? C.fascia : "none", fillOpacity: 0.3, stroke: C.tenue }} />
          <rect x={0} y={g.y} width={LW} height={g.h} strokeDasharray={g.staff ? "7 5" : undefined} style={{ fill: C.fascia, fillOpacity: 0.6, stroke: C.tenue }} />
          {dueRighe(g.nome, 24).map((r, k, tutte) => <text key={k} x={10} y={g.y + g.h / 2 + (k - (tutte.length - 1) / 2) * 15 + 4} fontSize={12.5} fontWeight={600} style={{ fill: C.testo }}>{r}</text>)}
          {g.staff ? <text x={10} y={g.y + g.h - 7} fontSize={10.5} style={{ fill: C.tenue }}>{t("ispeziona.staffCorsia")}</text> : null}
        </g>
      ))}
      {d.voci.flatMap((b) => b.deps.map((a) => ({ a: per.get(a), b }))).map(({ a, b }) => {
        const p = a && d.pos.get(a.id), q = d.pos.get(b.id);
        if (!a || !p || !q) return null;
        const x1 = p.x + W, y1 = p.y + H / 2, x2 = q.x, y2 = q.y + H / 2, k = (x2 - x1) / 2, tra = passaggio(a, b);
        return <path key={`${a.id}>${b.id}`} d={`M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2 - 2},${y2}`} fill="none" markerEnd={`url(#ic-${tra ? "f" : "s"})`} style={{ stroke: tra ? C.testo : C.tenue, strokeWidth: tra ? 2.4 : 1.3 }} />;
      })}
      {d.voci.map((v) => {
        const p = d.pos.get(v.id);
        if (!p) return null;
        if (v.tappa) { const cx = p.x + W / 2, cy = p.y + H / 2; return (
          <g key={v.id} data-testid="isp-corsia-voce" {...apri(onApri, v)}><title>{v.nome}</title>
            <path d={`M${cx},${cy - 24} L${cx + 26},${cy} L${cx},${cy + 24} L${cx - 26},${cy} z`} style={{ fill: C.forte }} />
            <text x={cx} y={p.y + H + 10} textAnchor="middle" fontSize={11} fontWeight={600} style={{ fill: C.testo }}>{dueRighe(v.nome, 26)[0]}</text>
          </g>); }
        return (
          <g key={v.id} data-testid="isp-corsia-voce" {...apri(onApri, v)}><title>{v.nome}</title>
            <rect x={p.x} y={p.y} width={W} height={H} rx={5} strokeDasharray={v.staff ? "6 4" : undefined} style={{ fill: `url(#ic-${idx(v) % 5})`, stroke: C.testo, strokeWidth: 1.3 }} />
            <Num x={p.x + 9} y={p.y + 14} v={v} />
            {dueRighe(v.nome, 28).map((r, k) => <text key={k} x={p.x + 9} y={p.y + 31 + k * 13.5} fontSize={12} fontWeight={600} style={{ fill: C.testo }}>{r}</text>)}
          </g>
        );
      })}
    </Cornice>
  );
}

/* ------------------------------------------------------------------ 4. tempi */
export function VistaTempi({ soggetto, onApri, nomeFile, ariaLabel, testId }: Props) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const { ref, esporta } = useEsporta(nomeFile);
  const { idx } = useUnita(soggetto.voci);
  const LW = 340, RH = 36, TESTA = 48;
  const d = useMemo(() => {
    const dat = soggetto.voci.filter((v) => !Number.isNaN(v.s) && !Number.isNaN(v.e)), fuori = soggetto.voci.length - dat.length;
    const lv = livelli(soggetto.voci), righe = [...dat].sort((a, b) => a.s - b.s || (lv.get(a.id) ?? 0) - (lv.get(b.id) ?? 0) || a.e - b.e);
    const t0 = Math.min(...righe.map((v) => v.s), 0), t1 = Math.max(...righe.map((v) => v.e), t0 + 1);
    const px = soggetto.scala === "giorni" ? 6.4 : soggetto.scala === "ore" ? 26 : 70;
    return { righe, fuori, t0, t1, px, w: LW + (t1 - t0) * px + 190, h: TESTA + righe.length * RH + 30 };
  }, [soggetto]);
  const X = (g: number) => LW + (g - d.t0) * d.px + 10;
  const y = (i: number) => TESTA + i * RH;
  const pos = new Map(d.righe.map((v, i) => [v.id, i]));
  const per = new Map(d.righe.map((v) => [v.id, v]));
  const ticks: ReactNode[] = [];
  if (soggetto.scala === "giorni") {
    let mese = -1;
    for (let g = Math.floor(d.t0); g <= d.t1; g++) {
      const dt = dataDiGiorno(g);
      if (dt.getUTCDate() === 1 || g === Math.floor(d.t0)) if (dt.getUTCMonth() !== mese) { mese = dt.getUTCMonth(); ticks.push(<g key={`m${g}`}><line x1={X(g)} x2={X(g)} y1={8} y2={d.h - 20} style={{ stroke: C.tenue }} /><text x={X(g) + 4} y={22} fontSize={11.5} fontWeight={600} style={{ fill: C.testo }}>{new Intl.DateTimeFormat("it-IT", { month: "long", timeZone: "UTC" }).format(dt)}</text></g>); }
      if (dt.getUTCDay() === 1) ticks.push(<g key={`w${g}`}><line x1={X(g)} x2={X(g)} y1={TESTA - 6} y2={d.h - 20} style={{ stroke: C.bordo }} /><text x={X(g) + 2} y={TESTA - 9} fontSize={9.5} style={{ fill: C.tenue }}>{dt.getUTCDate()}</text></g>);
    }
  } else {
    const passo = soggetto.scala === "passi" ? 1 : d.t1 - d.t0 <= 12 ? 1 : d.t1 - d.t0 <= 40 ? 4 : d.t1 - d.t0 <= 100 ? 8 : 20;
    for (let g = d.t0; g <= d.t1; g += passo) ticks.push(<g key={g}><line x1={X(g)} x2={X(g)} y1={TESTA - 8} y2={d.h - 20} style={{ stroke: C.bordo }} /><text x={X(g)} y={TESTA - 14} textAnchor="middle" fontSize={11} style={{ fill: C.tenue }}>{fmt.numero(soggetto.scala === "passi" ? g + 1 : g, 0)}</text></g>);
  }
  const quando = (v: Voce) => (soggetto.scala === "giorni" ? (v.inizio ? `${fmt.data(v.inizio)}${v.fine && v.fine !== v.inizio ? ` – ${fmt.data(v.fine)}` : ""}` : "") : soggetto.scala === "ore" ? (v.ore === null ? t("ispeziona.oreNonDichiarate") : t("ispeziona.ore", { ore: fmt.numero(v.ore, 1) })) : "");
  return (
    <div className="space-y-2">
      {d.fuori > 0 ? <p className="text-xs text-muted-foreground" data-testid="isp-senza-tempo">{t("ispeziona.senzaTempo", { count: d.fuori })}</p> : null}
      <Cornice id="isp-tempi" w={d.w} h={d.h} ariaLabel={ariaLabel} testId={testId} esporta={esporta} svgRef={ref}>
        <Trame p="it" />
        {ticks}
        <text x={LW} y={d.h - 6} fontSize={11} style={{ fill: C.tenue }}>{t(`ispeziona.asse.${soggetto.scala}`)}</text>
        {d.righe.map((v, i) => i % 2 === 0 ? <rect key={`r${v.id}`} x={0} y={y(i)} width={d.w} height={RH} style={{ fill: C.fascia, fillOpacity: 0.3 }} /> : null)}
        {d.righe.flatMap((b) => b.deps.map((a) => ({ a: per.get(a), b }))).map(({ a, b }) => {
          if (!a) return null;
          const x1 = X(a.e), y1 = y(pos.get(a.id)!) + RH / 2, x2 = X(b.s), y2 = y(pos.get(b.id)!) + RH / 2, tra = passaggio(a, b);
          return <path key={`${a.id}>${b.id}`} d={`M${x1},${y1} H${x1 + 7} V${y2} H${x2 - 1}`} fill="none" markerEnd={`url(#it-${tra ? "f" : "s"})`} style={{ stroke: tra ? C.testo : C.tenue, strokeWidth: tra ? 1.8 : 1.2 }} />;
        })}
        {d.righe.map((v, i) => {
          const yy = y(i);
          if (v.tappa) return (
            <g key={v.id} data-testid="isp-tempo-voce" {...apri(onApri, v)}><title>{v.nome}</title>
              <text x={26} y={yy + 22} fontSize={12.5} fontWeight={600} style={{ fill: C.testo }}>{dueRighe(v.nome, 40)[0]}</text>
              <path d={`M${X(v.s)},${yy + 7} L${X(v.s) + 10},${yy + 18} L${X(v.s)},${yy + 29} L${X(v.s) - 10},${yy + 18} z`} style={{ fill: C.forte }} />
              <text x={X(v.s) + 16} y={yy + 22} fontSize={11} style={{ fill: C.tenue }}>{quando(v)}</text>
            </g>
          );
          const w = Math.max(v.ore === null && soggetto.scala === "ore" ? 14 : 4, (v.e - v.s) * d.px - 2);
          return (
            <g key={v.id} data-testid="isp-tempo-voce" {...apri(onApri, v)}><title>{v.nome}</title>
              <text x={10} y={yy + 15} fontSize={12} fontWeight={600} style={{ fill: C.testo }}>{`${v.n ?? ""}. ${dueRighe(v.nome, 40)[0] ?? ""}`}</text>
              <text x={10} y={yy + 29} fontSize={10.5} style={{ fill: C.tenue }}>{(v.unitaNome ?? v.esecutore ?? "").slice(0, 52)}</text>
              <rect x={X(v.s)} y={yy + 8} width={w} height={20} rx={3} strokeDasharray={v.staff || (soggetto.scala === "ore" && v.ore === null) ? "4 3" : undefined} style={{ fill: soggetto.scala === "ore" && v.ore === null ? "none" : `url(#it-${idx(v) % 5})`, stroke: C.testo, strokeWidth: 1.3 }} />
              <text x={X(v.s) + w + 7} y={yy + 22} fontSize={11} style={{ fill: C.tenue }}>{quando(v)}</text>
            </g>
          );
        })}
      </Cornice>
    </div>
  );
}
