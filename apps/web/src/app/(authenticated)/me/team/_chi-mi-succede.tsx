"use client";

/**
 * «Chi mi succede» (giro 3, voce G3-13, vista 2; bozza scelta da Enzo il 14/12/2026).
 *
 * Chi coprirebbe il mio posto e quelli della mia squadra, con la prontezza dichiarata dalla
 * Direzione Risorse Umane. Per il mio posto solo la copertura, senza i nomi dei candidati (ADR-0069,
 * raccomandazione: al titolare solo la copertura); per i posti che riportano al mio, titolare,
 * criticità e quanti candidati. Dati da `/v1/me/successione`.
 *
 * Ogni dato si apre (Enzo, 19/12/2026): posizioni e titolari aprono la scheda rapida; la copertura e
 * lo stato aprono il quadro del posto. Chi ha il permesso di leggere la successione
 * (`career_succession:read`, la Direzione Risorse Umane) apre il dettaglio con i candidati; gli
 * altri vedono la copertura per prontezza, senza i nomi.
 */
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import type { ChiMiSuccede, Copertura, PostoSquadra } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { isApiError } from "@/lib/api/errors";
import { useFormat } from "@/lib/format";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { StatusPill } from "@/components/status-pill";
import { Riferimento } from "@/components/scheda-rapida";
import { ApriPosto, DettaglioPostoProvider, useDettaglioPosto } from "@/components/successione/dettaglio-posto";
import { useCan } from "@/lib/api/auth";
import { MODALE } from "@/lib/modale";

/** Un posto di cui si apre il quadro della copertura. */
interface PostoAperto extends Copertura {
  positionId: string;
  positionTitle: string;
  criticality: string | null;
}

const RANGO: Record<string, number> = { ENTRY: 1, MID: 2, SENIOR: 3, LEAD: 4, EXECUTIVE: 5 };
const PESO_CRITICITA: Record<string, number> = { REGISTRO: 5, CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

function statoPosto(p: { candidates: number; readyNow: number }, t: TFunction) {
  if (p.candidates === 0) return { testo: t("chiMiSuccede.stato.scoperto"), tono: "danger" as const };
  if (p.readyNow === 0) return { testo: t("chiMiSuccede.stato.nessunoOra"), tono: "warning" as const };
  return { testo: t("chiMiSuccede.stato.coperto"), tono: "success" as const };
}

/** Il posto più esposto: senza candidati, poi il livello di ruolo più alto, poi la criticità. */
function piuEsposto(team: PostoSquadra[]): PostoSquadra | null {
  const scoperti = team.filter((p) => p.readyNow === 0);
  if (scoperti.length === 0) return null;
  return [...scoperti].sort((a, b) =>
    (a.candidates === 0 ? 0 : 1) - (b.candidates === 0 ? 0 : 1)
    || (RANGO[b.seniority ?? ""] ?? 0) - (RANGO[a.seniority ?? ""] ?? 0)
    || (PESO_CRITICITA[b.criticality ?? ""] ?? 0) - (PESO_CRITICITA[a.criticality ?? ""] ?? 0)
    || a.positionTitle.localeCompare(b.positionTitle, "it"))[0] ?? null;
}

/** Il quadro della copertura di un posto, senza nomi: per chi non legge la successione dell'azienda. */
function FinestraCopertura({ posto, onChiudi }: { posto: PostoAperto | null; onChiudi: () => void }) {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const n = (v: number) => fmt.numero(v);
  return (
    <Dialog open={!!posto} onOpenChange={(o) => { if (!o) onChiudi(); }}>
      {posto ? (
        <DialogContent className={MODALE.media} data-testid="chi-mi-succede-finestra">
          <DialogTitle className="text-lg font-bold leading-tight">{posto.positionTitle}</DialogTitle>
          <DialogDescription className="text-xs">{t("chiMiSuccede.finestra.descrizione")}</DialogDescription>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><dt className="text-xs text-muted-foreground">{t("chiMiSuccede.col.posizione")}</dt>
              <dd className="text-sm"><Riferimento tipo="posizione" id={posto.positionId}>{posto.positionTitle}</Riferimento></dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("chiMiSuccede.col.criticita")}</dt>
              <dd className="text-sm">{posto.criticality ? t(`chiMiSuccede.criticita.${posto.criticality}`) : "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("chiMiSuccede.finestra.piano")}</dt>
              <dd className="text-sm">{posto.hasPlan ? t("chiMiSuccede.finestra.pianoSi") : t("chiMiSuccede.finestra.pianoNo")}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("chiMiSuccede.aggiornata")}</dt>
              <dd className="text-sm">{posto.updatedOn ? fmt.data(posto.updatedOn) : "—"}</dd></div>
          </dl>
          <table className="mt-4 w-full text-sm" data-testid="chi-mi-succede-finestra-prontezze">
            <caption className="sr-only">{t("chiMiSuccede.copertura")}</caption>
            <tbody>
              {([
                [t("chiMiSuccede.copertura"), posto.candidates],
                [t("chiMiSuccede.prontiOra"), posto.readyNow],
                [t("chiMiSuccede.entroAnno"), posto.withinYear],
                [t("chiMiSuccede.entroDueAnni"), posto.withinTwoYears],
                [t("chiMiSuccede.finestra.oltre"), Math.max(0, posto.candidates - posto.readyNow - posto.withinYear - posto.withinTwoYears)],
              ] as const).map(([k, v]) => (
                <tr key={k} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 pr-3 text-muted-foreground">{k}</td>
                  <td className="py-1.5 text-right tabular-nums">{n(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted-foreground">{t("chiMiSuccede.finestra.nomi")}</p>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

export function ChiMiSuccedeSezione() {
  return (
    <DettaglioPostoProvider>
      <Sezione />
    </DettaglioPostoProvider>
  );
}

function Sezione() {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const leggeSuccessione = useCan("career_succession:read");
  const [aperto, setAperto] = useState<PostoAperto | null>(null);
  const dettaglio = useDettaglioPosto();
  // Il clic sulla riga apre ciò che apre la copertura: il dettaglio con i nomi a chi può, altrimenti il quadro.
  const apriRiga = (p: PostoAperto) =>
    leggeSuccessione && dettaglio ? dettaglio.apri({ tipo: "posto", id: p.positionId, titolo: p.positionTitle }) : setAperto(p);
  // Chi legge la successione dell'azienda apre il dettaglio con i candidati; gli altri il quadro senza nomi.
  const apri = (p: PostoAperto, testo: ReactNode, testId: string, conNomi: boolean) =>
    conNomi && leggeSuccessione ? (
      <ApriPosto passo={{ tipo: "posto", id: p.positionId, titolo: p.positionTitle }} testId={testId} className="text-primary">{testo}</ApriPosto>
    ) : (
      <button type="button" data-testid={testId} onClick={() => setAperto(p)}
        className="cursor-pointer rounded-sm text-left text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        {testo}
      </button>
    );
  const q = useQuery({
    queryKey: ["me", "successione"],
    queryFn: ({ signal }) => apiFetch<ChiMiSuccede>("/v1/me/successione", { signal }),
    staleTime: 60_000,
    retry: 0,
  });
  if (q.isLoading) return <StatoCaricamento testId="chi-mi-succede-loading" />;
  // Chi non ha il permesso di leggere la propria carriera non vede la sezione: la pagina resta la squadra.
  if (q.isError && isApiError(q.error) && q.error.status === 403) return null;
  if (q.isError) return <StatoErrore errore={q.error} testId="chi-mi-succede-error" onRiprova={() => void q.refetch()} />;
  const d = q.data;
  if (!d?.mine) return null;
  const mio = d.mine;
  const crit = (c: string | null) => (c ? t(`chiMiSuccede.criticita.${c}`) : "—");
  const n = (v: number) => fmt.numero(v);
  const esposto = piuEsposto(d.team);
  const scoperti = d.team.filter((p) => p.candidates === 0).length;

  return (
    <section className="space-y-6" data-testid="chi-mi-succede">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t("chiMiSuccede.titolo")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("chiMiSuccede.descrizione")}</p>
      </div>

      <Card data-testid="chi-mi-succede-mio">
        <CardHeader>
          <CardTitle as="h3">{t("chiMiSuccede.mioPosto")}</CardTitle>
          <p className="text-sm text-muted-foreground">
            <Riferimento tipo="posizione" id={mio.positionId}>{mio.positionTitle}</Riferimento> · {t("chiMiSuccede.criticitaDi", { criticita: crit(mio.criticality) })}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-5">
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.copertura")}</p>
              <p className="text-sm text-foreground" data-testid="chi-mi-succede-candidati">{apri(mio, t("chiMiSuccede.candidati", { count: mio.candidates, n: n(mio.candidates) }), "chi-mi-succede-apri-mio", false)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.prontiOra")}</p>
              <p className="text-sm tabular-nums text-foreground">{n(mio.readyNow)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.entroAnno")}</p>
              <p className="text-sm tabular-nums text-foreground">{n(mio.withinYear)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.entroDueAnni")}</p>
              <p className="text-sm tabular-nums text-foreground">{n(mio.withinTwoYears)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.aggiornata")}</p>
              <p className="text-sm text-foreground">{mio.updatedOn ? fmt.data(mio.updatedOn) : "—"}</p></div>
          </div>
          <p>{apri(mio, <StatusPill tone={statoPosto(mio, t).tono}>{statoPosto(mio, t).testo}</StatusPill>, "chi-mi-succede-apri-mio-stato", false)}</p>
          <p className="text-xs text-muted-foreground" data-testid="chi-mi-succede-nomi">{t("chiMiSuccede.nomi")}</p>
        </CardContent>
      </Card>

      {d.team.length > 0 ? (
        <Card data-testid="chi-mi-succede-squadra">
          <CardHeader>
            <CardTitle as="h3">{t("chiMiSuccede.squadra")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("chiMiSuccede.squadraDesc")}</p>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{t("chiMiSuccede.squadra")}</caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">{t("chiMiSuccede.col.posizione")}</th>
                    <th className="py-2 pr-3 font-medium">{t("chiMiSuccede.col.titolare")}</th>
                    <th className="py-2 pr-3 font-medium">{t("chiMiSuccede.col.criticita")}</th>
                    <th className="py-2 pr-3 font-medium">{t("chiMiSuccede.col.piano")}</th>
                    <th className="py-2 font-medium">{t("chiMiSuccede.col.stato")}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.team.map((p) => {
                    const st = statoPosto(p, t);
                    return (
                      <tr key={p.positionId} data-testid="chi-mi-succede-posto" tabIndex={0} title={t("chiMiSuccede.apriRiga")}
                        onClick={() => apriRiga(p)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); apriRiga(p); } }}
                        className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                        <td className="py-2 pr-3"><Riferimento tipo="posizione" id={p.positionId}>{p.positionTitle}</Riferimento></td>
                        <td className="py-2 pr-3 text-foreground">
                          {p.holders.length > 0
                            ? p.holders.map((h, i) => (
                              <span key={h.userId}>{i > 0 ? "; " : ""}<Riferimento tipo="persona" id={h.userId}>{h.name}</Riferimento></span>
                            ))
                            : t("chiMiSuccede.vacante")}
                        </td>
                        <td className="py-2 pr-3 text-foreground">{crit(p.criticality)}</td>
                        <td className="py-2 pr-3 text-foreground">
                          {apri(p, p.candidates === 0 ? t("chiMiSuccede.nessuno") : t("chiMiSuccede.candidati", { count: p.candidates, n: n(p.candidates) }), "chi-mi-succede-apri-posto", true)}
                        </td>
                        <td className="py-2">{apri(p, <StatusPill tone={st.tono}>{st.testo}</StatusPill>, "chi-mi-succede-apri-stato", true)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {esposto ? (
        <Card data-testid="chi-mi-succede-primo-passo">
          <CardHeader><CardTitle as="h3">{t("chiMiSuccede.primoPasso")}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground">
              {scoperti === d.team.length
                ? t("chiMiSuccede.primoPassoTuttiScoperti", { count: d.team.length, n: n(d.team.length), posizione: esposto.positionTitle })
                : t("chiMiSuccede.primoPassoEsposto", { posizione: esposto.positionTitle })}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{t("chiMiSuccede.primoPassoAzione")}</p>
            <p className="mt-2 text-sm">{apri(esposto, t("chiMiSuccede.apriPosto", { posizione: esposto.positionTitle }), "chi-mi-succede-apri-esposto", true)}</p>
          </CardContent>
        </Card>
      ) : null}
      <FinestraCopertura posto={aperto} onChiudi={() => setAperto(null)} />
    </section>
  );
}
