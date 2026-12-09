/**
 * apps/web/src/components/processo/colori-processi.tsx — i colori e la legenda delle viste dei processi
 * (piano 125 del datastore, viste scelte da Enzo il 9/12/2026: «come nell'esploratore»).
 *
 * Due famiglie di colore, dai token del tema (chiaro e scuro): l'area del processo (le quattro tinte della
 * tavolozza) e la natura dell'attività (operativa neutra, decisione, controllo, comunicazione). Lo stesso
 * colore dice la stessa cosa in tutte le viste; la legenda lo scrive in parole, nella lingua della pagina.
 */
import type { ReactNode } from "react";

export const ORDINE_AREE = ["GOVERNO", "OPERATIONS", "MARKETING_COMMERCIALE_SERVIZIO", "SUPPORTO"] as const;

const AREA: Record<string, string> = {
  GOVERNO: "var(--palette-1)",
  OPERATIONS: "var(--palette-2)",
  MARKETING_COMMERCIALE_SERVIZIO: "var(--palette-3)",
  SUPPORTO: "var(--palette-4)",
};

const NATURA: Record<string, string> = {
  OPERATIVA: "var(--muted-foreground)",
  DECISIONE: "var(--danger)",
  CONTROLLO: "var(--info)",
  COMUNICAZIONE: "var(--success)",
};

export const NATURE = ["OPERATIVA", "DECISIONE", "CONTROLLO", "COMUNICAZIONE"] as const;
export const COLORE_AGENTE = "var(--warning)";

export const coloreArea = (area: string | null | undefined) => AREA[area ?? ""] ?? "var(--muted-foreground)";
export const coloreNatura = (natura: string | null | undefined) => NATURA[natura ?? ""] ?? "var(--muted-foreground)";

/** Una voce di legenda: il segno (colore, eventualmente tratteggiato) e il testo già tradotto. */
export type VoceLegenda = { testo: string; colore: string; tratteggio?: boolean; segno?: ReactNode };

export function Legenda({ voci, testId }: { voci: VoceLegenda[]; testId?: string }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" {...(testId ? { "data-testid": testId } : {})}>
      {voci.map((v) => (
        <li key={v.testo} className="flex items-center gap-1.5">
          {v.segno ?? (
            <span aria-hidden className="inline-block h-3 w-5 rounded-sm"
              style={v.tratteggio ? { border: `2px dashed ${v.colore}` } : { background: v.colore }} />
          )}
          <span>{v.testo}</span>
        </li>
      ))}
    </ul>
  );
}
