"use client";

/**
 * apps/web/src/components/ispeziona/pagina.tsx — la pagina «Ispeziona» di Processi e di Progetti (Enzo, 2026-12-02).
 * Una casella sceglie il processo (o il progetto); dopo la scelta si aprono le quattro viste dell'artefatto di
 * esempio (blocchi, grafo a nodi, corsie per unità con i passaggi, tempi) con i dati vivi dell'API. Le note per
 * vista e per voce restano nel browser e si copiano tutte insieme, per dire che cosa cambiare.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import type { ProjectListResponse, ProjectScheda, TenantProcessListResponse, TenantProcessScheda } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { daProcesso, daProgetto, interazioni, unitaDelle, type Soggetto, type Voce } from "./modello";
import { VistaBlocchi, VistaCorsie, VistaGrafo, VistaTempi } from "./viste";

const CHIAVE_NOTE = "heuresys-ispeziona-note-v1";
const leggiNote = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(CHIAVE_NOTE) ?? "{}") as Record<string, string>; } catch { return {}; } };

export function IspezionaPagina({ tipo }: { tipo: "processo" | "progetto" }) {
  const { t } = useTranslation("hr");
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const id = params.get("id");
  const elenco = useQuery({
    queryKey: ["ispeziona", tipo, "elenco"],
    queryFn: async ({ signal }) => {
      if (tipo === "processo") return (await apiFetch<TenantProcessListResponse>("/v1/processes?level=1", { signal })).items.filter((p) => p.isActive).map((p) => ({ id: p.processId, nome: p.name, codice: p.code }));
      return (await apiFetch<ProjectListResponse>("/v1/projects?limit=200", { signal })).items.map((p) => ({ id: p.projectId, nome: p.name, codice: p.code }));
    },
    staleTime: 60_000, retry: 0,
  });
  const scheda = useQuery({
    queryKey: ["ispeziona", tipo, "scheda", id],
    enabled: Boolean(id),
    queryFn: async ({ signal }): Promise<Soggetto> => tipo === "processo"
      ? daProcesso(await apiFetch<TenantProcessScheda>(`/v1/processes/${id}/scheda`, { signal }))
      : daProgetto(await apiFetch<ProjectScheda>(`/v1/projects/${id}/scheda`, { signal })),
    staleTime: 30_000, retry: 0,
  });
  const scegli = useCallback((v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set("id", v); else p.delete("id");
    p.delete("vista");
    router.replace(p.toString() ? `${pathname}?${p.toString()}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  const voci = useMemo(() => [...(elenco.data ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "it")), [elenco.data]);

  return (
    <div className="space-y-4" data-testid={`ispeziona-${tipo}`}>
      <PageHeader title={t(`ispeziona.titolo.${tipo}`)} description={t(`ispeziona.descrizione.${tipo}`)} />
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="ispeziona-scelta" className="text-sm font-medium">{t(`ispeziona.scegli.${tipo}`)}</label>
        <select id="ispeziona-scelta" data-testid="ispeziona-scelta" value={id ?? ""} onChange={(e) => scegli(e.target.value)}
          className="min-w-[18rem] max-w-full rounded-control border border-border bg-card px-3 py-2 text-sm">
          <option value="">{t("ispeziona.nessuna")}</option>
          {voci.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
        </select>
      </div>
      {elenco.isLoading ? <StatoCaricamento testId="ispeziona-elenco-loading" /> : null}
      {elenco.isError ? <StatoErrore errore={elenco.error} titolo={t("ispeziona.errore")} testId="ispeziona-elenco-error" onRiprova={() => void elenco.refetch()} /> : null}
      {!id && !elenco.isLoading ? <p className="text-sm text-muted-foreground" data-testid="ispeziona-vuoto">{t("ispeziona.scegliPrima")}</p> : null}
      {id && scheda.isLoading ? <StatoCaricamento testId="ispeziona-scheda-loading" /> : null}
      {id && scheda.isError ? <StatoErrore errore={scheda.error} titolo={t("ispeziona.errore")} testId="ispeziona-scheda-error" onRiprova={() => void scheda.refetch()} /> : null}
      {scheda.data && id ? <VisteIspeziona key={id} soggetto={scheda.data} /> : null}
    </div>
  );
}

function VisteIspeziona({ soggetto }: { soggetto: Soggetto }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const [note, setNote] = useState<Record<string, string>>({});
  const [aperta, setAperta] = useState<string | null>(null);
  const [copiate, setCopiate] = useState<"si" | "no" | null>(null);
  useEffect(() => { setNote(leggiNote()); }, []);
  const imposta = (k: string, v: string) => { const n = { ...note, [k]: v }; setNote(n); try { localStorage.setItem(CHIAVE_NOTE, JSON.stringify(n)); } catch { /* il browser non salva: la nota resta in pagina */ } };
  const voci = soggetto.voci, per = new Map(voci.map((v) => [v.id, v]));
  const nomeFile = `${soggetto.chiave}-${soggetto.titolo.replace(/\W+/g, "-").toLowerCase()}`;
  const comuni = (nome: string) => ({ soggetto, onApri: setAperta, nomeFile: `${nomeFile}-${nome}`, ariaLabel: `${t(`ispeziona.viste.${nome}`)}: ${soggetto.titolo}`, testId: `ispeziona-${nome}` });
  const k = (vista: string) => `${soggetto.chiave}:${soggetto.id}:${vista}`;
  const inter = interazioni(voci);
  const unitaNome = (c: string) => (c === "tappe" ? t("ispeziona.tappe") : unitaDelle(voci, t("ispeziona.senzaUnita")).find((u) => u.chiave === c)?.nome ?? c);
  const vuoto = voci.length === 0;

  const tutte = () => Object.entries(note).filter(([c, v]) => c.startsWith(`${soggetto.chiave}:${soggetto.id}:`) && v.trim()).map(([c, v]) => {
    const r = c.split(":").slice(2), el = r[0] === "el" ? per.get(r[1] ?? "") : null;
    return `[${soggetto.titolo} · ${el ? `${t("ispeziona.voce")} «${el.nome}»` : t(`ispeziona.viste.${r[0] ?? ""}`)}] ${v}`;
  }).join("\n") || t("ispeziona.nessunaNota");
  const copia = async () => { try { await navigator.clipboard.writeText(tutte()); setCopiate("si"); } catch { setCopiate("no"); } };

  const vista = (nome: "blocchi" | "grafo" | "corsie" | "tempi", corpo: ReactNode) => ({ id: nome, titolo: t(`ispeziona.viste.${nome}`), contenuto: (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t(`ispeziona.nota.${nome}`)}</p>
      {vuoto ? <p className="text-sm text-muted-foreground" data-testid="ispeziona-piano-vuoto">{t(`ispeziona.vuoto.${soggetto.chiave}`)}</p> : corpo}
      {nome === "corsie" && inter.length > 0 ? (
        <div className="overflow-x-auto" data-testid="ispeziona-interazioni">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("ispeziona.interazioni")}</h3>
          <table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th className="py-1 pr-3">{t("ispeziona.da")}</th><th className="py-1 pr-3">{t("ispeziona.a")}</th><th className="py-1 pr-3">{t("ispeziona.passaggi")}</th><th className="py-1">{t("ispeziona.quali")}</th></tr></thead>
            <tbody>{inter.map((r) => <tr key={`${r.da}>${r.a}`} className="border-t"><td className="py-1 pr-3">{unitaNome(r.da)}</td><td className="py-1 pr-3">{unitaNome(r.a)}</td><td className="py-1 pr-3 tabular-nums">{fmt.numero(r.coppie.length, 0)}</td><td className="py-1">{r.coppie.map(([x, y]) => `${x.n ?? x.nome} → ${y.n ?? y.nome}`).join(" · ")}</td></tr>)}</tbody></table>
        </div>
      ) : null}
      <div className="space-y-1">
        <label htmlFor={`nota-${nome}`} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("ispeziona.noteVista")}</label>
        <textarea id={`nota-${nome}`} data-testid={`ispeziona-nota-${nome}`} value={note[k(nome)] ?? ""} onChange={(e) => imposta(k(nome), e.target.value)} rows={3} placeholder={t("ispeziona.notaSegnaposto")}
          className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm" />
      </div>
    </div>
  ) });

  const v = aperta ? per.get(aperta) : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0"><h2 className="truncate text-lg font-semibold">{soggetto.titolo}</h2></div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void copia()} data-testid="ispeziona-copia" className="rounded-control border border-border bg-card px-3 py-1.5 text-sm font-medium hover:bg-muted">{t("ispeziona.copiaNote")}</button>
          {copiate === "si" ? <span className="text-xs text-muted-foreground" role="status">{t("ispeziona.copiate")}</span> : null}
        </div>
      </div>
      {copiate === "no" ? <textarea readOnly value={tutte()} rows={4} aria-label={t("ispeziona.copiaNote")} onFocus={(e) => e.currentTarget.select()} className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm" /> : null}
      <SchedePagina chiave="vista" schede={[
        vista("blocchi", <VistaBlocchi {...comuni("blocchi")} />),
        vista("grafo", <VistaGrafo {...comuni("grafo")} />),
        vista("corsie", <VistaCorsie {...comuni("corsie")} />),
        vista("tempi", <VistaTempi {...comuni("tempi")} />),
      ]} />
      <Dialog open={Boolean(v)} onOpenChange={(o) => { if (!o) setAperta(null); }}>
        {v ? <DettaglioVoce v={v} per={per} soggetto={soggetto} nota={note[k(`el:${v.id}`)] ?? ""} onNota={(x) => imposta(k(`el:${v.id}`), x)} /> : null}
      </Dialog>
    </div>
  );
}

function DettaglioVoce({ v, per, soggetto, nota, onNota }: { v: Voce; per: Map<string, Voce>; soggetto: Soggetto; nota: string; onNota: (x: string) => void }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const succ = [...per.values()].filter((x) => x.deps.includes(v.id));
  const riga = (e: string, c: ReactNode) => <div><dt className="text-xs text-muted-foreground">{e}</dt><dd>{c}</dd></div>;
  const quando = soggetto.scala === "giorni" ? (v.inizio ? `${fmt.data(v.inizio)}${v.fine && v.fine !== v.inizio ? ` → ${fmt.data(v.fine)}` : ""}` : "—") : soggetto.scala === "ore" ? (v.ore === null ? t("ispeziona.oreNonDichiarate") : t("ispeziona.ore", { ore: fmt.numero(v.ore, 1) })) : "—";
  return (
    <DialogContent className={MODALE.media} data-testid="ispeziona-dettaglio">
      <DialogTitle className="text-lg font-bold leading-tight">{v.n !== null ? `${v.n}. ` : ""}{v.nome}</DialogTitle>
      <DialogDescription className="text-xs">{v.tappa ? t("ispeziona.tappa") : t(`ispeziona.tipo.${soggetto.chiave}`)}</DialogDescription>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {v.tappa ? null : riga(t("ispeziona.unita"), v.unitaNome ? `${v.unitaNome} (${v.staff ? t("ispeziona.supportoMin") : t("ispeziona.lineaMin")})` : t("ispeziona.senzaUnita"))}
        {v.esecutore ? riga(t("ispeziona.esecutore"), v.esecutore) : null}
        {v.fase ? riga(t("ispeziona.fase"), v.fase) : null}
        {riga(t("ispeziona.tempi"), quando)}
        <div className="col-span-2"><dt className="text-xs text-muted-foreground">{t("ispeziona.dopo")}</dt><dd>{v.deps.map((d) => per.get(d)?.nome).filter(Boolean).join("; ") || t("ispeziona.prima")}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-muted-foreground">{t("ispeziona.poi")}</dt><dd>{succ.map((x) => x.nome).join("; ") || t("ispeziona.ultima")}</dd></div>
      </dl>
      <label htmlFor="nota-voce" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("ispeziona.notaVoce")}</label>
      <textarea id="nota-voce" data-testid="ispeziona-nota-voce" value={nota} onChange={(e) => onNota(e.target.value)} rows={3} className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm" />
    </DialogContent>
  );
}
