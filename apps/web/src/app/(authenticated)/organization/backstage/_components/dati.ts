/**
 * I dati della pagina dell'organizzazione ghost (ADR-0063 D2, voce G1 del piano AI-driven).
 *
 * Quattro letture vive, nessun dato scritto qui: le unità ghost aperte (`GET /v1/ghost-units`), la
 * loro storia (`/storia`), la deriva rispetto all'albero vivo (`/deriva`) e l'organigramma vivo
 * (`GET /v1/me/organigramma`), da cui vengono le persone, le posizioni e gli addetti di ogni unità
 * reale che un'unità ghost affianca.
 *
 * Il ruolo di Capo filiale (ADR-0063 D2, emendamento E1) non copia una unità reale: il suo nome
 * arriva dall'API nella forma italiana canonica e qui prende quello della lingua della pagina, una
 * volta sola per tutte le schede; le persone del suo riquadro sono i responsabili delle filiali.
 */
import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { GhostDriftResponse, GhostTraits, GhostUnit, GhostUnitsHistoryResponse, GhostUnitsResponse, OrganigrammaResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import type { UnitaBlocco } from "@/lib/organigramma-blocchi";

const conTenant = (percorso: string, tenantId: string | null) =>
  tenantId ? `${percorso}?tenantId=${encodeURIComponent(tenantId)}` : percorso;

export const CHIAVE_GHOST = ["ghost-units"] as const;

/** Il nome di un ruolo ghost nella lingua della pagina (le unità tengono il nome dell'unità reale). */
function useNomeRuolo() {
  const { t } = useTranslation("admin");
  return useCallback(<X extends { kind: GhostUnit["kind"]; name: string }>(x: X): X =>
    (x.kind === "FILIALE" ? { ...x, name: t("backstage.capoFiliale.nome") } : x), [t]);
}

export function useGhost(tenantId: string | null) {
  const nome = useNomeRuolo();
  return useQuery({
    queryKey: [...CHIAVE_GHOST, "attive", tenantId],
    queryFn: ({ signal }) => apiFetch<GhostUnitsResponse>(conTenant("/v1/ghost-units", tenantId), { signal }),
    select: useCallback((d: GhostUnitsResponse) => ({ ...d, items: d.items.map(nome) }), [nome]),
    staleTime: 30_000,
  });
}

export function useStoriaGhost(tenantId: string | null) {
  const nome = useNomeRuolo();
  return useQuery({
    queryKey: [...CHIAVE_GHOST, "storia", tenantId],
    queryFn: ({ signal }) => apiFetch<GhostUnitsHistoryResponse>(conTenant("/v1/ghost-units/storia", tenantId), { signal }),
    select: useCallback((d: GhostUnitsHistoryResponse) => ({ ...d, items: d.items.map(nome) }), [nome]),
    staleTime: 30_000,
  });
}

export function useDerivaGhost(tenantId: string | null) {
  const nome = useNomeRuolo();
  const tratti = useCallback((x: GhostTraits | null) => (x ? nome(x) : null), [nome]);
  return useQuery({
    queryKey: [...CHIAVE_GHOST, "deriva", tenantId],
    queryFn: ({ signal }) => apiFetch<GhostDriftResponse>(conTenant("/v1/ghost-units/deriva", tenantId), { signal }),
    select: useCallback((d: GhostDriftResponse) => ({ ...d, items: d.items.map((i) => ({ ...i, ghost: tratti(i.ghost), live: tratti(i.live) })) }), [tratti]),
    staleTime: 30_000,
  });
}

/**
 * La chiave con cui un'unità ghost si riconosce, uguale a quella della riforma: l'unità reale, o
 * per il Capo filiale il tipo e l'unità sotto cui sta. Serve ad accoppiare le righe e la deriva.
 */
export function chiaveGhost(x: { sourceUnitId: string | null; kind: GhostUnit["kind"]; sourceParentId: string | null }): string {
  return x.sourceUnitId ?? `${x.kind}@${x.sourceParentId ?? ""}`;
}

/** La chiave di una voce della deriva, dai tratti che ha (vivi o ghost). */
export function chiaveDeriva(d: GhostDriftResponse["items"][number]): string {
  const x = (d.live ?? d.ghost)!;
  return chiaveGhost({ sourceUnitId: d.sourceUnitId, kind: x.kind, sourceParentId: x.sourceParentId });
}

export type UnitaViva = OrganigrammaResponse["unita"][number];
export type PosizioneViva = OrganigrammaResponse["posizioni"][number];

/**
 * L'albero ghost come blocchi: le persone di ogni riquadro sono quelle dell'unità reale, il
 * responsabile per primo. Il riquadro del Capo filiale ha per identificativo la sua chiave e per
 * persone i responsabili delle filiali che serve.
 */
export function ghostABlocchi(unita: GhostUnit[], vive: Map<string, UnitaViva>): UnitaBlocco[] {
  const ids = new Set(unita.map((g) => g.sourceUnitId).filter(Boolean));
  return unita
    .filter((g) => g.sourceUnitId || g.kind === "FILIALE")
    .map((g) => {
      if (!g.sourceUnitId) {
        const persone = g.servedUnits
          .filter((f) => f.managerName)
          .map((f) => ({ etichetta: f.managerName!, responsabile: true }))
          .sort((a, b) => a.etichetta.localeCompare(b.etichetta, "it"));
        const addetti = g.servedUnits.reduce((n, f) => n + (vive.get(f.unitId)?.addettiTotali ?? 0), 0);
        return {
          id: chiaveGhost(g),
          nome: g.name,
          padreId: g.sourceParentId && ids.has(g.sourceParentId) ? g.sourceParentId : null,
          filiale: false,
          persone,
          addettiTotali: addetti || persone.length,
          tipo: g.sourceType,
        };
      }
      const v = vive.get(g.sourceUnitId);
      const persone = v
        ? [...v.persone].sort((a, b) => Number(b.responsabile) - Number(a.responsabile)).map((p) => ({ etichetta: p.etichetta, responsabile: p.responsabile }))
        : g.managerName ? [{ etichetta: g.managerName, responsabile: true }] : [];
      return {
        id: g.sourceUnitId,
        nome: g.name,
        padreId: g.sourceParentId && ids.has(g.sourceParentId) ? g.sourceParentId : null,
        filiale: false,
        persone,
        addettiTotali: v?.addettiTotali ?? persone.length,
        tipo: g.sourceType,
      };
    });
}

/** Le persone sotto un ruolo ghost: per il Capo filiale, la somma degli addetti delle filiali servite. */
export function addettiDelRuolo(g: GhostUnit, vive: Map<string, UnitaViva>): number | null {
  if (g.sourceUnitId) return vive.get(g.sourceUnitId)?.addettiTotali ?? null;
  if (!g.servedUnits.length) return null;
  return g.servedUnits.reduce((n, f) => n + (vive.get(f.unitId)?.addettiTotali ?? 0), 0);
}
