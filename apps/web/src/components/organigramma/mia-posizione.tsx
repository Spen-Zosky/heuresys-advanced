"use client";

/**
 * apps/web/src/components/organigramma/mia-posizione.tsx — «La mia posizione» (Il mio spazio).
 *
 * Bozza C scelta da Enzo il 7/12/2026: non l'organigramma del cliente, ma solo dove sta chi è
 * collegato. Nella stessa area navigabile degli organigrammi (Adatta, zoom, trascinamento, doppio
 * clic che apre la scheda), due catene affiancate: a sinistra le unità dalla Direzione Generale fino
 * alla propria, a destra la linea di riporto delle posizioni fino alla propria. I dati sono quelli
 * vivi dell'organigramma (`GET /v1/me/organigramma`); «Aggiorna» li ricalcola.
 */
import { useMemo, type KeyboardEvent, type MouseEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { Button } from "@heuresys/ui";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { isApiError } from "@/lib/api/errors";
import { righe } from "@/lib/organigramma-blocchi";
import { iniziali, miaPosizione } from "@/lib/mia-posizione";
import { useRubrica } from "@/lib/leggibile";
import { Riferimento, useScheda, type TipoScheda } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import { AreaNavigabile, ATTR_OGGETTO } from "./area-navigabile";
import { useOrganigramma } from "./dati";

const C = {
  vertice: "var(--foreground)",
  suVertice: "var(--background)",
  riquadro: "var(--card)",
  testo: "var(--foreground)",
  tenue: "var(--muted-foreground)",
  bordo: "var(--muted-foreground)",
  scelto: "var(--primary)",
  linea: "var(--muted-foreground)",
  cerchio: "var(--muted)",
};
const UW = 360, GAP = 22, TESTA = 34, COL2 = UW + 64, PW = 360, R = 18, RIGA = 16;

/** Le righe di un riquadro di unità e la sua altezza: il testo va a capo, non si taglia (regola di Enzo). */
function testiUnita(nome: string, titolo: string | null) {
  const n = righe(nome, 42, 4), tt = titolo ? righe(titolo, 50, 3) : [];
  return { n, tt, h: 26 + n.length * RIGA + 18 + tt.length * 14 + 24 };
}
function testiPosizione(titolo: string) {
  const tt = righe(titolo, 50, 3);
  return { tt, h: 30 + tt.length * 14 + 8 };
}

export function MiaPosizione({ testId = "mia-posizione" }: { testId?: string }) {
  const { t } = useTranslation("common");
  const fmt = useFormat();
  const qc = useQueryClient();
  const io = useQuery({ queryKey: ["me", "profile"], queryFn: ({ signal }) => apiFetch<{ userId: string }>("/v1/me/profile", { signal }), retry: false, staleTime: 300_000 });
  const q = useOrganigramma(null);
  const rubrica = useRubrica();
  const schede = useScheda();
  const m = useMemo(() => miaPosizione(q.data, io.data?.userId), [q.data, io.data?.userId]);

  const aggiorna = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["me", "organigramma"] }),
      qc.invalidateQueries({ queryKey: ["me", "rubrica"] }),
    ]);
  };

  if (q.isLoading || io.isLoading) return <StatoCaricamento />;
  if (q.isError && isApiError(q.error) && q.error.status === 404)
    return <StatoVuoto titolo={t("miaPosizione.senzaPosizione")} motivo={t("miaPosizione.senzaPosizioneMotivo")} testId={`${testId}-vuoto`} />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("organigramma.errore")} testId={`${testId}-errore`} onRiprova={() => void q.refetch()} />;
  if (io.isError) return <StatoErrore errore={io.error} titolo={t("organigramma.errore")} testId={`${testId}-errore`} onRiprova={() => void io.refetch()} />;
  if (!m) return <StatoVuoto titolo={t("miaPosizione.senzaPosizione")} motivo={t("miaPosizione.senzaPosizioneMotivo")} testId={`${testId}-vuoto`} />;

  const apri = (tipo: TipoScheda, id: string | null) => (id && schede ? () => schede.apri(tipo, id) : undefined);
  const tasto = (f?: () => void) => (e: KeyboardEvent) => {
    if (f && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); f(); }
  };
  const livello = (tipo: string | null) => t(`miaPosizione.livello.${tipo ?? "altro"}`, { defaultValue: t("miaPosizione.livello.altro") }).toLocaleUpperCase("it-IT");

  const bu = m.unita.map((u) => testiUnita(u.nome, u.responsabile ? u.titoloResponsabile : null));
  const bp = m.riporti.map((p) => testiPosizione(p.titolo));
  const yU = bu.reduce<number[]>((a, _b, i) => [...a, i ? a[i - 1]! + bu[i - 1]!.h + GAP : TESTA], []);
  const yP = bp.reduce<number[]>((a, _b, i) => [...a, i ? a[i - 1]! + bp[i - 1]!.h + GAP : TESTA], []);
  const hU = bu.length ? yU[yU.length - 1]! + bu[bu.length - 1]!.h : TESTA;
  const hP = bp.length ? yP[yP.length - 1]! + bp[bp.length - 1]!.h : TESTA;
  const larghezza = COL2 + 2 * R + 12 + PW + 4;
  const altezza = Math.max(hU, hP) + 4;
  const io_ = rubrica.data?.persone.find((p) => p.id === io.data?.userId);
  const capo = io_?.capoId ? rubrica.data?.persone.find((p) => p.id === io_.capoId) : undefined;
  const unitaMia = m.unita[m.unita.length - 1];

  const oggetto = (f: (() => void) | undefined, etichetta: string) => ({
    [ATTR_OGGETTO]: "",
    role: f ? "button" : undefined,
    tabIndex: f ? 0 : undefined,
    "aria-label": f ? etichetta : undefined,
    onDoubleClick: f ? (e: MouseEvent) => { e.stopPropagation(); f(); } : undefined,
    onKeyDown: tasto(f),
    style: { cursor: f ? "pointer" : "default", outline: "none" },
    className: "focus-visible:opacity-80",
  });

  return (
    <div className="space-y-3" data-testid={testId}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" data-testid={`${testId}-sintesi`}>
        <span><span className="text-muted-foreground">{t("miaPosizione.posizione")}: </span><Riferimento tipo="posizione" id={m.posizioneId}>{m.posizione}</Riferimento></span>
        {unitaMia ? <span><span className="text-muted-foreground">{t("miaPosizione.unita")}: </span><Riferimento tipo="unita" id={unitaMia.id}>{unitaMia.nome}</Riferimento></span> : null}
        <span>
          <span className="text-muted-foreground">{t("miaPosizione.responsabile")}: </span>
          {capo ? <Riferimento tipo="persona" id={capo.id}>{capo.etichetta}</Riferimento> : rubrica.isLoading ? "…" : t("miaPosizione.nessuno")}
        </span>
        <span><span className="text-muted-foreground">{t("miaPosizione.tiRiportano")}: </span>{m.tiRiportano ? t("miaPosizione.posizioni", { count: m.tiRiportano }) : t("miaPosizione.nessuno")}</span>
        <span className="ml-auto text-xs text-muted-foreground" data-testid={`${testId}-calcolato`}>{t("organigramma.calcolato", { quando: fmt.dataOra(q.data!.calcolatoIl) })}</span>
        <Button type="button" variant="outline" size="sm" onClick={() => void aggiorna()} disabled={q.isFetching} data-testid={`${testId}-aggiorna`}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
          {q.isFetching ? t("organigramma.aggiornando") : t("organigramma.aggiorna")}
        </Button>
      </div>
      {m.altrePosizioni ? <p className="text-xs text-muted-foreground">{t("miaPosizione.altrePosizioni", { count: m.altrePosizioni })}</p> : null}
      <p className="text-xs text-muted-foreground">{t("miaPosizione.legenda")}{m.societa ? ` ${t("miaPosizione.societa", { societa: m.societa })}` : ""}</p>
      <AreaNavigabile larghezza={larghezza} altezza={altezza} altezzaMax="65vh" testId={`${testId}-area`} ariaLabel={t("miaPosizione.aria")}>
        <svg width={larghezza} height={altezza} viewBox={`0 0 ${larghezza} ${altezza}`} fontFamily="Inter, Arial, Helvetica, sans-serif" className="block" role="group" aria-label={t("miaPosizione.aria")}>
          <text x={0} y={14} fontSize={12} fontWeight={600} style={{ fill: C.tenue }}>{t("miaPosizione.catenaUnita")}</text>
          <text x={COL2} y={14} fontSize={12} fontWeight={600} style={{ fill: C.tenue }}>{t("miaPosizione.lineaRiporto")}</text>

          {m.unita.map((u, i) => {
            const y = yU[i]!, { n, tt, h } = bu[i]!;
            const mia = i === m.unita.length - 1;
            const testo = u.vertice ? C.suVertice : C.testo;
            const tenue = u.vertice ? C.suVertice : C.tenue;
            const f = apri("unita", u.id);
            const yR = y + 26 + n.length * RIGA + 14;
            return (
              <g key={u.id} data-anello-unita={u.id} {...(mia ? { "data-mia-unita": "" } : {})} {...oggetto(f, u.nome)}>
                <title>{u.nome}</title>
                {i ? <path d={`M${UW / 2},${y - GAP} V${y}`} style={{ stroke: C.linea }} strokeWidth={1.25} /> : null}
                <rect x={0.5} y={y} width={UW - 1} height={h} rx={6} style={{ fill: u.vertice ? C.vertice : C.riquadro, stroke: mia ? C.scelto : C.bordo }} strokeWidth={mia ? 3 : 1.1} />
                <text x={14} y={y + 18} fontSize={9.5} letterSpacing="0.08em" style={{ fill: tenue }}>{livello(u.tipo)}</text>
                {n.map((r, k) => <text key={k} x={14} y={y + 36 + k * RIGA} fontSize={13.5} fontWeight={600} style={{ fill: testo }}>{r}</text>)}
                <text x={14} y={yR} fontSize={12} fontWeight={u.responsabile ? 700 : 400} fontStyle={u.responsabile ? undefined : "italic"} style={{ fill: u.responsabile ? testo : tenue }}>
                  {u.responsabile ?? t("miaPosizione.senzaResponsabile")}
                </text>
                {tt.map((r, k) => <text key={`t${k}`} x={14} y={yR + 15 + k * 14} fontSize={11} style={{ fill: tenue }}>{r}</text>)}
                <text x={14} y={y + h - 10} fontSize={10.5} style={{ fill: tenue }}>{t("organigramma.conSotto", { count: u.addettiTotali })}</text>
              </g>
            );
          })}

          {m.riporti.map((p, i) => {
            const y = yP[i]!, { tt, h } = bp[i]!;
            const mia = i === m.riporti.length - 1;
            const xp = COL2 + 2 * R + 12;
            const f = apri("posizione", p.id);
            return (
              <g key={p.id} data-anello-posizione={p.id} {...(mia ? { "data-mia-posizione": "" } : {})} {...oggetto(f, p.titolo)}>
                <title>{p.titolo}</title>
                {i ? <path d={`M${xp + PW / 2},${y - GAP} V${y}`} style={{ stroke: C.linea }} strokeWidth={1.25} /> : null}
                <circle cx={COL2 + R} cy={y + h / 2} r={R} style={{ fill: mia ? C.vertice : C.cerchio }} />
                <text x={COL2 + R} y={y + h / 2 + 4} fontSize={11} textAnchor="middle" style={{ fill: mia ? C.suVertice : C.testo }}>{iniziali(p.titolare)}</text>
                <rect x={xp} y={y + 0.5} width={PW} height={h - 1} rx={Math.min(26, h / 2)} style={{ fill: C.riquadro, stroke: mia ? C.scelto : C.bordo }} strokeWidth={mia ? 3 : 1.1} />
                <text x={xp + 20} y={y + 21} fontSize={12.5} fontWeight={700} style={{ fill: p.titolare ? C.testo : C.tenue }} fontStyle={p.titolare ? undefined : "italic"}>
                  {p.titolare ?? t("miaPosizione.vacante")}
                </text>
                {tt.map((r, k) => <text key={k} x={xp + 20} y={y + 37 + k * 14} fontSize={11} style={{ fill: C.tenue }}>{r}</text>)}
              </g>
            );
          })}
        </svg>
      </AreaNavigabile>
    </div>
  );
}
