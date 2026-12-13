"use client";

/**
 * apps/web/src/components/navigazione-pagina.tsx — la testa comune di ogni pagina autenticata:
 * il pulsante «← Torna a …», il filo (Gruppo › Sottogruppo › Pagina) e la riga di schede del
 * sottogruppo. Strategia A + C scelta da Enzo il 2026-12-07 (docs/piani/navigazione_20261207/).
 *
 * Sostituisce `section-tabs.tsx` e i suoi gruppi di schede scritti a mano (S1009): le schede non
 * sono più un elenco parallelo con i suoi permessi (`permessoDellaScheda`, che poteva divergere dal
 * registro: rilievo S-02 del 15/11), ma le voci del sottogruppo della barra, prese dallo stesso
 * albero che la barra disegna per questo ruolo e in questa lingua. Una scheda c'è solo se c'è la
 * voce: zero 403 per costruzione, una fonte sola per i nomi.
 *
 * Il contesto (`NavigazioneProvider`) mette a disposizione delle pagine l'albero e la posizione.
 * Un collegamento del contenuto verso un altro sottogruppo o gruppo apre la pagina d'arrivo nella
 * finestra ampia (`finestra-pagina.tsx`, esempio 1C scelto il 7/12): la barra non si muove. Da lì,
 * o dalla scheda rapida, «Apri la pagina intera» porta il punto di ritorno (`?da=`), e la pagina
 * d'arrivo mostra «Torna a».
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ComponentProps, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { cn } from "@heuresys/ui";
import {
  cambiaContesto,
  conRitorno,
  PARAMETRO_RITORNO,
  percorsoDiPartenza,
  posizioneNellaBarra,
  ritornoValido,
  schedeDelSottogruppo,
  voceDelPercorso,
  type GruppoBarra,
  type NomeRamo,
  type PosizioneBarra,
} from "@/lib/navigazione";
import { chiediFinestra, FinestraPagina, useStatoFinestra } from "@/components/finestra-pagina";

interface ValoreNavigazione {
  gruppi: ReadonlyArray<GruppoBarra>;
  nomeRamo: NomeRamo;
  posizione: PosizioneBarra | null;
  /** apre una pagina nella finestra ampia (null dentro la cornice: lì si chiede alla pagina che la contiene) */
  apriInFinestra: ((href: string) => void) | null;
  incorniciata: boolean;
}

const Ctx = createContext<ValoreNavigazione | null>(null);

export function NavigazioneProvider({ gruppi, nomeRamo, voceAccesa, incorniciata = false, children }: {
  gruppi: ReadonlyArray<GruppoBarra>; nomeRamo: NomeRamo; voceAccesa: string | null; incorniciata?: boolean; children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const [pila, finestra, setPila] = useStatoFinestra();
  // Cambiando pagina la finestra si chiude: la cascata appartiene alla pagina da cui è partita.
  useEffect(() => { setPila([]); }, [pathname, setPila]);
  const posizione = useMemo(() => posizioneNellaBarra(gruppi, voceAccesa, nomeRamo), [gruppi, voceAccesa, nomeRamo]);
  const apriInFinestra = incorniciata ? null : finestra.apri;
  const valore = useMemo(() => ({ gruppi, nomeRamo, posizione, apriInFinestra, incorniciata }), [gruppi, nomeRamo, posizione, apriInFinestra, incorniciata]);
  return (
    <Ctx.Provider value={valore}>
      <RitornoAutomatico />
      {children}
      {incorniciata ? null : (
        <FinestraPagina pila={pila} setPila={setPila} gruppi={gruppi} nomeRamo={nomeRamo} partenza={percorsoDiPartenza(pathname, params?.toString() ?? "")} />
      )}
    </Ctx.Provider>
  );
}

/** Dove un clic su un collegamento che cambia contesto è preso in carico: il contenuto della pagina e le
 *  finestre sopra di essa (scheda rapida, assistente). Non la barra, non l'intestazione: quelle cambiano
 *  contesto per scelta. */
const AREE_CON_RITORNO = '[data-contenuto-pagina], [role="dialog"], [role="alertdialog"]';

/**
 * La regola A + C per ogni collegamento, senza toccare le pagine una a una. Un clic su un collegamento
 * interno che porta in un altro sottogruppo o gruppo della barra viene fermato prima che il `Link` di Next
 * lo gestisca (`defaultPrevented`, letto da next/link) e:
 * - nel contenuto della pagina (un avviso del quadro, un rimando nel testo) apre la pagina nella finestra;
 * - in una finestra (il «Apri la posizione» della scheda rapida, l'assistente) va alla pagina intera con
 *   `?da=<questa pagina>`, perché lì la persona ha chiesto la pagina;
 * - dentro la cornice della finestra chiede alla finestra di aggiungerla alla cascata.
 * Restano al browser i clic con un tasto modificatore, quelli che aprono un'altra scheda del browser o
 * scaricano, e i collegamenti che hanno già un ritorno o lo sono (`data-ritorno`).
 */
function RitornoAutomatico() {
  const nav = useContext(Ctx);
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const stato = useRef({ nav, pathname, search: params?.toString() ?? "" });
  useEffect(() => {
    stato.current = { nav, pathname, search: params?.toString() ?? "" };
  });
  useEffect(() => {
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download") || a.hasAttribute("data-ritorno")) return;
      if (!a.closest(AREE_CON_RITORNO)) return;
      const href = a.getAttribute("href") ?? "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      const { nav: n, pathname: qui, search } = stato.current;
      if (!n) return;
      const [percorso, query = ""] = href.split("#")[0]!.split("?");
      if (new URLSearchParams(query).has(PARAMETRO_RITORNO)) return;
      if (!cambiaContesto(n.gruppi, qui, percorso ?? href, n.nomeRamo)) return;
      e.preventDefault();
      if (n.incorniciata) chiediFinestra(href);
      else if (n.apriInFinestra && !a.closest('[role="dialog"], [role="alertdialog"]')) n.apriInFinestra(href);
      else router.push(conRitorno(href, percorsoDiPartenza(qui, search)));
    };
    // In cattura: prima del gestore di React (delegato alla radice), così next/link vede il clic già preso.
    document.addEventListener("click", alClic, true);
    return () => document.removeEventListener("click", alClic, true);
  }, [router]);
  return null;
}

export function useNavigazione(): ValoreNavigazione | null {
  return useContext(Ctx);
}

/**
 * Il punto di ritorno della pagina corrente (percorso e parametri, senza il suo `da`), e una
 * funzione che aggiunge il ritorno a un indirizzo solo se l'indirizzo cambia contesto.
 */
export function useHrefContesto(): (href: string) => string {
  const nav = useNavigazione();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const search = params?.toString() ?? "";
  return useCallback(
    (href: string) => {
      if (!nav || !href.startsWith("/")) return href;
      if (!cambiaContesto(nav.gruppi, pathname, href, nav.nomeRamo)) return href;
      return conRitorno(href, percorsoDiPartenza(pathname, search));
    },
    [nav, pathname, search],
  );
}

/**
 * Un collegamento nel contenuto di una pagina. Verso una sorella della stessa riga di schede è un
 * collegamento come gli altri; verso un altro sottogruppo o gruppo porta con sé il ritorno, così la
 * pagina d'arrivo mostra il filo e «Torna a <questa pagina>», con la scheda e i filtri di adesso.
 */
export function LinkContesto({ href, ...resto }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const conContesto = useHrefContesto();
  return <Link href={conContesto(href)} {...resto} />;
}

/** La testa della pagina: ritorno, filo, schede del sottogruppo. Niente se la pagina non è nella barra. */
export function NavigazionePagina() {
  const nav = useNavigazione();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const { t } = useTranslation("shell");
  const da = ritornoValido(params?.get(PARAMETRO_RITORNO));
  const pos = nav?.posizione ?? null;
  const schede = schedeDelSottogruppo(pos, pathname);
  // Il ritorno si nomina con la voce della barra che contiene la pagina di partenza.
  const voceRitorno = da && nav ? voceDelPercorso(nav.gruppi, da) : null;
  const ritorno = da && da.split(/[?#]/)[0] !== pathname ? da : null;
  if (!pos && !ritorno) return null;
  // Sul dettaglio di un elemento (una posizione, una persona) il filo chiude con la voce, che porta all'elenco.
  const sullaVoce = pos ? pathname.replace(/\/+$/, "") === pos.voce.href : false;
  // Le schede tengono il ritorno: chi è arrivato da un altro contesto e passa a una sorella può ancora tornare.
  const hrefScheda = (href: string) => (ritorno ? conRitorno(href, ritorno) : href);

  return (
    <div className="mx-auto max-w-7xl px-6 pt-4" data-testid="navigazione-pagina">
      {ritorno ? (
        <Link
          href={ritorno}
          data-ritorno=""
          data-testid="torna-a"
          className="mb-2 inline-flex items-center gap-1.5 rounded-control border border-border bg-card px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {voceRitorno ? t("navigazione.tornaA", { pagina: voceRitorno.label }) : t("navigazione.tornaIndietro")}
        </Link>
      ) : null}
      {pos ? (
        <nav aria-label={t("navigazione.filo")} data-testid="filo" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          {pos.filo.map((nome, i) => (
            <span key={`${nome}-${i}`} className="flex items-center gap-1">
              {nome}
              <ChevronRight className="h-3 w-3" aria-hidden />
            </span>
          ))}
          {sullaVoce ? (
            <span aria-current="page" className="font-medium text-foreground">{pos.voce.label}</span>
          ) : (
            <Link href={hrefScheda(pos.voce.href)} className="font-medium text-foreground hover:underline">{pos.voce.label}</Link>
          )}
        </nav>
      ) : null}
      {schede.length > 0 ? (
        <nav
          data-testid="section-tabs"
          aria-label={t("tabs.label")}
          className="mt-2 flex gap-1 overflow-x-auto border-b border-border"
        >
          {schede.map((v) => {
            const attiva = v.href === pos?.voce.href;
            return (
              <Link
                key={v.href}
                href={hrefScheda(v.href)}
                aria-current={attiva ? "page" : undefined}
                data-testid={`section-tab-${v.href.replace(/^\//, "").replace(/\//g, "_")}`}
                className={cn(
                  "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition",
                  attiva
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {v.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
