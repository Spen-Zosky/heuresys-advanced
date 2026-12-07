"use client";

/**
 * apps/web/src/components/assistente/elenco-conversazioni.tsx — l'elenco delle conversazioni nella
 * finestra dell'assistente, con i comandi per metterlo in ordine (richiesta di Enzo del 2026-12-07).
 *
 * Che cosa fa: mostra le conversazioni attive oppure quelle archiviate; ognuna ha una casella di
 * selezione e, al passaggio del mouse (sempre visibili sul telefono), i comandi Archivia o Ripristina
 * ed Elimina. Con una o più caselle scelte compare una barra con «Seleziona tutto», «Annulla
 * selezione» e le stesse azioni in blocco. Eliminare chiede una conferma, perché non si torna
 * indietro; archiviare no, perché si ripristina. Un pulsante comprime l'elenco.
 *
 * Le azioni passano da `POST /v1/agent-conversations/manage` con la sessione della persona (000557):
 * una conversazione su cui l'assistente sta ancora lavorando resta com'è, e lo si dice. Mentre
 * l'azione è in corso si vede l'attesa animata (regola delle attese che bloccano).
 */
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Archive, ArchiveRestore, ChevronsLeft, Trash2 } from "lucide-react";
import type { AgentConversationSummary } from "@heuresys/shared/schemas/agent-conversations";
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  type AgentActivityStatus,
} from "@heuresys/ui";
import { titoloLeggibile } from "@/lib/agente/risposta";
import { elencoConversazioni, gestisciConversazioni, selezioneVisibile } from "@/lib/agente/conversazioni";
import { LavoroInCorso } from "@/components/lavoro-in-corso";

type Azione = "ARCHIVIA" | "RIPRISTINA" | "ELIMINA";
type Vista = "attive" | "archiviate";

export interface ElencoConversazioniProps {
  /** Le conversazioni attive, come le tiene la finestra (si rileggono a ogni apertura e fine giro). */
  attive: AgentConversationSummary[];
  /** Rilegge le attive. */
  onAggiorna: () => Promise<void>;
  /** La conversazione aperta ora nella finestra. */
  attuale: string | null;
  /** L'assistente sta lavorando: niente cambi di conversazione né azioni. */
  occupato: boolean;
  onRiprendi: (id: string) => void;
  /** La conversazione aperta è stata archiviata o eliminata: la finestra ne apre una nuova. */
  onAttualeTolta: () => void;
  onComprimi: () => void;
  stati: Record<AgentActivityStatus, string>;
  quando: (iso: string) => string;
}

export function ElencoConversazioni({
  attive,
  onAggiorna,
  attuale,
  occupato,
  onRiprendi,
  onAttualeTolta,
  onComprimi,
  stati,
  quando,
}: ElencoConversazioniProps) {
  const { t } = useTranslation("common");
  const [vista, setVista] = useState<Vista>("attive");
  const [archiviate, setArchiviate] = useState<AgentConversationSummary[]>([]);
  const [scelteTutte, setScelte] = useState<Set<string>>(new Set());
  const [lavoro, setLavoro] = useState<Azione | null>(null);
  const [daEliminare, setDaEliminare] = useState<string[] | null>(null);
  const [avviso, setAvviso] = useState<{ tipo: "ok" | "err"; testo: string } | null>(null);

  const caricaArchiviate = useCallback(async () => {
    try {
      setArchiviate(await elencoConversazioni(true));
    } catch (e) {
      setAvviso({ tipo: "err", testo: t("agente.gestioneErrore", { messaggio: e instanceof Error ? e.message : String(e) }) });
    }
  }, [t]);

  const visibili = vista === "attive" ? attive : archiviate;
  // Una casella scelta che non si vede più non entra in un'azione in blocco.
  const scelte = useMemo(() => selezioneVisibile(scelteTutte, visibili), [scelteTutte, visibili]);

  const tutteScelte = visibili.length > 0 && scelte.size === visibili.length;
  const qualcunaScelta = scelte.size > 0 && !tutteScelte;
  const bloccato = occupato || lavoro !== null;

  const scegli = (id: string, si: boolean) =>
    setScelte((s) => {
      const n = new Set(s);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });
  const scegliTutte = () => setScelte(new Set(visibili.map((c) => c.id)));
  const annulla = () => setScelte(new Set());

  const esegui = async (azione: Azione, ids: string[]) => {
    if (ids.length === 0) return;
    setLavoro(azione);
    setAvviso(null);
    try {
      const r = await gestisciConversazioni(azione, ids);
      if (attuale && azione !== "RIPRISTINA" && r.fatte.includes(attuale)) onAttualeTolta();
      const chiave = azione === "ARCHIVIA" ? "agente.archiviate" : azione === "RIPRISTINA" ? "agente.ripristinate" : "agente.eliminate";
      const parti = [t(chiave, { count: r.fatte.length })];
      if (r.saltate.length > 0) parti.push(t("agente.saltate", { count: r.saltate.length }));
      setAvviso({ tipo: r.saltate.length > 0 ? "err" : "ok", testo: parti.join(" ") });
      setScelte(new Set());
      await Promise.all([onAggiorna(), vista === "archiviate" || azione === "ARCHIVIA" ? caricaArchiviate() : Promise.resolve()]);
    } catch (e) {
      setAvviso({ tipo: "err", testo: t("agente.gestioneErrore", { messaggio: e instanceof Error ? e.message : String(e) }) });
    } finally {
      setLavoro(null);
    }
  };

  const azioneArchivio: Azione = vista === "attive" ? "ARCHIVIA" : "RIPRISTINA";
  const etichettaArchivio = vista === "attive" ? t("agente.archivia") : t("agente.ripristina");
  const IconaArchivio = vista === "attive" ? Archive : ArchiveRestore;
  const titoloLavoro = useMemo(
    () => (lavoro === "ELIMINA" ? t("agente.eliminando") : lavoro === "RIPRISTINA" ? t("agente.ripristinando") : t("agente.archiviando")),
    [lavoro, t],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-3 pb-1 pt-3">
        <Checkbox
          aria-label={tutteScelte ? t("agente.annullaSelezione") : t("agente.selezionaTutto")}
          title={tutteScelte ? t("agente.annullaSelezione") : t("agente.selezionaTutto")}
          data-testid="agente-seleziona-tutto"
          checked={tutteScelte ? true : qualcunaScelta ? "indeterminate" : false}
          disabled={visibili.length === 0 || bloccato}
          onCheckedChange={() => (tutteScelte ? annulla() : scegliTutte())}
        />
        <p className="flex-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("agente.cronologia")}</p>
        <button
          type="button"
          onClick={onComprimi}
          aria-label={t("agente.comprimiElenco")}
          title={t("agente.comprimiElenco")}
          data-testid="agente-comprimi-elenco"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronsLeft className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div role="tablist" aria-label={t("agente.cronologia")} className="mx-3 mb-2 flex rounded-md bg-muted p-0.5 text-xs">
        {(["attive", "archiviate"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            data-testid={`agente-vista-${v}`}
            disabled={bloccato}
            onClick={() => {
              setVista(v);
              setScelte(new Set());
              setAvviso(null);
              if (v === "archiviate") void caricaArchiviate();
            }}
            className={`flex-1 rounded px-2 py-1 transition-colors ${vista === v ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            {v === "attive" ? t("agente.vistaAttive") : t("agente.vistaArchiviate")}
          </button>
        ))}
      </div>

      {scelte.size > 0 && (
        <div data-testid="agente-barra-selezione" className="mx-2 mb-2 flex flex-wrap items-center gap-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs">
          <span className="mr-auto font-medium">{t("agente.selezionate", { count: scelte.size })}</span>
          {!tutteScelte && (
            <button type="button" className="rounded px-1.5 py-0.5 text-primary hover:underline" onClick={scegliTutte} disabled={bloccato} data-testid="agente-barra-tutto">
              {t("agente.selezionaTutto")}
            </button>
          )}
          <button type="button" className="rounded px-1.5 py-0.5 text-primary hover:underline" onClick={annulla} disabled={bloccato} data-testid="agente-barra-annulla">
            {t("agente.annullaSelezione")}
          </button>
          <div className="flex w-full justify-end gap-1 pt-1">
            <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" disabled={bloccato} onClick={() => void esegui(azioneArchivio, [...scelte])} data-testid="agente-barra-archivia">
              <IconaArchivio className="h-3.5 w-3.5" aria-hidden />
              {etichettaArchivio}
            </Button>
            <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive" disabled={bloccato} onClick={() => setDaEliminare([...scelte])} data-testid="agente-barra-elimina">
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              {t("agente.elimina")}
            </Button>
          </div>
        </div>
      )}

      {lavoro !== null && (
        <div className="px-2 pb-2">
          <LavoroInCorso attivo titolo={titoloLavoro} />
        </div>
      )}
      {avviso && (
        <p role={avviso.tipo === "err" ? "alert" : "status"} data-testid={`agente-gestione-${avviso.tipo}`} className={`mx-2 mb-2 rounded-md px-2 py-1.5 text-xs ${avviso.tipo === "err" ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground"}`}>
          {avviso.testo}
        </p>
      )}

      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {visibili.length === 0 && (
          <li className="px-2 py-2 text-xs text-muted-foreground">{vista === "attive" ? t("agente.attivitaVuota") : t("agente.archivioVuoto")}</li>
        )}
        {visibili.map((c) => {
          const aperta = c.id === attuale;
          const scelta = scelte.has(c.id);
          return (
            <li key={c.id} className={`group flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted ${aperta ? "bg-muted" : ""} ${scelta ? "ring-1 ring-primary/40" : ""}`}>
              <Checkbox
                className="mt-1"
                aria-label={t("agente.selezionaConversazione", { titolo: titoloLeggibile(c.title) })}
                data-testid="agente-voce-scelta"
                checked={scelta}
                disabled={bloccato}
                onCheckedChange={(v) => scegli(c.id, v === true)}
              />
              <button
                type="button"
                data-testid="agente-attivita-voce"
                aria-current={aperta ? "true" : undefined}
                disabled={occupato}
                onClick={() => onRiprendi(c.id)}
                className={`min-w-0 flex-1 text-left text-sm disabled:opacity-60 ${aperta ? "font-medium" : ""}`}
              >
                <span className="break-words">{titoloLeggibile(c.title)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {c.lastActivityStatus ? `${stati[c.lastActivityStatus]} · ` : ""}
                  {quando(c.updatedAt)}
                </span>
              </button>
              <div className="flex shrink-0 gap-0.5 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <button
                  type="button"
                  aria-label={`${etichettaArchivio}: ${titoloLeggibile(c.title)}`}
                  title={etichettaArchivio}
                  data-testid="agente-voce-archivia"
                  disabled={bloccato}
                  onClick={() => void esegui(azioneArchivio, [c.id])}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-50"
                >
                  <IconaArchivio className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`${t("agente.elimina")}: ${titoloLeggibile(c.title)}`}
                  title={t("agente.elimina")}
                  data-testid="agente-voce-elimina"
                  disabled={bloccato}
                  onClick={() => setDaEliminare([c.id])}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-destructive disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={daEliminare !== null} onOpenChange={(o) => (o ? undefined : setDaEliminare(null))}>
        <DialogContent data-testid="agente-conferma-elimina" className="max-w-md">
          <DialogTitle>{t("agente.eliminaTitolo", { count: daEliminare?.length ?? 0 })}</DialogTitle>
          <DialogDescription>{t("agente.eliminaTesto", { count: daEliminare?.length ?? 0 })}</DialogDescription>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDaEliminare(null)} data-testid="agente-conferma-annulla">
              {t("agente.annulla")}
            </Button>
            <Button
              variant="destructive"
              data-testid="agente-conferma-si"
              onClick={() => {
                const ids = daEliminare ?? [];
                setDaEliminare(null);
                void esegui("ELIMINA", ids);
              }}
            >
              {t("agente.eliminaConferma", { count: daEliminare?.length ?? 0 })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
