"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@heuresys/ui";
import { cellaVuota } from "@/lib/celle-tabella";
import { testoDi } from "@/lib/agente/vista-tabella";
import { nomeFile, pulisci, scaricaCsv, testoCsv } from "@/lib/esporta-tabella";

interface Colonna<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
}

export interface EsportazioneTabellaProps<T> {
  colonne: Colonna<T>[];
  /** Le righe da esportare: tutte quelle della vista, anche oltre la pagina. */
  righe: (avanzamento: (lette: number, totale: number) => void) => Promise<T[]>;
  rowKey: (row: T) => string;
  grezza: (c: Colonna<T>) => boolean;
  leggi: (nodo: ReactNode) => ReactNode;
  nome: string | undefined;
}

/**
 * «Esporta»: un file CSV con ciò che la persona vede. Le righe sono quelle che l'API le ha già
 * dato (stesso perimetro e stesse maschere); le celle si disegnano fuori schermo e se ne legge il
 * testo, così il file dice le stesse parole della pagina, non i codici del dato.
 */
export function EsportazioneTabella<T>({ colonne, righe, rowKey, grezza, leggi, nome }: EsportazioneTabellaProps<T>) {
  const { t, i18n } = useTranslation();
  const [avanzamento, setAvanzamento] = useState<{ lette: number; totale: number } | null>(null);
  const [daScrivere, setDaScrivere] = useState<T[] | null>(null);
  const [fallita, setFallita] = useState(false);
  const foglio = useRef<HTMLTableElement>(null);
  const inCorso = avanzamento !== null || daScrivere !== null;

  useEffect(() => {
    if (!daScrivere) return;
    // un giro di attesa: le celle che leggono un nome dalla cache si completano dopo il primo disegno
    const attesa = setTimeout(() => {
      const tabella = foglio.current;
      if (!tabella) return;
      const disegnate = [...tabella.querySelectorAll("tbody tr")];
      const corpo = daScrivere.map((r, i) =>
        colonne.map((c, j) => {
          if (cellaVuota(c.cell(r))) return "";
          const td = disegnate[i]?.children[j] as HTMLElement | undefined;
          return pulisci((td?.innerText ?? td?.textContent) || testoDi(c.cell(r)));
        }),
      );
      const intestazioni = colonne.map((c) => pulisci(testoDi(c.header)));
      // una colonna senza niente da dire (comandi, dato assente ovunque) non entra nel file
      const piene = intestazioni.map((_, j) => corpo.some((riga) => riga[j] !== "" && riga[j] !== "—"));
      const file = [intestazioni, ...corpo].map((riga) => riga.filter((_, j) => piene[j]));
      // il titolo della pagina, non la didascalia: quella può dire un ordine che non c'è più
      const titolo = document.querySelector("h1")?.textContent ?? nome ?? "";
      scaricaCsv(nomeFile(titolo, new Date()), testoCsv(file, i18n.language));
      setDaScrivere(null);
    }, 100);
    return () => clearTimeout(attesa);
  }, [daScrivere, colonne, nome, i18n.language]);

  const esporta = async () => {
    setFallita(false);
    setAvanzamento({ lette: 0, totale: 0 });
    try {
      setDaScrivere(await righe((lette, totale) => setAvanzamento({ lette, totale })));
    } catch {
      setFallita(true);
    } finally {
      setAvanzamento(null);
    }
  };

  return (
    <>
      {inCorso ? (
        <div role="status" data-testid="esportazione-in-corso" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{t("table.esportazioneInCorso")}</span>
          <progress className="h-1 w-32" {...(avanzamento?.totale ? { max: avanzamento.totale, value: avanzamento.lette } : {})} />
        </div>
      ) : null}
      {fallita ? <span role="alert" className="text-xs">{t("table.esportazioneFallita")}</span> : null}
      <Button type="button" variant="ghost" size="sm" data-testid="tabella-esporta" title={t("table.esportaSpiegazione")} disabled={inCorso} onClick={esporta}>
        {t("table.esporta")}
      </Button>
      {daScrivere ? (
        <div aria-hidden="true" inert className="pointer-events-none fixed top-0 -left-[10000px]">
          <table ref={foglio}>
            <tbody>
              {daScrivere.map((r) => (
                <tr key={rowKey(r)}>
                  {colonne.map((c, j) => (
                    <td key={j}>{grezza(c) ? c.cell(r) : leggi(c.cell(r))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
