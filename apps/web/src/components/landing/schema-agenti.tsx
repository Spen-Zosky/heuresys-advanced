"use client";
/**
 * Schema animato dell'organizzazione degli agenti, nella hero della landing pubblica.
 *
 * Scelte di Enzo del 13/12/2026 (thread «Riscrivere la landing page di Heuresys»): flusso in cinque
 * passi con brevi messaggi e barra dei passi in basso (variante «2c + barra»); in alto «CEO & Staff»,
 * sotto Divisione, Direzione e Filiale; bollino «IA» viola pieno come la «y» del logo; sulla Persona
 * il busto a linee, che diventa il busto con la spunta quando la persona conferma.
 *
 * È un'illustrazione del modo di lavorare, non un dato: nessuna chiamata, nessun dato del tenant.
 * Con «riduci movimento» attivo lo schema resta fermo, completo, sul passo «Decide».
 * L'animazione gira solo mentre lo schema è visibile e la scheda del browser è in primo piano.
 */
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";

const NS = "http://www.w3.org/2000/svg";
const BLU = "#5e9df5";
const CIANO = "#34d3dc";
const GIALLO = "#f8bd55";
const VIOLA = "#a855f7";
const BORDO = "#2e3342";
const FONDO = "#131720";
const SCURO = "#1d2230";

const MID_X = [80, 230, 380] as const;
const SPEC_X = [[40, 80, 120], [190, 230, 270], [340, 380, 420]] as const;
const SPEC = SPEC_X.flat();
const RAMI = ["M230 62 V92", "M230 92 H80 V118", "M230 92 V118", "M230 92 H380 V118"];
const SALITE = MID_X.flatMap((x, i) => SPEC_X[i]!.map((sx) => `M${x} 168 V196 H${sx} V215`));
const STELLA = (cx: number, cy: number, s: number) =>
  `M${cx},${cy - s} C${cx + s * 0.12},${cy - s * 0.2} ${cx + s * 0.2},${cy - s * 0.12} ${cx + s},${cy} ` +
  `C${cx + s * 0.2},${cy + s * 0.12} ${cx + s * 0.12},${cy + s * 0.2} ${cx},${cy + s} ` +
  `C${cx - s * 0.12},${cy + s * 0.2} ${cx - s * 0.2},${cy + s * 0.12} ${cx - s},${cy} ` +
  `C${cx - s * 0.2},${cy - s * 0.12} ${cx - s * 0.12},${cy - s * 0.2} ${cx},${cy - s}Z`;
/** Icone Lucide (ISC), le stesse della piattaforma: user-round e user-round-check. */
const BUSTO = '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>';
const BUSTO_SPUNTA = '<path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="m16 19 2 2 4-4"/>';

type Testi = Record<string, string>;

export default function SchemaAgenti() {
  const { t, i18n } = useTranslation("landing");
  const radice = useRef<HTMLDivElement>(null);
  const testi = useRef<Testi>({});
  const [fermo, setFermo] = useState(false);
  const fermoRif = useRef(false);
  useEffect(() => { fermoRif.current = fermo; }, [fermo]);
  const chiavi = [
    "chipAsk", "chipInvolve", "chipDiv", "chipDir", "chipBranch", "chipConfirm", "badgeReady", "badgeConfirmed", "personaReal", "prepareAll",
  ];
  const testiOra: Testi = Object.fromEntries(chiavi.map((k) => [k, t(`schema.${k}`)]));
  useEffect(() => { testi.current = testiOra; });
  const passi = [t("schema.step1"), t("schema.step2"), t("schema.step3"), t("schema.step4"), t("schema.step5")];

  useEffect(() => {
    const el = radice.current;
    if (!el) return;
    const svg = el.querySelector("svg")!;
    const q = <T extends Element>(s: string) => el.querySelector(s) as T;
    const qa = <T extends Element>(s: string) => Array.from(el.querySelectorAll(s)) as T[];
    const strato = q<SVGGElement>("[data-strato]");
    const busto = q<SVGGElement>("[data-busto]");
    const etichetta = q<SVGGElement>("[data-etichetta]");
    const etichettaTesto = q<SVGTextElement>("[data-etichetta] text");
    const barre = qa<HTMLElement>("[data-barra]");
    const nomi = qa<HTMLElement>("[data-passo]");
    const messaggio = q<HTMLElement>("[data-messaggio]");
    const unita = qa<SVGGElement>("[data-unita]");
    const persona = q<SVGGElement>("[data-persona]");
    const cima = q<SVGGElement>("[data-cima]");
    const anelli = qa<SVGCircleElement>("[data-anello]");

    const mettiBusto = (spunta: boolean) => {
      busto.innerHTML = `<title>${testi.current.personaReal}</title>` + (spunta ? BUSTO_SPUNTA : BUSTO);
    };
    const passo = (k: number) => {
      barre.forEach((b, i) => { b.style.background = i < k ? BLU : i === k ? GIALLO : BORDO; });
      nomi.forEach((n, i) => { n.dataset.stato = i === k ? "ora" : i < k ? "fatto" : "dopo"; });
      const T = testi.current;
      messaggio.textContent = [T.chipAsk, T.chipInvolve, T.prepareAll, T.badgeReady, T.badgeConfirmed][k] ?? "";
    };
    const accendi = (g: SVGGElement, colore: string | null) => {
      const r = g.querySelector("rect")!;
      if (!r.dataset.base) r.dataset.base = r.getAttribute("stroke") ?? BORDO;
      r.setAttribute("stroke", colore ?? r.dataset.base);
      r.style.filter = colore ? "url(#lp-alone)" : "";
    };
    const mostraEtichetta = (testo: string | null) => {
      if (testo) etichettaTesto.textContent = testo;
      etichetta.style.opacity = testo ? "1" : "0";
    };

    const ridotto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (ridotto) {
      passo(4);
      mettiBusto(true);
      [persona, cima, ...unita].forEach((g) => accendi(g, g === persona ? GIALLO : BLU));
      mostraEtichetta(testi.current.badgeConfirmed!);
      return;
    }

    let vivo = true;
    let visibile = true;
    const io = new IntersectionObserver(([e]) => { visibile = !!e?.isIntersecting; }, { threshold: 0.2 });
    io.observe(el);
    const attesa = (ms: number) =>
      new Promise<void>((ok) => {
        let resto = ms;
        let prima = performance.now();
        const giro = (ora: number) => {
          if (!vivo) return;
          if (visibile && !document.hidden && !fermoRif.current) resto -= ora - prima;
          prima = ora;
          if (resto <= 0) ok(); else requestAnimationFrame(giro);
        };
        requestAnimationFrame(giro);
      });
    const punto = (d: string, colore: string, durata: number, indietro = false) =>
      new Promise<void>((ok) => {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        const L = p.getTotalLength();
        const c = document.createElementNS(NS, "circle");
        c.setAttribute("r", "3.5");
        c.setAttribute("fill", colore);
        c.setAttribute("filter", "url(#lp-alone)");
        strato.appendChild(c);
        let fatto = 0;
        let prima = performance.now();
        const giro = (ora: number) => {
          if (!vivo) { c.remove(); return; }
          if (visibile && !document.hidden && !fermoRif.current) fatto += ora - prima;
          prima = ora;
          const k = Math.min(1, fatto / durata);
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          const pt = p.getPointAtLength((indietro ? 1 - e : e) * L);
          c.setAttribute("cx", String(pt.x));
          c.setAttribute("cy", String(pt.y));
          if (k < 1) requestAnimationFrame(giro); else { c.remove(); ok(); }
        };
        requestAnimationFrame(giro);
      });
    const fumetto = (x: number, y: number, testo: string, colore: string, ms: number) => {
      const g = document.createElementNS(NS, "g");
      g.style.opacity = "0";
      g.style.transition = "opacity .35s";
      const tx = document.createElementNS(NS, "text");
      tx.setAttribute("font-size", "10.5");
      tx.setAttribute("fill", colore);
      tx.textContent = testo;
      g.appendChild(tx);
      strato.appendChild(g);
      const w = tx.getComputedTextLength() + 16;
      const cx = Math.max(w / 2 + 2, Math.min(458 - w / 2, x));
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("x", String(cx - w / 2));
      r.setAttribute("y", String(y));
      r.setAttribute("width", String(w));
      r.setAttribute("height", "20");
      r.setAttribute("rx", "10");
      r.setAttribute("fill", SCURO);
      r.setAttribute("stroke", colore);
      r.setAttribute("stroke-opacity", "0.6");
      g.insertBefore(r, tx);
      tx.setAttribute("x", String(cx - w / 2 + 8));
      tx.setAttribute("y", String(y + 14));
      requestAnimationFrame(() => { g.style.opacity = "1"; });
      void attesa(ms).then(() => { g.style.opacity = "0"; return attesa(400); }).then(() => g.remove());
    };
    const anello = (i: number) =>
      anelli[i]?.animate([{ r: 11, opacity: 0.9 }, { r: 22, opacity: 0 }] as Keyframe[], { duration: 1400, easing: "ease-out" });
    const salita = (i: number) => SALITE[i]!;
    const tutte = SPEC.map((_, i) => i);

    (async () => {
      while (vivo) {
        const T = testi.current;
        mettiBusto(false);
        passo(0);
        accendi(persona, GIALLO);
        fumetto(54, 64, T.chipAsk!, GIALLO, 2600);
        await punto("M100 40 H160", GIALLO, 700);
        await attesa(700);
        if (!vivo) return;
        accendi(cima, BLU);
        passo(1);
        fumetto(230, 94, T.chipInvolve!, BLU, 1900);
        await Promise.all(MID_X.map((x) => punto(`M230 62 V92 H${x} V118`, BLU, 800)));
        unita.forEach((u) => accendi(u, BLU));
        await attesa(700);
        passo(2);
        fumetto(80, 174, T.chipDiv!, CIANO, 2200);
        fumetto(230, 174, T.chipDir!, CIANO, 2200);
        fumetto(380, 174, T.chipBranch!, CIANO, 2200);
        await Promise.all(tutte.map((i) => punto(salita(i), CIANO, 700)));
        for (const i of tutte) { anello(i); await attesa(90); }
        await attesa(900);
        passo(3);
        await Promise.all(tutte.map((i) => punto(salita(i), GIALLO, 700, true)));
        await Promise.all(MID_X.map((x) => punto(`M230 62 V92 H${x} V118`, GIALLO, 800, true)));
        await punto("M100 40 H160", GIALLO, 700, true);
        mostraEtichetta(T.badgeReady!);
        passo(4);
        await attesa(1300);
        mostraEtichetta(T.badgeConfirmed!);
        busto.style.opacity = "0";
        await attesa(250);
        mettiBusto(true);
        busto.style.opacity = "1";
        fumetto(54, 64, T.chipConfirm!, GIALLO, 1400);
        await attesa(1500);
        mostraEtichetta(null);
        [persona, cima, ...unita].forEach((g) => accendi(g, null));
        await attesa(800);
      }
    })();

    void svg;
    return () => {
      vivo = false;
      io.disconnect();
      strato.replaceChildren();
      mostraEtichetta(null);
      [persona, cima, ...unita].forEach((g) => accendi(g, null));
    };
  }, [i18n.language]);

  const unitaNomi = [t("schema.unitDiv"), t("schema.unitDir"), t("schema.unitBranch")];
  return (
    <div ref={radice} data-testid="landing-schema" className="rounded-xl border border-[#2e3342] bg-[#0b0e14] p-6 max-sm:px-3 max-sm:py-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="whitespace-nowrap text-[11px] uppercase tracking-[0.03em] text-[#9ca3af] max-sm:whitespace-normal max-sm:text-xs">
          {t("schema.caption")}
        </p>
        <button type="button" data-testid="landing-schema-pausa" onClick={() => setFermo((f) => !f)}
          aria-label={fermo ? t("schema.play") : t("schema.pause")} title={fermo ? t("schema.play") : t("schema.pause")}
          className="-mt-2 -mr-2 inline-flex size-9 motion-reduce:hidden shrink-0 items-center justify-center rounded-md text-[#9ca3af] hover:bg-[#1d2230] hover:text-[#f2f4f8] focus-visible:outline-2 focus-visible:outline-[#5e9df5]">
          {fermo ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
        </button>
      </div>
      <svg viewBox="0 0 460 300" width="100%" role="img" aria-label={t("schema.aria")} className="block">
        <defs>
          <filter id="lp-alone" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <g fontSize="12" fontFamily="inherit">
          <g stroke={BORDO} strokeWidth="1.5" fill="none">
            {[...RAMI, ...SALITE].map((d) => <path key={d} d={d} />)}
          </g>
          <g data-persona="">
            <rect x="8" y="22" width="92" height="36" rx="18" fill={FONDO} stroke="#6b7280" style={{ transition: "stroke .4s" }} />
            <text x="54" y="44" textAnchor="middle" fill="#f2f4f8" fontWeight="600">{t("schema.persona")}</text>
            <path d="M100 40 H160" stroke="#6b7280" strokeDasharray="3 3" fill="none" />
            <circle cx="96" cy="22" r="11.5" fill={GIALLO} />
            <g data-busto="" transform="translate(88.5 14.5) scale(0.625)" fill="none" stroke={SCURO} strokeWidth="2.4"
              strokeLinecap="round" strokeLinejoin="round" style={{ transition: "opacity .25s" }}
              dangerouslySetInnerHTML={{ __html: BUSTO }} />
          </g>
          <g data-cima="">
            <rect x="160" y="18" width="140" height="44" rx="8" fill={FONDO} stroke={BLU} style={{ transition: "stroke .4s" }} />
            <text x="230" y="44" textAnchor="middle" fill="#f2f4f8" fontWeight="600">{t("schema.top")}</text>
            <Bollino x={300} y={18} testo={t("schema.ia")} />
          </g>
          {MID_X.map((x, i) => (
            <g key={x} data-unita="">
              <rect x={x - 62} y="118" width="124" height="50" rx="8" fill={FONDO} stroke={BORDO} style={{ transition: "stroke .4s" }} />
              <text x={x} y="147" textAnchor="middle" fill="#f2f4f8" fontWeight="600">{unitaNomi[i]}</text>
              <Bollino x={x + 62} y={118} testo={t("schema.ia")} />
            </g>
          ))}
          {SPEC.map((x) => (
            <g key={x}>
              <circle cx={x} cy="226" r="11" fill={FONDO} stroke={CIANO} />
              <circle data-anello="" cx={x} cy="226" r="11" fill="none" stroke={CIANO} opacity="0" />
              <path d={STELLA(x, 226, 5)} fill={VIOLA} />
            </g>
          ))}
          <g data-strato="" />
          <g data-etichetta="" style={{ opacity: 0, transition: "opacity .4s" }}>
            <rect x="272" y="64" width="180" height="26" rx="13" fill={SCURO} stroke={GIALLO} />
            <text x="362" y="81" textAnchor="middle" fill={GIALLO} fontSize="11"> </text>
          </g>
          <text x="230" y="268" textAnchor="middle" fill="#9ca3af" fontSize="11">{t("schema.specialists")}</text>
          <text x="230" y="288" textAnchor="middle" fill={GIALLO} fontSize="11.5" fontWeight="700" letterSpacing="0.8">{t("schema.decides")}</text>
        </g>
      </svg>
      <p data-messaggio="" aria-hidden="true" className="mt-3 min-h-10 text-center text-sm text-[#f2f4f8] sm:hidden" />
      <ol className="mx-2 mt-3 flex gap-1.5 max-sm:mx-0" aria-hidden="true">
        {passi.map((p, i) => (
          <li key={p} className="flex-1">
            <div data-barra="" className="h-[3px] rounded-sm transition-colors duration-500" style={{ background: BORDO }} />
            <div data-passo="" data-stato="dopo"
              className="mt-1.5 text-center text-[11px] text-[#9ca3af] transition-colors duration-500 data-[stato=fatto]:text-[#cbd5e1] data-[stato=ora]:font-semibold data-[stato=ora]:text-[#f2f4f8] max-sm:text-xs">
              <span className="max-sm:hidden">{i + 1} · </span>{p}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Bollino({ x, y, testo }: { x: number; y: number; testo: string }) {
  const bx = x - 28 + 6;
  const by = y - 8;
  return (
    <g>
      <rect x={bx} y={by} width="28" height="16" rx="8" fill={VIOLA} />
      <path d={STELLA(bx + 8, by + 8, 4)} fill="#fff" />
      <text x={bx + 19} y={by + 11.5} textAnchor="middle" fill="#fff" fontSize="9.5" fontWeight="700">{testo}</text>
    </g>
  );
}
