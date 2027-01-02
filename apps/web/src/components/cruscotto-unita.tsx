"use client";

/**
 * apps/web/src/components/cruscotto-unita.tsx — le Dashboard per tipo di unità dei Contesti
 * (Divisioni, Direzioni, Staff del vertice; Enzo, 2026-12-06; Sede Centrale e Filiali, Enzo, 2026-12-07).
 * Ogni Dashboard porta la sezione Risorse Umane del suo perimetro (`GET /v1/contesti/risorse-umane`).
 *
 * Non sono famiglie nuove del catalogo `sys_dashboards`: leggono l'organigramma vivo
 * (`GET /v1/me/organigramma`, già nel perimetro di chi guarda) e ne mostrano le unità di un tipo, con chi
 * le guida, le persone, le posizioni e le scoperte. Ogni unità e ogni persona apre la sua scheda a
 * cascata; «Aggiorna» ricalcola. Un mandato che vede più clienti sceglie il cliente come
 * nell'organigramma (senza scelta, il primo cliente diverso dal proprio tenant).
 */
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import type { BranchListResponse, ContestoRu, OrganigrammaUnita, TenantListResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useCan, useCurrentUser } from "@/lib/api/auth";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatsCard } from "@/components/indicatori-leggibili";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { Riferimento, useScheda } from "@/components/scheda-rapida";
import { NomePersona } from "@/components/nome-persona";
import { useOrganigramma } from "@/components/organigramma/dati";
import { formati } from "@/lib/format";
import { SchedePagina } from "@/components/schede-pagina";
import { SezioneRisorseUmane } from "@/components/sezione-risorse-umane";

export type TipoCruscottoUnita = "divisioni" | "direzioni" | "staff" | "sede" | "filiali";

/** Il contesto della sezione Risorse Umane che corrisponde a ciascuna Dashboard (stesso perimetro del servizio). */
const CONTESTO_RU: Record<TipoCruscottoUnita, ContestoRu> = {
  divisioni: "divisioni", direzioni: "direzioni", staff: "staff", sede: "sede", filiali: "filiali",
};

function eFiliale(u: OrganigrammaUnita): boolean {
  return u.filiale || u.tipo === "BRANCH";
}

/** Le unità che stanno sotto una filiale (o lo sono): la Sede Centrale è tutto il resto (Enzo, 2026-12-07). */
function unitaDellaRete(unita: readonly OrganigrammaUnita[]): Set<string> {
  const perId = new Map(unita.map((u) => [u.id, u]));
  const rete = new Set<string>();
  for (const u of unita) {
    let c: OrganigrammaUnita | undefined = u;
    let passi = 0;
    while (c && passi++ < 64) {
      if (eFiliale(c)) { rete.add(u.id); break; }
      c = c.padreId ? perId.get(c.padreId) : undefined;
    }
  }
  return rete;
}

/** Quali unità dell'organigramma appartengono a ciascuna Dashboard. */
export function unitaDelTipo(unita: readonly OrganigrammaUnita[], tipo: TipoCruscottoUnita): OrganigrammaUnita[] {
  if (tipo === "divisioni") return unita.filter((u) => u.tipo === "DIVISION");
  if (tipo === "direzioni") return unita.filter((u) => u.tipo === "DEPARTMENT");
  if (tipo === "filiali") return unita.filter(eFiliale);
  if (tipo === "sede") {
    const rete = unitaDellaRete(unita);
    return unita.filter((u) => !rete.has(u.id));
  }
  return unita.filter((u) => u.relazione === "STAFF");
}

/**
 * Le persone di ogni unità nel perimetro della Dashboard: per la Sede Centrale quelle dell'unità e delle
 * sue sottounità che non sono rete delle filiali (la Direzione Generale non porta con sé le filiali);
 * per le altre, l'unità con tutto ciò che le sta sotto.
 */
function personeNelPerimetro(unita: readonly OrganigrammaUnita[], tipo: TipoCruscottoUnita): Map<string, number> {
  const fuori = tipo === "sede" ? unitaDellaRete(unita) : new Set<string>();
  const figli = new Map<string, OrganigrammaUnita[]>();
  for (const u of unita) if (u.padreId) figli.set(u.padreId, [...(figli.get(u.padreId) ?? []), u]);
  const memo = new Map<string, number>();
  const conta = (u: OrganigrammaUnita, prof: number): number => {
    const noto = memo.get(u.id);
    if (noto !== undefined) return noto;
    if (fuori.has(u.id) || prof > 64) return 0;
    const n = u.persone.length + (figli.get(u.id) ?? []).reduce((s, x) => s + conta(x, prof + 1), 0);
    memo.set(u.id, n);
    return n;
  };
  const esito = new Map<string, number>();
  for (const u of unita) esito.set(u.id, tipo === "sede" ? conta(u, 0) : u.addettiTotali);
  return esito;
}

/**
 * Il cliente che la pagina mostra: quello dell'indirizzo (`?tenantId=`), oppure quello scelto, oppure, per un
 * mandato che vede più clienti, il primo diverso dal proprio tenant (come l'organigramma). Per chi vede un
 * cliente solo è `null`, e il servizio usa il tenant di chi guarda.
 */
export function useClienteDellaPagina() {
  const richiesto = useSearchParams().get("tenantId");
  const me = useCurrentUser();
  const elenco = useQuery({
    queryKey: ["tenants", "scelta-organigramma"],
    queryFn: ({ signal }) => apiFetch<TenantListResponse>("/v1/tenants?limit=200", { signal }),
    retry: false,
    staleTime: 300_000,
  });
  const clienti = useMemo(
    () => (elenco.data?.items ?? []).filter((x) => x.tenantStatus === "ACTIVE").sort((a, b) => a.tenantName.localeCompare(b.tenantName, "it")),
    [elenco.data],
  );
  const [scelto, setScelto] = useState("");
  const predefinito = clienti.length > 1 && me.data ? (clienti.find((x) => x.tenantId !== (me.data?.tenantId ?? me.data?.homeTenantId))?.tenantId ?? null) : null;
  const tenantId = richiesto ?? (scelto || predefinito);
  return { clienti, richiesto, tenantId, setScelto };
}

/** La tendina del cliente, solo per chi ne vede più d'uno e non l'ha già nell'indirizzo. */
export function SceltaCliente({ clienti, richiesto, tenantId, setScelto }: ReturnType<typeof useClienteDellaPagina>) {
  const { t } = useTranslation("admin");
  if (clienti.length <= 1 || richiesto) return null;
  return (
    <select
      aria-label={t("cruscottoUnita.cliente")}
      className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
      value={tenantId ?? ""}
      onChange={(e) => setScelto(e.target.value)}
    >
      {clienti.map((c) => <option key={c.tenantId} value={c.tenantId}>{c.tenantName}</option>)}
    </select>
  );
}

interface Riga {
  u: OrganigrammaUnita;
  padre: OrganigrammaUnita | null;
  sotto: number;
  persone: number;
  /** vero se un antenato dell'unità è già fra le righe: i totali non la contano due volte */
  dentroUnAltra: boolean;
}

export function CruscottoUnita({ tipo, altreSchede = [] }: {
  tipo: TipoCruscottoUnita;
  /** schede in più dopo quelle comuni (la Dashboard delle Filiali porta le viste del suo cruscotto) */
  altreSchede?: { id: string; titolo: string; contenuto: ReactNode }[];
}) {
  const { t, i18n } = useTranslation("admin");
  const f = formati(i18n.language);
  const { clienti, richiesto, tenantId, setScelto } = useClienteDellaPagina();
  const me = useCurrentUser();
  const org = useOrganigramma(tenantId);
  const scheda = useScheda();

  const righe = useMemo<Riga[]>(() => {
    const tutte = org.data?.unita ?? [];
    const perId = new Map(tutte.map((u) => [u.id, u]));
    const scelte = unitaDelTipo(tutte, tipo);
    const inElenco = new Set(scelte.map((u) => u.id));
    const persone = personeNelPerimetro(tutte, tipo);
    const dentro = (u: OrganigrammaUnita): boolean => {
      let c = u.padreId ? perId.get(u.padreId) : undefined;
      let passi = 0;
      while (c && passi++ < 64) {
        if (inElenco.has(c.id)) return true;
        c = c.padreId ? perId.get(c.padreId) : undefined;
      }
      return false;
    };
    return scelte
      .map((u) => ({
        u, padre: u.padreId ? perId.get(u.padreId) ?? null : null,
        sotto: tutte.filter((x) => x.padreId === u.id).length,
        persone: persone.get(u.id) ?? u.addettiTotali,
        dentroUnAltra: dentro(u),
      }))
      .sort((a, b) => b.persone - a.persone || a.u.nome.localeCompare(b.u.nome, "it"));
  }, [org.data, tipo]);

  const totali = useMemo(() => ({
    unita: righe.length,
    persone: righe.filter((r) => !r.dentroUnAltra).reduce((s, r) => s + r.persone, 0),
    posizioni: righe.reduce((s, r) => s + r.u.posizioni, 0),
    scoperte: righe.reduce((s, r) => s + r.u.scoperte, 0),
    senzaGuida: righe.filter((r) => !r.u.responsabileId).length,
  }), [righe]);

  // Le sedi registrate (indirizzi) per la Sede Centrale: `/v1/branches` legge il tenant di chi guarda,
  // quindi il pannello compare solo quando la pagina mostra quel tenant.
  const puoSedi = useCan("branch:list");
  const proprioTenant = !tenantId || tenantId === (me.data?.tenantId ?? me.data?.homeTenantId);
  const sedi = useQuery({
    queryKey: ["branches", "sedi-della-sede"],
    queryFn: ({ signal }) => apiFetch<BranchListResponse>("/v1/branches?limit=200", { signal }),
    enabled: tipo === "sede" && puoSedi && proprioTenant,
    staleTime: 300_000,
  });
  const righeSedi = useMemo(() => {
    const nomi = new Map((org.data?.unita ?? []).map((u) => [u.id, u]));
    const sede = new Set(righe.map((r) => r.u.id));
    return (sedi.data?.items ?? [])
      .filter((b) => sede.has(b.organizationUnitId))
      .map((b) => ({ b, unita: nomi.get(b.organizationUnitId) ?? null }));
  }, [sedi.data, org.data, righe]);

  const colonne: DataColumn<Riga>[] = [
    { header: t("cruscottoUnita.col.unita"), cell: (r) => <Riferimento tipo="unita" id={r.u.id}>{r.u.nome}</Riferimento> },
    {
      header: t("cruscottoUnita.col.responsabile"),
      cell: (r) => (r.u.responsabileId
        ? <Riferimento tipo="persona" id={r.u.responsabileId}><NomePersona nome={r.u.responsabile} id={r.u.responsabileId} /></Riferimento>
        : <span className="text-muted-foreground">{t("cruscottoUnita.senzaResponsabile")}</span>),
    },
    { header: t("cruscottoUnita.col.dipende"), cell: (r) => (r.padre ? <Riferimento tipo="unita" id={r.padre.id}>{r.padre.nome}</Riferimento> : "—"), secondaria: true },
    { header: t("cruscottoUnita.col.persone"), cell: (r) => f.numero(r.persone), align: "right" },
    { header: t("cruscottoUnita.col.posizioni"), cell: (r) => f.numero(r.u.posizioni), align: "right" },
    { header: t("cruscottoUnita.col.scoperte"), cell: (r) => f.numero(r.u.scoperte), align: "right" },
    { header: t("cruscottoUnita.col.sotto"), cell: (r) => f.numero(r.sotto), align: "right", secondaria: true },
    {
      header: t("cruscottoUnita.col.stato"),
      cell: (r) => (!r.u.responsabileId
        ? <span className="text-danger">{t("cruscottoUnita.stato.senzaGuida")}</span>
        : r.u.scoperte > 0
          ? <span className="text-warning">{t("cruscottoUnita.stato.scoperte")}</span>
          : <span className="text-success">{t("cruscottoUnita.stato.coperta")}</span>),
    },
  ];

  return (
    <div data-testid={`cruscotto-unita-${tipo}`} className="mx-auto max-w-[96rem] space-y-6 px-6 pb-8">
      <PageHeader
        title={t(`cruscottoUnita.${tipo}.titolo`)}
        description={t(`cruscottoUnita.${tipo}.descrizione`)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SceltaCliente clienti={clienti} richiesto={richiesto} tenantId={tenantId} setScelto={setScelto} />
            <button
              type="button"
              data-testid="cruscotto-unita-aggiorna"
              onClick={() => void org.refetch()}
              disabled={org.isFetching}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${org.isFetching ? "animate-spin" : ""}`} aria-hidden />{t("cruscottoUnita.aggiorna")}
            </button>
            <Link href={tenantId ? `/organization/org-chart?tenantId=${encodeURIComponent(tenantId)}` : "/organization/org-chart"} className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              {t("cruscottoUnita.organigramma")}
            </Link>
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="cruscotto-unita-indicatori">
        <StatsCard label={t(`cruscottoUnita.${tipo}.quante`)} value={org.isLoading ? "…" : totali.unita} />
        <StatsCard label={t("cruscottoUnita.kpi.persone")} value={org.isLoading ? "…" : totali.persone} />
        <StatsCard label={t("cruscottoUnita.kpi.posizioni")} value={org.isLoading ? "…" : totali.posizioni} />
        <StatsCard label={t("cruscottoUnita.kpi.scoperte")} value={org.isLoading ? "…" : totali.scoperte} />
        <StatsCard label={t("cruscottoUnita.kpi.senzaGuida")} value={org.isLoading ? "…" : totali.senzaGuida} />
      </div>
      <SchedePagina
        schede={[
          {
            id: "risorse-umane",
            titolo: t("risorseUmane.titolo"),
            contenuto: <SezioneRisorseUmane contesto={CONTESTO_RU[tipo]} tenantId={tenantId} />,
          },
          {
            id: "unita",
            titolo: t(`cruscottoUnita.${tipo}.quante`),
            conteggio: org.isLoading ? null : totali.unita,
            contenuto: (
              <div className="space-y-6">
                <EntityTable<Riga>
                  isLoading={org.isLoading}
                  isError={org.isError}
                  error={org.error}
                  rows={righe}
                  rowKey={(r) => r.u.id}
                  rowTestId="cruscotto-unita-riga"
                  onRowClick={scheda ? (r) => scheda.apri("unita", r.u.id) : undefined}
                  columns={colonne}
                  emptyTitle={t(`cruscottoUnita.${tipo}.vuoto`)}
                  emptyDescription={t("cruscottoUnita.vuotoPerche")}
                  originPath="/v1/me/organigramma"
                  caption={t(`cruscottoUnita.${tipo}.titolo`)}
                />
                {tipo === "sede" && puoSedi && proprioTenant ? (
                  <section data-testid="cruscotto-unita-sedi" className="space-y-3">
                    <PageHeader senzaQuadro title={t("cruscottoUnita.sedi.titolo")} description={t("cruscottoUnita.sedi.descrizione")} />
                    <EntityTable<{ b: BranchListResponse["items"][number]; unita: OrganigrammaUnita | null }>
                      isLoading={sedi.isLoading}
                      isError={sedi.isError}
                      error={sedi.error}
                      rows={righeSedi}
                      rowKey={(r) => r.b.branchId}
                      rowTestId="cruscotto-unita-sede"
                      columns={[
                        { header: t("cruscottoUnita.sedi.col.unita"), cell: (r) => (r.unita ? <Riferimento tipo="unita" id={r.unita.id}>{r.unita.nome}</Riferimento> : "—") },
                        { header: t("cruscottoUnita.sedi.col.indirizzo"), cell: (r) => [r.b.addressLine1, r.b.addressLine2].filter(Boolean).join(", ") || "—" },
                        { header: t("cruscottoUnita.sedi.col.citta"), cell: (r) => [r.b.postalCode, r.b.city].filter(Boolean).join(" ") || "—" },
                      ]}
                      emptyTitle={t("cruscottoUnita.sedi.vuoto")}
                      originPath="/v1/branches"
                      caption={t("cruscottoUnita.sedi.titolo")}
                    />
                  </section>
                ) : null}
              </div>
            ),
          },
          ...altreSchede,
        ]}
      />
    </div>
  );
}
