"use client";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation, Trans } from "react-i18next";
import { Button, Card, CardContent, Input } from "@heuresys/ui";
import { LeadCreateSchema, type LeadCreate } from "@heuresys/shared/schemas/leads";

const SIZES = ["LT_50", "50_250", "250_2000", "GT_2000"] as const;

export default function LeadForm({ source = "WEBSITE" }: { source?: "WEBSITE" | "INVESTOR" | "DEMO" } = {}) {
  const { t } = useTranslation("landing");
  const [state, setState] = useState<"idle" | "submitting" | "ok" | "error">("idle");
  const esito = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state === "ok") esito.current?.focus(); }, [state]);
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(LeadCreateSchema),
    defaultValues: { website: "" },
  });

  async function onSubmit(values: LeadCreate) {
    setState("submitting");
    try {
      const res = await fetch("/api/v1/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...values, source }),
      });
      setState(res.ok ? "ok" : "error");
    } catch {
      setState("error");
    }
  }

  if (state === "ok") {
    return (
      <Card data-testid="lead-form-success">
        <CardContent ref={esito} tabIndex={-1} role="status" className="p-6 text-sm text-foreground outline-none">{t("form.success")}</CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-6">
        <form data-testid="lead-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">{t("form.name")}</span>
              <Input data-testid="lead-name" autoComplete="name" {...register("name")} aria-invalid={!!errors.name} errorText={errors.name ? t("form.invalid.name") : undefined} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">{t("form.company")}</span>
              <Input data-testid="lead-company" autoComplete="organization" {...register("company")} aria-invalid={!!errors.company} errorText={errors.company ? t("form.invalid.company") : undefined} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">{t("form.email")}</span>
              <Input data-testid="lead-email" type="email" autoComplete="email" {...register("email")} aria-invalid={!!errors.email} errorText={errors.email ? t("form.invalid.email") : undefined} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">{t("form.role")}</span>
              <Input data-testid="lead-role" autoComplete="organization-title" {...register("role")} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">{t("form.companySize")}</span>
              <select data-testid="lead-size" {...register("companySize", { setValueAs: (v: string) => v === "" ? undefined : v })} className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm">
                <option value="">{t("form.sizePlaceholder")}</option>
                {SIZES.map((s) => (<option key={s} value={s}>{t(`form.sizes.${s}`)}</option>))}
              </select>
            </label>
          </div>
          <label className="space-y-1 text-sm block">
            <span className="text-muted-foreground">{t("form.message")}</span>
            <textarea data-testid="lead-message" {...register("message")} rows={3} className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm" />
          </label>
          {/* honeypot: visually hidden, off-screen, not announced */}
          <input {...register("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0" />
          <label className="flex items-start gap-2 text-sm">
            <input data-testid="lead-consent" type="checkbox" {...register("consent")} className="mt-0.5 size-5 shrink-0"
              aria-invalid={!!errors.consent} aria-describedby={errors.consent ? "lead-consent-error" : undefined} />
            <span className="text-muted-foreground">
              <Trans
                t={t}
                i18nKey="form.consent"
                components={{ privacy: <a href="/privacy" className="underline hover:text-foreground" target="_blank" rel="noopener noreferrer" /> }}
              />
            </span>
          </label>
          {errors.consent ? <p id="lead-consent-error" role="alert" data-testid="lead-consent-error" className="text-sm text-danger">{t("form.invalid.consent")}</p> : null}
          <Button type="submit" disabled={state === "submitting"} data-testid="lead-submit">
            {state === "submitting" ? t("form.submitting") : t("form.submit")}
          </Button>
          {state === "error" ? <p data-testid="lead-form-error" role="alert" className="text-sm text-danger">{t("form.error")}</p> : null}
        </form>
      </CardContent>
    </Card>
  );
}
