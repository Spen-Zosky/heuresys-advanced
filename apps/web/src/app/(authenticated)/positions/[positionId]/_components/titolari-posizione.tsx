"use client";

/**
 * Chi occupa la posizione, e le proposte per cambiarlo (ondata 2 degli endpoint senza consumatori,
 * 2026-11-17). `POST /v1/user-position-assignments`, `.../:id/terminate` e `.../:id/transfer`
 * esistevano e nessuna pagina li chiamava. Ogni gesto crea una RICHIESTA DI APPROVAZIONE, mai una riga
 * di incarico: l'incarico lo scrive l'approvazione (I1, la storia non si cancella). Gli avvisi sulla
 * gerarchia dei livelli che la proposta introdurrebbe si mostrano subito: avvisano, non bloccano.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@heuresys/ui";
import type {
  PositionAssignmentProposalSubmitted, ScheduledPositionDecision, ScheduledPositionDecisionList, User, UserPositionAssignment, UserPositionAssignmentListResponse,
} from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { isApiError } from "@/lib/api/errors";
import { useCurrentUserPermissions } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { oggiARoma } from "@/lib/oggi-a-roma";
import { useEnumLabel } from "@/lib/enum-labels";
import { PersonPicker } from "@/components/person-picker";
import { NomeOppure } from "@/components/senza-nome";

const SELECT_CLASS =
  "w-full rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const TIPI = ["PRIMARY", "SECONDARY", "INTERIM", "ACTING"] as const;

const RIFIUTI: Record<string, string> = {
  POSITION_NOT_ACTIVE: "posizioneSpenta",
  POSITION_ASSIGNMENT_PERSON_LEFT: "personaUscita",
  POSITION_ASSIGNMENT_SCHEDULED: "programmato",
  POSITION_ASSIGNMENT_BEFORE_START: "primaDellInizio",
  POSITION_ASSIGNMENT_PRIMARY_ACTIVE: "principaleAttivo",
  POSITION_ASSIGNMENT_OVERLAP: "principaleSovrapposto",
  POSITION_ASSIGNMENT_ENDED: "incaricoFinito",
  POSITION_ASSIGNMENT_NEXT_SCHEDULED: "successivoApprovato",
  CANCELLATION_PENDING: "annullamentoProposto",
  SCHEDULED_DECISION_NOT_FOUND: "nonPiuInAttesa",
  POSITION_ASSIGNMENT_NOT_SCHEDULED: "nonPiuInAttesa",
};

function messaggio(err: unknown, t: (k: string) => string): string {
  if (isApiError(err)) {
    if (err.status === 403) return t("positions.titolari.vietato");
    const noto = RIFIUTI[err.code];
    if (noto) return t(`positions.titolari.${noto}`);
    if (err.status === 409) return t("positions.titolari.conflitto");
  }
  return t("positions.titolari.errore");
}

function Esito({ r }: { r: PositionAssignmentProposalSubmitted }) {
  const { t } = useTranslation("admin");
  return (
    <div data-testid="assignment-proposal-ok" role="status" className="space-y-1 text-sm text-success">
      <p>{t("positions.titolari.inviata")}</p>
      {r.avvisiGerarchiaLivelli.map((a) => (
        <p key={`${a.unitaId}-${a.sottopostoId}`} className="text-warning">
          {t("positions.titolari.avviso", { unita: a.unitaNome, posto: a.sottopostoPosto })}
        </p>
      ))}
    </div>
  );
}

function AzioniIncarico({ incarico, onEsito }: { incarico: UserPositionAssignment; onEsito: (r: PositionAssignmentProposalSubmitted) => void }) {
  const { t } = useTranslation("admin");
  const [modo, setModo] = useState<"" | "fine" | "trasferimento">("");
  const [data, setData] = useState(oggiARoma());
  const [cerca, setCerca] = useState("");
  const [nuova, setNuova] = useState("");
  const posizioni = useQuery({
    queryKey: ["positions", "scelta", "attive", cerca],
    queryFn: () => apiFetch<{ items: { positionId: string; title: string; code: string }[] }>(
      `/v1/positions?limit=50&isActive=true${cerca.trim() ? `&search=${encodeURIComponent(cerca.trim())}` : ""}`),
    enabled: modo === "trasferimento",
  });
  const invia = useMutation({
    mutationFn: () => modo === "fine"
      ? apiFetch<PositionAssignmentProposalSubmitted>(`/v1/user-position-assignments/${incarico.assignmentId}/terminate`, { method: "POST", body: { endDate: data } })
      : apiFetch<PositionAssignmentProposalSubmitted>(`/v1/user-position-assignments/${incarico.assignmentId}/transfer`, { method: "POST", body: { newPositionId: nuova, startDate: data } }),
    onSuccess: (r) => { setModo(""); onEsito(r); },
  });
  if (!modo) {
    return (
      <span className="flex gap-2">
        <Button type="button" size="sm" variant="outline" data-testid="assignment-terminate-open" onClick={() => setModo("fine")}>{t("positions.titolari.termina")}</Button>
        <Button type="button" size="sm" variant="outline" data-testid="assignment-transfer-open" onClick={() => setModo("trasferimento")}>{t("positions.titolari.trasferisci")}</Button>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-end gap-2" data-testid="assignment-action">
      {modo === "trasferimento" && (
        <>
          <Input aria-label={t("positions.titolari.cercaPosizione")} placeholder={t("positions.titolari.cercaPosizione")} className="w-40"
            value={cerca} onChange={(e) => setCerca(e.target.value)} data-testid="assignment-transfer-search" />
          <select aria-label={t("positions.titolari.nuovaPosizione")} className={`${SELECT_CLASS} w-56`} value={nuova}
            onChange={(e) => setNuova(e.target.value)} data-testid="assignment-transfer-position">
            <option value="">{t("positions.titolari.scegliPosizione")}</option>
            {(posizioni.data?.items ?? []).filter((p) => p.positionId !== incarico.positionId)
              .map((p) => <option key={p.positionId} value={p.positionId}>{p.title}</option>)}
          </select>
        </>
      )}
      <label className="text-xs text-muted-foreground">
        {modo === "fine" ? t("positions.titolari.dataFine") : t("positions.titolari.dataInizio")}
        <Input type="date" value={data} onChange={(e) => setData(e.target.value)} data-testid="assignment-action-date" />
      </label>
      <Button type="button" size="sm" data-testid="assignment-action-submit" disabled={!data || (modo === "trasferimento" && !nuova) || invia.isPending}
        onClick={() => invia.mutate()}>
        {invia.isPending ? t("common:saving") : t("positions.titolari.proponi")}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={() => setModo("")}>{t("positions.titolari.annulla")}</Button>
      {invia.isError && <span className="text-xs text-danger">{messaggio(invia.error, t)}</span>}
    </span>
  );
}

/** Annullare una decisione già approvata è un'altra proposta: serve un motivo, e la firma un'altra persona. */
function AnnullaDecisione({ decisione, onEsito }: { decisione: ScheduledPositionDecision; onEsito: (r: PositionAssignmentProposalSubmitted) => void }) {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const [aperto, setAperto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const invia = useMutation({
    mutationFn: () => apiFetch<PositionAssignmentProposalSubmitted>(
      `/v1/user-position-assignments/scheduled/${decisione.approvalRequestId}/cancel`, { method: "POST", body: { reason: motivo.trim() } }),
    onSuccess: (r) => { setAperto(false); onEsito(r); },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["user-position-assignments"] }),
  });
  if (!aperto) {
    return (
      <Button type="button" size="sm" variant="outline" data-testid="scheduled-cancel-open" onClick={() => setAperto(true)}>{t("positions.titolari.annullaDecisione")}</Button>
    );
  }
  return (
    <form className="flex flex-wrap items-end gap-2" data-testid="scheduled-cancel-form" onSubmit={(e) => { e.preventDefault(); invia.mutate(); }}>
      <label className="text-xs text-muted-foreground">
        {t("positions.titolari.motivo")}
        <Input value={motivo} maxLength={500} autoFocus className="w-64" onChange={(e) => setMotivo(e.target.value)} data-testid="scheduled-cancel-reason" />
      </label>
      <Button type="submit" size="sm" data-testid="scheduled-cancel-submit" disabled={motivo.trim().length < 3 || invia.isPending}>
        {invia.isPending ? t("common:saving") : t("positions.titolari.proponiAnnullamento")}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={() => setAperto(false)}>{t("positions.titolari.chiudi")}</Button>
      {invia.isError && <span data-testid="scheduled-cancel-error" className="text-xs text-danger">{messaggio(invia.error, t)}</span>}
    </form>
  );
}

/** Ciò che è già approvato e aspetta la sua data: chi arriva, chi lascia, chi si sposta. */
function InAttesa({ positionId, puoCambiare, onEsito }: {
  positionId: string; puoCambiare: boolean; onEsito: (r: PositionAssignmentProposalSubmitted) => void;
}) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const attese = useQuery({
    queryKey: ["user-position-assignments", positionId, "scheduled"],
    queryFn: () => apiFetch<ScheduledPositionDecisionList>(`/v1/user-position-assignments/scheduled?positionId=${positionId}`),
  });
  const righe = attese.data?.items ?? [];
  if (attese.isError) return <p className="text-sm text-danger">{t("positions.titolari.attesaErrore")}</p>;
  if (righe.length === 0) return null;
  return (
    <div data-testid="position-scheduled" className="space-y-2">
      <h3 className="text-sm font-medium">{t("positions.titolari.inAttesa")}</h3>
      <ul className="divide-y divide-border rounded-card border border-border">
        {righe.map((d) => (
          <li key={d.approvalRequestId} data-testid="position-scheduled-row" className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm">
            <span>
              <span className="font-medium"><NomeOppure nome={d.userDisplayName} id={d.userId} /></span>
              <span className="text-xs text-muted-foreground">
                {" · "}{t(`positions.titolari.attesa.${d.action === "TRANSFER" && d.fromPositionId === positionId ? "TRANSFER_OUT" : d.action}`, {
                  data: fmt.data(d.date), posizione: d.positionTitle ?? "", da: d.fromPositionTitle ?? "" })}
              </span>
            </span>
            {d.cancelRequestId
              ? <Link href={`/approvals/${d.cancelRequestId}`} data-testid="scheduled-cancel-pending" className="text-xs text-warning hover:underline">{t("positions.titolari.annullamentoInAttesa")}</Link>
              : puoCambiare && d.canCancel && <AnnullaDecisione decisione={d} onEsito={onEsito} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TitolariPosizione({ positionId }: { positionId: string }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const qc = useQueryClient();
  const perms = useCurrentUserPermissions().data?.permissions ?? [];
  const puoLeggere = perms.includes("user_position_assignment:list");
  const puoProporre = perms.includes("user_position_assignment:create");
  const puoCambiare = perms.includes("user_position_assignment:update");
  const [persone, setPersone] = useState<User[]>([]);
  const [tipo, setTipo] = useState<(typeof TIPI)[number]>("PRIMARY");
  const [fte, setFte] = useState("1");
  const [dal, setDal] = useState(oggiARoma());
  const [esito, setEsito] = useState<PositionAssignmentProposalSubmitted | null>(null);
  const incarichi = useQuery({
    queryKey: ["user-position-assignments", positionId],
    queryFn: () => apiFetch<UserPositionAssignmentListResponse>(`/v1/user-position-assignments?positionId=${positionId}&status=ACTIVE&limit=200`),
    enabled: puoLeggere,
  });
  const assegna = useMutation({
    mutationFn: () => apiFetch<PositionAssignmentProposalSubmitted>("/v1/user-position-assignments", {
      method: "POST", body: { userId: persone[0]!.userId, positionId, kind: tipo, fte: Number(fte), startDate: dal },
    }),
    onSuccess: (r) => { setPersone([]); setEsito(r); void qc.invalidateQueries({ queryKey: ["user-position-assignments", positionId] }); },
  });
  if (!puoLeggere) return null;
  const righe = incarichi.data?.items ?? [];
  return (
    <Card data-testid="position-holders">
      <CardHeader><CardTitle as="h2">{t("positions.titolari.titolo")}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">{t("positions.titolari.spiegazione")}</p>
        {esito && <Esito r={esito} />}
        {incarichi.isLoading ? <p className="text-sm text-muted-foreground">{t("common:loading")}</p> : righe.length === 0 ? (
          <p data-testid="position-holders-empty" className="text-sm text-muted-foreground">{t("positions.titolari.vuoto")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border">
            {righe.map((a) => (
              <li key={a.assignmentId} data-testid="position-holder-row" className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm">
                <span>
                  <span className="font-medium"><NomeOppure nome={a.userDisplayName} id={a.userId} /></span>
                  <span className="text-xs text-muted-foreground">
                    {" · "}{enumLabel("assignmentKind", a.kind)} · {t("positions.titolari.fte", { fte: a.fte })} · {t("positions.titolari.dal", { data: fmt.data(a.startDate) })}
                    {a.endDate && <>{" "}{t("positions.titolari.al", { data: fmt.data(a.endDate) })}</>}
                  </span>
                </span>
                {puoCambiare && <AzioniIncarico incarico={a} onEsito={setEsito} />}
              </li>
            ))}
          </ul>
        )}
        <InAttesa positionId={positionId} puoCambiare={puoCambiare} onEsito={setEsito} />
        {puoProporre && (
          <div data-testid="assignment-propose" className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="md:col-span-4">
              <PersonPicker label={t("positions.titolari.nuovoTitolare")} value={persone} onChange={(x) => setPersone(x.slice(-1))} testId="assignment-person" />
            </div>
            <label className="text-sm font-medium text-foreground">
              {t("positions.titolari.tipo")}
              <select data-testid="assignment-kind" className={SELECT_CLASS} value={tipo} onChange={(e) => setTipo(e.target.value as (typeof TIPI)[number])}>
                {TIPI.map((k) => <option key={k} value={k}>{enumLabel("assignmentKind", k)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-foreground">
              {t("positions.titolari.quota")}
              <Input data-testid="assignment-fte" type="number" min={0.01} max={1} step="0.05" value={fte} onChange={(e) => setFte(e.target.value)} />
            </label>
            <label className="text-sm font-medium text-foreground">
              {t("positions.titolari.dataInizio")}
              <Input data-testid="assignment-start" type="date" value={dal} onChange={(e) => setDal(e.target.value)} />
            </label>
            <div className="flex items-end gap-3">
              <Button type="button" data-testid="assignment-submit" disabled={persone.length !== 1 || !dal || assegna.isPending} onClick={() => assegna.mutate()}>
                {assegna.isPending ? t("common:saving") : t("positions.titolari.proponi")}
              </Button>
            </div>
            {assegna.isError && <p data-testid="assignment-error" className="text-sm text-danger md:col-span-4">{messaggio(assegna.error, t)}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
