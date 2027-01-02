"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AuditFeed, type AuditEvent, type AuditTone, Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import { useFormat } from "@/lib/format";
import { PageHeader } from "@/components/intestazione-pagina";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Inbox,
  Info,
} from "lucide-react";
import { apiFetch } from "@/lib/api/fetch";
import { useCurrentUserPermissions } from "@/lib/api/auth";
import { useInboxStream } from "@/lib/use-inbox-stream";
import { testoLeggibile } from "@/lib/i18n";
import { useEnumLabel } from "@/lib/enum-labels";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";

interface MeNotification {
  notificationId: string;
  type: string;
  subject: string;
  body: string | null;
  message?: {
    code:
      | "APPROVAL_REMINDER"
      | "APPROVAL_OVERDUE"
      | "GAP_CLOSURE_DUE"
      | "AGENT_WEEKLY_SUMMARY"
      | "AGENT_SIGNAL_POSIZIONE_CRITICA_SENZA_SUCCESSORE"
      | "AGENT_SIGNAL_AMPIEZZA_DI_CONTROLLO"
      | "AGENT_SIGNAL_POSIZIONE_SCOPERTA"
      | "AGENT_SIGNAL_COMPETENZE_NON_RILEVATE"
      | "AGENT_SIGNAL_OBIETTIVO_DI_CARRIERA_IN_ATTESA"
      | "AGENT_SIGNAL_BUCO_A_CATENA"
      | "TRANSFER_CANCELLED_PERSONA"
      | "TRANSFER_CANCELLED_POSIZIONE"
      | "TRANSFER_CANCELLED_CHIUSURA"
      | "ASSIGNMENT_CANCELLED_PERSONA"
      | "ASSIGNMENT_CANCELLED_POSIZIONE"
      | "ASSIGNMENT_CANCELLED_INCARICO";
    params: Record<string, string | number>;
  } | null;
  status: string;
  priority: string;
  createdAt: string;
  actionUrl: string | null;
  resourceType: string | null;
  resourceId: string | null;
}

// #38 B6 — la posta in arrivo NON si sonda più ogni 30s: il database avvisa alla
// scrittura (trigger NOTIFY, mig 000231), l'API inoltra sul flusso SSE e qui si rilegge.
//
// Il sondaggio resta come RIPIEGO dichiarato, a cadenza ridotta e attivo solo quando il
// flusso non è aperto: un proxy che accumula o una rete che taglia le connessioni lunghe
// lascerebbero altrimenti la posta ferma senza alcun segnale, che è peggio del sondaggio
// che il flusso sostituisce.
const INBOX_FALLBACK_POLL_MS = 60_000;

const ICON_CLS = "h-3.5 w-3.5";

/** Derive an AuditFeed icon + tone from the notification's OWN real priority/
 *  status fields (no fabricated severity). Falls back to a neutral-ish "info"
 *  tone when the backend provides nothing recognisable. */
function notificationVisual(n: MeNotification): { icon: AuditEvent["icon"]; tone: AuditTone } {
  const p = n.priority.toUpperCase();
  const s = n.status.toUpperCase();
  if (p === "CRITICAL" || p === "URGENT" || p === "HIGH") {
    return { icon: <AlertTriangle className={ICON_CLS} />, tone: "danger" };
  }
  if (p === "MEDIUM" || p === "NORMAL") {
    return { icon: <Bell className={ICON_CLS} />, tone: "warning" };
  }
  if (s === "READ" || s === "DONE" || s === "ARCHIVED") {
    return { icon: <CheckCircle2 className={ICON_CLS} />, tone: "success" };
  }
  return { icon: <Info className={ICON_CLS} />, tone: "info" };
}

/** Extract the request id from an approval action_url ("/approvals/<id>?step=<stepId>"). */
function approvalRequestId(actionUrl: string | null): string | null {
  if (!actionUrl) return null;
  const m = actionUrl.match(/\/approvals\/([0-9a-fA-F-]+)/);
  return m ? m[1]! : null;
}

export default function MeInboxPage() {
  const { t } = useTranslation("ess");
  const enumLabel = useEnumLabel();
  const { relativo, data: giorno } = useFormat();
  // L'oggetto e il testo di certi avvisi li scrive l'API in italiano: se porta il messaggio strutturato, la frase
  // si compone qui nella lingua di chi guarda; altrimenti resta il testo salvato.
  // Le date dei parametri (il riepilogo dell'assistente, ADR-0063 D3) si scrivono nel formato della lingua.
  const parametri = (n: MeNotification): Record<string, string | number> => {
    const p = { ...(n.message?.params ?? {}) };
    for (const k of ["from", "to"]) if (typeof p[k] === "string") p[k] = giorno(p[k] as string);
    return p;
  };
  const oggettoAvviso = (n: MeNotification): string =>
    n.message ? t(`inbox.messages.${n.message.code}.subject`, parametri(n)) : n.subject;
  const testoAvviso = (n: MeNotification): string | null => {
    if (!n.message) return n.body;
    const p = parametri(n);
    const segmento = typeof p["segment"] === "string" ? { segment: t(`inbox.messages.GAP_CLOSURE_DUE.segment.${p["segment"]}`) } : {};
    return t(`inbox.messages.${n.message.code}.body`, { ...p, ...segmento });
  };
  const qc = useQueryClient();
  const { connected: streaming } = useInboxStream(() => {
    void qc.invalidateQueries({ queryKey: ["me", "inbox"] });
  });

  const inbox = useQuery({
    queryKey: ["me", "inbox"],
    queryFn: () => apiFetch<{ items: MeNotification[]; total: number }>("/v1/me/inbox"),
    // Spento finché il flusso è aperto: è il punto della voce.
    refetchInterval: streaming ? false : INBOX_FALLBACK_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  });

  // Inline approval actions: UNREAD APPROVAL_STEP notifications carry the
  // request id (action_url) + step id (resource_id) — enough to decide in place.
  const decide = useMutation({
    mutationFn: (v: { reqId: string; stepId: string; decision: "APPROVE" | "REJECT" }) =>
      apiFetch(`/v1/approvals/${v.reqId}/steps/${v.stepId}/decide`, { method: "POST", body: { decision: v.decision } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["me", "inbox"] }),
  });

  // S-04 (forense 15/11): decidere chiede approval:decide all'API; senza, i pulsanti non si offrono.
  const puoDecidere = (useCurrentUserPermissions().data?.permissions ?? []).includes("approval:decide");

  const pendingApprovals = (inbox.data?.items ?? []).filter(
    (n) => n.resourceType === "APPROVAL_STEP" && n.status === "UNREAD" && approvalRequestId(n.actionUrl) && n.resourceId,
  );

  const unreadCount =
    inbox.data?.items.filter((n) => n.status === "UNREAD" || n.status === "PENDING")
      .length ?? 0;

  const events: AuditEvent[] = (inbox.data?.items ?? []).map((n) => {
    const v = notificationVisual(n);
    return {
      icon: v.icon,
      tone: v.tone,
      title: oggettoAvviso(n),
      // C1: i testi già scritti dal servizio possono contenere un codice («priorità MODERATE_GAP»)
      description: testoAvviso(n) ? testoLeggibile(testoAvviso(n)!) : undefined,
      meta: `${relativo(n.createdAt)} · ${enumLabel("notificationPriority", n.priority)} · ${enumLabel("notificationStatus", n.status)}`,
    };
  });

  return (
    <div data-testid="me-inbox-page" className="mx-auto max-w-5xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid="me-inbox-title"
        title={t("inbox.title")}
        description={t("inbox.description")}
        badges={
          <div className="flex items-center gap-2">
            <Badge variant="secondary" data-testid="me-inbox-count">
              {inbox.data ? t("inbox.count", { count: inbox.data.total }) : inbox.isError ? t("common:stato.nonDisponibile") : t("common:loading")}
            </Badge>
            {unreadCount > 0 && (
              <Badge
                variant="outline"
                /* a11y: le varianti PIENE del badge di @heuresys/ui non reggono il contrasto
                   a 12px (misurato da axe: bianco su verde 2.22, bianco su rosso 3.49,
                   contro il 4.5 richiesto) e i due token cambiano fra tema chiaro e
                   scuro, quindi nessun riempimento e' sicuro in entrambi. Si usano
                   quindi come TESTO e BORDO — che e' come sono stati tarati (S982). */
                className="border-danger text-danger"
                data-testid="me-inbox-unread-badge"
                aria-label={t("inbox.unreadAria", { count: unreadCount })}
              >
                {t("inbox.unreadBadge", { count: unreadCount })}
              </Badge>
            )}
          </div>
        }
      />

      {/* Pending approvals — inline Approve/Reject (additive; the feed below is unchanged) */}
      {pendingApprovals.length > 0 && (
        <Card data-testid="me-inbox-approvals">
          <CardHeader>
            <CardTitle as="h2">{t("inbox.approvals.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border rounded-card border border-border">
              {pendingApprovals.map((n) => {
                const reqId = approvalRequestId(n.actionUrl)!;
                return (
                  <li key={n.notificationId} data-testid="me-inbox-approval-row" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="font-medium text-foreground">{oggettoAvviso(n)}</span>
                    <div className="flex items-center gap-2" hidden={!puoDecidere}>
                      <Button type="button" size="sm" data-testid="me-inbox-approval-approve" disabled={decide.isPending} onClick={() => decide.mutate({ reqId, stepId: n.resourceId!, decision: "APPROVE" })}>
                        {t("inbox.approvals.approve")}
                      </Button>
                      <Button type="button" size="sm" variant="outline" data-testid="me-inbox-approval-reject" disabled={decide.isPending} onClick={() => decide.mutate({ reqId, stepId: n.resourceId!, decision: "REJECT" })}>
                        {t("inbox.approvals.reject")}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      {inbox.isLoading ? (
        <StatoCaricamento testId="me-inbox-loading" />
      ) : inbox.isError ? (
        <StatoErrore livelloTitolo="h2" errore={inbox.error} titolo={t("inbox.error")} testId="me-inbox-error" onRiprova={() => void inbox.refetch()} />
      ) : inbox.data && inbox.data.items.length === 0 ? (
        <StatoVuoto livelloTitolo="h2"
          testId="me-inbox-empty"
          icona={<Inbox className="h-6 w-6" />}
          titolo={t("inbox.emptyTitle")}
          motivo={t("inbox.emptyDesc")}
        />
      ) : (
        <div data-testid="me-inbox-list">
          <AuditFeed events={events} title={t("inbox.feedTitle")} />
        </div>
      )}
    </div>
  );
}
