/**
 * apps/web/src/lib/api/ui-structure.ts — la struttura della barra laterale salvata nel database
 * (passo 2 del pennino «Modifica»). `GET /v1/ui-structure` risponde a ogni utente con una sessione:
 * `published: null` vuol dire «nessuna struttura salvata», e la barra è quella del codice.
 */
import { useQuery } from "@tanstack/react-query";
import type { UiStructurePublishedResponse } from "@heuresys/shared/schemas/ui-structure";
import { apiFetch } from "./fetch";

export const UI_STRUCTURE_QUERY_KEY = ["ui-structure", "published"] as const;

export function useStrutturaPubblicata() {
  return useQuery({
    queryKey: UI_STRUCTURE_QUERY_KEY,
    queryFn: ({ signal }) => apiFetch<UiStructurePublishedResponse>("/v1/ui-structure", { signal }),
    retry: 0,
    staleTime: 60_000,
  });
}
