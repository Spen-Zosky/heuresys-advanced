/**
 * apps/web/src/lib/api/ui-structure.ts — la struttura della barra laterale salvata nel database
 * (passo 2 del pennino «Modifica»). `GET /v1/ui-structure` risponde a ogni utente con una sessione:
 * `published: null` vuol dire «nessuna struttura salvata», e la barra è quella del codice.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  UiStructureDraftResponse,
  UiStructureInterfacesResponse,
  UiStructureNode,
  UiStructurePublishedResponse,
  UiStructureVersion,
} from "@heuresys/shared/schemas/ui-structure";
import { apiFetch } from "./fetch";
import { useSessionePronta } from "./auth";

export const UI_STRUCTURE_QUERY_KEY = ["ui-structure", "published"] as const;

export function useStrutturaPubblicata() {
  // ADR-0066 D2: prima della scelta del profilo la lettura sarebbe un 401 sicuro.
  const pronta = useSessionePronta();
  return useQuery({
    queryKey: UI_STRUCTURE_QUERY_KEY,
    enabled: pronta,
    queryFn: ({ signal }) => apiFetch<UiStructurePublishedResponse>("/v1/ui-structure", { signal }),
    retry: 0,
    staleTime: 60_000,
  });
}

/* ---- Solo per chi gestisce la struttura (PLATFORM_ADMIN, `ui_structure:manage`) ---- */
export const UI_STRUCTURE_DRAFT_KEY = ["ui-structure", "draft"] as const;
export const UI_STRUCTURE_INTERFACES_KEY = ["ui-structure", "interfaces"] as const;

export function useBozzaStruttura(abilitato: boolean) {
  return useQuery({
    queryKey: UI_STRUCTURE_DRAFT_KEY,
    queryFn: ({ signal }) => apiFetch<UiStructureDraftResponse>("/v1/ui-structure/draft", { signal }),
    enabled: abilitato,
    retry: 0,
    staleTime: 0,
  });
}

export function usePagineAttive(abilitato: boolean) {
  return useQuery({
    queryKey: UI_STRUCTURE_INTERFACES_KEY,
    queryFn: ({ signal }) => apiFetch<UiStructureInterfacesResponse>("/v1/ui-structure/interfaces", { signal }),
    enabled: abilitato,
    retry: 0,
    staleTime: 60_000,
  });
}

export function useSalvaBozza() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (nodes: UiStructureNode[]) => apiFetch<UiStructureVersion>("/v1/ui-structure/draft", { method: "PUT", body: { nodes } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: UI_STRUCTURE_DRAFT_KEY }),
  });
}

export function useGestioneStruttura() {
  const qc = useQueryClient();
  const dopo = () => {
    void qc.invalidateQueries({ queryKey: UI_STRUCTURE_DRAFT_KEY });
    void qc.invalidateQueries({ queryKey: UI_STRUCTURE_QUERY_KEY });
  };
  return {
    pubblica: useMutation({ mutationFn: () => apiFetch("/v1/ui-structure/draft/publish", { method: "POST" }), onSuccess: dopo }),
    annulla: useMutation({ mutationFn: () => apiFetch("/v1/ui-structure/draft/discard", { method: "POST" }), onSuccess: dopo }),
    ripristinaStandard: useMutation({ mutationFn: () => apiFetch("/v1/ui-structure/restore-standard", { method: "POST" }), onSuccess: dopo }),
  };
}
