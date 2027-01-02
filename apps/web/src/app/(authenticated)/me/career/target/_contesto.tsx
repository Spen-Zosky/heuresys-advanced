"use client";

/**
 * La prossima tappa, vista 1 del giro 3 (voce G3-13, domanda D01; bozza scelta da Enzo il
 * 14/12/2026): dove sei, il tuo primo passo e su che cosa poggia la pagina. Tutto da
 * `/v1/me/contesto` (G3-12), che per ogni sezione dice quante righe ha e di che data è il dato.
 *
 * - «in questo lavoro dal» legge la catena degli incarichi sullo stesso ruolo: il riordino del
 *   4/8/2026 non è un cambio di lavoro;
 * - le competenze mai valutate non sono un divario: si contano a parte e, se ci sono, il primo
 *   passo è farle rilevare, perché senza la rilevazione la distanza non si sa;
 * - la prontezza è quella dichiarata dalla Direzione Risorse Umane; quella calcolata resta spenta.
 *
 * Ogni dato si apre (Enzo, 19/12/2026): posizione e unità aprono la scheda rapida; ogni riquadro di
 * «Su che cosa poggia» apre una finestra con le righe su cui poggia e il rimando alla pagina che le
 * gestisce.
 */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { ContestoPersona, MeCareerCandidate } from "@heuresys/shared";
import { Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { useFormat } from "@/lib/format";
import { Riferimento } from "@/components/scheda-rapida";
import { MODALE } from "@/lib/modale";

const fascia = (nome: string | null) => (nome ?? "").replace(/^Fascia\s+/i, "");

export function DoveSei({ c }: { c: ContestoPersona }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const d = c.dove.dati;
  if (!d.positionTitle) return null;
  return (
    <Card data-testid="career-target-dove">
      <CardHeader>
        <CardTitle as="h2">
          {d.positionId ? <Riferimento tipo="posizione" id={d.positionId}>{d.positionTitle}</Riferimento> : d.positionTitle}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {d.unitId && d.unitName ? (
            <><Riferimento tipo="unita" id={d.unitId}>{d.unitName}</Riferimento>{" · "}</>
          ) : null}
          {[d.unitId ? null : d.unitName,
            d.positionSince ? t("careerTarget.dove.dal", { data: fmt.data(d.positionSince) }) : null,
            [fascia(d.bandName) ? t("careerTarget.dove.fascia", { fascia: fascia(d.bandName) }) : null,
             d.seniority ? t("careerTarget.dove.livello", { livello: t(`common:enums.jobRoleSeniority.${d.seniority}`) }) : null]
              .filter(Boolean).join(" · ") || null,
          ].filter(Boolean).join(" · ")}
        </p>
      </CardHeader>
      {d.controlFunction || d.leadership ? (
        <CardContent className="space-y-1">
          {d.controlFunction ? (
            <p className="text-sm text-foreground" data-testid="career-target-controllo">
              <span className="font-medium">{t("careerTarget.dove.funzione", { funzione: d.controlFunction })}</span>{" "}
              {t("careerTarget.funzioneControllo")}
            </p>
          ) : null}
          {d.leadership ? (
            <p className="text-sm text-muted-foreground" data-testid="career-target-leadership">{t("careerTarget.leadership")}</p>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

export function PrimoPasso({ c, candidati }: { c: ContestoPersona; candidati: MeCareerCandidate[] }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const comp = c.competenze.dati;
  const conPasso = candidati.find((x) => x.firstStepSkill);
  let testo: string | null = null;
  if (comp.notAssessed > 0) {
    testo = t("careerTarget.primoPasso.rileva", { count: comp.notAssessed, n: fmt.numero(comp.notAssessed) });
  } else if (conPasso?.firstStepSkill) {
    testo = conPasso.firstStepProficiency
      ? t("careerTarget.primoPasso.competenza", {
          competenza: conPasso.firstStepSkill,
          livello: t(`common:enums.proficiency.${conPasso.firstStepProficiency}`),
          posizione: conPasso.positionTitle,
        })
      : t("careerTarget.primoPasso.competenzaSenzaLivello", { competenza: conPasso.firstStepSkill, posizione: conPasso.positionTitle });
  }
  const inAttesa = c.dichiarato.dati.filter((x) => x.status === "PENDING_REVIEW");
  if (!testo && inAttesa.length === 0) return null;
  return (
    <Card data-testid="career-target-primo-passo">
      <CardHeader><CardTitle as="h2">{t("careerTarget.primoPasso.titolo")}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {testo ? (
          <p className="text-sm text-foreground">
            {testo}{" "}
            <Link href="/me/skills" className="text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
              data-testid="career-target-primo-passo-link">{t("careerTarget.primoPasso.apri")}</Link>
          </p>
        ) : null}
        {inAttesa.length > 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="career-target-in-attesa">
            {t("careerTarget.primoPasso.inAttesaPrima", { count: inAttesa.length, n: fmt.numero(inAttesa.length) })}{" "}
            {inAttesa.map((x, i) => (
              <span key={x.positionId}>
                {i > 0 ? ", " : null}
                <Riferimento tipo="posizione" id={x.positionId}>{x.positionTitle}</Riferimento>
              </span>
            ))}
            {c.dichiarato.al ? ` ${t("careerTarget.primoPasso.inAttesaDal", { data: fmt.data(c.dichiarato.al) })}` : ""}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

type Riquadro = "valutazioni" | "obiettivi" | "competenze" | "obblighi" | "successione";

const PAGINA: Record<Riquadro, string> = {
  valutazioni: "/me/performance",
  obiettivi: "/me/career?tab=obiettivi",
  competenze: "/me/skills",
  obblighi: "/me/learning",
  successione: "/me/career?tab=rischio",
};

function Tessera({ titolo, valore, nota, testId, onApri }: {
  titolo: string; valore: ReactNode; nota: ReactNode; testId: string; onApri: () => void;
}) {
  const { t } = useTranslation("ess");
  return (
    <button type="button" data-testid={testId} onClick={onApri} title={t("careerTarget.poggia.apri")}
      className="rounded-card border border-border bg-card p-3 text-left transition-colors hover:border-primary/60 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      <p className="text-xs text-muted-foreground">{titolo}</p>
      <p className="mt-1 text-sm font-medium text-primary underline decoration-primary/30 underline-offset-2">{valore}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>
    </button>
  );
}

function Righe({ righe }: { righe: [string, ReactNode][] }) {
  return (
    <table className="mt-3 w-full text-sm">
      <tbody>
        {righe.map(([k, v]) => (
          <tr key={k} className="border-b border-border/60 last:border-0">
            <td className="py-1.5 pr-3 text-muted-foreground">{k}</td>
            <td className="py-1.5 text-right tabular-nums">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FinestraPoggia({ c, aperto, onChiudi }: { c: ContestoPersona; aperto: Riquadro | null; onChiudi: () => void }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const n = (v: number) => fmt.numero(v);
  const nonSi = t("careerTarget.poggia.nonSiSa");
  const d = (v: string | null) => (v ? fmt.data(v) : nonSi);
  let corpo: ReactNode = null;
  if (aperto === "valutazioni") {
    corpo = c.valutazioni.dati.length === 0 ? <p className="mt-3 text-sm">{nonSi}</p> : (
      <table className="mt-3 w-full text-sm" data-testid="poggia-finestra-valutazioni">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-1.5 pr-3 font-normal">{t("careerTarget.poggia.finestra.periodo")}</th>
            <th className="py-1.5 pr-3 text-right font-normal">{t("careerTarget.poggia.finestra.voto")}</th>
            <th className="py-1.5 pr-3 font-normal">{t("careerTarget.poggia.finestra.calibrata")}</th>
            <th className="py-1.5 font-normal">{t("careerTarget.poggia.finestra.potenziale")}</th>
          </tr>
        </thead>
        <tbody>
          {c.valutazioni.dati.map((v, i) => (
            <tr key={`${v.periodEnd ?? "x"}-${i}`} className="border-b border-border/60 last:border-0">
              <td className="py-1.5 pr-3">{d(v.periodEnd)}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{v.rating !== null ? fmt.numeroFisso(v.rating, 2) : nonSi}</td>
              <td className="py-1.5 pr-3">{v.calibrated ? t("careerTarget.poggia.finestra.si") : t("careerTarget.poggia.finestra.no")}</td>
              <td className="py-1.5">{v.potential ? t(`common:enums.potential.${v.potential}`, { defaultValue: v.potential }) : nonSi}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (aperto === "obiettivi") {
    const o = c.obiettivi.dati;
    corpo = <Righe righe={[
      [t("careerTarget.poggia.finestra.chiusi"), n(o.closed)],
      [t("careerTarget.poggia.finestra.media"), o.closedAvgPct !== null ? fmt.percento(o.closedAvgPct, "0-100", 0) : nonSi],
      [t("careerTarget.poggia.finestra.aperti"), n(o.open)],
      [t("careerTarget.poggia.finestra.scaduti"), n(o.overdue)],
    ]} />;
  } else if (aperto === "competenze") {
    const k = c.competenze.dati;
    corpo = <Righe righe={[
      [t("careerTarget.poggia.finestra.richieste"), n(k.required)],
      [t("careerTarget.poggia.finestra.coperte"), n(k.covered)],
      [t("careerTarget.poggia.finestra.sotto"), n(k.below)],
      [t("careerTarget.poggia.finestra.nonRilevate"), n(k.notAssessed)],
    ]} />;
  } else if (aperto === "obblighi") {
    const o = c.obblighi.dati;
    corpo = <Righe righe={[
      [t("careerTarget.poggia.finestra.obblighiTotali"), n(c.obblighi.quanti)],
      [t("careerTarget.poggia.finestra.aperti"), n(o.open)],
      [t("careerTarget.poggia.finestra.scaduti"), n(o.overdue)],
      [t("careerTarget.poggia.finestra.prossima"), d(o.nextDeadline)],
    ]} />;
  } else if (aperto === "successione") {
    corpo = c.successione.dati.length === 0 ? <p className="mt-3 text-sm">{t("careerTarget.poggia.nessunPiano")}</p> : (
      <table className="mt-3 w-full text-sm" data-testid="poggia-finestra-successione">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-1.5 pr-3 font-normal">{t("careerTarget.poggia.finestra.posizione")}</th>
            <th className="py-1.5 font-normal">{t("careerTarget.poggia.finestra.prontezza")}</th>
          </tr>
        </thead>
        <tbody>
          {c.successione.dati.map((s) => (
            <tr key={s.positionId} className="border-b border-border/60 last:border-0">
              <td className="py-1.5 pr-3"><Riferimento tipo="posizione" id={s.positionId}>{s.positionTitle}</Riferimento></td>
              <td className="py-1.5">{s.readiness ? t(`hr:successione.prontezza.${s.readiness}`, { defaultValue: s.readiness }) : nonSi}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <Dialog open={aperto !== null} onOpenChange={(o) => { if (!o) onChiudi(); }}>
      {aperto ? (
        <DialogContent className={MODALE.media} data-testid={`poggia-finestra-${aperto}`}>
          <DialogTitle className="text-lg font-bold leading-tight">{t(`careerTarget.poggia.${aperto}`)}</DialogTitle>
          <DialogDescription className="text-xs">
            {t(`careerTarget.poggia.finestra.descrizione.${aperto}`)}
            {c[aperto].al ? ` ${t("careerTarget.poggia.al", { data: fmt.data(c[aperto].al) })}` : ""}
          </DialogDescription>
          {corpo}
          <p className="mt-4 text-sm">
            <Link href={PAGINA[aperto]} className="text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
              data-testid="poggia-finestra-pagina">{t(`careerTarget.poggia.finestra.pagina.${aperto}`)}</Link>
          </p>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

export function SuCheCosaPoggia({ c }: { c: ContestoPersona }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const n = (v: number) => fmt.numero(v);
  const nonSi = t("careerTarget.poggia.nonSiSa");
  const al = (d: string | null) => (d ? t("careerTarget.poggia.al", { data: fmt.data(d) }) : nonSi);
  const ultima = c.valutazioni.dati.find((v) => v.rating !== null);
  const ob = c.obiettivi.dati;
  const comp = c.competenze.dati;
  const obb = c.obblighi.dati;
  const [aperto, setAperto] = useState<Riquadro | null>(null);
  return (
    <section data-testid="career-target-poggia" className="space-y-2">
      <h2 className="text-sm font-medium text-foreground">{t("careerTarget.poggia.titolo")}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Tessera testId="poggia-valutazioni" onApri={() => setAperto("valutazioni")} titolo={t("careerTarget.poggia.valutazioni")}
          valore={c.valutazioni.quanti === 0 ? nonSi : t("careerTarget.poggia.comunicate", { count: c.valutazioni.quanti, n: n(c.valutazioni.quanti) })}
          nota={ultima?.rating != null
            ? t("careerTarget.poggia.ultimaValutazione", { anno: ultima.periodEnd?.slice(0, 4) ?? "—", voto: fmt.numeroFisso(ultima.rating, 2) })
            : al(c.valutazioni.al)} />
        <Tessera testId="poggia-obiettivi" onApri={() => setAperto("obiettivi")} titolo={t("careerTarget.poggia.obiettivi")}
          valore={c.obiettivi.quanti === 0 ? nonSi
            : ob.closedAvgPct !== null
              ? t("careerTarget.poggia.chiusiMedia", { count: ob.closed, n: n(ob.closed), pct: fmt.percento(ob.closedAvgPct, "0-100", 0) })
              : t("careerTarget.poggia.chiusi", { count: ob.closed, n: n(ob.closed) })}
          nota={c.obiettivi.quanti === 0 ? nonSi : `${t("careerTarget.poggia.aperti", { count: ob.open, n: n(ob.open) })} · ${al(c.obiettivi.al)}`} />
        <Tessera testId="poggia-competenze" onApri={() => setAperto("competenze")} titolo={t("careerTarget.poggia.competenze")}
          valore={comp.required === 0 ? nonSi : t("careerTarget.poggia.rilevate", { rilevate: n(comp.required - comp.notAssessed), richieste: n(comp.required) })}
          nota={al(c.competenze.al)} />
        <Tessera testId="poggia-obblighi" onApri={() => setAperto("obblighi")} titolo={t("careerTarget.poggia.obblighi")}
          valore={c.obblighi.quanti === 0 ? nonSi
            : obb.open === 0
              ? t("careerTarget.poggia.obblighiNessunoAperto", { count: c.obblighi.quanti, n: n(c.obblighi.quanti) })
              : t("careerTarget.poggia.obblighiAperti", { count: obb.open, n: n(obb.open) })}
          nota={al(c.obblighi.al)} />
        <Tessera testId="poggia-successione" onApri={() => setAperto("successione")} titolo={t("careerTarget.poggia.successione")}
          valore={c.successione.quanti === 0 ? t("careerTarget.poggia.nessunPiano")
            : t("careerTarget.poggia.candidata", { count: c.successione.quanti, n: n(c.successione.quanti) })}
          nota={c.successione.quanti === 0 ? t("careerTarget.poggia.prontezzaHr") : al(c.successione.al)} />
      </div>
      <FinestraPoggia c={c} aperto={aperto} onChiudi={() => setAperto(null)} />
    </section>
  );
}
