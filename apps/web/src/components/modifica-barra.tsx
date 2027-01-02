"use client";

/**
 * apps/web/src/components/modifica-barra.tsx — il pennino «Modifica» della barra laterale (passo 3).
 *
 * Solo per il mandato di piattaforma (PLATFORM_ADMIN). Mostra la struttura della bozza (o, se non c'è, la
 * pubblicata o quella del codice) con i comandi su ogni riga: su e giù, rinomina in italiano e inglese,
 * elimina (nasconde, non cancella), copia di un ramo, sposta in un altro gruppo o ramo, aggiungi un ramo
 * o una pagina che esiste già. Ogni gesto salva la bozza (visibile solo a chi gestisce); «Pubblica» la
 * rende valida per tutti, «Annulla bozza» la scarta, «Ripristina struttura standard» torna al codice.
 * Chi vede una pagina lo decidono sempre i permessi del ruolo, non questa struttura.
 */
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Copy, Download, Eye, EyeOff, FolderPlus, PencilLine, Plus, Upload } from "lucide-react";
import { useBozzaStruttura, useGestioneStruttura, usePagineAttive, useSalvaBozza, useStrutturaPubblicata } from "@/lib/api/ui-structure";
import { aggiungiGruppo, aggiungiRamo, aggiungiVoce, bozzaDaCodice, cambiaIcona, copiaRamo, destinazioni, esportaStruttura, importaStruttura, muoviIn, nascondi, rinomina, sposta, type Nodo } from "@/lib/menu-modifica";
import { ICONA_GRUPPO, ICONA_RAMO, ICONA_VOCE } from "@/lib/menu-albero";

/** I nomi di icona che la barra sa disegnare (proposti nella casella; la mappa del layout li conosce). */
const ICONE_NOTE = [...new Set([...Object.values(ICONA_GRUPPO), ...Object.values(ICONA_RAMO), ...Object.values(ICONA_VOCE)])].sort();

const pulsante = "inline-flex h-6 w-6 items-center justify-center rounded-control text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40";

function Riga({ n, livello, nodi, lingua, applica, pagine }: {
  n: Nodo; livello: number; nodi: Nodo[]; lingua: string; applica: (n: Nodo[]) => void; pagine: ReadonlyArray<{ code: string; label: string }>;
}) {
  const { t } = useTranslation();
  const [inModifica, setInModifica] = useState(false);
  const [it, setIt] = useState(n.labelIt);
  const [en, setEn] = useState(n.labelEn);
  const [icona, setIcona] = useState(n.icon ?? "");
  const dest = destinazioni(nodi, n.nodeKey);
  const nome = lingua === "en" ? n.labelEn : n.labelIt;
  return (
    <li>
      <div className={`rounded-control py-0.5 pr-1 text-sm ${n.hidden ? "opacity-50" : ""}`} style={{ paddingLeft: `${8 + livello * 12}px` }} data-nodo={n.nodeKey}>
        <span className={`block whitespace-normal break-words leading-snug ${n.kind === "GROUP" ? "text-xs font-semibold uppercase tracking-wider" : n.kind === "BRANCH" ? "font-medium" : ""}`}>
          {nome}{n.hidden ? <em className="ml-1 text-xs text-muted-foreground">({t("shell:nav.modifica.nascosto")})</em> : null}
        </span>
        <div className="flex items-center gap-1 pt-0.5">
        <button type="button" className={pulsante} aria-label={t("shell:nav.modifica.su")} title={t("shell:nav.modifica.su")} onClick={() => applica(sposta(nodi, n.nodeKey, -1))}><ArrowUp className="h-3.5 w-3.5" /></button>
        <button type="button" className={pulsante} aria-label={t("shell:nav.modifica.giu")} title={t("shell:nav.modifica.giu")} onClick={() => applica(sposta(nodi, n.nodeKey, 1))}><ArrowDown className="h-3.5 w-3.5" /></button>
        <button type="button" className={pulsante} aria-label={t("shell:nav.modifica.rinomina")} title={t("shell:nav.modifica.rinomina")} onClick={() => { setIt(n.labelIt); setEn(n.labelEn); setIcona(n.icon ?? ""); setInModifica((x) => !x); }}><PencilLine className="h-3.5 w-3.5" /></button>
        {n.kind === "BRANCH" ? (
          <button type="button" className={pulsante} aria-label={t("shell:nav.modifica.copia")} title={t("shell:nav.modifica.copia")} onClick={() => applica(copiaRamo(nodi, n.nodeKey, ` (${t("shell:nav.modifica.copiaSuffisso")})`, " (copy)"))}><Copy className="h-3.5 w-3.5" /></button>
        ) : null}
        <button type="button" className={pulsante} aria-label={n.hidden ? t("shell:nav.modifica.ripristina") : t("shell:nav.modifica.elimina")} title={n.hidden ? t("shell:nav.modifica.ripristina") : t("shell:nav.modifica.elimina")} onClick={() => applica(nascondi(nodi, n.nodeKey, !n.hidden))}>
          {n.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
        </div>
      </div>
      {inModifica ? (
        <form
          className="space-y-1 px-2 pb-1.5"
          style={{ paddingLeft: `${8 + livello * 12}px` }}
          onSubmit={(e) => { e.preventDefault(); applica(cambiaIcona(rinomina(nodi, n.nodeKey, it, en), n.nodeKey, icona)); setInModifica(false); }}
        >
          <input aria-label={t("shell:nav.modifica.nomeIt")} placeholder={t("shell:nav.modifica.nomeIt")} className="w-full rounded-control border border-border bg-background px-2 py-1 text-sm" value={it} onChange={(e) => setIt(e.target.value)} maxLength={128} />
          <input aria-label={t("shell:nav.modifica.nomeEn")} placeholder={t("shell:nav.modifica.nomeEn")} className="w-full rounded-control border border-border bg-background px-2 py-1 text-sm" value={en} onChange={(e) => setEn(e.target.value)} maxLength={128} />
          <input aria-label={t("shell:nav.modifica.icona")} placeholder={t("shell:nav.modifica.icona")} list="icone-barra" className="w-full rounded-control border border-border bg-background px-2 py-1 text-sm" value={icona} onChange={(e) => setIcona(e.target.value)} maxLength={64} />
          <button type="submit" className="rounded-control bg-primary px-2 py-1 text-xs text-primary-foreground">{t("shell:nav.modifica.salva")}</button>
        </form>
      ) : null}
      {n.kind !== "GROUP" && dest.length > 0 ? (
        <div style={{ paddingLeft: `${8 + livello * 12}px` }} className="pb-0.5">
          <select
            aria-label={t("shell:nav.modifica.spostaIn")}
            className="w-full rounded-control border border-border bg-background px-1 py-0.5 text-xs text-muted-foreground"
            value=""
            onChange={(e) => { if (e.target.value) applica(muoviIn(nodi, n.nodeKey, e.target.value)); }}
          >
            <option value="">{t("shell:nav.modifica.spostaIn")}</option>
            {dest.map((d) => <option key={d.nodeKey} value={d.nodeKey}>{lingua === "en" ? d.labelEn : d.labelIt}</option>)}
          </select>
        </div>
      ) : null}
      {n.kind !== "ITEM" ? <Aggiungi padre={n} nodi={nodi} lingua={lingua} applica={applica} pagine={pagine} livello={livello} /> : null}
      {n.kind !== "ITEM" ? <Figli padre={n.nodeKey} livello={livello + 1} nodi={nodi} lingua={lingua} applica={applica} pagine={pagine} /> : null}
    </li>
  );
}

function Aggiungi({ padre, nodi, lingua, applica, pagine, livello }: {
  padre: Nodo; nodi: Nodo[]; lingua: string; applica: (n: Nodo[]) => void; pagine: ReadonlyArray<{ code: string; label: string; route?: string }>; livello: number;
}) {
  const { t } = useTranslation();
  const [aperto, setAperto] = useState(false);
  const [nuovoIt, setNuovoIt] = useState("");
  const [nuovoEn, setNuovoEn] = useState("");
  if (!aperto) {
    return (
      <div style={{ paddingLeft: `${8 + (livello + 1) * 12}px` }}>
        <button type="button" className="inline-flex items-center gap-1 rounded-control px-1 py-0.5 text-xs text-muted-foreground hover:text-foreground" onClick={() => setAperto(true)}>
          <Plus className="h-3 w-3" aria-hidden />{t("shell:nav.modifica.aggiungiVoce")} / {t("shell:nav.modifica.aggiungiRamo")}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-1 pb-1 pr-1" style={{ paddingLeft: `${8 + (livello + 1) * 12}px` }}>
      <select
        aria-label={t("shell:nav.modifica.aggiungiVoce")}
        className="w-full rounded-control border border-border bg-background px-1 py-0.5 text-xs"
        value=""
        onChange={(e) => {
          const p = pagine.find((x) => x.code === e.target.value);
          if (p) { applica(aggiungiVoce(nodi, padre.nodeKey, { code: p.code, label: p.label, route: p.route ?? "", icon: null, sidebarGroup: "", order: 0 })); setAperto(false); }
        }}
      >
        <option value="">{t("shell:nav.modifica.aggiungiVoce")}: {t("shell:nav.modifica.scegli")}</option>
        {pagine.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
      </select>
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (nuovoIt.trim()) { applica(aggiungiRamo(nodi, padre.nodeKey, nuovoIt.trim(), nuovoEn.trim() || nuovoIt.trim())); setNuovoIt(""); setNuovoEn(""); setAperto(false); } }}>
        <input aria-label={t("shell:nav.modifica.nomeIt")} placeholder={t("shell:nav.modifica.nomeIt")} className="min-w-0 flex-1 rounded-control border border-border bg-background px-1 py-0.5 text-xs" value={nuovoIt} onChange={(e) => setNuovoIt(e.target.value)} maxLength={128} />
        <input aria-label={t("shell:nav.modifica.nomeEn")} placeholder={t("shell:nav.modifica.nomeEn")} className="min-w-0 flex-1 rounded-control border border-border bg-background px-1 py-0.5 text-xs" value={nuovoEn} onChange={(e) => setNuovoEn(e.target.value)} maxLength={128} />
        <button type="submit" className={pulsante} aria-label={t("shell:nav.modifica.aggiungiRamo")} title={t("shell:nav.modifica.aggiungiRamo")}><FolderPlus className="h-3.5 w-3.5" /></button>
      </form>
      <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setAperto(false)}>×</button>
      <span className="sr-only">{lingua}</span>
    </div>
  );
}

function Figli({ padre, livello, nodi, lingua, applica, pagine }: {
  padre: string | null; livello: number; nodi: Nodo[]; lingua: string; applica: (n: Nodo[]) => void; pagine: ReadonlyArray<{ code: string; label: string; route?: string }>;
}) {
  const figli = nodi.filter((x) => x.parentKey === padre).sort((a, b) => a.position - b.position);
  if (figli.length === 0) return null;
  return <ul className="space-y-0.5">{figli.map((f) => <Riga key={f.nodeKey} n={f} livello={livello} nodi={nodi} lingua={lingua} applica={applica} pagine={pagine} />)}</ul>;
}

export function ModificaBarra() {
  const { t, i18n } = useTranslation();
  const lingua = i18n.language === "en" ? "en" : "it";
  const bozza = useBozzaStruttura(true);
  const pagine = usePagineAttive(true);
  const pubblicata = useStrutturaPubblicata();
  const salva = useSalvaBozza();
  const gestione = useGestioneStruttura();
  const [locale, setLocale] = useState<Nodo[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const fraIt = useMemo(() => i18n.getFixedT("it"), [i18n]);
  const fraEn = useMemo(() => i18n.getFixedT("en"), [i18n]);

  // La struttura di partenza: la bozza, altrimenti la pubblicata, altrimenti quella del codice.
  const iniziale = useMemo<Nodo[] | null>(() => {
    if (!bozza.data || !pagine.data) return null;
    if (bozza.data.draft) return bozza.data.draft.nodes;
    if (pubblicata.data?.published) return pubblicata.data.published.nodes;
    if (pagine.data.items.length === 0) return null;
    return bozzaDaCodice(pagine.data.items, (k, d) => String(fraIt(`shell:${k}`, { defaultValue: d })), (k, d) => String(fraEn(`shell:${k}`, { defaultValue: d })));
  }, [bozza.data, pagine.data, pubblicata.data, fraIt, fraEn]);
  const ultimoSalvato = useRef<string>("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [esitoImport, setEsitoImport] = useState<string | null>(null);
  // Si riallinea al server quando i dati cambiano (pubblica, annulla, ripristina) e non c'è un gesto in volo.
  const [visto, setVisto] = useState<Nodo[] | null>(null);
  if (iniziale && iniziale !== visto && !dirty && !salva.isPending) {
    setVisto(iniziale);
    setLocale(iniziale);
  }

  const applica = (nodi: Nodo[]) => {
    setLocale(nodi);
    setDirty(true);
    ultimoSalvato.current = JSON.stringify(nodi);
    salva.mutate(nodi, { onSuccess: () => { if (ultimoSalvato.current === JSON.stringify(nodi)) setDirty(false); } });
  };
  const ripartiDaServer = () => { setDirty(false); };

  const nodi = locale ?? [];
  const elencoPagine = (pagine.data?.items ?? []).map((p) => ({ code: p.code, label: p.label, route: p.route }));
  const ok = !salva.isPending && !dirty;
  const senzaBozza = !bozza.data?.draft && !dirty;

  return (
    <div className="space-y-2 px-1 pb-3" data-testid="modifica-barra">
      <p className="px-1 text-xs text-muted-foreground">{t("shell:nav.modifica.intro")}</p>
      <div className="flex flex-wrap items-center gap-1 px-1">
        <button type="button" disabled={senzaBozza || salva.isPending || gestione.pubblica.isPending} className="rounded-control bg-primary px-2 py-1 text-xs text-primary-foreground disabled:opacity-40" onClick={() => { if (window.confirm(t("shell:nav.modifica.confermaPubblica"))) gestione.pubblica.mutate(undefined, { onSuccess: ripartiDaServer }); }}>
          {t("shell:nav.modifica.pubblica")}
        </button>
        <button type="button" disabled={!bozza.data?.draft || gestione.annulla.isPending} className="rounded-control border border-border px-2 py-1 text-xs disabled:opacity-40" onClick={() => gestione.annulla.mutate(undefined, { onSuccess: ripartiDaServer })}>
          {t("shell:nav.modifica.annulla")}
        </button>
        <button type="button" disabled={!bozza.data?.published || gestione.ripristinaStandard.isPending} className="rounded-control border border-border px-2 py-1 text-xs disabled:opacity-40" onClick={() => { if (window.confirm(t("shell:nav.modifica.confermaStandard"))) gestione.ripristinaStandard.mutate(undefined, { onSuccess: ripartiDaServer }); }}>
          {t("shell:nav.modifica.ripristinaStandard")}
        </button>
        <button type="button" disabled={nodi.length === 0} className="inline-flex items-center gap-1 rounded-control border border-border px-2 py-1 text-xs disabled:opacity-40" data-testid="modifica-esporta" onClick={() => {
          const blob = new Blob([esportaStruttura(nodi)], { type: "application/json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `struttura-barra-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(a.href);
        }}><Download className="h-3.5 w-3.5" aria-hidden />{t("shell:nav.modifica.esporta")}</button>
        <button type="button" disabled={!pagine.data || salva.isPending} className="inline-flex items-center gap-1 rounded-control border border-border px-2 py-1 text-xs disabled:opacity-40" data-testid="modifica-importa" onClick={() => fileRef.current?.click()}>
          <Upload className="h-3.5 w-3.5" aria-hidden />{t("shell:nav.modifica.importa")}
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file || !pagine.data) return;
          void file.text().then((testo) => {
            try {
              const esito = importaStruttura(JSON.parse(testo), pagine.data!.items, (k, d) => String(fraIt(`shell:${k}`, { defaultValue: d })), (k, d) => String(fraEn(`shell:${k}`, { defaultValue: d })));
              setEsitoImport(t("shell:nav.modifica.importato", { nodi: esito.nodi.length, fuori: esito.senzaPagina.length, nascoste: esito.aggiunteNascoste.length })
                + (esito.senzaPagina.length > 0 ? ` ${t("shell:nav.modifica.importatoFuori")}: ${esito.senzaPagina.join(", ")}` : ""));
              applica(esito.nodi);
            } catch (err) {
              setEsitoImport(`${t("shell:nav.modifica.importErrore")}: ${err instanceof Error ? err.message : String(err)}`);
            }
          });
        }} />
        <button type="button" className="inline-flex items-center gap-1 rounded-control border border-border px-2 py-1 text-xs" data-testid="modifica-nuovo-gruppo" onClick={() => {
          const it = window.prompt(t("shell:nav.modifica.nuovoGruppoIt"))?.trim();
          if (!it) return;
          const en = window.prompt(t("shell:nav.modifica.nuovoGruppoEn"), it)?.trim() || it;
          applica(aggiungiGruppo(nodi, it, en));
        }}><FolderPlus className="h-3.5 w-3.5" aria-hidden />{t("shell:nav.modifica.nuovoGruppo")}</button>
        <span role="status" className="text-xs text-muted-foreground">{salva.isPending || dirty ? t("shell:nav.modifica.salvando") : ok && bozza.data?.draft ? t("shell:nav.modifica.bozza") : ""}</span>
      </div>
      {salva.isError ? <p role="alert" className="px-1 text-xs text-danger">{t("shell:nav.modifica.errore")}{salva.error instanceof Error ? `: ${salva.error.message}` : ""}</p> : null}
      {esitoImport ? <p role="status" className="px-1 text-xs text-muted-foreground" data-testid="modifica-esito-import">{esitoImport}</p> : null}
      <datalist id="icone-barra">{ICONE_NOTE.map((i) => <option key={i} value={i} />)}</datalist>
      <Figli padre={null} livello={0} nodi={nodi} lingua={lingua} applica={applica} pagine={elencoPagine} />
    </div>
  );
}
