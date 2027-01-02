"use client";

/**
 * La frase di un avviso scritto dall'API, nella lingua di chi guarda: l'API salva il testo in italiano e accanto
 * ne dà il significato (un codice e i parametri). La usano la posta e il dettaglio di un'approvazione.
 */

import { useTranslation } from "react-i18next";
import type { StructuredMessage } from "@heuresys/shared";
import { useFormat } from "@/lib/format";

export function useTestoDelMessaggio(): (m: StructuredMessage | null, parte?: "subject" | "body") => string | null {
  const { t } = useTranslation("ess");
  const { data: giorno } = useFormat();
  return (m, parte = "body") => {
    if (!m) return null;
    const p: Record<string, string | number> = { ...m.params };
    // le date dei parametri si scrivono nel formato della lingua (ADR-0063 D3)
    for (const k of ["from", "to"]) if (typeof p[k] === "string") p[k] = giorno(p[k] as string);
    if (parte === "body" && typeof p["segment"] === "string") p["segment"] = t(`inbox.messages.GAP_CLOSURE_DUE.segment.${p["segment"]}`);
    return t(`inbox.messages.${m.code}.${parte}`, p);
  };
}
