"use client";

/**
 * apps/web/src/app/(authenticated)/tenant-processes/[id]/page.tsx — la scheda del processo (V5).
 *
 * Tutto da `GET /v1/processes/:id/scheda`, la stessa scheda che legge l'agente (V8). Schede
 * orizzontali: descrizione (scopo, responsabile, sottoprocessi, chi fa che cosa), attività, unità e
 * ruoli (RACI con le persone), flusso a corsie, grafo, indicatori e competenze, approvazioni e
 * progetti. Unità, posizioni e persone si aprono nella finestra a cascata (`Riferimento`); un
 * sottoprocesso apre la sua scheda; un'attività apre la sua finestra.
 */
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import type { TenantProcessScheda } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { useEnumLabel } from "@/lib/enum-labels";
import { MODALE } from "@/lib/modale";
import { RIPIEGABILE } from "@/lib/colonne-mobile";
import { PageHeader } from "@/components/intestazione-pagina";
import { OggettoContato } from "@/components/processo/oggetto-contato";
import { ClassificazioneProcesso, useFaccetteProcesso } from "@/components/processo/classificazione-processo";
import { CorrispondenzaApqc } from "@/components/processo/corrispondenza-apqc";
import { SchedePagina } from "@/components/schede-pagina";
import { Riferimento, useScheda } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { BlocchiProcesso, DiagrammaFasi, FlussoCorsie, GrafoProcesso, attivitaInOrdine } from "@/components/processo/diagrammi";
import { SchedaCatalogo, UnitaPerCodice } from "@/components/processo/scheda-catalogo";
import { COLORE_AGENTE, coloreNatura } from "@/components/processo/colori-processi";
import { TempiProcesso } from "@/components/processo/tempi";
import { NomePersona } from "@/components/nome-persona";
import { colonneAttivitaVuote, type ColonnaAttivita } from "@/lib/attivita-processo";

type Attivita = TenantProcessScheda["activities"][number];

function Tabella({ testId, intestazioni, righe, vuoto }: { testId: string; intestazioni: string[]; righe: ReactNode[][]; vuoto: string }) {
  if (righe.length === 0) return <p className="text-sm text-muted-foreground" data-testid={`${testId}-vuoto`}>{vuoto}</p>;
  return (
    // K18: a 390 px la tabella usciva dallo schermo; sotto md ogni riga si ripiega in una scheda.
    <div className="overflow-x-auto rounded-md border border-border">
      <table className={RIPIEGABILE.tabella} data-testid={testId}>
        <thead className={`${RIPIEGABILE.intestazione} bg-muted/50 text-left text-xs text-muted-foreground`}>
          <tr>{intestazioni.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className={RIPIEGABILE.corpo}>
          {righe.map((r, i) => (
            <tr key={i} className={RIPIEGABILE.riga} data-testid={`${testId}-riga`}>
              {r.map((c, k) => (
                <td key={k} className={RIPIEGABILE.cella}>
                  <span className={RIPIEGABILE.etichetta}>{intestazioni[k]}</span>
                  <span className="min-w-0 break-words">{c}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Lista({ voci }: { voci: string[] }) {
  return <ul className="ml-4 list-disc space-y-0.5">{voci.map((v) => <li key={v}>{v}</li>)}</ul>;
}

function Campo({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{etichetta}</p>
      <div className="text-sm">{children}</div>
    </div>
  );
}

export default function TenantProcessPage() {
  const { t } = useTranslation("blueprints");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const router = useRouter();
  const schede = useScheda();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [aperta, setAperta] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["processes", "scheda", id],
    queryFn: ({ signal }) => apiFetch<TenantProcessScheda>(`/v1/processes/${id}/scheda`, { signal }),
    enabled: Boolean(id),
    staleTime: 60_000,
    retry: 0,
  });
  const s = q.data;
  const att = useMemo(() => (s ? attivitaInOrdine(s) : []), [s]);
  const nomeProcesso = useMemo(
    () => new Map(s ? [[s.process.processId, s.process.name], ...s.subprocesses.map((p) => [p.processId, p.name] as [string, string])] : []),
    [s],
  );
  // ADR-0061 D4: la classificazione per faccette. Chi non ha `bpm_process:read` non vede la scheda.
  const faccette = useFaccetteProcesso(id ?? "");

  if (q.isLoading) return <div className="px-6 pb-8"><StatoCaricamento testId="tenant-process-loading" /></div>;
  if (q.isError || !s) {
    return (
      <div className="px-6 pb-8">
        <StatoErrore errore={q.error} titolo={t("processiDelTenant.scheda.error")} testId="tenant-process-error" onRiprova={() => void q.refetch()} />
      </div>
    );
  }

  const k = (x: string) => t(`processiDelTenant.scheda.colonne.${x}`);
  const d = (x: string, o?: Record<string, unknown>) => t(`processiDelTenant.attivitaDettaglio.${x}`, o);
  // Dove porta un esito: un'altra attività, un sottoprocesso, un processo o la fine (codici del catalogo).
  const dove = (codice: string) => {
    if (codice === "FINE") return t("processiDelTenant.corsie.fine");
    const a = att.find((x) => x.code === codice);
    if (a) return `${a.ordinal}. ${a.name}`;
    return s.relatedProcesses?.[codice]?.name ?? s.subprocesses.find((x) => x.code === codice)?.name ?? codice;
  };
  const p = s.process;
  const unita = (uid: string | null, nome: string | null) => (uid ? <Riferimento tipo="unita" id={uid}>{nome ?? ""}</Riferimento> : (nome ?? t("processiDelTenant.scheda.nessuno")));
  const apriUnita = schede ? (uid: string) => schede.apri("unita", uid) : undefined;
  const apriProcesso = (pid: string) => router.push(`/tenant-processes/${pid}`);
  const attivitaAperta: Attivita | undefined = att.find((a) => a.activityId === aperta);
  const conSotto = s.subprocesses.length > 0;
  const inSottoprocesso = conSotto && att.some((a) => a.processId !== p.processId);

  // Chi fa che cosa: per ogni unità (o esecutore senza unità), le attività in ordine.
  const perUnita = new Map<string, { uid: string | null; nome: string; attivita: Attivita[] }>();
  for (const a of att) {
    const chiave = a.unitId ?? `x:${a.executorName ?? ""}`;
    const v = perUnita.get(chiave) ?? { uid: a.unitId, nome: a.unitName ?? a.executorName ?? t("processiDelTenant.scheda.senzaUnita"), attivita: [] };
    v.attivita.push(a);
    perUnita.set(chiave, v);
  }

  const descrizione = (
    <div className="space-y-6" data-testid="tenant-process-descrizione">
      {s.card ? <SchedaCatalogo scheda={s} card={s.card} /> : null}
      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
          {s.card?.purpose ? null : <div className="sm:col-span-2">
            <Campo etichetta={t("processiDelTenant.scheda.scopo")}>{p.description ?? <span className="text-muted-foreground">{t("processiDelTenant.scheda.senzaScopo")}</span>}</Campo>
          </div>}
          <Campo etichetta={t("processiDelTenant.scheda.responsabile")}>
            {p.ownerPositionId ? (
              <span data-testid="tenant-process-owner">
                <Riferimento tipo="posizione" id={p.ownerPositionId}>{p.ownerPositionTitle ?? ""}</Riferimento>
                <span className="block text-xs text-muted-foreground">{p.ownerName ?? t("processiDelTenant.scheda.posizioneScoperta")}</span>
              </span>
            ) : <span className="text-muted-foreground">{t("processiDelTenant.scheda.senzaResponsabile")}</span>}
          </Campo>
          <Campo etichetta={t("processiDelTenant.scheda.sottoprocessi")}>
            {conSotto ? (
              <ul className="space-y-0.5" data-testid="tenant-process-sottoprocessi">
                {s.subprocesses.map((x) => (
                  <li key={x.processId}><Link href={`/tenant-processes/${x.processId}`} className="hover:underline">{x.name}</Link> <span className="text-xs text-muted-foreground">({fmt.numero(x.activityCount)})</span></li>
                ))}
              </ul>
            ) : <span className="text-muted-foreground">{t("processiDelTenant.scheda.nessunSottoprocesso")}</span>}
          </Campo>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle as="h2">{t("processiDelTenant.scheda.chiFaCosa")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">{t("processiDelTenant.scheda.chiFaCosaNota")}</p>
          {perUnita.size === 0 ? <p className="text-sm text-muted-foreground">{t("processiDelTenant.scheda.nessunaAttivita")}</p> : (
            <ul className="space-y-3" data-testid="tenant-process-chi-fa-cosa">
              {[...perUnita.values()].map((u) => (
                <li key={u.uid ?? u.nome}>
                  <p className="text-sm font-semibold">{unita(u.uid, u.nome)}</p>
                  <ol className="ml-4 list-decimal text-sm">
                    {u.attivita.map((a) => <li key={a.activityId}>{a.name}{conSotto && a.processId !== p.processId ? <span className="text-xs text-muted-foreground"> — {nomeProcesso.get(a.processId)}</span> : null}</li>)}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // K24: una colonna vuota in tutte le attività esce, e una riga dice che quei dati non sono ancora
  // compilati; una colonna con almeno un valore resta (decisione di Enzo del 24/11/2026).
  const vuote = colonneAttivitaVuote(att);
  const colonneAttivita: { chiave: ColonnaAttivita | null; intestazione: string; cella: (a: Attivita) => ReactNode }[] = [
    { chiave: null, intestazione: k("ordinal"), cella: (a) => <span key="o" className="tabular-nums text-xs text-muted-foreground">{a.ordinal}</span> },
    { chiave: null, intestazione: k("activity"), cella: (a) => <button key="n" type="button" className="text-left font-medium hover:underline" onClick={() => setAperta(a.activityId)}>{a.name}</button> },
    // Giro del 25/11: la colonna diceva il nome del processo stesso per le attività che stanno sul
    // processo e non in un suo sottoprocesso. Compare solo se almeno un'attività sta in un
    // sottoprocesso, e per quelle che stanno sul processo scrive «—».
    ...(inSottoprocesso ? [{ chiave: null, intestazione: k("subprocess"), cella: (a: Attivita) => <span key="s" className="text-xs">{a.processId === p.processId ? "—" : nomeProcesso.get(a.processId)}</span> }] : []),
    { chiave: "input", intestazione: k("input"), cella: (a) => a.input ?? "—" },
    { chiave: "output", intestazione: k("output"), cella: (a) => a.output ?? "—" },
    { chiave: null, intestazione: k("unit"), cella: (a) => unita(a.unitId, a.unitName) },
    { chiave: "executor", intestazione: k("executor"), cella: (a) => (a.executorPositionId ? <Riferimento tipo="posizione" id={a.executorPositionId}>{a.executorName ?? ""}</Riferimento> : (a.executorName ?? "—")) },
    { chiave: "nature", intestazione: k("nature"), cella: (a) => enumLabel("processWorkNature", a.workNature) },
    { chiave: "delivery", intestazione: k("delivery"), cella: (a) => enumLabel("processDeliveryModel", a.deliveryModel) },
    { chiave: "hours", intestazione: k("hours"), cella: (a) => <span key="h" className="tabular-nums">{a.typicalHoursPerCycle === null ? "—" : fmt.numero(a.typicalHoursPerCycle, 1)}</span> },
    { chiave: "apqc", intestazione: k("apqc"), cella: (a) => <CorrispondenzaApqc key="apqc" processId={p.processId} attivita={a} canEdit={faccette.data?.canEdit ?? false} /> },
  ];
  const inVista = colonneAttivita.filter((c) => c.chiave === null || !vuote.has(c.chiave));
  const attivita = (
    <div className="space-y-2">
      {vuote.size > 0 ? <p className="text-xs text-muted-foreground" data-testid="tenant-process-attivita-non-compilate">{t("processiDelTenant.scheda.attivitaNonCompilate")}</p> : null}
      <Tabella
        testId="tenant-process-attivita"
        vuoto={t("processiDelTenant.scheda.nessunaAttivita")}
        intestazioni={inVista.map((c) => c.intestazione)}
        righe={att.map((a) => inVista.map((c) => c.cella(a)))}
      />
    </div>
  );

  const unitaRuoli = (
    <Tabella
      testId="tenant-process-unita"
      vuoto={t("processiDelTenant.scheda.nessunaUnita")}
      intestazioni={[k("unit"), k("participants"), k("role")]}
      righe={s.units.map((u) => [
        unita(u.unitId, u.unitName),
        u.participants.length ? (
          <ul key="p" className="space-y-0.5">{u.participants.map((x) => <li key={x.userId}><Riferimento tipo="persona" id={x.userId}><NomePersona nome={x.fullName} id={x.userId} /></Riferimento></li>)}</ul>
        ) : "—",
        enumLabel("processUnitRole", u.role),
      ])}
    />
  );

  const indicatori = (
    <div className="space-y-6">
      <Tabella
        testId="tenant-process-kpi"
        vuoto={t("processiDelTenant.scheda.nessunKpi")}
        intestazioni={[k("kpi"), k("kpiUnit"), k("target"), k("weight")]}
        righe={s.kpis.map((x) => [
          <span key="n"><span className="font-medium">{x.name}</span>{x.description ? <span className="block text-xs text-muted-foreground">{x.description}</span> : null}</span>,
          x.unit ? enumLabel("kpiUnit", x.unit) : "—",
          x.defaultTarget === null ? "—" : fmt.numero(x.defaultTarget, 2),
          // il peso è una frazione (0-1) e si legge in percentuale, come dice la guida: «sommano a 100%» (classe N5)
          x.defaultWeight === null ? "—" : fmt.percento(x.defaultWeight, "0-1"),
        ])}
      />
      <Tabella
        testId="tenant-process-competenze"
        vuoto={t("processiDelTenant.scheda.nessunaCompetenza")}
        intestazioni={[k("skill"), k("positions")]}
        righe={s.skills.map((x) => [x.name, <span key="n" className="tabular-nums">{fmt.numero(x.positions)}</span>])}
      />
    </div>
  );

  const collegati = (
    <div className="space-y-4">
      <p className="text-sm" data-testid="tenant-process-approvazioni">{t("processiDelTenant.scheda.approvazioni", { totale: fmt.numero(s.approvals.total), inAttesa: fmt.numero(s.approvals.pending) })}</p>
      <Tabella
        testId="tenant-process-progetti"
        vuoto={t("processiDelTenant.scheda.nessunProgetto")}
        intestazioni={[k("project"), k("status")]}
        righe={s.projects.map((x) => [<Link key="l" href={`/projects/${x.projectId}`} className="hover:underline">{x.name}</Link>, enumLabel("projectStatus", x.status)])}
      />
    </div>
  );

  return (
    <div data-testid="tenant-process-page" className="space-y-4 px-6 pb-8">
      <PageHeader
        title={p.name}
        description={t("processiDelTenant.scheda.riepilogo", {
          // ogni conteggio con il suo plurale: «1 sottoprocesso», non «1 sottoprocessi» (classe K22)
          attivita: t("processiDelTenant.scheda.riepilogoAttivita", { count: att.length, n: fmt.numero(att.length) }),
          unita: t("processiDelTenant.scheda.riepilogoUnita", { count: s.units.length, n: fmt.numero(s.units.length) }),
          sottoprocessi: t("processiDelTenant.scheda.riepilogoSottoprocessi", { count: s.subprocesses.length, n: fmt.numero(s.subprocesses.length) }),
        })}
        breadcrumbs={
          <span className="flex flex-wrap gap-2">
            <Link href="/tenant-processes" className="hover:underline">{t("processiDelTenant.scheda.indietro")}</Link>
            {p.parentId ? <><span aria-hidden>›</span><Link href={`/tenant-processes/${p.parentId}`} className="hover:underline">{t("processiDelTenant.scheda.sottoprocessoDi", { nome: p.parentName ?? "" })}</Link></> : null}
            {p.modelProcessName ? <span className="text-muted-foreground">· {t("processiDelTenant.scheda.modello", { nome: p.modelProcessName })}</span> : null}
          </span>
        }
      />
      <OggettoContato oggetto="configurazione" />
      <SchedePagina
        schede={[
          { id: "descrizione", titolo: t("processiDelTenant.scheda.tabs.descrizione"), contenuto: descrizione },
          {
            id: "classificazione", titolo: t("processiDelTenant.scheda.tabs.classificazione"), nascosta: !faccette.data,
            contenuto: faccette.data ? <ClassificazioneProcesso processId={p.processId} faccette={faccette.data} /> : null,
          },
          { id: "attivita", titolo: t("processiDelTenant.scheda.tabs.attivita"), conteggio: att.length, contenuto: attivita },
          { id: "unita", titolo: t("processiDelTenant.scheda.tabs.unita"), conteggio: s.units.length, contenuto: unitaRuoli },
          {
            id: "flusso", titolo: t("processiDelTenant.scheda.tabs.flusso"), nascosta: att.length === 0,
            contenuto: (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t("processiDelTenant.scheda.flussoNota")}</p>
                <FlussoCorsie scheda={s} senzaUnita={t("processiDelTenant.scheda.senzaUnita")} onApriAttivita={setAperta} {...(apriUnita ? { onApriUnita: apriUnita } : {})}
                  nomeFile={`flusso_${p.code}`} ariaLabel={t("processiDelTenant.scheda.ariaFlusso", { nome: p.name })} testId="tenant-process-flusso" />
              </div>
            ),
          },
          {
            id: "blocchi", titolo: t("processiDelTenant.scheda.tabs.blocchi"), nascosta: att.length === 0,
            contenuto: (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t("processiDelTenant.blocchi.nota")}</p>
                <BlocchiProcesso scheda={s} onApriAttivita={setAperta} onApriProcesso={apriProcesso}
                  nomeFile={`blocchi_${p.code}`} ariaLabel={t("processiDelTenant.blocchi.aria", { nome: p.name })} testId="tenant-process-blocchi" />
              </div>
            ),
          },
          {
            id: "fasi", titolo: t("processiDelTenant.scheda.tabs.fasi"), nascosta: att.length === 0,
            contenuto: (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t("processiDelTenant.scheda.fasiNota")}</p>
                <DiagrammaFasi scheda={s} senzaUnita={t("processiDelTenant.scheda.senzaUnita")} senzaAttivita={t("processiDelTenant.scheda.fasiSenzaAttivita")}
                  ruoloUnita={(id) => { const u = s.units.find((x) => x.unitId === id); return u ? enumLabel("processUnitRole", u.role) : null; }}
                  onApriAttivita={setAperta} {...(apriUnita ? { onApriUnita: apriUnita } : {})}
                  nomeFile={`fasi_${p.code}`} ariaLabel={t("processiDelTenant.scheda.ariaFasi", { nome: p.name })} testId="tenant-process-fasi" />
              </div>
            ),
          },
          {
            id: "grafo", titolo: t("processiDelTenant.scheda.tabs.grafo"),
            contenuto: (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t("processiDelTenant.scheda.grafoNota")}</p>
                <GrafoProcesso scheda={s} onApriAttivita={setAperta} onApriProcesso={apriProcesso} {...(apriUnita ? { onApriUnita: apriUnita } : {})}
                  nomeFile={`grafo_${p.code}`} ariaLabel={t("processiDelTenant.scheda.ariaGrafo", { nome: p.name })} testId="tenant-process-grafo" />
              </div>
            ),
          },
          {
            id: "tempi", titolo: t("processiDelTenant.scheda.tabs.tempi"), nascosta: att.length === 0,
            contenuto: (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t("processiDelTenant.scheda.tempiNota")}</p>
                <TempiProcesso scheda={s} onApriAttivita={setAperta} nomeFile={`tempi_${p.code}`}
                  ariaLabel={t("processiDelTenant.scheda.ariaTempi", { nome: p.name })} testId="tenant-process-tempi" />
              </div>
            ),
          },
          { id: "indicatori", titolo: t("processiDelTenant.scheda.tabs.indicatori"), conteggio: s.kpis.length + s.skills.length, contenuto: indicatori },
          { id: "collegati", titolo: t("processiDelTenant.scheda.tabs.collegati"), conteggio: s.projects.length, contenuto: collegati },
        ]}
      />
      <Dialog open={Boolean(attivitaAperta)} onOpenChange={(o) => { if (!o) setAperta(null); }}>
        {attivitaAperta ? (
          <DialogContent className={MODALE.media} data-testid="tenant-process-attivita-finestra">
            <DialogTitle className="text-lg font-bold leading-tight">{attivitaAperta.ordinal}. {attivitaAperta.name}</DialogTitle>
            <DialogDescription className="text-xs">{t("processiDelTenant.scheda.attivita")} · {nomeProcesso.get(attivitaAperta.processId)}</DialogDescription>
            {attivitaAperta.description ? <p className="mt-3 text-sm leading-relaxed" data-testid="tenant-process-attivita-descrizione">{attivitaAperta.description}</p> : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {attivitaAperta.nature ? (
                <Campo etichetta={d("natura")}>
                  <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: coloreNatura(attivitaAperta.nature) }} />{enumLabel("processStepNature", attivitaAperta.nature)}</span>
                </Campo>
              ) : null}
              <Campo etichetta={k("input")}>{attivitaAperta.inputs?.length ? <Lista voci={attivitaAperta.inputs} /> : (attivitaAperta.input ?? "—")}</Campo>
              <Campo etichetta={k("output")}>{attivitaAperta.outputs?.length ? <Lista voci={attivitaAperta.outputs} /> : (attivitaAperta.output ?? "—")}</Campo>
              {attivitaAperta.systems?.length ? <Campo etichetta={d("sistemi")}><Lista voci={attivitaAperta.systems} /></Campo> : null}
              {attivitaAperta.consulted?.length ? <Campo etichetta={d("consultate")}><ul className="space-y-0.5">{attivitaAperta.consulted.map((c) => <li key={c}><UnitaPerCodice scheda={s} codice={c} /></li>)}</ul></Campo> : null}
              {attivitaAperta.informed?.length ? <Campo etichetta={d("informate")}><ul className="space-y-0.5">{attivitaAperta.informed.map((c) => <li key={c}><UnitaPerCodice scheda={s} codice={c} /></li>)}</ul></Campo> : null}
              <Campo etichetta={k("unit")}>{unita(attivitaAperta.unitId, attivitaAperta.unitName)}</Campo>
              <Campo etichetta={k("executor")}>
                {attivitaAperta.executorPositionId ? <Riferimento tipo="posizione" id={attivitaAperta.executorPositionId}>{attivitaAperta.executorName ?? ""}</Riferimento> : (attivitaAperta.executorName ?? "—")}
                {attivitaAperta.executorKind ? <span className="block text-xs text-muted-foreground">{enumLabel("processExecutorKind", attivitaAperta.executorKind)}</span> : null}
              </Campo>
              <Campo etichetta={k("nature")}>{enumLabel("processWorkNature", attivitaAperta.workNature)}</Campo>
              <Campo etichetta={k("delivery")}>{enumLabel("processDeliveryModel", attivitaAperta.deliveryModel)}</Campo>
              <Campo etichetta={k("hours")}>{attivitaAperta.typicalHoursPerCycle === null ? "—" : fmt.numero(attivitaAperta.typicalHoursPerCycle, 1)}</Campo>
            </div>
            {attivitaAperta.decision ? (
              <div className="mt-4 rounded-lg border p-3" style={{ borderColor: coloreNatura("DECISIONE") }} data-testid="tenant-process-attivita-decisione">
                <p className="text-xs font-semibold text-muted-foreground">{d("decisione")}</p>
                <p className="text-sm font-medium">{attivitaAperta.decision.question}</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {attivitaAperta.decision.outcomes.map((o) => <li key={`${o.outcome}-${o.next}`}><span className="font-medium">{o.outcome}</span> <span className="text-muted-foreground">— {d("prosegueCon", { dove: dove(o.next) })}</span></li>)}
                </ul>
              </div>
            ) : null}
            {attivitaAperta.agentTask ? (
              <div className="mt-4 rounded-lg border p-3" style={{ borderColor: COLORE_AGENTE }} data-testid="tenant-process-attivita-agente">
                <p className="text-xs font-semibold text-muted-foreground">{d("agente")}</p>
                <p className="text-sm">{attivitaAperta.agentTask}</p>
                <p className="mt-1 text-xs text-muted-foreground">{d("agenteNota")}</p>
              </div>
            ) : null}
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
