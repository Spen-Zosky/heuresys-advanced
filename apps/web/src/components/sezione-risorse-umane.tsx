"use client";

/**
 * apps/web/src/components/sezione-risorse-umane.tsx — la sezione «Risorse Umane» di ogni pagina di contesto.
 *
 * Enzo, 7/12/2026: il «Contesto HRMS» esce dal menu e il suo contenuto entra in ogni contesto (Contesto
 * Generale, Sede Centrale, CEO Staff, Divisioni, Direzioni, Filiali), riferito al solo perimetro della
 * pagina. La sezione è la stessa ovunque, così i numeri si confrontano:
 *   · «Cosa hanno trovato gli agenti»: le scoperte, ordinate per gravità, ognuna con le persone dietro il
 *     numero e la pagina dove si agisce (solo se chi guarda la può aprire);
 *   · sei riquadri (organico, uscite e permanenza, continuità dei ruoli, prestazione e merito, conformità
 *     e competenze, tempo e benessere), ogni valore con accanto quello dell'azienda;
 *   · le unità del contesto a confronto.
 * Tutto da GET /v1/contesti/risorse-umane: nessun numero calcolato qui. Le frasi si compongono dal codice
 * della scoperta e dai suoi numeri, in italiano o in inglese.
 */
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Activity, AlertTriangle, ArrowRight, Briefcase, Clock, Info, RefreshCw, ShieldAlert, Sparkles, TrendingDown, Trophy, Users,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import type { ContestoRu, RisorseUmaneResponse, RuScoperta } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat, type Formati } from "@/lib/format";
import { useEnumLabel } from "@/lib/enum-labels";
import { MODALE } from "@/lib/modale";
import { usePuoAprire } from "@/lib/pagina-aperta";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";

/** Dove si agisce, per codice di azione della scoperta. La pagina si mostra solo a chi la può aprire. */
const AZIONI: Record<string, string> = {
  certificazioni: "/learning/mandatory",
  obbligatori: "/learning/mandatory",
  successione: "/career-succession",
  talenti: "/talent-review",
  retribuzioni: "/analytics/compensation",
  ferie: "/time-off",
  clima: "/engagement",
  presenze: "/analytics/attendance",
  assunzioni: "/recruiting/requisitions",
};

const GRAVITA_STILE: Record<RuScoperta["gravita"], string> = {
  ALTA: "border-danger/40 bg-danger/5",
  MEDIA: "border-warning/40 bg-warning/5",
  INFO: "border-border bg-muted/30",
};
const GRAVITA_ETICHETTA: Record<RuScoperta["gravita"], string> = {
  ALTA: "bg-danger/15 text-danger",
  MEDIA: "bg-warning/15 text-warning",
  INFO: "bg-muted text-muted-foreground",
};

export function useRisorseUmane(contesto: ContestoRu, opzioni: { unitaId?: string | null; tenantId?: string | null; attiva?: boolean } = {}) {
  const qs = new URLSearchParams({ contesto });
  if (opzioni.unitaId) qs.set("unitaId", opzioni.unitaId);
  if (opzioni.tenantId) qs.set("tenantId", opzioni.tenantId);
  return useQuery({
    queryKey: ["contesti", "risorse-umane", contesto, opzioni.unitaId ?? null, opzioni.tenantId ?? null],
    queryFn: ({ signal }) => apiFetch<RisorseUmaneResponse>(`/v1/contesti/risorse-umane?${qs.toString()}`, { signal }),
    enabled: opzioni.attiva ?? true,
    staleTime: 60_000,
  });
}

/** I parametri di una scoperta pronti per la frase: numeri nel formato della lingua. */
function parametriLeggibili(s: RuScoperta, f: Formati): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.parametri)) {
    if (typeof v !== "number") out[k] = k === "data" ? f.data(v) : v;
    else if (/quota|tasso|divario/i.test(k)) out[k] = f.numero(Math.abs(v), 1);
    else out[k] = f.numero(v, Number.isInteger(v) ? 0 : 1);
  }
  return out;
}

type PersonaRu = RisorseUmaneResponse["persone"][string][number];

/** Il perché di ogni persona dell'elenco, in parole: la finestra deve aggiungere ciò che il numero non dice. */
function usePercheDi(chiave: string) {
  const { t } = useTranslation("admin");
  const f = useFormat();
  const enumLabel = useEnumLabel();
  return (p: PersonaRu): string => {
    switch (chiave) {
      case "aRischio":
      case "talentiARischio":
        return t("risorseUmane.elenco.perche.rischio", { fascia: enumLabel("flightRiskBand", p.codice).toLowerCase() });
      case "obbligScaduti":
        return t("risorseUmane.elenco.perche.obbligatori", { count: p.valore ?? 0 });
      case "certCritiche":
        return t("risorseUmane.elenco.perche.certificazioni", { scadute: f.numero(p.valore), inScadenza: f.numero(p.riferimento), nomi: p.testo ?? "—" });
      case "ferieMeno10":
        return t("risorseUmane.elenco.perche.ferie", { giorni: f.numero(p.valore) });
      case "straordinariTop":
        return t("risorseUmane.elenco.perche.straordinari", { ore: f.numero(p.valore, 1) });
      case "altoSottoMediana":
      case "bassoSopraMediana":
        return t("risorseUmane.elenco.perche.merito", {
          voto: f.numeroFisso(p.voto, 1), lordo: f.importo(p.valore, "EUR", 0), mediana: f.importo(p.riferimento, "EUR", 0),
          scarto: f.numero(p.valore !== null && p.riferimento ? ((p.valore - p.riferimento) / p.riferimento) * 100 : null, 1),
        });
      default:
        return "—";
    }
  };
}

function ElencoPersone({ chiave, titolo, persone, onChiudi }: { chiave: string; titolo: string; persone: PersonaRu[]; onChiudi: () => void }) {
  const { t } = useTranslation("admin");
  const perche = usePercheDi(chiave);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onChiudi(); }}>
      <DialogContent className={MODALE.media} data-testid="ru-elenco-persone">
        <DialogTitle>{titolo}</DialogTitle>
        <DialogDescription>{t("risorseUmane.elenco.descrizione", { count: persone.length })}</DialogDescription>
        <div className="mt-2 max-h-[60vh] overflow-y-auto rounded-card border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted/80 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-semibold">{t("risorseUmane.elenco.col.persona")}</th>
                <th className="px-3 py-2 font-semibold">{t("risorseUmane.elenco.col.unita")}</th>
                <th className="px-3 py-2 font-semibold">{t("risorseUmane.elenco.col.perche")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {persone.map((p) => (
                <tr key={p.id} data-testid="ru-elenco-riga">
                  <td className="px-3 py-2 align-top"><Riferimento tipo="persona" id={p.id}>{p.etichetta}</Riferimento></td>
                  <td className="px-3 py-2 align-top text-xs text-muted-foreground">{p.unita ?? "—"}</td>
                  <td className="px-3 py-2 align-top text-xs">{perche(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AzioneScoperta({ codice }: { codice: string }) {
  const { t } = useTranslation("admin");
  const href = AZIONI[codice] ?? "";
  const puo = usePuoAprire(href || "/__nessuna");
  if (!href || !puo) return null;
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" data-testid="ru-scoperta-azione">
      {t(`risorseUmane.azioni.${codice}`)}<ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}

function Scoperte({ dati, apriElenco }: { dati: RisorseUmaneResponse; apriElenco: (chiave: string, titolo: string) => void }) {
  const { t } = useTranslation("admin");
  const f = useFormat();
  const [tutte, setTutte] = useState(false);
  const visibili = tutte ? dati.scoperte : dati.scoperte.slice(0, 6);
  const conteggio = { ALTA: 0, MEDIA: 0, INFO: 0 };
  for (const s of dati.scoperte) conteggio[s.gravita]++;
  return (
    <section className="space-y-3" data-testid="ru-scoperte">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" aria-hidden />
        <h3 className="text-base font-bold tracking-tight">{t("risorseUmane.scoperte.titolo")}</h3>
        <span className="text-sm text-muted-foreground">
          {t("risorseUmane.scoperte.conteggio", { alta: conteggio.ALTA, media: conteggio.MEDIA, info: conteggio.INFO })}
        </span>
      </div>
      {dati.scoperte.length === 0 ? (
        <p className="rounded-card border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">{t("risorseUmane.scoperte.nessuna")}</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {visibili.map((s, i) => {
            const elenco = s.elenco ? dati.persone[s.elenco] : undefined;
            const frase = t(`risorseUmane.scoperte.frasi.${s.codice}`, { ...parametriLeggibili(s, f), defaultValue: s.codice });
            return (
              <li key={`${s.codice}-${i}`} className={`flex flex-col gap-2 rounded-card border p-3 ${GRAVITA_STILE[s.gravita]}`} data-testid="ru-scoperta" data-codice={s.codice}>
                <div className="flex items-start gap-2">
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${GRAVITA_ETICHETTA[s.gravita]}`}>
                    {t(`risorseUmane.gravita.${s.gravita}`)}
                  </span>
                  <span className="text-xs text-muted-foreground">{t(`risorseUmane.riquadri.${s.riquadro}.titolo`)}</span>
                </div>
                <p className="text-sm leading-snug">{frase}</p>
                <div className="flex flex-wrap items-center gap-3">
                  {elenco && elenco.length > 0 ? (
                    <button type="button" className="text-xs font-semibold text-primary hover:underline" data-testid="ru-scoperta-persone"
                      onClick={() => apriElenco(s.elenco!, t(`risorseUmane.elenchi.${s.elenco}`))}>
                      {t("risorseUmane.scoperte.vediPersone", { count: elenco.length })}
                    </button>
                  ) : null}
                  {s.azione ? <AzioneScoperta codice={s.azione} /> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {dati.scoperte.length > 6 ? (
        <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => setTutte((x) => !x)} data-testid="ru-scoperte-tutte">
          {tutte ? t("risorseUmane.scoperte.menoScoperte") : t("risorseUmane.scoperte.tutte", { count: dati.scoperte.length })}
        </button>
      ) : null}
    </section>
  );
}

interface Voce { etichetta: string; valore: string; azienda?: string | null; prima?: string | null; elenco?: { chiave: string; n: number } | null; segnale?: boolean }

function Riquadro({ id, icona, voci, extra, nota, apriElenco }: {
  id: string; icona: ReactNode; voci: Voce[]; extra?: ReactNode; nota?: string | null; apriElenco: (chiave: string, titolo: string) => void;
}) {
  const { t } = useTranslation("admin");
  return (
    <section className="flex flex-col gap-2 rounded-card border border-border bg-card p-4 shadow-card" data-testid={`ru-riquadro-${id}`}>
      <div className="flex items-center gap-2">
        {icona}
        <h4 className="text-sm font-bold tracking-tight">{t(`risorseUmane.riquadri.${id}.titolo`)}</h4>
      </div>
      <dl className="space-y-1.5">
        {voci.map((v) => (
          <div key={v.etichetta} className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="text-muted-foreground">{v.etichetta}</dt>
            <dd className="text-right">
              {v.elenco && v.elenco.n > 0 ? (
                <button type="button" className={`font-semibold tabular-nums underline decoration-dotted underline-offset-2 ${v.segnale ? "text-warning" : "text-foreground"}`}
                  onClick={() => apriElenco(v.elenco!.chiave, v.etichetta)}>{v.valore}</button>
              ) : (
                <span className={`font-semibold tabular-nums ${v.segnale ? "text-warning" : ""}`}>{v.valore}</span>
              )}
              {v.azienda ? <span className="ml-1.5 text-xs text-muted-foreground">{t("risorseUmane.azienda", { valore: v.azienda })}</span> : null}
              {v.prima ? <span className="block text-xs text-muted-foreground">{v.prima}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      {extra}
      {nota ? <p className="mt-auto pt-1 text-xs text-muted-foreground">{nota}</p> : null}
    </section>
  );
}

function Distribuzione({ dati }: { dati: NonNullable<RisorseUmaneResponse["merito"]>["distribuzione"] }) {
  const { t } = useTranslation("admin");
  const max = Math.max(1, ...dati.map((d) => d.persone));
  return (
    <div className="mt-1 flex items-end gap-1.5" aria-label={t("risorseUmane.merito.distribuzione")} role="img">
      {dati.map((d) => (
        <div key={d.voto} className="flex flex-1 flex-col items-center gap-0.5">
          <span className="text-[10px] tabular-nums text-muted-foreground">{d.persone}</span>
          <div className="w-full rounded-sm bg-primary/70" style={{ height: `${Math.max(2, (d.persone / max) * 40)}px` }} />
          <span className="text-[10px] text-muted-foreground">{d.voto}</span>
        </div>
      ))}
    </div>
  );
}

interface RigaUnita { id: string; nome: string; persone: number; aRischio: number | null; talentiARischio: number | null; personeObbligScaduti: number; personeCertCritiche: number; malattiaPct: number | null; oreProCapite90: number | null; votoMedio: number | null }

export function SezioneRisorseUmane({ contesto, unitaId, tenantId, titolo }: {
  contesto: ContestoRu; unitaId?: string | null; tenantId?: string | null; titolo?: string;
}) {
  const { t } = useTranslation("admin");
  const f = useFormat();
  const q = useRisorseUmane(contesto, { unitaId: unitaId ?? null, tenantId: tenantId ?? null });
  const [elenco, setElenco] = useState<{ chiave: string; titolo: string } | null>(null);
  const apriElenco = (chiave: string, tit: string) => setElenco({ chiave, titolo: tit });
  const d = q.data;

  const colonne = useMemo<DataColumn<RigaUnita>[]>(() => {
    if (!d) return [];
    const az = d.azienda;
    const sopra = (v: number | null, rif: number | null, k = 1.3) => v !== null && rif !== null && rif > 0 && v >= k * rif;
    return [
      { header: t("risorseUmane.unita.col.unita"), cell: (r) => <Riferimento tipo="unita" id={r.id}>{r.nome}</Riferimento> },
      { header: t("risorseUmane.unita.col.persone"), cell: (r) => f.numero(r.persone), align: "right" },
      ...(d.mascherati.valutazioni ? [] : [
        { header: t("risorseUmane.unita.col.aRischio"), cell: (r: RigaUnita) => f.numero(r.aRischio), align: "right" as const },
        { header: t("risorseUmane.unita.col.talentiARischio"), cell: (r: RigaUnita) => f.numero(r.talentiARischio), align: "right" as const },
      ]),
      { header: t("risorseUmane.unita.col.obbligatori"), cell: (r) => f.numero(r.personeObbligScaduti), align: "right" },
      { header: t("risorseUmane.unita.col.certificazioni"), cell: (r) => f.numero(r.personeCertCritiche), align: "right", secondaria: true },
      { header: t("risorseUmane.unita.col.malattia"), cell: (r) => f.percento(r.malattiaPct, "0-100", 1), align: "right" },
      { header: t("risorseUmane.unita.col.straordinari"), cell: (r) => f.numero(r.oreProCapite90, 1), align: "right", secondaria: true },
      ...(d.mascherati.valutazioni ? [] : [
        { header: t("risorseUmane.unita.col.voto"), cell: (r: RigaUnita) => f.numeroFisso(r.votoMedio, 2), align: "right" as const },
      ]),
      {
        header: t("risorseUmane.unita.col.stato"),
        cell: (r) => {
          const segnali = [
            r.aRischio !== null && sopra(r.persone > 0 ? (r.aRischio / r.persone) * 100 : null, az.quotaRischio, 2) ? t("risorseUmane.unita.segnali.rischio") : null,
            sopra(r.persone > 0 ? (r.personeObbligScaduti / r.persone) * 100 : null, az.quotaObbligScaduti, 2) ? t("risorseUmane.unita.segnali.obbligatori") : null,
            sopra(r.malattiaPct, az.malattiaPct) ? t("risorseUmane.unita.segnali.malattia") : null,
            (r.talentiARischio ?? 0) > 0 ? t("risorseUmane.unita.segnali.talenti") : null,
          ].filter((x): x is string => x !== null);
          return segnali.length > 0
            ? <span className="text-warning">{t("risorseUmane.unita.stato.daGuardare", { cosa: segnali.join(", ") })}</span>
            : <span className="text-success">{t("risorseUmane.unita.stato.inLinea")}</span>;
        },
      },
    ];
  }, [d, t, f]);

  if (q.isLoading) return <StatoCaricamento testId="ru-caricamento" />;
  if (q.isError || !d) return <StatoErrore errore={q.error} titolo={t("risorseUmane.errore")} onRiprova={() => void q.refetch()} />;

  const az = d.azienda;
  const confronto = d.contesto !== "generale" || d.limitatoAllaCatena;
  const vsAz = (v: string | null) => (confronto ? v : null);
  const pct = (v: number | null) => f.percento(v, "0-100", 1);
  const n = (v: number | null, dec = 0) => f.numero(v, dec);
  const el = (chiave: string) => ({ chiave, n: d.persone[chiave]?.length ?? 0 });
  const segnale = (v: number | null, rif: number | null, k = 1.5) => confronto && v !== null && rif !== null && rif > 0 && v >= k * rif;
  const quota = (num: number | null, den: number) => (num === null || den === 0 ? null : (num / den) * 100);
  // La tendenza: il periodo prima, con la direzione in parole (in aumento, in calo, stabile entro il 5 %).
  const tendenza = (ora: number | null, prima: number | null, primaTesto: string, chiave: string, relativa: boolean) => {
    if (ora === null || prima === null) return null;
    const delta = relativa ? (prima === 0 ? (ora === 0 ? 0 : 100) : ((ora - prima) / prima) * 100) : ora - prima;
    const verso = relativa ? (Math.abs(delta) <= 5 ? "stabile" : delta > 0 ? "su" : "giu") : delta === 0 ? "stabile" : delta > 0 ? "su" : "giu";
    return t(chiave, { valore: primaTesto, verso: t(`risorseUmane.tendenza.${verso}`) });
  };

  return (
    <section className="space-y-5" data-testid={`ru-sezione-${d.contesto}`}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight"><Users className="h-5 w-5 text-primary" aria-hidden />{titolo ?? t("risorseUmane.titolo")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("risorseUmane.perimetro", { persone: f.numero(d.organico.persone), unita: f.numero(d.unitaNelPerimetro), azienda: f.numero(az.persone), cliente: d.cliente })}
            {d.limitatoAllaCatena ? ` ${t("risorseUmane.catena")}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{t("risorseUmane.calcolato", { ora: f.dataOra(d.calcolatoIl) })}</span>
          <button type="button" onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="ru-aggiorna"
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-sm hover:bg-muted disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} aria-hidden />{t("risorseUmane.aggiorna")}
          </button>
        </div>
      </div>

      {d.mascherati.retribuzioni || d.mascherati.valutazioni ? (
        <p className="flex items-center gap-2 rounded-card border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" data-testid="ru-mascherati">
          <Info className="h-4 w-4 shrink-0" aria-hidden />
          {t(d.mascherati.retribuzioni && d.mascherati.valutazioni ? "risorseUmane.mascherati.entrambi" : d.mascherati.valutazioni ? "risorseUmane.mascherati.valutazioni" : "risorseUmane.mascherati.retribuzioni")}
        </p>
      ) : null}

      <Scoperte dati={d} apriElenco={apriElenco} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Riquadro id="organico" icona={<Users className="h-4 w-4 text-palette-2" aria-hidden />} apriElenco={apriElenco} voci={[
          { etichetta: t("risorseUmane.organico.persone"), valore: n(d.organico.persone) },
          { etichetta: t("risorseUmane.organico.posizioni"), valore: n(d.organico.posizioni) },
          { etichetta: t("risorseUmane.organico.vacanti"), valore: t("risorseUmane.organico.vacantiValore", { n: n(d.organico.vacanti), oltre: n(d.organico.vacantiOltre90) }), segnale: d.organico.vacantiOltre90 > 0 },
          { etichetta: t("risorseUmane.organico.eta"), valore: n(d.organico.etaMedia, 1), azienda: vsAz(n(az.etaMedia, 1)) },
          { etichetta: t("risorseUmane.organico.anzianita"), valore: n(d.organico.anzianitaMedia, 1) },
          { etichetta: t("risorseUmane.organico.donne"), valore: pct(d.organico.quotaDonne), azienda: vsAz(pct(az.quotaDonne)) },
          { etichetta: t("risorseUmane.organico.riporti"), valore: t("risorseUmane.organico.riportiValore", { medi: n(d.organico.riportiMedi, 1), max: n(d.organico.riportiMax) }) },
        ]} />

        <Riquadro id="uscite" icona={<TrendingDown className="h-4 w-4 text-palette-1" aria-hidden />} apriElenco={apriElenco}
          nota={d.uscite.rischioCalcolatoIl ? t("risorseUmane.uscite.calcolatoIl", { data: f.data(d.uscite.rischioCalcolatoIl) }) : null}
          voci={[
            { etichetta: t("risorseUmane.uscite.uscite"), valore: t("risorseUmane.uscite.usciteValore", { n: n(d.uscite.uscite12m), dimissioni: n(d.uscite.dimissioni), pensionamenti: n(d.uscite.pensionamenti) }),
              prima: tendenza(d.uscite.uscite12m, d.uscite.uscitePrec12m, n(d.uscite.uscitePrec12m), "risorseUmane.tendenza.annoPrima", false) },
            { etichetta: t("risorseUmane.uscite.tasso"), valore: pct(d.uscite.tasso12m), azienda: vsAz(pct(az.tasso12m)), segnale: segnale(d.uscite.tasso12m, az.tasso12m) },
            { etichetta: t("risorseUmane.uscite.assunti"), valore: n(d.uscite.assunti12m) },
            ...(d.uscite.aRischio === null ? [] : [
              { etichetta: t("risorseUmane.uscite.aRischio"), valore: n(d.uscite.aRischio), azienda: vsAz(pct(az.quotaRischio)), elenco: el("aRischio"), segnale: segnale(quota(d.uscite.aRischio, d.organico.persone), az.quotaRischio, 2) },
              { etichetta: t("risorseUmane.uscite.talenti"), valore: n(d.uscite.talenti) },
              { etichetta: t("risorseUmane.uscite.talentiARischio"), valore: n(d.uscite.talentiARischio), elenco: el("talentiARischio"), segnale: (d.uscite.talentiARischio ?? 0) > 0 },
            ]),
          ]} />

        <Riquadro id="continuita" icona={<Briefcase className="h-4 w-4 text-palette-3" aria-hidden />} apriElenco={apriElenco}
          nota={t("risorseUmane.continuita.nota")}
          voci={[
            { etichetta: t("risorseUmane.continuita.critiche"), valore: n(d.continuita.critiche) },
            { etichetta: t("risorseUmane.continuita.senzaProntoOra"), valore: n(d.continuita.senzaProntoOra), segnale: d.continuita.senzaProntoOra > 0 },
            { etichetta: t("risorseUmane.continuita.senzaCandidati"), valore: n(d.continuita.senzaCandidati), segnale: d.continuita.senzaCandidati > 0 },
            { etichetta: t("risorseUmane.continuita.richieste"), valore: n(d.continuita.richiesteAperte) },
            { etichetta: t("risorseUmane.continuita.segnali"), valore: n(d.continuita.segnaliAperti) },
          ]} />

        {d.merito ? (
          <Riquadro id="merito" icona={<Trophy className="h-4 w-4 text-palette-4" aria-hidden />} apriElenco={apriElenco}
            extra={<Distribuzione dati={d.merito.distribuzione} />}
            voci={[
              { etichetta: t("risorseUmane.merito.valutati"), valore: n(d.merito.valutati) },
              { etichetta: t("risorseUmane.merito.voto"), valore: f.numeroFisso(d.merito.votoMedio, 2), azienda: vsAz(f.numeroFisso(az.votoMedio, 2)) },
              ...(d.merito.altoSottoMediana === null ? [] : [
                { etichetta: t("risorseUmane.merito.altoSotto"), valore: n(d.merito.altoSottoMediana), elenco: el("altoSottoMediana"), segnale: (d.merito.altoSottoMediana ?? 0) > 0 },
                { etichetta: t("risorseUmane.merito.bassoSopra"), valore: n(d.merito.bassoSopraMediana), elenco: el("bassoSopraMediana") },
                { etichetta: t("risorseUmane.merito.divario"), valore: d.merito.divarioGenere === null ? "—" : t(d.merito.divarioGenere < 0 ? "risorseUmane.merito.divarioDonne" : "risorseUmane.merito.divarioUomini", { n: n(Math.abs(d.merito.divarioGenere), 1) }) },
                { etichetta: t("risorseUmane.merito.retribuzione"), valore: f.importo(d.merito.retribuzioneMedia, "EUR", 0) },
              ]),
            ]} />
        ) : (
          <section className="flex flex-col gap-2 rounded-card border border-dashed border-border bg-card p-4" data-testid="ru-riquadro-merito-mascherato">
            <div className="flex items-center gap-2"><Trophy className="h-4 w-4 text-muted-foreground" aria-hidden /><h4 className="text-sm font-bold">{t("risorseUmane.riquadri.merito.titolo")}</h4></div>
            <p className="text-sm text-muted-foreground">{t("risorseUmane.merito.mascherato")}</p>
          </section>
        )}

        <Riquadro id="conformita" icona={<ShieldAlert className="h-4 w-4 text-danger" aria-hidden />} apriElenco={apriElenco}
          extra={d.conformita.perTipo.length > 0 ? (
            <ul className="mt-1 space-y-0.5 border-t border-border pt-2 text-xs">
              {d.conformita.perTipo.slice(0, 5).map((c) => (
                <li key={c.nome} className="flex justify-between gap-2">
                  <span className="break-words text-muted-foreground">{c.nome}</span>
                  <span className="shrink-0 tabular-nums">{t("risorseUmane.conformita.perTipo", { scadute: n(c.scadute), inScadenza: n(c.inScadenza) })}</span>
                </li>
              ))}
            </ul>
          ) : null}
          voci={[
            { etichetta: t("risorseUmane.conformita.certScadute"), valore: n(d.conformita.certScadute), segnale: d.conformita.certScadute > 0 },
            { etichetta: t("risorseUmane.conformita.certInScadenza"), valore: n(d.conformita.certInScadenza) },
            { etichetta: t("risorseUmane.conformita.personeCert"), valore: n(d.conformita.personeCertCritiche), elenco: el("certCritiche"), azienda: vsAz(pct(az.quotaCertCritiche)) },
            { etichetta: t("risorseUmane.conformita.obbligatori"), valore: n(d.conformita.personeObbligScaduti), elenco: el("obbligScaduti"), azienda: vsAz(pct(az.quotaObbligScaduti)), segnale: segnale(quota(d.conformita.personeObbligScaduti, d.organico.persone), az.quotaObbligScaduti, 2) },
            { etichetta: t("risorseUmane.conformita.lacune"), valore: n(d.conformita.lacuneRilevanti) },
          ]} />

        <Riquadro id="tempo" icona={<Clock className="h-4 w-4 text-info" aria-hidden />} apriElenco={apriElenco}
          nota={d.tempo.climaUltimaData ? t("risorseUmane.tempo.climaIl", { data: f.data(d.tempo.climaUltimaData), risposte: n(d.tempo.climaRisposte) }) : t("risorseUmane.tempo.climaMai")}
          voci={[
            { etichetta: t("risorseUmane.tempo.straordinari"), valore: t("risorseUmane.tempo.straordinariValore", { ore: n(d.tempo.oreStraordinario90), pro: n(d.tempo.oreProCapite90, 1) }), azienda: vsAz(t("risorseUmane.tempo.proCapite", { pro: n(az.oreProCapite90, 1) })), elenco: el("straordinariTop"),
              prima: tendenza(d.tempo.oreProCapite90, d.tempo.oreProCapitePrec90, t("risorseUmane.tempo.proCapite", { pro: n(d.tempo.oreProCapitePrec90, 1) }), "risorseUmane.tendenza.novantaPrima", true) },
            { etichetta: t("risorseUmane.tempo.concentrazione"), valore: pct(d.tempo.quotaTop10), segnale: (d.tempo.quotaTop10 ?? 0) > 40 },
            { etichetta: t("risorseUmane.tempo.malattia"), valore: pct(d.tempo.malattiaPct), azienda: vsAz(pct(az.malattiaPct)), segnale: segnale(d.tempo.malattiaPct, az.malattiaPct, 1.3),
              prima: tendenza(d.tempo.malattiaPct, d.tempo.malattiaPctPrec, pct(d.tempo.malattiaPctPrec), "risorseUmane.tendenza.annoPrima", true) },
            { etichetta: t("risorseUmane.tempo.remoto"), valore: pct(d.tempo.remotoPct), azienda: vsAz(pct(az.remotoPct)) },
            { etichetta: t("risorseUmane.tempo.ferie"), valore: n(d.tempo.ferieMeno10), elenco: el("ferieMeno10"), segnale: d.tempo.ferieMeno10 > 0 },
            { etichetta: t("risorseUmane.tempo.clima"), valore: d.tempo.climaUmore === null ? t("risorseUmane.tempo.climaNessuno") : t("risorseUmane.tempo.climaValore", { umore: f.numeroFisso(d.tempo.climaUmore, 2) }) },
          ]} />
      </div>

      {d.unita.length > 1 ? (
        <div className="space-y-2" data-testid="ru-unita">
          <h3 className="flex items-center gap-2 text-base font-bold tracking-tight"><Activity className="h-4 w-4 text-primary" aria-hidden />{t("risorseUmane.unita.titolo")}</h3>
          <p className="text-sm text-muted-foreground">{t("risorseUmane.unita.descrizione")}</p>
          <EntityTable<RigaUnita>
            isLoading={false} isError={false}
            rows={d.unita}
            rowKey={(r) => r.id}
            rowTestId="ru-unita-riga"
            columns={colonne}
            originPath="/v1/contesti/risorse-umane"
            caption={t("risorseUmane.unita.titolo")}
            emptyTitle={t("risorseUmane.unita.vuoto")}
          />
        </div>
      ) : null}

      {elenco && d.persone[elenco.chiave] ? (
        <ElencoPersone chiave={elenco.chiave} titolo={elenco.titolo} persone={d.persone[elenco.chiave]!} onChiudi={() => setElenco(null)} />
      ) : null}
    </section>
  );
}

/** La striscia delle scoperte del Contesto Generale per la Panoramica: le più gravi, con il rimando. */
export function ScoperteInBreve({ tenantId, attiva = true }: { tenantId?: string | null; attiva?: boolean }) {
  const { t } = useTranslation("admin");
  const f = useFormat();
  const q = useRisorseUmane("generale", { tenantId: tenantId ?? null, attiva });
  // Il rimando al Contesto Generale compare solo a chi lo può aprire: un link che porta a un divieto è un comando finto.
  const puoGenerale = usePuoAprire("/org-director");
  if (!attiva) return null;
  if (q.isLoading) return <StatoCaricamento testId="ru-breve-caricamento" />;
  if (q.isError || !q.data) return null;
  const d = q.data;
  const prime = d.scoperte.filter((s) => s.gravita !== "INFO").slice(0, 5);
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm" data-testid="panoramica-scoperte">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight"><Sparkles className="h-5 w-5 text-primary" aria-hidden />{t("risorseUmane.breve.titolo", { cliente: d.cliente })}</h2>
        {puoGenerale ? (
          <Link href={tenantId ? `/org-director?tenantId=${encodeURIComponent(tenantId)}` : "/org-director"} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            {t("risorseUmane.breve.vaiAlGenerale")}<ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        ) : null}
      </div>
      {prime.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("risorseUmane.scoperte.nessuna")}</p>
      ) : (
        <ul className="space-y-2">
          {prime.map((s, i) => (
            <li key={`${s.codice}-${i}`} className="flex items-start gap-2 text-sm">
              {s.gravita === "ALTA"
                ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                : <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />}
              <span>{t(`risorseUmane.scoperte.frasi.${s.codice}`, { ...parametriLeggibili(s, f), defaultValue: s.codice })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
