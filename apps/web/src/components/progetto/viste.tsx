"use client";

/**
 * apps/web/src/components/progetto/viste.tsx — il diagramma a blocchi e il workflow a corsie di un progetto
 * (Enzo, 2026-12-02: processi e progetti con le stesse viste e gli stessi principi dell'organigramma).
 *
 * I dati sono quelli di `GET /v1/projects/:id/scheda`. Convenzioni dell'organigramma, applicate alle unità:
 *   · gerarchia verticale per la linea: i blocchi scendono per passo (precedenza), le unità di LINEA hanno il
 *     contorno pieno;
 *   · le unità di STAFF (relazione dichiarata dal modello, `organization_unit_relation`) stanno in un gruppo
 *     laterale tratteggiato, con i collegamenti tratteggiati;
 *   · nelle corsie la linea sta sopra e lo staff sotto, con il contorno tratteggiato.
 * Le frecce fra unità diverse sono più spesse di quelle dentro la stessa unità. Doppio clic su una voce la apre.
 * Dove il piano è vuoto si dice come popolarlo, senza disegnare niente di finto.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { ProjectScheda } from "@heuresys/shared";
import { AreaNavigabile, ATTR_OGGETTO } from "@/components/organigramma/area-navigabile";
import { SCALA_MIN_LEGGIBILE } from "@/lib/navigazione-area";
import { dueRighe } from "@/components/processo/diagrammi";
import { propsApribili } from "@/components/processo/corsie-fasi";
import { Esporta, useEsporta } from "./gantt";
import { corsie, nomeFaseDi, passaggio, passi, vociDelPiano, type Fase } from "./viste-logica";

const C = { riquadro: "var(--card)", fascia: "var(--muted)", testo: "var(--foreground)", tenue: "var(--muted-foreground)", forte: "var(--primary)" };
const W = 220, H = 70;

type Props = { scheda: ProjectScheda; onApri?: (phaseId: string) => void; nomeFile: string; ariaLabel: string; testId?: string };

function Frecce({ id }: { id: string }) {
  return (
    <defs>
      <marker id={`${id}-s`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" style={{ fill: C.tenue }} /></marker>
      <marker id={`${id}-f`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" style={{ fill: C.testo }} /></marker>
    </defs>
  );
}

function apribile(onApri: Props["onApri"], id: string, nome: string) {
  return onApri ? { [ATTR_OGGETTO]: "", ...propsApribili(nome, () => onApri(id)) } : {};
}

export function Vuoto({ testo, testId }: { testo: string; testId: string }) {
  return <p className="text-sm text-muted-foreground" data-testid={testId}>{testo}</p>;
}

export function BlocchiProgetto({ scheda, onApri, nomeFile, ariaLabel, testId }: Props) {
  const { t } = useTranslation("hr");
  const { ref, esporta } = useEsporta(nomeFile);
  const d = useMemo(() => {
    const voci = vociDelPiano(scheda), pa = passi(scheda, voci), righe = Math.max(0, ...voci.map((v) => pa.get(v.phaseId) ?? 0)) + 1;
    const sup = (v: Fase) => v.unitRelation === "STAFF";
    const linea = [...Array(righe)].map((_, r) => voci.filter((v) => (pa.get(v.phaseId) ?? 0) === r && !sup(v)));
    const staff = [...Array(righe)].map((_, r) => voci.filter((v) => (pa.get(v.phaseId) ?? 0) === r && sup(v)));
    const col = Math.max(1, ...linea.map((r) => r.length)), lw = col * (W + 30) - 30, haStaff = staff.some((r) => r.length);
    const sx = lw + 100, pos = new Map<string, { x: number; y: number }>();
    linea.forEach((r, i) => { const x0 = (lw - (r.length * (W + 30) - 30)) / 2; r.forEach((v, j) => pos.set(v.phaseId, { x: x0 + j * (W + 30), y: 40 + i * (H + 56) })); });
    staff.forEach((r, i) => r.forEach((v, j) => pos.set(v.phaseId, { x: sx + j * (W + 30), y: 40 + i * (H + 56) })));
    const colS = Math.max(1, ...staff.map((r) => r.length));
    const larghezza = haStaff ? sx + colS * (W + 30) : lw + 20, altezza = righe * (H + 56) + 30;
    return { voci, pos, larghezza, altezza, sx, haStaff, colS, righe, staff, sup };
  }, [scheda]);
  const perId = new Map(d.voci.map((v) => [v.phaseId, v]));
  const id = "bl-prog";
  const ys = d.staff.map((r, i) => (r.length ? i : -1)).filter((i) => i >= 0);

  return (
    <AreaNavigabile scalaMinFit={SCALA_MIN_LEGGIBILE} larghezza={d.larghezza + 20} altezza={d.altezza} ariaLabel={ariaLabel} {...(testId ? { testId } : {})} strumenti={<Esporta onClick={esporta} />}>
      <svg ref={ref} role="group" aria-label={ariaLabel} width={d.larghezza + 20} height={d.altezza} viewBox={`-10 0 ${d.larghezza + 20} ${d.altezza}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block">
        <Frecce id={id} />
        {d.haStaff && ys.length ? (
          <g>
            <rect x={d.sx - 16} y={40 + ys[0]! * (H + 56) - 30} width={d.colS * (W + 30) - 30 + 32} height={(ys.at(-1)! - ys[0]!) * (H + 56) + H + 50} rx={8}
              style={{ fill: C.fascia, fillOpacity: 0.35, stroke: C.tenue, strokeWidth: 1 }} strokeDasharray="6 5" />
            <text x={d.sx - 6} y={40 + ys[0]! * (H + 56) - 14} fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{t("projects.viste.staff")}</text>
          </g>
        ) : null}
        {scheda.dependencies.map((x) => {
          const a = d.pos.get(x.predecessorId), b = d.pos.get(x.successorId), A = perId.get(x.predecessorId), B = perId.get(x.successorId);
          if (!a || !b || !A || !B) return null;
          const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y, k = Math.abs(y2 - y1) * 0.5, tra = passaggio(A, B), tratt = d.sup(A) || d.sup(B);
          return <path key={x.dependencyId} d={`M${x1},${y1} C${x1},${y1 + k} ${x2},${y2 - k} ${x2},${y2 - 2}`} fill="none" markerEnd={`url(#${id}-${tra ? "f" : "s"})`}
            strokeDasharray={tratt ? "6 5" : undefined} style={{ stroke: tra ? C.testo : C.tenue, strokeWidth: tra ? 2 : 1.3 }} />;
        })}
        {d.voci.map((v) => {
          const p = d.pos.get(v.phaseId)!;
          if (v.kind === "MILESTONE") {
            return (
              <g key={v.phaseId} data-testid="blocco-tappa" {...apribile(onApri, v.phaseId, v.name)}>
                <title>{v.name}</title>
                <rect x={p.x} y={p.y + 14} width={W} height={H - 28} rx={(H - 28) / 2} style={{ fill: C.forte }} />
                <text x={p.x + W / 2} y={p.y + H / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={600} style={{ fill: "var(--primary-foreground)" }}>{dueRighe(v.name, 26)[0]}</text>
              </g>
            );
          }
          const fase = nomeFaseDi(scheda, v);
          return (
            <g key={v.phaseId} data-testid="blocco-voce" {...apribile(onApri, v.phaseId, v.name)}>
              <title>{v.name}</title>
              <rect x={p.x} y={p.y} width={W} height={H} rx={5} strokeDasharray={d.sup(v) ? "6 4" : undefined} style={{ fill: d.sup(v) ? C.fascia : C.riquadro, stroke: C.testo, strokeWidth: 1.3 }} />
              {fase ? <text x={p.x + 10} y={p.y + 15} fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{fase}</text> : null}
              {dueRighe(v.name, 28).map((r, k) => <text key={k} x={p.x + 10} y={p.y + 32 + k * 14} fontSize={12.5} fontWeight={600} style={{ fill: C.testo }}>{r}</text>)}
              <text x={p.x + 10} y={p.y + H - 8} fontSize={11} style={{ fill: C.tenue }}>{v.unitName ?? t("projects.viste.senzaUnita")}</text>
            </g>
          );
        })}
      </svg>
    </AreaNavigabile>
  );
}

export function CorsieProgetto({ scheda, onApri, nomeFile, ariaLabel, testId }: Props) {
  const { t } = useTranslation("hr");
  const { ref, esporta } = useEsporta(nomeFile);
  const d = useMemo(() => {
    const voci = vociDelPiano(scheda), pa = passi(scheda, voci), passiN = Math.max(0, ...voci.map((v) => pa.get(v.phaseId) ?? 0)) + 1;
    const LW = 200, CW = 250, CH = 64, PAD = 14;
    const lane = [...(voci.some((v) => v.kind === "MILESTONE") ? [{ chiave: "tappe", id: null, nome: t("projects.viste.tappe"), staff: false }] : []), ...corsie(voci, t("projects.viste.senzaUnita"))];
    const chiaveDi = (v: Fase) => (v.kind === "MILESTONE" ? "tappe" : v.unitId ?? "senza");
    const pos = new Map<string, { x: number; y: number }>(), geo: { chiave: string; nome: string; staff: boolean; y: number; h: number }[] = [];
    let y = 34;
    for (const L of lane) {
      const mie = voci.filter((v) => chiaveDi(v) === L.chiave), cont = new Map<number, number>();
      for (const v of mie) { const c = pa.get(v.phaseId) ?? 0; const k = cont.get(c) ?? 0; cont.set(c, k + 1); pos.set(v.phaseId, { x: LW + c * CW + (CW - 210) / 2, y: y + PAD + k * (CH + 10) }); }
      const h = Math.max(1, ...cont.values()) * (CH + 10) + PAD * 2;
      geo.push({ chiave: L.chiave, nome: L.nome, staff: L.staff, y, h });
      y += h;
    }
    return { voci, pos, geo, passiN, LW, CW, CH, larghezza: LW + passiN * CW, altezza: y + 6 };
  }, [scheda, t]);
  const perId = new Map(d.voci.map((v) => [v.phaseId, v]));
  const id = "co-prog";

  return (
    <AreaNavigabile scalaMinFit={SCALA_MIN_LEGGIBILE} larghezza={d.larghezza + 20} altezza={d.altezza} ariaLabel={ariaLabel} {...(testId ? { testId } : {})} strumenti={<Esporta onClick={esporta} />}>
      <svg ref={ref} role="group" aria-label={ariaLabel} width={d.larghezza + 20} height={d.altezza} viewBox={`-10 0 ${d.larghezza + 20} ${d.altezza}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block">
        <Frecce id={id} />
        {[...Array(d.passiN)].map((_, c) => (
          <text key={c} x={d.LW + c * d.CW + d.CW / 2} y={18} textAnchor="middle" fontSize={11} fontWeight={600} style={{ fill: C.tenue }}>{t("projects.viste.passo", { n: c + 1 })}</text>
        ))}
        {d.geo.map((g) => (
          <g key={g.chiave}>
            <rect x={0} y={g.y} width={d.larghezza} height={g.h} strokeDasharray={g.staff ? "7 5" : undefined} style={{ fill: g.staff ? C.fascia : "none", fillOpacity: 0.3, stroke: C.tenue, strokeWidth: 1.2 }} />
            <rect x={0} y={g.y} width={d.LW} height={g.h} strokeDasharray={g.staff ? "7 5" : undefined} style={{ fill: C.fascia, fillOpacity: 0.6, stroke: C.tenue, strokeWidth: 1.2 }} />
            {dueRighe(g.nome, 24).map((r, k, tutte) => <text key={k} x={10} y={g.y + g.h / 2 + (k - (tutte.length - 1) / 2) * 15 + 4} fontSize={12.5} fontWeight={600} style={{ fill: C.testo }}>{r}</text>)}
            {g.staff ? <text x={10} y={g.y + g.h - 8} fontSize={10.5} style={{ fill: C.tenue }}>{t("projects.viste.staffCorsia")}</text> : null}
          </g>
        ))}
        {scheda.dependencies.map((x) => {
          const a = d.pos.get(x.predecessorId), b = d.pos.get(x.successorId), A = perId.get(x.predecessorId), B = perId.get(x.successorId);
          if (!a || !b || !A || !B) return null;
          const x1 = a.x + 210, y1 = a.y + d.CH / 2, x2 = b.x, y2 = b.y + d.CH / 2, k = (x2 - x1) / 2, tra = passaggio(A, B);
          return <path key={x.dependencyId} d={`M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2 - 2},${y2}`} fill="none" markerEnd={`url(#${id}-${tra ? "f" : "s"})`} style={{ stroke: tra ? C.testo : C.tenue, strokeWidth: tra ? 2.2 : 1.3 }} />;
        })}
        {d.voci.map((v) => {
          const p = d.pos.get(v.phaseId)!;
          if (v.kind === "MILESTONE") {
            const cx = p.x + 105, cy = p.y + d.CH / 2;
            return (
              <g key={v.phaseId} data-testid="corsia-tappa" {...apribile(onApri, v.phaseId, v.name)}>
                <title>{v.name}</title>
                <path d={`M${cx},${cy - 24} L${cx + 24},${cy} L${cx},${cy + 24} L${cx - 24},${cy} z`} style={{ fill: C.forte }} />
                <text x={cx} y={p.y + d.CH + 12} textAnchor="middle" fontSize={11} fontWeight={600} style={{ fill: C.testo }}>{dueRighe(v.name, 26)[0]}</text>
              </g>
            );
          }
          return (
            <g key={v.phaseId} data-testid="corsia-voce" {...apribile(onApri, v.phaseId, v.name)}>
              <title>{v.name}</title>
              <rect x={p.x} y={p.y} width={210} height={d.CH} rx={5} strokeDasharray={v.unitRelation === "STAFF" ? "6 4" : undefined} style={{ fill: C.riquadro, stroke: C.testo, strokeWidth: 1.3 }} />
              {dueRighe(v.name, 28).map((r, k) => <text key={k} x={p.x + 9} y={p.y + 22 + k * 14} fontSize={12} fontWeight={600} style={{ fill: C.testo }}>{r}</text>)}
            </g>
          );
        })}
      </svg>
    </AreaNavigabile>
  );
}
