"use client";

/**
 * /users/[id] — la scheda di una persona (#81).
 *
 * Prima mostrava soltanto l'anagrafica tecnica: identificativi grezzi, fuso
 * orario, una data in formato macchina. Nulla dei 36 mesi che il database
 * contiene. I dati c'erano tutti — mancava la scheda che li compone, e questa
 * è la pagina che si apre davanti a un cliente.
 *
 * Ora legge `/v1/users/:id/dossier` (dati sensibili, cancello organizzativo
 * ADR-0027 lato API) e racconta: dove sta nell'organizzazione, con che
 * contratto, quanto guadagna, come è stata valutata, che presenze ha, che sa
 * fare, che formazione ha seguito, che abilitazioni ha e quando scadono, che
 * obiettivi ha, dove vuole arrivare. L'anagrafica tecnica resta, in fondo,
 * per chi la cerca.
 */

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { TimelinePanel } from "@/components/timeline-panel";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import type { UserDossier } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { AccessiUtente, SessioniUtente } from "@/components/sicurezza-accessi";
import { useCan } from "@/lib/api/auth";
import { isApiError } from "@/lib/api/errors";
import { FieldGrid } from "@/components/detail-panel";
import { EnumStatusBadge } from "@/components/enum-badge";
import { MaskedCell, isMasked } from "@/components/masked-cell";
import { NomeOppure } from "@/components/senza-nome";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";
import { IdentityEditor } from "./_components/identity-editor";
import { RolesEditor } from "./_components/roles-editor";
import { SchedePagina } from "@/components/schede-pagina";
import { chiediConferma } from "@/lib/api/step-up";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { cognomeNome } from "@/lib/person-label";

/* --- formattazione: mai una data ISO o un numero nudo davanti a una persona --- */
// F-1 (piano interfacce, 2026-11-04): la forma comune di `@/lib/format`, nella lingua del portale.

/** Una sezione della scheda: mostra il conteggio, e sparisce se non ha nulla da dire. */
function Section({
  title, count, children, testId,
}: { title: string; count?: number; children: ReactNode; testId: string }) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle as="h2">
          {title}
          {count !== undefined && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">{count}</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Tabellina compatta: le righe scorrono da sole se la pagina è stretta. */
/** C12: ogni riga del fascicolo si apre nella sua scheda, come nelle altre tabelle. */
function MiniTable({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <StatoVuoto titolo={empty} compatto />;
  const righe = rows.map((r, i) => ({ i, r }));
  const colonne: DataColumn<{ i: number; r: ReactNode[] }>[] = head.map((h, j) => ({ header: h, cell: (x) => x.r[j] }));
  return (
    <EntityTable<{ i: number; r: ReactNode[] }>
      isLoading={false}
      isError={false}
      rows={righe}
      rowKey={(x) => String(x.i)}
      columns={colonne}
      pageSize={25}
    />
  );
}

export default function UserDetailPage() {
  const { t } = useTranslation("admin");
  const { t: tc } = useTranslation("common");
  const { t: te } = useTranslation("ess");
  const f = useFormat();
  const enumLabel = useEnumLabel();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;

  const canReadTimeline = useCan("timeline:read");
  const q = useQuery({
    queryKey: ["users", userId, "dossier"],
    queryFn: () => apiFetch<UserDossier>(`/v1/users/${userId}/dossier`),
    enabled: !!userId,
  });

  if (q.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-6 pb-8">
        <StatoCaricamento />
      </div>
    );
  }
  if (q.isError) {
    const code = isApiError(q.error) ? q.error.status : 0;
    return (
      <div className="mx-auto max-w-5xl px-6 pb-8" data-testid="user-error">
        <Link href="/users" className="text-sm underline">{t("users.detail.back")}</Link>
        <div className="mt-4">
          <StatoErrore
            errore={q.error}
            titolo={code === 404 ? t("users.detail.notFound") : t("users.detail.loadError")}
            testId="user-error-state"
            onRiprova={() => void q.refetch()}
          />
        </div>
      </div>
    );
  }

  const d = q.data!;
  const p = d.profile;
  // accesso TIPIZZATO, non per nome indovinato: il primo giro usava
  // `orgUnitName` (che non esiste) e la scheda mostrava un trattino al posto
  // dell'unita' organizzativa. Con i tipi, un campo sbagliato non compila.
  const org = p.organization;
  const emp = p.employment;
  const primary = d.positions.find((x) => x.isPrimary) ?? d.positions[0];
  const contract = d.contracts[0];
  const s = (k: string) => t(`users.detail.dossier.${k}`);

  return (
    <div data-testid="user-detail-page" className="mx-auto max-w-5xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid="user-display-name"
        // K22 (R1): anche il titolo della scheda scrive la persona «Cognome, Nome».
        title={cognomeNome({ displayName: p.displayName, firstName: p.identity?.firstName, lastName: p.identity?.lastName }) || t("users.detail.unnamed")}
        breadcrumbs={
          <Link href="/users" data-testid="user-back" className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            {t("users.detail.back")}
          </Link>
        }
        actions={
          <Link href={`/users/${userId}/faldone`} data-testid="user-faldone" className="text-sm underline-offset-2 hover:underline">
            {te("faldone.linkPersona")}
          </Link>
        }
        badges={
          <>
            {/* Classi Q (25/11): l'email è il dato che si guarda, e senza `data-grezzo` la rete di
                Leggibile la riscriveva «Cognome, Nome», ripetendo il titolo; la posizione sta nella
                stessa riga, così il «·» non apre mai una riga da solo. */}
            <span className="text-sm text-muted-foreground">
              {p.email ? <span data-testid="user-email-detail" data-grezzo="">{p.email}</span> : null}
              {p.email && primary ? " · " : null}
              {primary ? primary.positionTitle : null}
            </span>
          </>
        }
      />

      {/* ADR-0050 D5: per mandato, retribuzione e valutazioni chiedono una conferma recente */}
      {d.stepUpRequired && d.stepUpRequired.length > 0 && (
        <div
          role="status"
          data-testid="dossier-step-up"
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-border bg-muted/40 px-4 py-3 text-sm"
        >
          <span>{tc("stepUp.dossierNotice")}</span>
          <Button
            type="button"
            size="sm"
            data-testid="dossier-step-up-confirm"
            onClick={() => {
              void chiediConferma().then((ok) => {
                if (ok) void q.refetch();
              });
            }}
          >
            {tc("stepUp.dossierAction")}
          </Button>
        </div>
      )}

      {/* Chi è, in una riga: il ruolo, l'unità, da quando, con che inquadramento */}
      <Card data-testid="dossier-summary">
        <CardContent className="pt-6">
          <FieldGrid
            testId="dossier-summary-fields"
            fields={[
              { label: s("position"), value: primary?.positionTitle ?? "—", testId: "field-position" },
              { label: s("orgUnit"), value: org.orgUnit ?? org.department ?? "—", testId: "field-orgunit" },
              { label: s("manager"), value: org.managerName ?? "—" },
              { label: s("hiredOn"), value: f.data(emp?.hireDate), testId: "field-hired" },
              { label: s("ccnlLevel"), value: contract?.ccnlLevel ?? "—" },
              { label: s("contractType"), value: contract?.type ? enumLabel("contractType", contract.type) : "—" },
            ]}
          />
        </CardContent>
      </Card>

      {/* C5: il dossier è lungo otto schermate; ogni capitolo sta nella sua scheda */}
      <SchedePagina
        schede={[
          { id: "lavoro", titolo: t("users.detail.tabs.work"), conteggio: d.positions.length + d.contracts.length, contenuto: (
          <>
          <Section title={s("positions")} count={d.positions.length} testId="dossier-positions">
            <MiniTable
              head={[s("col.position"), s("col.kind"), s("col.from"), s("col.to"), s("col.status")]}
              empty={s("empty.positions")}
              rows={d.positions.map((x) => [
                x.positionTitle,
                x.isPrimary ? s("primary") : s("secondary"),
                f.data(x.startDate),
                f.data(x.endDate),
                <EnumStatusBadge key="s" domain="assignmentStatus" value={x.status} />,
              ])}
            />
          </Section>

          <Section title={s("contracts")} count={d.contracts.length} testId="dossier-contracts">
            <MiniTable
              head={[s("col.type"), s("col.level"), s("col.ral"), s("col.hours"), s("col.from"), s("col.status")]}
              empty={s("empty.contracts")}
              rows={d.contracts.map((c, i) => [
                c.type ? enumLabel("contractType", c.type) : "—",
                c.ccnlLevel ?? "—",
                isMasked(c, "grossAnnualSalary") ? <MaskedCell key={`m${i}`} /> : f.importo(c.grossAnnualSalary, c.currency, 0),
                c.workHoursWeekly ?? "—",
                f.data(c.startDate),
                <EnumStatusBadge key={i} domain="contractStatus" value={c.status ?? ""} />,
              ])}
            />
          </Section>

          <Section title={s("paySlips")} count={d.paySlips.length} testId="dossier-payslips">
            <MiniTable
              head={[s("col.period"), s("col.gross"), s("col.net"), s("col.paidOn")]}
              empty={s("empty.paySlips")}
              rows={d.paySlips.slice(0, 12).map((x, i) => [
                x.period,
                // C9/ADR-0032: un importo trattenuto lo dice, non è un trattino
                isMasked(x, "grossPay") ? <MaskedCell key={`g${i}`} /> : f.importo(x.grossPay, x.currency),
                isMasked(x, "netPay") ? <MaskedCell key={`n${i}`} /> : f.importo(x.netPay, x.currency),
                f.data(x.paymentDate),
              ])}
            />
            {d.paySlips.length > 12 && (
              <p className="mt-3 text-xs text-muted-foreground">{s("moreRows")}</p>
            )}
          </Section>
          </>
          ) },
          { id: "risultati", titolo: t("users.detail.tabs.results"), conteggio: d.performance.length + d.goals.length, contenuto: (
          <>
          <Section title={s("performance")} count={d.performance.length} testId="dossier-performance">
            <MiniTable
              head={[s("col.period"), s("col.type"), s("col.overall"), s("col.box"), s("col.status")]}
              empty={s("empty.performance")}
              rows={d.performance.map((x, i) => [
                `${f.data(x.periodStart)} – ${f.data(x.periodEnd)}`,
                x.type ? enumLabel("perfReviewType", x.type) : "—",
                x.overallRating != null ? f.numeroFisso(x.overallRating, 1) : "—",
                x.performanceBox != null ? f.numero(x.performanceBox) : "—",
                <EnumStatusBadge key={i} domain="reviewStatus" value={x.status ?? ""} />,
              ])}
            />
          </Section>

          <Section title={s("goals")} count={d.goals.length} testId="dossier-goals">
            <MiniTable
              head={[s("col.goal"), s("col.progress"), s("col.due"), s("col.status")]}
              empty={s("empty.goals")}
              rows={d.goals.slice(0, 12).map((x, i) => [
                x.title,
                f.percento(x.progressPercent, "0-100"),
                f.data(x.dueDate),
                <EnumStatusBadge key={i} domain="goalStatus" value={x.status ?? ""} />,
              ])}
            />
            {d.goals.length > 12 && (
              <p className="mt-3 text-xs text-muted-foreground">{s("moreRows")}</p>
            )}
          </Section>

          <Section title={s("career")} count={d.careerTargets.length} testId="dossier-career">
            <MiniTable
              head={[s("col.target"), s("col.horizon"), s("col.review")]}
              empty={s("empty.career")}
              rows={d.careerTargets.map((x, i) => [
                <NomeOppure key={i} nome={x.positionName} id={x.positionId} />,
                x.horizon ? enumLabel("careerHorizon", x.horizon) : "—",
                <EnumStatusBadge key={i} domain="reviewStatus" value={x.reviewStatus ?? ""} />,
              ])}
            />
          </Section>
          </>
          ) },
          { id: "competenze", titolo: t("users.detail.tabs.skills"), conteggio: d.skills.length + d.certifications.length, contenuto: (
          <>
          <Section title={s("skills")} count={d.skills.length} testId="dossier-skills">
            <MiniTable
              head={[s("col.skill"), s("col.level"), s("col.source"), s("col.assessedOn")]}
              empty={s("empty.skills")}
              rows={d.skills.map((x) => [
                x.skillName,
                enumLabel("proficiency", x.declaredProficiency),
                enumLabel("skillEvidenceSource", x.source),
                f.data(x.assessedAt),
              ])}
            />
          </Section>

          <Section title={s("learning")} count={d.learning.length} testId="dossier-learning">
            <MiniTable
              head={[s("col.course"), s("col.mandatory"), s("col.enrolledOn"), s("col.status")]}
              empty={s("empty.learning")}
              rows={d.learning.slice(0, 12).map((x, i) => [
                x.title ?? x.moduleTitle ?? x.pathName ?? "—",
                x.isMandatory ? s("yes") : s("no"),
                f.data(x.enrolledAt),
                <EnumStatusBadge key={i} domain="learningStatus" value={x.status ?? ""} />,
              ])}
            />
            {d.learning.length > 12 && (
              <p className="mt-3 text-xs text-muted-foreground">{s("moreRows")}</p>
            )}
          </Section>

          <Section title={s("certifications")} count={d.certifications.length} testId="dossier-certifications">
            <MiniTable
              head={[s("col.certification"), s("col.issuer"), s("col.issuedOn"), s("col.expiresOn")]}
              empty={s("empty.certifications")}
              rows={d.certifications.map((x) => [
                x.name,
                x.issuer,
                f.data(x.issuedDate),
                f.data(x.expiresDate),
              ])}
            />
          </Section>
          </>
          ) },
          { id: "presenze", titolo: t("users.detail.tabs.attendance"), contenuto: (
          <>
          <Section title={s("attendance")} count={d.attendance.leaveBalances.length} testId="dossier-attendance">
            <MiniTable
              head={[s("col.leaveType"), s("col.entitled"), s("col.used"), s("col.pending"), s("col.carryover")]}
              empty={s("empty.attendance")}
              rows={d.attendance.leaveBalances.map((b, i) => [
                <span key={i}>{b.leaveType ? enumLabel("leaveType", b.leaveType) : "—"}</span>,
                b.totalDays != null ? f.numero(b.totalDays, 2) : "—",
                b.usedDays != null ? f.numero(b.usedDays, 2) : "—",
                b.pendingDays != null ? f.numero(b.pendingDays, 2) : "—",
                b.carryoverDays != null ? f.numero(b.carryoverDays, 2) : "—",
              ])}
            />
          </Section>
          </>
          ) },
          { id: "storia", titolo: t("users.detail.tabs.history"), nascosta: !canReadTimeline, contenuto: (
          <>
          {/* D5 (#49): il percorso della persona, non solo il suo presente.
              L'API decide chi puo' vederla (asse organizzativo, I18): qui si
              mostra e basta. */}
          {/* S-6: la storia chiede timeline:read; senza il permesso il riquadro non chiede e non compare. */}
          {canReadTimeline && (
            <TimelinePanel basePath="/v1/user-timeline" userId={userId} testId="user-timeline-panel" />
          )}
          </>
          ) },
          { id: "gestione", titolo: t("users.detail.tabs.manage"), contenuto: (
          <>
          {/* Fin qui la scheda RACCONTA. Da qui si GOVERNA: anagrafica e ruoli
              sono le due cose che un amministratore deve poter cambiare senza
              passare dal database (#44). Entrambe si nascondono da sole a chi non
              ha il permesso — l'autorità resta comunque l'API. */}
          <IdentityEditor userId={userId} />
          <RolesEditor userId={userId} />

          {/* L'anagrafica tecnica resta, ma in fondo: serve a chi la cerca, non è
              il modo di presentare una persona. */}
          <Card data-testid="dossier-technical">
            <CardHeader><CardTitle as="h2">{t("users.detail.cardTitle")}</CardTitle></CardHeader>
            <CardContent>
              <FieldGrid
                testId="user-fields"
                fields={[
                  { label: s("location"), value: org.location ?? "—" },
                  { label: s("employeeStatus"), value: emp?.status ? enumLabel("employeeStatus", emp.status) : "—" },
                ]}
              />
            </CardContent>
          </Card>
          </>
          ) },
        ]}
      />
      <AccessiUtente userId={userId} />
      <SessioniUtente userId={userId} />
    </div>
  );
}
