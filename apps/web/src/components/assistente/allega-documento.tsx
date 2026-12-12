"use client";

/**
 * apps/web/src/components/assistente/allega-documento.tsx — un documento portato all'assistente
 * (ADR-0065 D6, piano del RAG voce R4b-2).
 *
 * Il file lo carica la persona, non l'agente: l'agente non porta file (registro delle classi,
 * `fuori: caricamento-file`). La persona sceglie un PDF dalla finestra dell'assistente e conferma.
 * Con la sua sessione la pagina crea una bozza di documento e le allega il file. Poi chiede
 * all'assistente di leggerlo e di proporre titolo, sintesi e pubblico. La bozza resta bozza: ogni
 * modifica che l'assistente propone, e la pubblicazione, passano dalla conferma della persona.
 * Compare solo a chi può creare e modificare i contenuti (`content:create`, `content:update`).
 */
import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileText, Paperclip } from "lucide-react";
import { Button } from "@heuresys/ui";
import type { ContentDocument, ContentMediaItem } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";

/** Il limite del caricamento dell'API per un file allegato. */
const PESO_MASSIMO = 10 * 1024 * 1024;

export interface BozzaPronta {
  documentId: string;
  mediaId: string;
  filename: string;
}

/** Il titolo provvisorio della bozza: il nome del file senza estensione, leggibile. */
export function titoloDalFile(nome: string): string {
  const senza = nome.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return (senza || nome).slice(0, 255);
}

export function AllegaDocumento({ disabled, onPronta }: { disabled: boolean; onPronta: (b: BozzaPronta) => void }) {
  const { t } = useTranslation("common");
  const puoCreare = useCan("content:create");
  const puoModificare = useCan("content:update");
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [avviso, setAvviso] = useState<string | null>(null);

  const prepara = useMutation({
    mutationFn: async (f: File): Promise<BozzaPronta> => {
      const doc = await apiFetch<ContentDocument>("/v1/content", {
        method: "POST",
        body: {
          title: titoloDalFile(f.name),
          kind: "policy",
          bodyFormat: "markdown",
          changeNote: t("agente.allegaNotaVersione"),
        },
      });
      const dati = new FormData();
      dati.append("file", f, f.name);
      const media = await apiFetch<ContentMediaItem>(`/v1/content/${doc.documentId}/media`, { method: "POST", body: dati });
      return { documentId: doc.documentId, mediaId: media.mediaId, filename: f.name };
    },
    onSuccess: (b) => {
      setFile(null);
      onPronta(b);
    },
  });

  if (!puoCreare || !puoModificare) return null;

  const scegli = (f: File | undefined) => {
    setAvviso(null);
    prepara.reset();
    if (!f) return;
    if (f.type !== "application/pdf") return setAvviso(t("agente.allegaSoloPdf"));
    if (f.size > PESO_MASSIMO) return setAvviso(t("agente.allegaTroppoGrande"));
    setFile(f);
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="sr-only"
        tabIndex={-1}
        data-testid="agente-allega-file"
        onChange={(e) => {
          scegli(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={disabled || prepara.isPending}
        aria-label={t("agente.allega")}
        title={t("agente.allega")}
        data-testid="agente-allega"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
      >
        <Paperclip className="h-4 w-4" aria-hidden />
      </button>
      {(file || avviso || prepara.isError) && (
        <div
          data-testid="agente-allega-scheda"
          className="absolute inset-x-4 bottom-full mb-2 rounded-lg border border-primary/40 bg-background px-4 py-3 text-sm shadow-md"
        >
          {file ? (
            <div className="flex gap-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t("agente.allegaTitolo", { file: file.name })}</p>
                <p className="mt-1 text-muted-foreground">{t("agente.allegaTesto")}</p>
                {prepara.isError && (
                  <p role="alert" className="mt-1 text-destructive">
                    {t("agente.allegaErrore")}
                  </p>
                )}
                <div className="mt-2 flex gap-2">
                  <Button size="sm" data-testid="agente-allega-conferma" disabled={prepara.isPending} onClick={() => prepara.mutate(file)}>
                    {prepara.isPending ? t("agente.allegaInCorso") : t("agente.allegaConferma")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={prepara.isPending} onClick={() => setFile(null)}>
                    {t("agente.allegaAnnulla")}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <p role="alert" className="text-destructive">
                {avviso ?? t("agente.allegaErrore")}
              </p>
              <Button size="sm" variant="ghost" onClick={() => setAvviso(null)}>
                {t("agente.allegaAnnulla")}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
