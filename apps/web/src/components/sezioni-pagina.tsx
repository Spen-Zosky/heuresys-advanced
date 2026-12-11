"use client";

/**
 * apps/web/src/components/sezioni-pagina.tsx — le sezioni interne di una pagina madre.
 *
 * Navigazione A + C (Enzo, 2026-12-07): le tre pagine che erano schede senza una voce nella barra
 * (/tassonomie, /gaps, /kpis) diventano sezioni della pagina madre, perché sono viste dello stesso
 * dato. Una sezione è una vista intera, con la sua intestazione e le sue schede: per questo il
 * selettore sta sopra il contenuto ed è disegnato come un interruttore a segmenti, diverso dalla
 * riga di schede del sottogruppo (che porta in altre pagine) e dalle schede interne (che mostrano
 * parti della stessa vista). La sezione scelta resta nell'indirizzo (`?sezione=`), così il ritorno
 * e i collegamenti riportano allo stesso punto; una sezione che il ruolo non può leggere non c'è.
 */
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@heuresys/ui";

export interface Sezione {
  id: string;
  titolo: string;
  contenuto: ReactNode;
  /** la sezione non c'è (permesso mancante): né il selettore né il contenuto */
  nascosta?: boolean;
}

export const PARAMETRO_SEZIONE = "sezione";

export function SezioniPagina({ sezioni }: { sezioni: Sezione[] }) {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const { t } = useTranslation("shell");
  const visibili = sezioni.filter((s) => !s.nascosta);
  const scelta = params?.get(PARAMETRO_SEZIONE);
  const attiva = visibili.find((s) => s.id === scelta) ?? visibili[0];
  if (!attiva) return null;
  const href = (id: string) => {
    const p = new URLSearchParams(params?.toString() ?? "");
    // Le schede interne appartengono alla sezione di prima: cambiando sezione si riparte dalla prima.
    p.delete("scheda");
    if (id === visibili[0]?.id) p.delete(PARAMETRO_SEZIONE);
    else p.set(PARAMETRO_SEZIONE, id);
    const q = p.toString();
    return q ? `${pathname}?${q}` : pathname;
  };
  return (
    <>
      {visibili.length > 1 ? (
        <div className="mx-auto max-w-7xl px-6 pt-3">
          <nav
            aria-label={t("navigazione.sezioni")}
            data-testid="sezioni-pagina"
            className="inline-flex flex-wrap gap-1 rounded-control border border-border bg-muted/40 p-1"
          >
            {visibili.map((s) => (
              <Link
                key={s.id}
                href={href(s.id)}
                replace
                scroll={false}
                aria-current={s.id === attiva.id ? "page" : undefined}
                data-testid={`sezione-${s.id}`}
                className={cn(
                  "rounded-control px-3 py-1 text-sm transition",
                  s.id === attiva.id ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s.titolo}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
      <div data-sezione={attiva.id}>{attiva.contenuto}</div>
    </>
  );
}
