"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CreateMeCertificationBodySchema } from "@heuresys/shared";
import { limiteMassimo } from "../../../../lib/contratto";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { useFormat, type Formati } from "@/lib/format";
import { StatusPill } from "@/components/status-pill";
import { oggiARoma } from "@/lib/oggi-a-roma";

interface MeCertification {
  userCertificationId: string;
  name: string;
  issuer: string;
  issuedDate: string | null;
  expiresDate: string | null;
  credentialId: string | null;
  documentUri: string | null;
}

interface MeCertificationsList {
  items: MeCertification[];
  total: number;
}

// Lo schema del form vive qui perche' i messaggi sono tradotti (costruito dentro il componente);
// ma i LIMITI dei campi non sono piu' riscritti: si leggono dal contratto condiviso
// `CreateMeCertificationBodySchema` con `limiteMassimo` (S1101, 2026-09-14). Il server resta il
// validatore canonico; questo schema blocca solo l'errore evidente prima dell'invio.
type CertI18n = (key: string) => string;
const C = CreateMeCertificationBodySchema.shape;
function buildCertificationSchema(t: CertI18n) {
  return z.object({
    name: z.string().min(1, t("certifications.validation.required")).max(limiteMassimo(C.name, "name")),
    issuer: z.string().min(1, t("certifications.validation.required")).max(limiteMassimo(C.issuer, "issuer")),
    issuedDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, t("certifications.validation.isoDate"))
      .optional()
      .or(z.literal("")),
    expiresDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, t("certifications.validation.isoDate"))
      .optional()
      .or(z.literal("")),
    credentialId: z.string().max(limiteMassimo(C.credentialId, "credentialId")).optional().or(z.literal("")),
    documentUri: z
      .string()
      .max(limiteMassimo(C.documentUri, "documentUri"))
      .url(t("certifications.validation.url"))
      .optional()
      .or(z.literal("")),
  });
}
type CertificationFormValues = z.infer<ReturnType<typeof buildCertificationSchema>>;

function cleanPayload(v: CertificationFormValues): Record<string, unknown> {
  return {
    name: v.name,
    issuer: v.issuer,
    issuedDate: v.issuedDate ? v.issuedDate : null,
    expiresDate: v.expiresDate ? v.expiresDate : null,
    credentialId: v.credentialId ? v.credentialId : null,
    documentUri: v.documentUri ? v.documentUri : null,
  };
}

/** Stato di validita' di un attestato (D2-23): scaduto, in scadenza entro 60 giorni, valido, senza scadenza. */
type StatoAttestato = "expired" | "expiring" | "valid" | "noExpiry";
function statoAttestato(expiresDate: string | null, oggi: string = oggiARoma()): StatoAttestato {
  if (!expiresDate) return "noExpiry";
  if (expiresDate < oggi) return "expired";
  const limite = new Date(oggi);
  limite.setDate(limite.getDate() + 60);
  return expiresDate <= limite.toISOString().slice(0, 10) ? "expiring" : "valid";
}
const ORDINE_STATO: Record<StatoAttestato, number> = { expiring: 0, valid: 1, noExpiry: 2, expired: 3 };
const TONO_STATO: Record<StatoAttestato, "danger" | "warning" | "success" | "neutral"> = {
  expired: "danger", expiring: "warning", valid: "success", noExpiry: "neutral",
};

function buildColumns(t: CertI18n, fmt: Formati): DataColumn<MeCertification>[] {
  return [
    { header: t("certifications.colName"), cell: (c) => <span className="font-medium text-foreground">{c.name}</span> },
    { header: t("certifications.colIssuer"), cell: (c) => <span className="text-muted-foreground">{c.issuer}</span> },
    { header: t("certifications.colIssued"), cell: (c) => <span className="text-xs text-muted-foreground">{fmt.data(c.issuedDate)}</span> },
    { header: t("certifications.colExpires"), cell: (c) => <span className="text-xs text-muted-foreground">{fmt.data(c.expiresDate)}</span> },
    {
      header: t("certifications.colState"),
      cell: (c) => {
        const st = statoAttestato(c.expiresDate);
        return <StatusPill tone={TONO_STATO[st]}>{t(`certifications.state.${st}`)}</StatusPill>;
      },
    },
    {
      header: t("certifications.colCredential"), secondaria: true,
      cell: (c) => <span className="font-mono text-xs text-muted-foreground">{c.credentialId ?? "—"}</span>,
    },
  ];
}

const EMPTY_FORM: CertificationFormValues = {
  name: "",
  issuer: "",
  issuedDate: "",
  expiresDate: "",
  credentialId: "",
  documentUri: "",
};

export default function MeCertificationsPage() {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);
  const schema = useMemo(() => buildCertificationSchema(t), [t]);
  const columns = useMemo(() => buildColumns(t, fmt), [t, fmt]);
  const certs = useQuery({
    queryKey: ["me", "certifications"],
    queryFn: () => apiFetch<MeCertificationsList>("/v1/me/certifications"),
  });

  const add = useMutation({
    mutationFn: (body: ReturnType<typeof cleanPayload>) =>
      apiFetch<MeCertification>("/v1/me/certifications", { method: "POST", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["me", "certifications"] });
      setFeedback({ kind: "ok", msg: t("certifications.successMsg") });
    },
    onError: (err) => {
      setFeedback({
        kind: "err",
        msg: err instanceof Error ? err.message : t("certifications.errorUnexpected"),
      });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CertificationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_FORM,
  });

  const onSubmit = handleSubmit(async (vals) => {
    setFeedback(null);
    await add.mutateAsync(cleanPayload(vals));
    reset(EMPTY_FORM);
  });

  return (
    <div data-testid="me-certifications-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid="me-certifications-title"
        title={t("certifications.title")}
        description={t("certifications.description")}
        badges={
          <Badge variant="secondary" data-testid="me-certifications-count">
            {certs.data ? t("certifications.count", { count: certs.data.total }) : certs.isError ? t("common:stato.nonDisponibile") : t("common:loading")}
          </Badge>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle as="h2">{t("certifications.addCardTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            data-testid="me-certification-form"
            onSubmit={(e) => {
              void onSubmit(e);
            }}
            className="grid grid-cols-1 gap-3 md:grid-cols-2"
            noValidate
          >
            <div>
              <label htmlFor="cert-name" className="mb-1 block text-sm font-medium text-foreground">
                {t("certifications.nameLabel")} <span aria-hidden="true">*</span>
              </label>
              <Input
                id="cert-name"
                data-testid="me-cert-name"
                aria-invalid={errors.name !== undefined}
                {...register("name")}
              />
              {errors.name && (
                <p className="mt-1 text-xs text-danger">{errors.name.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="cert-issuer" className="mb-1 block text-sm font-medium text-foreground">
                {t("certifications.issuerLabel")} <span aria-hidden="true">*</span>
              </label>
              <Input
                id="cert-issuer"
                data-testid="me-cert-issuer"
                aria-invalid={errors.issuer !== undefined}
                {...register("issuer")}
              />
              {errors.issuer && (
                <p className="mt-1 text-xs text-danger">{errors.issuer.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="cert-issued" className="mb-1 block text-sm font-medium text-foreground">
                {t("certifications.issuedLabel")}
              </label>
              <Input
                id="cert-issued"
                type="date"
                data-testid="me-cert-issued"
                {...register("issuedDate")}
              />
              {errors.issuedDate && (
                <p className="mt-1 text-xs text-danger">{errors.issuedDate.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="cert-expires" className="mb-1 block text-sm font-medium text-foreground">
                {t("certifications.expiresLabel")}
              </label>
              <Input
                id="cert-expires"
                type="date"
                data-testid="me-cert-expires"
                {...register("expiresDate")}
              />
              {errors.expiresDate && (
                <p className="mt-1 text-xs text-danger">{errors.expiresDate.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="cert-credential" className="mb-1 block text-sm font-medium text-foreground">
                {t("certifications.credentialLabel")}
              </label>
              <Input
                id="cert-credential"
                data-testid="me-cert-credential"
                {...register("credentialId")}
              />
            </div>
            <div>
              <label htmlFor="cert-doc-uri" className="mb-1 block text-sm font-medium text-foreground">
                {t("certifications.docUriLabel")}
              </label>
              <Input
                id="cert-doc-uri"
                type="url"
                placeholder={t("certifications.docUriPlaceholder")}
                data-testid="me-cert-doc-uri"
                aria-invalid={errors.documentUri !== undefined}
                {...register("documentUri")}
              />
              {errors.documentUri && (
                <p className="mt-1 text-xs text-danger">{errors.documentUri.message}</p>
              )}
            </div>

            <div className="flex items-center gap-3 md:col-span-2">
              <Button
                type="submit"
                data-testid="me-cert-submit"
                disabled={isSubmitting || add.isPending}
              >
                {isSubmitting || add.isPending ? t("certifications.submitting") : t("certifications.submit")}
              </Button>
              {feedback && (
                <p
                  data-testid={feedback.kind === "ok" ? "me-cert-success" : "me-cert-error"}
                  className={
                    feedback.kind === "ok"
                      ? "text-sm font-medium text-success"
                      : "text-sm font-medium text-danger"
                  }
                  role={feedback.kind === "err" ? "alert" : undefined}
                >
                  {feedback.msg}
                </p>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <div data-testid="me-certifications-table">
        <EntityTable<MeCertification> originPath={"/v1/me/certifications"}
          isLoading={certs.isLoading}
          isError={certs.isError}
          error={certs.error}
          errorMessage={t("certifications.errorMessage")}
          rows={[...(certs.data?.items ?? [])].sort(
            (a, b) => ORDINE_STATO[statoAttestato(a.expiresDate)] - ORDINE_STATO[statoAttestato(b.expiresDate)]
              || (a.expiresDate ?? "").localeCompare(b.expiresDate ?? ""),
          )}
          rowKey={(c) => c.userCertificationId}
          rowTestId="me-certification-row"
          columns={columns}
          emptyTestId="me-certifications-empty"
          emptyTitle={t("certifications.emptyTitle")}
          emptyDescription={t("certifications.emptyDesc")}
          caption={t("certifications.caption")}
        />
      </div>
    </div>
  );
}
