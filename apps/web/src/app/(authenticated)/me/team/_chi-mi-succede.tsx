"use client";

/**
 * «Chi mi succede» (giro 3, voce G3-13, vista 2; bozza scelta da Enzo il 14/12/2026).
 *
 * Chi coprirebbe il mio posto e quelli della mia squadra, con la prontezza dichiarata dalla
 * Direzione Risorse Umane. Per il mio posto solo la copertura, senza i nomi dei candidati (ADR-0069,
 * raccomandazione: al titolare solo la copertura); per i posti che riportano al mio, titolare,
 * criticità e quanti candidati. Dati da `/v1/me/successione`.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import type { ChiMiSuccede, PostoSquadra } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { isApiError } from "@/lib/api/errors";
import { useFormat } from "@/lib/format";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { StatusPill } from "@/components/status-pill";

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

export function ChiMiSuccedeSezione() {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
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
            {mio.positionTitle} · {t("chiMiSuccede.criticitaDi", { criticita: crit(mio.criticality) })}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-5">
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.copertura")}</p>
              <p className="text-sm text-foreground" data-testid="chi-mi-succede-candidati">{t("chiMiSuccede.candidati", { count: mio.candidates, n: n(mio.candidates) })}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.prontiOra")}</p>
              <p className="text-sm tabular-nums text-foreground">{n(mio.readyNow)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.entroAnno")}</p>
              <p className="text-sm tabular-nums text-foreground">{n(mio.withinYear)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.entroDueAnni")}</p>
              <p className="text-sm tabular-nums text-foreground">{n(mio.withinTwoYears)}</p></div>
            <div><p className="text-xs text-muted-foreground">{t("chiMiSuccede.aggiornata")}</p>
              <p className="text-sm text-foreground">{mio.updatedOn ? fmt.data(mio.updatedOn) : "—"}</p></div>
          </div>
          <p><StatusPill tone={statoPosto(mio, t).tono}>{statoPosto(mio, t).testo}</StatusPill></p>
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
                      <tr key={p.positionId} data-testid="chi-mi-succede-posto" className="border-b border-border/60 last:border-0">
                        <td className="py-2 pr-3 font-medium text-foreground">{p.positionTitle}</td>
                        <td className="py-2 pr-3 text-foreground">{p.holders.length > 0 ? p.holders.join("; ") : t("chiMiSuccede.vacante")}</td>
                        <td className="py-2 pr-3 text-foreground">{crit(p.criticality)}</td>
                        <td className="py-2 pr-3 text-foreground">
                          {p.candidates === 0 ? t("chiMiSuccede.nessuno") : t("chiMiSuccede.candidati", { count: p.candidates, n: n(p.candidates) })}
                        </td>
                        <td className="py-2"><StatusPill tone={st.tono}>{st.testo}</StatusPill></td>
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
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
