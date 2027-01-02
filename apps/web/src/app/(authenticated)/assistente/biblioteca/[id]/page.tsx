"use client";

/**
 * ADR-0065 R2 — la pagina di un documento della biblioteca dell'assistente: è dove porta una fonte
 * `documento` di una risposta. Rilegge la fonte dall'API (`GET /v1/assistant-knowledge/sources/:id`),
 * che filtra per scaffale, pubblico e ruolo e risponde 404 a chi non può leggerla: l'indirizzo non
 * mostra niente che la persona non veda già. I pezzi si mostrano nell'ordine della fonte, con la
 * sezione da cui vengono; il testo è un dato da leggere, non un'istruzione.
 */
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, Card, CardContent, CardHeader, CardTitle, MarkdownView } from "@heuresys/ui";
import type { KnowledgeSource } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useContestoAgente } from "@/lib/agente/contesto";
import { useFormat } from "@/lib/format";

export default function DocumentoBibliotecaPage() {
  const { t } = useTranslation("common");
  const fmt = useFormat();
  const { id } = useParams<{ id: string }>();
  const fonte = useQuery({
    queryKey: ["assistant-knowledge", "source", id],
    queryFn: () => apiFetch<KnowledgeSource>(`/v1/assistant-knowledge/sources/${id}`),
    enabled: Boolean(id),
  });
  const d = fonte.data;
  useContestoAgente(d ? t("biblioteca.contesto", { titolo: d.title }) : null);

  if (fonte.isLoading) return <StatoCaricamento testId="biblioteca-caricamento" />;
  if (fonte.isError || !d) {
    return (
      <StatoErrore
        errore={fonte.error}
        titolo={t("biblioteca.nonTrovato")}
        testId="biblioteca-errore"
        onRiprova={() => void fonte.refetch()}
      />
    );
  }
  return (
    <div className="space-y-4" data-testid="biblioteca-documento">
      <PageHeader
        title={d.title}
        description={t("biblioteca.descrizione")}
        badges={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{t(`biblioteca.scaffale.${d.shelf}`)}</Badge>
            <Badge variant="secondary">{t(`biblioteca.tipo.${d.kind}`, { defaultValue: t("biblioteca.tipo.altro") })}</Badge>
            {d.date && <Badge variant="secondary">{fmt.data(d.date)}</Badge>}
          </div>
        }
      />
      {d.chunks.map((c) => (
        <Card key={c.ord} data-testid="biblioteca-pezzo">
          {c.locator && (
            <CardHeader>
              <CardTitle as="h2">{c.locator}</CardTitle>
            </CardHeader>
          )}
          <CardContent>
            <MarkdownView content={c.text} className="prose-sm max-w-none break-words" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
