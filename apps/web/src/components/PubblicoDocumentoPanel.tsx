"use client";

/**
 * PubblicoDocumentoPanel — il pubblico di un documento aziendale (ADR-0065 D6, piano del RAG
 * voce R4b), sulla pagina /content/[id] per chi gestisce i contenuti (`content:update`).
 *
 * Il pubblico decide chi legge il documento nell'area personale e chi lo trova con l'assistente:
 * tutto il tenant, alcuni ruoli, alcune unità (con le sottostanti, se scelto), oppure riservato a
 * chi gestisce i contenuti. Senza voci il documento resta com'era: lo legge chi legge i contenuti.
 * Si salva in un colpo solo (PUT), e la pagina rilegge ciò che l'API ha scritto.
 */

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@heuresys/ui";
import type {
  ContentAudienceEntry,
  ContentAudienceResponse,
  OrganizationUnit,
  RoleCode,
} from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";

const SELECT_CLASS =
  "w-full rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// I ruoli che una persona di un tenant può tenere (il web importa TIPI, non valori: il tipo
// `RoleCode` fa da guardia). I ruoli di piattaforma non sono un pubblico di un documento del tenant.
const RUOLI_DEL_TENANT: readonly RoleCode[] = [
  "CEO",
  "HRMS_MANAGER",
  "PEOPLE_MANAGER",
  "ORG_DIRECTOR",
  "MANAGER",
  "BRANCH_MANAGER",
  "TEAM_LEADER",
  "PROCESS_OWNER",
  "RECRUITER",
  "HIRING_MANAGER",
  "DPO",
  "TENANT_ADMIN",
  "USER",
];

type Modo = "TUTTI_I_LETTORI" | "TENANT" | "SCELTO" | "RISERVATO";

async function leggiUnita(): Promise<OrganizationUnit[]> {
  const out: OrganizationUnit[] = [];
  for (let offset = 0; ; offset += 200) {
    const r = await apiFetch<{ items: OrganizationUnit[]; total: number }>(
      `/v1/organization-units?limit=200&offset=${offset}`,
    );
    out.push(...r.items);
    if (r.items.length === 0 || out.length >= r.total) return out;
  }
}

function modoDi(voci: ContentAudienceEntry[]): Modo {
  if (voci.length === 0) return "TUTTI_I_LETTORI";
  if (voci.some((v) => v.kind === "RISERVATO")) return "RISERVATO";
  if (voci.some((v) => v.kind === "TENANT")) return "TENANT";
  return "SCELTO";
}

export function PubblicoDocumentoPanel({
  documentId,
  canReadUnits,
}: {
  documentId: string;
  canReadUnits: boolean;
}) {
  const { t } = useTranslation("admin");
  const pubblico = useQuery({
    queryKey: ["content", documentId, "audience"],
    queryFn: ({ signal }) =>
      apiFetch<ContentAudienceResponse>(`/v1/content/${documentId}/audience`, {
        signal,
      }),
  });
  return (
    <Card data-testid="content-audience">
      <CardHeader>
        <CardTitle as="h2">{t("content.audience.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t("content.audience.description")}
        </p>
        {pubblico.isLoading ? (
          <StatoCaricamento />
        ) : pubblico.isError || !pubblico.data ? (
          <StatoErrore
            errore={pubblico.error}
            titolo={t("content.audience.loadError")}
            onRiprova={() => void pubblico.refetch()}
          />
        ) : (
          // il modulo parte dal pubblico letto; dopo il salvataggio tiene ciò che la persona ha scelto
          <ModuloPubblico
            key={documentId}
            documentId={documentId}
            canReadUnits={canReadUnits}
            iniziali={pubblico.data.items}
          />
        )}
      </CardContent>
    </Card>
  );
}

function ModuloPubblico({
  documentId,
  canReadUnits,
  iniziali,
}: {
  documentId: string;
  canReadUnits: boolean;
  iniziali: ContentAudienceEntry[];
}) {
  const { t } = useTranslation("admin");
  const { t: tShell } = useTranslation("shell");
  const qc = useQueryClient();
  const unita = useQuery({
    queryKey: ["organization-units", "tutte"],
    enabled: canReadUnits,
    queryFn: leggiUnita,
  });

  const [modo, setModo] = useState<Modo>(() => modoDi(iniziali));
  const [ruoli, setRuoli] = useState<Set<string>>(
    () =>
      new Set(
        iniziali
          .filter((v) => v.kind === "RUOLO" && v.roleCode)
          .map((v) => v.roleCode!),
      ),
  );
  const [unitaScelte, setUnitaScelte] = useState<Map<string, boolean>>(
    () =>
      new Map(
        iniziali
          .filter((v) => v.kind === "UNITA" && v.unitId)
          .map((v) => [v.unitId!, v.withDescendants]),
      ),
  );
  const [unitaDaAggiungere, setUnitaDaAggiungere] = useState("");
  const [salvato, setSalvato] = useState(false);

  const nomiUnita = useMemo(
    () =>
      new Map((unita.data ?? []).map((u) => [u.organizationUnitId, u.name])),
    [unita.data],
  );
  const unitaOrdinate = useMemo(
    () =>
      [...(unita.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name, "it"),
      ),
    [unita.data],
  );

  const voci = (): ContentAudienceEntry[] => {
    if (modo === "TUTTI_I_LETTORI") return [];
    if (modo === "TENANT")
      return [
        { kind: "TENANT", roleCode: null, unitId: null, withDescendants: true },
      ];
    if (modo === "RISERVATO")
      return [
        {
          kind: "RISERVATO",
          roleCode: null,
          unitId: null,
          withDescendants: true,
        },
      ];
    return [
      ...[...ruoli].sort().map(
        (r): ContentAudienceEntry => ({
          kind: "RUOLO",
          roleCode: r,
          unitId: null,
          withDescendants: true,
        }),
      ),
      ...[...unitaScelte].map(
        ([u, sotto]): ContentAudienceEntry => ({
          kind: "UNITA",
          roleCode: null,
          unitId: u,
          withDescendants: sotto,
        }),
      ),
    ];
  };

  const salva = useMutation({
    mutationFn: () =>
      apiFetch<ContentAudienceResponse>(`/v1/content/${documentId}/audience`, {
        method: "PUT",
        body: { items: voci() },
      }),
    onSuccess: (r) => {
      setSalvato(true);
      qc.setQueryData(["content", documentId, "audience"], r);
    },
  });

  const sceltoVuoto =
    modo === "SCELTO" && ruoli.size === 0 && unitaScelte.size === 0;

  return (
    <>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          {t("content.audience.whoReads")}
        </legend>
        {(["TUTTI_I_LETTORI", "TENANT", "SCELTO", "RISERVATO"] as const).map(
          (m) => (
            <label key={m} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                data-testid={`content-audience-mode-${m}`}
                name={`pubblico-${documentId}`}
                value={m}
                checked={modo === m}
                onChange={() => setModo(m)}
                className="mt-1"
              />
              <span>
                <span className="font-medium">
                  {t(`content.audience.mode.${m}`)}
                </span>
                <span className="block text-muted-foreground">
                  {t(`content.audience.modeHelp.${m}`)}
                </span>
              </span>
            </label>
          ),
        )}
      </fieldset>

      {modo === "SCELTO" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("content.audience.roles")}</p>
            {RUOLI_DEL_TENANT.map((r) => (
              <label key={r} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={ruoli.has(r)}
                  onChange={(e) =>
                    setRuoli((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(r);
                      else n.delete(r);
                      return n;
                    })
                  }
                />
                {tShell(`roles.${r}`)}
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("content.audience.units")}</p>
            {[...unitaScelte].map(([u, sotto]) => (
              <div
                key={u}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <Badge variant="secondary">
                  {nomiUnita.get(u) ?? t("content.audience.unitUnknown")}
                </Badge>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={sotto}
                    onChange={(e) =>
                      setUnitaScelte((m) => new Map(m).set(u, e.target.checked))
                    }
                  />
                  {t("content.audience.withDescendants")}
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setUnitaScelte((m) => {
                      const n = new Map(m);
                      n.delete(u);
                      return n;
                    })
                  }
                >
                  {t("content.audience.removeUnit")}
                </Button>
              </div>
            ))}
            {canReadUnits ? (
              <div className="flex gap-2">
                <select
                  aria-label={t("content.audience.addUnit")}
                  className={SELECT_CLASS}
                  value={unitaDaAggiungere}
                  onChange={(e) => setUnitaDaAggiungere(e.target.value)}
                >
                  <option value="">{t("content.audience.chooseUnit")}</option>
                  {unitaOrdinate
                    .filter((u) => !unitaScelte.has(u.organizationUnitId))
                    .map((u) => (
                      <option
                        key={u.organizationUnitId}
                        value={u.organizationUnitId}
                      >
                        {u.name}
                      </option>
                    ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!unitaDaAggiungere}
                  onClick={() => {
                    setUnitaScelte((m) =>
                      new Map(m).set(unitaDaAggiungere, true),
                    );
                    setUnitaDaAggiungere("");
                  }}
                >
                  {t("content.audience.addUnit")}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("content.audience.noUnitsPermission")}
              </p>
            )}
          </div>
        </div>
      )}

      {sceltoVuoto && (
        <p className="text-sm text-destructive">
          {t("content.audience.emptyChoice")}
        </p>
      )}
      {salva.isError && (
        <p className="text-sm text-destructive">
          {t("content.audience.saveError")}
        </p>
      )}
      {salvato && !salva.isPending && (
        <p
          className="text-sm text-muted-foreground"
          data-testid="content-audience-saved"
        >
          {t("content.audience.saved")}
        </p>
      )}
      <Button
        data-testid="content-audience-save"
        onClick={() => salva.mutate()}
        disabled={salva.isPending || sceltoVuoto}
      >
        {salva.isPending
          ? t("content.audience.saving")
          : t("content.audience.save")}
      </Button>
    </>
  );
}
