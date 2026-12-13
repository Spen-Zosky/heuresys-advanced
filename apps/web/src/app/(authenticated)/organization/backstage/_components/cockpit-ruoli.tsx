"use client";

/**
 * I cockpit dei ruoli ghost del tenant (ADR-0063 D2, mig 000548, scelte A e B di Enzo del
 * 30/11/2026): per ogni ruolo ghost il modello di cockpit agganciato e il suo stato (Da preparare,
 * Prototipo, In prova, Approvato, Ritirato). Chi ha cockpit:approve (oggi il solo mandato di
 * piattaforma) lo approva, lo rimette in prova o lo ritira, con una conferma; gli altri vedono
 * lo stato e basta. Dati da `GET /v1/cockpit/ruoli`, decisione con
 * `POST /v1/cockpit/ruoli/:id/decisione`, che passa solo se lo stato è ancora quello visto.
 */
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { CockpitRole, CockpitRolesResponse } from "@heuresys/shared";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { StatoErrore } from "@/components/stato-pagina";
import { StatusPill, type StatusTone } from "@/components/status-pill";
import { CHIAVE_COCKPIT, CockpitOggi } from "./cockpit";

type Decisione = "APPROVA" | "RIPROVA" | "RITIRA";
type Stato = CockpitRole["status"];

export const CHIAVE_COCKPIT_RUOLI = ["cockpit", "ruoli"] as const;

const TONO: Record<Stato, StatusTone> = {
  DA_PREPARARE: "neutral",
  PROTOTIPO: "info",
  IN_PROVA: "warning",
  APPROVATO: "success",
  RITIRATO: "neutral",
};

/** Le decisioni possibili da ogni stato: le stesse del servizio e del trigger di 000548. */
const DECISIONI: Record<Stato, Decisione[]> = {
  DA_PREPARARE: [],
  PROTOTIPO: ["RIPROVA", "RITIRA"],
  IN_PROVA: ["APPROVA", "RITIRA"],
  APPROVATO: ["RIPROVA", "RITIRA"],
  RITIRATO: [],
};

/**
 * La scheda Cockpit del Backstage: l'elenco dei ruoli e, sotto, il cockpit del ruolo aperto
 * (quello del Capo HR finché non se ne apre un altro). Il cockpit di un ruolo guarda il suo
 * perimetro: strumenti delle persone dell'unità, mestiere e obiettivi di business del tenant.
 */
export function SchedaCockpit({ tenantId, cliente }: { tenantId: string | null; cliente: string }) {
  const [ruolo, setRuolo] = useState<CockpitRole | null>(null);
  const cockpitRef = useRef<HTMLDivElement>(null);
  const apri = (r: CockpitRole | null) => {
    setRuolo(r);
    requestAnimationFrame(() => cockpitRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return (
    <div className="space-y-3">
      <CockpitRuoli tenantId={tenantId} aperto={ruolo?.ghostCode ?? null} onApri={apri} onChiudi={() => setRuolo(null)} />
      <div ref={cockpitRef} className="scroll-mt-4">
        <CockpitOggi key={ruolo?.ghostCode ?? ""} tenantId={tenantId} cliente={cliente} ruolo={ruolo} onTorna={ruolo ? () => apri(null) : undefined} />
      </div>
    </div>
  );
}

export function CockpitRuoli({ tenantId, aperto = null, onApri, onChiudi }: {
  tenantId: string | null; aperto?: string | null; onApri?: (r: CockpitRole) => void; onChiudi?: () => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const fmt = useFormat();
  const qc = useQueryClient();
  const [scelta, setScelta] = useState<{ ruolo: CockpitRole; decisione: Decisione } | null>(null);
  const q = useQuery({
    queryKey: [...CHIAVE_COCKPIT_RUOLI, tenantId],
    queryFn: ({ signal }) =>
      apiFetch<CockpitRolesResponse>(tenantId ? `/v1/cockpit/ruoli?tenantId=${encodeURIComponent(tenantId)}` : "/v1/cockpit/ruoli", { signal }),
    staleTime: 60_000,
  });
  const decidi = useMutation({
    mutationFn: (s: { ruolo: CockpitRole; decisione: Decisione }) =>
      apiFetch<CockpitRolesResponse>(`/v1/cockpit/ruoli/${encodeURIComponent(s.ruolo.deploymentId ?? "")}/decisione`, {
        method: "POST",
        body: { decision: s.decisione, expectedStatus: s.ruolo.status },
      }),
    onSuccess: async (risposta, s) => {
      qc.setQueryData([...CHIAVE_COCKPIT_RUOLI, tenantId], risposta);
      setScelta(null);
      // ritirato il cockpit aperto, il pannello si chiude: non si apre più (revisione di #810, R13)
      if (s.decisione === "RITIRA" && s.ruolo.ghostCode === aperto) onChiudi?.();
      await qc.invalidateQueries({ queryKey: CHIAVE_COCKPIT });
    },
    // Se lo stato era cambiato nel frattempo, si rilegge: la persona decide su ciò che è vero ora.
    onError: async () => { await qc.invalidateQueries({ queryKey: CHIAVE_COCKPIT_RUOLI }); },
  });

  const inglese = i18n.language.startsWith("en");
  const c = (k: string) => t(`backstage.cockpitRuoli.colonne.${k}`);
  const puoDecidere = q.data?.canDecide ?? false;
  const colonne: DataColumn<CockpitRole>[] = [
    {
      header: c("ruolo"),
      cell: (r) => r.ghostOpen ? r.ghostName : <span>{r.ghostName} <span className="text-xs text-muted-foreground">({t("backstage.cockpitRuoli.unitaChiusa")})</span></span>,
    },
    { header: c("tipo"), cell: (r) => t(`backstage.tipi.${r.ghostKind}`) },
    ...(onApri ? [{
      header: c("cockpit"),
      // un cockpit ritirato non si apre più (revisione #785, N8)
      cell: (r: CockpitRole) => !r.ghostOpen || r.status === "RITIRATO" ? "—" : aperto === r.ghostCode
        ? <span className="text-xs font-semibold text-primary" data-testid="cockpit-ruolo-aperto">{t("backstage.cockpitRuoli.aperto")}</span>
        : <Button type="button" size="sm" variant="outline" onClick={() => onApri(r)} data-testid="cockpit-ruolo-apri" data-ghost={r.ghostCode}>{t("backstage.cockpitRuoli.apri")}</Button>,
    }] : []),
    { header: c("modello"), cell: (r) => (inglese ? r.modelNameEn ?? r.modelName : r.modelName) ?? t("backstage.cockpitRuoli.nessunModello") },
    {
      header: c("ultimoPassaggio"),
      cell: (r) => r.changedAt
        ? <span className="text-xs">{fmt.dataOra(r.changedAt)}{r.changedBy ? ` · ${r.changedBy}` : ` · ${t("backstage.cockpitRuoli.dallaCatena")}`}</span>
        : "—",
    },
    ...(puoDecidere ? [{
      header: c("decisioni"),
      cell: (r: CockpitRole) => (
        <div className="flex flex-wrap gap-1.5">
          {DECISIONI[r.status].filter((d) => r.ghostOpen || d === "RITIRA").map((d) => (
            <Button key={d} type="button" size="sm" variant={d === "APPROVA" ? "default" : "outline"}
              onClick={() => { decidi.reset(); setScelta({ ruolo: r, decisione: d }); }}
              disabled={decidi.isPending} data-testid={`cockpit-ruolo-${d}`}>
              {t(`backstage.cockpitRuoli.decisioni.${d}`)}
            </Button>
          ))}
        </div>
      ),
    }] : []),
    { header: c("stato"), cell: (r) => <StatusPill tone={TONO[r.status]}>{t(`backstage.cockpitRuoli.stati.${r.status}`)}</StatusPill> },
  ];

  return (
    <section className="space-y-2 rounded-md border border-border bg-card p-3" data-testid="cockpit-ruoli">
      <div className="space-y-1">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("backstage.cockpitRuoli.titolo")}</h2>
        <p className="text-xs text-muted-foreground">
          {puoDecidere ? t("backstage.cockpitRuoli.legendaDecide") : t("backstage.cockpitRuoli.legendaLegge")}
        </p>
      </div>
      <EntityTable
        isLoading={q.isLoading}
        isError={q.isError}
        error={q.error}
        rows={q.data?.items ?? []}
        rowKey={(r) => r.ghostCode}
        rowTestId="cockpit-ruolo"
        columns={colonne}
        caption={t("backstage.cockpitRuoli.caption", { count: q.data?.total ?? 0 })}
        originPath="/v1/cockpit/ruoli"
        pageSize={50}
        emptyTitle={t("backstage.cockpitRuoli.vuoto")}
      />
      <Dialog open={scelta !== null} onOpenChange={(o) => { if (!o && !decidi.isPending) setScelta(null); }}>
        <DialogContent className={MODALE.piccola} data-testid="cockpit-ruolo-conferma">
          {scelta ? (
            <>
              <DialogTitle>{t(`backstage.cockpitRuoli.conferma.titolo.${scelta.decisione}`)}</DialogTitle>
              <DialogDescription>
                {t(`backstage.cockpitRuoli.conferma.testo.${scelta.decisione}`, { ruolo: scelta.ruolo.ghostName })}
              </DialogDescription>
              {decidi.isError ? <StatoErrore errore={decidi.error} titolo={t("backstage.cockpitRuoli.conferma.errore")} testId="cockpit-ruolo-errore" /> : null}
              <div className="mt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setScelta(null)} disabled={decidi.isPending}>
                  {t("backstage.cockpitRuoli.conferma.annulla")}
                </Button>
                <Button type="button" size="sm" onClick={() => decidi.mutate(scelta)} disabled={decidi.isPending} data-testid="cockpit-ruolo-conferma-si">
                  {decidi.isPending ? t("backstage.cockpitRuoli.conferma.inCorso") : t(`backstage.cockpitRuoli.decisioni.${scelta.decisione}`)}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
