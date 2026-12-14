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
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ContestoPersona, MeCareerCandidate } from "@heuresys/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import { useFormat } from "@/lib/format";

const fascia = (nome: string | null) => (nome ?? "").replace(/^Fascia\s+/i, "");

export function DoveSei({ c }: { c: ContestoPersona }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const d = c.dove.dati;
  if (!d.positionTitle) return null;
  return (
    <Card data-testid="career-target-dove">
      <CardHeader>
        <CardTitle as="h2">{d.positionTitle}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {[d.unitName,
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
        {testo ? <p className="text-sm text-foreground">{testo}</p> : null}
        {inAttesa.length > 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="career-target-in-attesa">
            {t("careerTarget.primoPasso.inAttesa", {
              count: inAttesa.length,
              n: fmt.numero(inAttesa.length),
              posizioni: inAttesa.map((x) => x.positionTitle).join(", "),
            })}
            {c.dichiarato.al ? ` ${t("careerTarget.primoPasso.inAttesaDal", { data: fmt.data(c.dichiarato.al) })}` : ""}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Tessera({ titolo, valore, nota, testId }: { titolo: string; valore: ReactNode; nota: ReactNode; testId: string }) {
  return (
    <div data-testid={testId} className="rounded-card border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{titolo}</p>
      <p className="mt-1 text-sm font-medium text-foreground">{valore}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>
    </div>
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
  return (
    <section data-testid="career-target-poggia" className="space-y-2">
      <h2 className="text-sm font-medium text-foreground">{t("careerTarget.poggia.titolo")}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Tessera testId="poggia-valutazioni" titolo={t("careerTarget.poggia.valutazioni")}
          valore={c.valutazioni.quanti === 0 ? nonSi : t("careerTarget.poggia.comunicate", { count: c.valutazioni.quanti, n: n(c.valutazioni.quanti) })}
          nota={ultima?.rating != null
            ? t("careerTarget.poggia.ultimaValutazione", { anno: ultima.periodEnd?.slice(0, 4) ?? "—", voto: fmt.numeroFisso(ultima.rating, 2) })
            : al(c.valutazioni.al)} />
        <Tessera testId="poggia-obiettivi" titolo={t("careerTarget.poggia.obiettivi")}
          valore={c.obiettivi.quanti === 0 ? nonSi
            : ob.closedAvgPct !== null
              ? t("careerTarget.poggia.chiusiMedia", { count: ob.closed, n: n(ob.closed), pct: fmt.percento(ob.closedAvgPct, "0-100", 0) })
              : t("careerTarget.poggia.chiusi", { count: ob.closed, n: n(ob.closed) })}
          nota={c.obiettivi.quanti === 0 ? nonSi : `${t("careerTarget.poggia.aperti", { count: ob.open, n: n(ob.open) })} · ${al(c.obiettivi.al)}`} />
        <Tessera testId="poggia-competenze" titolo={t("careerTarget.poggia.competenze")}
          valore={comp.required === 0 ? nonSi : t("careerTarget.poggia.rilevate", { rilevate: n(comp.required - comp.notAssessed), richieste: n(comp.required) })}
          nota={al(c.competenze.al)} />
        <Tessera testId="poggia-obblighi" titolo={t("careerTarget.poggia.obblighi")}
          valore={c.obblighi.quanti === 0 ? nonSi
            : obb.open === 0
              ? t("careerTarget.poggia.obblighiNessunoAperto", { count: c.obblighi.quanti, n: n(c.obblighi.quanti) })
              : t("careerTarget.poggia.obblighiAperti", { count: obb.open, n: n(obb.open) })}
          nota={al(c.obblighi.al)} />
        <Tessera testId="poggia-successione" titolo={t("careerTarget.poggia.successione")}
          valore={c.successione.quanti === 0 ? t("careerTarget.poggia.nessunPiano")
            : t("careerTarget.poggia.candidata", { count: c.successione.quanti, n: n(c.successione.quanti) })}
          nota={c.successione.quanti === 0 ? t("careerTarget.poggia.prontezzaHr") : al(c.successione.al)} />
      </div>
    </section>
  );
}
