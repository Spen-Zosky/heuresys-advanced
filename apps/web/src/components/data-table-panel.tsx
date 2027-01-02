"use client";

import { MODALE } from "@/lib/modale";
import type { KeyboardEvent, ReactNode } from "react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, DataTableWithCrossHair, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { colonnaTitolo } from "@/lib/titolo-riga";
import { ETICHETTA_DA_ATTRIBUTO, RIPIEGABILE, visibiliSuMobile } from "@/lib/colonne-mobile";
import { PageHeader } from "@/components/intestazione-pagina";
import { useTranslation } from "react-i18next";
import type { ServerPagination } from "@/lib/hooks/use-paginated-list";
import { StatoCaricamento, StatoErrore, StatoVuoto, type LivelloTitolo } from "@/components/stato-pagina";
import { OrigineDelDato, OrigineDellaRiga } from "@/components/origine-del-dato";
import { descrivi, useTabellaAgente } from "@/lib/agente/use-tabella-agente";
import { ConSpiegazione } from "@/components/spiegazione";
import { useLeggibile } from "@/lib/leggibile";
import { VUOTO } from "@/lib/format";
import { cellaVuota, colonnaVuotaOvunque } from "@/lib/celle-tabella";
import { EsportazioneTabella } from "@/components/esportazione-tabella";

/**
 * Canonical list-page composition (brand-component-contract.md: "Data table /
 * entity list" → DataTableWithCrossHair + StatusPill, with PageHeader,
 * EmptyState, ErrorState). Presentational: the page owns the query and passes
 * resolved rows + column descriptors. Built purely from @heuresys/ui primitives;
 * lives in apps/web as tenant-domain composition.
 *
 * - `EntityTable`: the state-machine (loading/error/empty) + DataTableWithCrossHair.
 *   Reuse it inside tabbed pages that have their own PageHeader.
 * - `DataTablePanel`: full page = container + PageHeader + EntityTable (the `main` landmark comes from the shell).
 *
 * Live-data doctrine: `rows` come from a real /v1/* fetch; the empty branch is a
 * real empty-state, never a placeholder.
 */
export interface DataColumn<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "left" | "right";
  headClassName?: string;
  cellClassName?: string;
  /**
   * C2, C3: un dato che serve a chi controlla, non a chi lavora (codice tecnico, email). Non va in
   * tabella ma nella scheda della riga. Senza indicazione lo è ogni colonna la cui intestazione
   * dice «Codice», «Code», «Email» o «Identificativo».
   */
  secondaria?: boolean;
}

/** Colonne di identificativi: la rete di leggibilità non le tocca («24122» resta un CAP). */
const INTESTAZIONE_IDENTIFICATIVO = /\b(cap|matricola|telefono|cellulare|iban|pernr|partita iva|codice fiscale|numero di (badge|documento|pratica))\b/i;
const grezza = <T,>(c: DataColumn<T>) => typeof c.header === "string" && INTESTAZIONE_IDENTIFICATIVO.test(c.header);

const INTESTAZIONE_SECONDARIA = /^\s*(codice|code|cod\.|e-?mail|identificativo|id)\b/i;
/** La regola della cella vuota sta in `@/lib/celle-tabella` (provata là); qui si riesporta. */
export { cellaVuota };

function eSecondaria<T>(c: DataColumn<T>): boolean {
  return c.secondaria ?? (typeof c.header === "string" && INTESTAZIONE_SECONDARIA.test(c.header));
}

export interface EntityTableProps<T> {
  isLoading: boolean;
  isError: boolean;
  errorTestId?: string;
  errorMessage?: string;
  /** Il motivo da dire se l'API nega l'accesso (403), quando la pagina lo sa meglio dell'API (F-5). */
  deniedReason?: string;
  /**
   * L'errore della chiamata (F-4, S-12). Se è un errore dell'API, la riga d'errore dice che cosa
   * è successo nella lingua della persona e porta il riferimento da citare; altrimenti resta il
   * testo generico.
   */
  error?: unknown;
  rows: T[];
  rowKey: (row: T) => string;
  rowTestId?: string;
  /** Optional row-click handler (master-detail pages, e.g. whistleblowing-console). When
   * set, the `<tr>` becomes keyboard-operable (Enter/Space) and gets a pointer cursor. */
  onRowClick?: (row: T) => void;
  columns: DataColumn<T>[];
  emptyTestId?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  caption?: string;
  /** Client-side rows per page. Defaults to 25. Pagination UI shows only when rows.length exceeds this. */
  pageSize?: number;
  /**
   * SERVER-side pagination (C4-mini, S1018): `rows` are ALREADY the current page and
   * total/page state live in the caller — plug in `usePaginatedList(...).server`.
   * When set, client slicing and the rows-change page reset are disabled.
   */
  server?: ServerPagination;
  /**
   * Il percorso API da cui vengono le righe (A-14, origine del dato). Con la paginazione del
   * server viene da `server.apiPath`; un elenco caricato per intero lo passa qui.
   */
  originPath?: string;
  /**
   * Livello del titolo degli stati vuoto ed errore (K13). Senza, h3: giusto dentro una scheda con
   * il suo h2. `DataTablePanel`, che mette la tabella subito sotto l'h1 della pagina, passa h2.
   */
  livelloTitoloStati?: LivelloTitolo;
}

/** Le intestazioni dello stato: la colonna che chiude la riga (R3). */
const INTESTAZIONE_STATO = /^(stato|status|attiv[ao]|stato del dato)$/i;

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function EntityTable<T>(props: EntityTableProps<T>) {
  const { t, i18n } = useTranslation();
  // C1, C2, C4 del piano interfaccia sistematica: ogni cella passa per la rete di leggibilità
  // (numeri it-IT, codici e frasi inglesi in italiano, email e identificativi in nomi).
  const leggi = useLeggibile();
  const {
    isLoading, isError, errorTestId, errorMessage, error, deniedReason,
    rows: righeRicevute, rowKey, rowTestId, onRowClick, columns,
    emptyTestId, emptyTitle, emptyDescription, caption,
    pageSize: pageSizeProp, server, originPath, livelloTitoloStati,
  } = props;
  const percorsoOrigine = originPath ?? server?.apiPath;
  const [pageIndex, setPageIndex] = useState(0);
  // C12: una riga senza pagina di dettaglio apre la sua scheda (tutte le colonne, con le persone,
  // posizioni e unità che aprono a loro volta la propria). Nessuna riga «che sembra cliccabile e
  // non apre niente», e nessuna tabella che obbliga a leggere di traverso una riga lunga.
  const [rigaAperta, setRigaAperta] = useState<T | null>(null);
  const [pageSize, setPageSize] = useState(pageSizeProp ?? server?.pageSize ?? 25);
  // A-14: se le righe portano la loro origine (`origineDato`, X-2), la si mostra in colonna.
  const conOrigine = typeof (righeRicevute[0] as Record<string, unknown> | undefined)?.origineDato === "string";
  const colonnaOrigine: DataColumn<T> = {
    header: t("origine.colonna"),
    cell: (r: T) => {
      const v = (r as Record<string, unknown>).origineDato;
      return typeof v === "string" ? <OrigineDellaRiga valore={v} /> : null;
    },
  };
  // Prima della colonna delle azioni (intestazione vuota) e prima dello stato, che chiude la
  // riga (repertorio interfacce, R3): l'origine è un dato come gli altri, lo stato resta in coda.
  let coda = columns.length;
  if (coda > 0 && columns[coda - 1]!.header === "") coda--;
  const penultima = columns[coda - 1];
  if (penultima && typeof penultima.header === "string" && INTESTAZIONE_STATO.test(penultima.header.trim())) coda--;
  const colonne: DataColumn<T>[] = !conOrigine
    ? columns
    : [...columns.slice(0, coda), colonnaOrigine, ...columns.slice(coda)];

  // Con la paginazione del server, ordinare dall'intestazione chiede tutto l'elenco: ordinare la
  // sola pagina in vista darebbe un risultato falso.
  const [tutteRichieste, setTutteRichieste] = useState(false);
  const [lette, setLette] = useState<{ lette: number; totale: number } | null>(null);
  const tutte = useQuery({
    queryKey: server?.chiaveTutte ?? ["tabella", "tutte"],
    queryFn: () => server!.caricaTutte!((n, totale) => setLette({ lette: n, totale })),
    enabled: tutteRichieste && server?.caricaTutte !== undefined,
  });
  const complete = tutteRichieste ? (tutte.data as T[] | undefined) : undefined;
  const serverVivo = complete ? undefined : server;
  const sorgente = complete ?? righeRicevute;
  // La tabella si dichiara all'assistente e ne esegue i comandi della vista (cerca, filtra,
  // ordina): cambiano solo le righe mostrate, e la riga sopra la tabella dice che cosa è cambiato.
  const agente = useTabellaAgente(colonne, sorgente, serverVivo, leggi.nodo);
  const rows = agente.righe;

  // Si torna alla prima pagina quando cambiano le righe ricevute o la vista. Server mode: il
  // cambio pagina cambia legittimamente l'array; lì l'azzeramento è dell'hook.
  const impronta = JSON.stringify([agente.stato, agente.ordine]);
  const [tracciato, setTracciato] = useState({ sorgente, impronta });
  if (!serverVivo && (tracciato.sorgente !== sorgente || tracciato.impronta !== impronta)) {
    setTracciato({ sorgente, impronta });
    setPageIndex(0);
  }

  if (isLoading) {
    return <StatoCaricamento />;
  }
  if (isError) {
    return (
      <StatoErrore
        errore={error}
        titolo={errorMessage ?? t("error.load")}
        livelloTitolo={livelloTitoloStati}
        {...(deniedReason ? { motivoNegato: deniedReason } : {})}
        {...(errorTestId ? { testId: errorTestId } : {})}
      />
    );
  }
  if (righeRicevute.length === 0 && (!server || server.total === 0)) {
    return (
      <StatoVuoto
        titolo={emptyTitle ?? t("empty.none")}
        livelloTitolo={livelloTitoloStati}
        {...(emptyDescription ? { motivo: emptyDescription } : {})}
        {...(emptyTestId ? { testId: emptyTestId } : {})}
      />
    );
  }
  const total = serverVivo ? serverVivo.total : rows.length;
  const effPageSize = serverVivo ? serverVivo.pageSize : pageSize;
  const pageCount = Math.max(1, Math.ceil(total / effPageSize));
  const safePageIndex = Math.min(serverVivo ? serverVivo.pageIndex : pageIndex, pageCount - 1);
  const showPagination = total > effPageSize;
  const start = safePageIndex * effPageSize;
  const visibleRows = serverVivo ? rows : showPagination ? rows.slice(start, start + effPageSize) : rows;
  const end = serverVivo ? start + rows.length : Math.min(start + effPageSize, total);
  // In tabella le colonne del lavoro; nella scheda della riga tutte (C2, C3).
  // C9: una colonna vuota in tutte le righe in vista non dice niente; esce dalla tabella e resta
  // nella scheda della riga. K15: vale anche per la colonna dei comandi (intestazione vuota), che
  // per chi non ha il permesso di usarli è una fila di celle vuote senza spiegazione.
  const vuotaOvunque = (c: DataColumn<T>) => colonnaVuotaOvunque(visibleRows.map((r) => c.cell(r)));
  const primarie = colonne.filter((c) => !eSecondaria(c) && !vuotaOvunque(c));
  const inTabella = primarie.filter((c) => c.header !== "").length >= 2 ? primarie : colonne;
  const titoloRiga = rigaAperta !== null ? colonnaTitolo(inTabella, rigaAperta) : undefined;
  // K18: sotto md restano le prime colonne; le altre si leggono nella scheda della riga.
  const suMobile = visibiliSuMobile(inTabella.map((c) => c.header), { conScheda: !onRowClick });
  const soloLargo = (i: number) => (suMobile[i] ? "" : "hidden md:table-cell");
  // Giro del 25/11: anche tre colonne, a 390 px, uscivano dalla larghezza senza dire che si
  // scorreva. Sotto md ogni riga si ripiega in una scheda (lo schema RIPIEGABILE di K18): le
  // colonne rimaste diventano coppie «intestazione · valore», le altre restano nella scheda della
  // riga. La colonna dei comandi (intestazione vuota) non ha etichetta e occupa la riga intera.
  const classeCella = (i: number, c: DataColumn<T>) => {
    const allinea = c.align === "right" ? "md:text-right md:tabular-nums" : "";
    if (!suMobile[i]) return `hidden px-4 py-2 align-middle md:table-cell ${allinea}`;
    if (typeof c.header !== "string" || c.header === "") return `block px-3 py-1 md:table-cell md:px-4 md:py-2 md:align-middle ${allinea}`;
    return `${RIPIEGABILE.cella} ${ETICHETTA_DA_ATTRIBUTO} md:px-4 md:align-middle ${allinea}`;
  };
  const from = total === 0 ? 0 : start + 1;
  const to = end;
  const goToPage = (i: number) =>
    serverVivo ? serverVivo.onPageIndexChange(i) : setPageIndex(i);
  const changePageSize = (s: number) => {
    if (serverVivo) {
      serverVivo.onPageSizeChange(s);
    } else {
      server?.onPageSizeChange(s);
      setPageSize(s);
      setPageIndex(0);
    }
  };

  return (
    <div className="overflow-hidden rounded-card border border-border bg-card shadow-card">
      {agente.stato.testo !== undefined || agente.stato.filtro !== undefined || agente.stato.ordine !== undefined ? (
        <div data-testid="vista-assistente" className="flex items-center justify-between gap-3 border-b border-border bg-muted px-3 py-1.5 text-xs">
          <span>{t("agente.vistaCambiata", { cosa: descrivi(agente.stato, agente.nomiColonne, i18n.language), righe: rows.length })}</span>
          <Button variant="ghost" size="sm" data-testid="vista-assistente-azzera" onClick={agente.azzera}>
            {t("agente.vistaAzzera")}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-border px-3 py-1.5">
        {percorsoOrigine ? <OrigineDelDato path={percorsoOrigine} /> : null}
        <EsportazioneTabella
          colonne={colonne.filter((c) => c.header !== "")}
          grezza={grezza}
          rowKey={rowKey}
          nome={caption}
          leggi={leggi.nodo}
          righe={async (avanzamento) => {
            if (serverVivo?.caricaTutte) return agente.applica((await serverVivo.caricaTutte(avanzamento)) as T[]);
            return rows;
          }}
        />
      </div>
      {tutteRichieste && tutte.isFetching ? (
        <div role="status" data-testid="ordinamento-in-corso" className="space-y-1 border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
          <span>{t("table.ordinamentoInCorso", { lette: lette?.lette ?? 0, totale: lette?.totale ?? server?.total ?? 0 })}</span>
          <progress className="h-1 w-full" max={lette?.totale || server?.total || 1} value={lette?.lette ?? 0} />
        </div>
      ) : null}
      {tutteRichieste && tutte.isError ? (
        <div role="alert" className="border-b border-border px-3 py-1.5 text-xs">{t("table.ordinamentoFallito")}</div>
      ) : null}
      <DataTableWithCrossHair caption={caption} className={`${RIPIEGABILE.tabella} border-collapse`}>
        <thead className={RIPIEGABILE.intestazione}>
          <tr className="border-b border-border bg-muted text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            {inTabella.map((c, i) => {
              const indice = colonne.indexOf(c);
              const verso = agente.ordine?.colonna === indice ? agente.ordine.verso : undefined;
              return (
                <th
                  key={i}
                  className={`px-4 py-2 ${c.align === "right" ? "text-right" : ""} ${soloLargo(i)} ${c.headClassName ?? ""}`}
                  {...(verso ? { "aria-sort": verso === "crescente" ? ("ascending" as const) : ("descending" as const) } : {})}
                >
                  {/* colonna di comandi senza titolo: il nome c'è per i lettori di schermo (axe: empty-table-header) */}
                  {c.header === "" ? (
                    <span className="sr-only">{t("table.actions")}</span>
                  ) : typeof c.header !== "string" ? (
                    <ConSpiegazione>{c.header}</ConSpiegazione>
                  ) : (
                    <button
                      type="button"
                      className="inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider hover:text-foreground"
                      title={t("table.ordinaPer", { colonna: c.header })}
                      onClick={() => {
                        if (server?.caricaTutte && server.total > righeRicevute.length) setTutteRichieste(true);
                        agente.alterna(indice);
                      }}
                    >
                      <ConSpiegazione>{c.header}</ConSpiegazione>
                      <span aria-hidden="true" className={verso ? "text-foreground" : "opacity-40"}>
                        {verso === "crescente" ? "↑" : verso === "decrescente" ? "↓" : "↕"}
                      </span>
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className={RIPIEGABILE.corpo}>
          {visibleRows.map((row) => (
            <tr
              key={rowKey(row)}
              data-testid={rowTestId}
              className={`${RIPIEGABILE.riga} cursor-pointer transition-colors hover:bg-muted/60`}
              tabIndex={0}
              // niente role="button": la riga contiene collegamenti e pulsanti, e un controllo
              // dentro un controllo è la violazione axe `nested-interactive`. La riga resta una
              // riga di tabella, apribile con Invio o Spazio.
              {...(onRowClick ? {} : { "data-scheda-riga": "" })}
              onClick={(e) => {
                // un comando dentro la cella (collegamento, pulsante, campo) fa il suo lavoro
                if ((e.target as HTMLElement).closest("a, button, input, select, textarea, label, [data-riferimento]")) return;
                if (onRowClick) onRowClick(row);
                else setRigaAperta(row);
              }}
              onKeyDown={(e: KeyboardEvent<HTMLTableRowElement>) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (onRowClick) onRowClick(row);
                  else setRigaAperta(row);
                }
              }}
            >
              {inTabella.map((c, i) => (
                <td
                  key={i}
                  className={`${classeCella(i, c)} ${c.cellClassName ?? ""}`}
                  {...(typeof c.header === "string" && c.header !== "" ? { "data-etichetta": c.header } : {})}
                  {...(grezza(c) ? { "data-grezzo": "" } : {})}
                >
                  {/* K15: una cella che non porta niente dice «—», con o senza la rete di leggibilità */}
                  <div className="min-w-0 break-words">{cellaVuota(c.cell(row)) ? VUOTO : grezza(c) ? c.cell(row) : leggi.nodo(c.cell(row))}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </DataTableWithCrossHair>
      <Dialog open={rigaAperta !== null} onOpenChange={(o) => { if (!o) setRigaAperta(null); }}>
        {rigaAperta !== null ? (
          <DialogContent className={MODALE.media} data-testid="scheda-riga" closeLabel={t("shell:ui.close")}>
            <DialogTitle className="text-lg font-bold leading-tight">{leggi.nodo(titoloRiga?.cell(rigaAperta))}</DialogTitle>
            <DialogDescription className="text-xs">{caption ?? t("dettaglio.riga")}</DialogDescription>
            <dl className="mt-3 divide-y divide-border">
              {colonne.map((c, i) =>
                c.header === "" || c === titoloRiga ? null : (
                  <div key={i} className="grid grid-cols-[10rem_1fr] gap-3 py-1.5 text-sm">
                    <dt className="text-muted-foreground"><ConSpiegazione>{c.header}</ConSpiegazione></dt>
                    <dd className="min-w-0" {...(grezza(c) ? { "data-grezzo": "" } : {})}>{grezza(c) ? c.cell(rigaAperta) : leggi.nodo(c.cell(rigaAperta))}</dd>
                  </div>
                ),
              )}
            </dl>
          </DialogContent>
        ) : null}
      </Dialog>
      {showPagination ? (
        <div
          data-testid="table-pagination"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 text-sm text-muted-foreground"
        >
          <span>{t("pagination.range", { from, to, total })}</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="pagination-prev"
              disabled={safePageIndex <= 0}
              onClick={() => goToPage(Math.max(0, safePageIndex - 1))}
            >
              {t("pagination.prev")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="pagination-next"
              disabled={safePageIndex >= pageCount - 1}
              onClick={() => goToPage(Math.min(pageCount - 1, safePageIndex + 1))}
            >
              {t("pagination.next")}
            </Button>
            <select
              aria-label={t("pagination.rowsPerPage")}
              className="rounded-control border border-border bg-card px-2 py-1 text-sm text-muted-foreground hover:bg-muted disabled:opacity-50"
              value={effPageSize}
              onChange={(e) => changePageSize(Number(e.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {t("pagination.perPage", { size })}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface DataTablePanelProps<T> extends EntityTableProps<T> {
  pageTestId: string;
  titleTestId?: string;
  countTestId?: string;
  title: string;
  description?: string;
  /** Rendered in a badge next to the title (e.g. "433 totali"). */
  count?: ReactNode;
  actions?: ReactNode;
  /** Rendered between the PageHeader and the table (filter bars, search panels, …). */
  children?: ReactNode;
}

export function DataTablePanel<T>(props: DataTablePanelProps<T>) {
  const {
    pageTestId, titleTestId, countTestId, title, description, count, actions, children,
    ...table
  } = props;

  return (
    <div data-testid={pageTestId} className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid={titleTestId}
        title={title}
        description={description}
        actions={actions}
        badges={
          count != null ? (
            <Badge variant="secondary" data-testid={countTestId}>{count}</Badge>
          ) : undefined
        }
      />
      {children}
      <EntityTable<T> livelloTitoloStati="h2" {...table} />
    </div>
  );
}
