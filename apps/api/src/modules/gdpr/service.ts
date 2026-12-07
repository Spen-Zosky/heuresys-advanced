/**
 * apps/api/src/modules/gdpr/service.ts
 * D-14 F3/F4 — GDPR tooling business logic.
 *
 * Scope model: PLATFORM_ADMIN operates cross-tenant; the tenant grantees of
 * gdpr:* (DPO from 000423, HRMS_MANAGER without gdpr:erase) only within their
 * own tenant — the SUBJECT user must belong to the actor's tenant (I5 via
 * service guard). TENANT_ADMIN keeps gdpr:read only: 000560 retires
 * gdpr:export and gdpr:erase (ADR-0067, technical mandate).
 * Self-service (ME surface) calls exportForSubject with the actor as subject.
 *
 * Erasure guards: an ACTIVE subject cannot be erased (contract basis prevails
 * while employed — deactivate first); erasure runs in ONE transaction and is
 * logged in sys_gdpr_requests (Art. 5(2) accountability), like every export
 * and retention run.
 */
import { pool, withTransaction } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { haMandatoGdpr, puoAmministrareUtenzaDi } from "../../lib/scope/mandati.js";
import type { RoleCode } from "../../config/constants.js";
import { listRoleGrantsForUser } from "../users/repository.js";
import { ForbiddenError, NotFoundError, ConflictError } from "../../errors/index.js";
import * as repo from "./repository.js";
import { classificazioneDi } from "../faldone/classi.js";
import { testiFaldone } from "../faldone/inglese.js";
import type {
  FaldoneLingua,
  GdprDataMapResponse,
  GdprExportBundle,
  GdprErasureReport,
  GdprRetentionReport,
} from "@heuresys/shared";

interface SubjectRow {
  user_id: string;
  user_tenant_id: string | null;
  user_email: string;
  user_status: string;
}

async function findSubject(userId: string): Promise<SubjectRow | null> {
  const res = await pool.query<SubjectRow>(
    `SELECT user_id, user_tenant_id, user_email, user_status FROM sys.sys_users WHERE user_id = $1`,
    [userId],
  );
  return res.rows[0] ?? null;
}

/** Tenant guard: non-platform actors only reach subjects of their own tenant. */
function assertTenantScope(actor: ActorContext, subject: SubjectRow): void {
  if (haMandatoGdpr(actor)) return;
  if (!actor.tenantId || subject.user_tenant_id !== actor.tenantId) {
    throw new ForbiddenError("Subject is outside your tenant", "TENANT_SCOPE_VIOLATION");
  }
}

export const gdprService = {
  /**
   * La mappa, con il titolo leggibile di ogni tabella (giro forense K34): la pagina mostrava solo
   * il nome fisico. Il titolo viene dal catalogo del Faldone, che è già la fonte dei nomi delle
   * tabelle che parlano di una persona, in italiano e in inglese: qui non se ne scrive un secondo.
   */
  async dataMap(_actor: ActorContext, lingua?: FaldoneLingua): Promise<GdprDataMapResponse> {
    const tt = testiFaldone(lingua ?? "it");
    const voci = await repo.listDataMap(pool);
    return {
      items: voci.map((v) => {
        const c = classificazioneDi(`${v.tableSchema}.${v.tableName}`);
        return { ...v, title: c ? tt.titolo(c.titolo) : null };
      }),
    };
  },

  /**
   * Il registro delle richieste dell'interessato, in lettura. Le richieste si
   * scrivevano e non si potevano rileggere: un registro di accountability che
   * nessuno può consultare non dimostra la conformità a nessuno.
   */
  async listRequests(
    actor: ActorContext,
    query: {
      subjectUserId?: string | undefined;
      type?: string | undefined;
      status?: string | undefined;
      limit: number;
      offset: number;
    },
  ) {
    if (!actor.tenantId) {
      throw new ForbiddenError("Tenant context required", "TENANT_ID_REQUIRED");
    }
    return repo.listGdprRequests(pool, actor.tenantId, query);
  },

  /** Art. 15/20 export — used by the admin surface AND the ME self-service
   *  surface (subjectUserId = actor.userId in that case). */
  async exportSubject(actor: ActorContext, subjectUserId: string): Promise<GdprExportBundle> {
    const subject = await findSubject(subjectUserId);
    if (!subject) throw new NotFoundError("User");
    assertTenantScope(actor, subject);

    const entries = await repo.listDataMap(pool);
    await repo.verifyDataMap(pool, entries);
    const tables = await repo.exportSubjectData(pool, entries, subjectUserId);

    const bundle: GdprExportBundle = {
      generatedAt: new Date().toISOString(),
      subject: {
        userId: subject.user_id,
        tenantId: subject.user_tenant_id,
        email: subject.user_email,
      },
      tables,
    };

    // Accountability: log counts only, never the data itself.
    const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.rowCount]));
    await repo.logGdprRequest(pool, {
      tenantId: subject.user_tenant_id,
      subjectUserId: subject.user_id,
      type: "EXPORT",
      status: "COMPLETED",
      requestedBy: actor.userId,
      report: { tables: counts },
    });
    return bundle;
  },

  /** Art. 17 erasure with legal-hold, transactional, dry-run first-class. */
  async eraseSubject(actor: ActorContext, subjectUserId: string, dryRun: boolean): Promise<GdprErasureReport> {
    const subject = await findSubject(subjectUserId);
    if (!subject) throw new NotFoundError("User");
    assertTenantScope(actor, subject);
    if (subject.user_status === "ACTIVE") {
      throw new ConflictError(
        "Subject is ACTIVE — the employment contract basis prevails; deactivate the user first",
        "SUBJECT_STILL_ACTIVE",
      );
    }
    if (subject.user_id === actor.userId) {
      throw new ConflictError("Refusing to erase the requesting actor", "SELF_ERASURE");
    }
    // Stessa regola di users/service.ts (PR #641): l'utenza di chi porta un ruolo pari o superiore non si
    // cancella da qui; un mandato si toglie prima con l'atto deciso da un secondo titolare (ADR-0050 D4).
    const ruoliSoggetto = (await listRoleGrantsForUser(pool, subject.user_id)).map((g) => g.roleCode as RoleCode);
    if (!puoAmministrareUtenzaDi(actor, ruoliSoggetto)) {
      throw new ForbiddenError(
        "The account of a holder of an equal or higher role cannot be erased here; withdraw the mandate with a mandate act first",
        "TARGET_RANK_FORBIDDEN",
      );
    }

    const entries = await repo.listDataMap(pool);
    await repo.verifyDataMap(pool, entries);

    const report = await withTransaction(async (client) => {
      // the root sys_users entry is handled apart (ANONYMIZE), everything else per strategy
      const nonRoot = entries.filter((e) => e.tableName !== "sys_users");
      const tables = await repo.eraseSubjectData(client, nonRoot, subjectUserId, dryRun);
      if (!dryRun) await repo.anonymizeRootUser(client, subjectUserId);
      const out: GdprErasureReport = {
        subjectUserId,
        dryRun,
        executedAt: new Date().toISOString(),
        tables,
        anonymizedRoot: !dryRun,
      };
      await repo.logGdprRequest(client, {
        tenantId: subject.user_tenant_id,
        subjectUserId,
        type: "ERASURE",
        status: dryRun ? "DRY_RUN" : "COMPLETED",
        requestedBy: actor.userId,
        report: {
          tables: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, { s: v.strategy, n: v.affectedRows }])),
        },
      });
      return out;
    });
    return report;
  },

  /** F4 retention sweep over every registry window (platform-wide data). */
  async runRetention(actor: ActorContext, dryRun: boolean): Promise<GdprRetentionReport> {
    // Retention deletes across ALL tenants' rows — platform-level operation.
    if (!haMandatoGdpr(actor)) {
      throw new ForbiddenError("Retention sweep is platform-level", "PLATFORM_ONLY");
    }
    const entries = await repo.listDataMap(pool);
    await repo.verifyDataMap(pool, entries);
    const tables = await withTransaction(async (client) => repo.runRetention(client, entries, dryRun));
    const report: GdprRetentionReport = {
      dryRun,
      executedAt: new Date().toISOString(),
      tables,
    };
    await repo.logGdprRequest(pool, {
      tenantId: null,
      subjectUserId: null,
      type: "RETENTION_RUN",
      status: dryRun ? "DRY_RUN" : "COMPLETED",
      requestedBy: actor.userId,
      report: { tables: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.affectedRows])) },
    });
    return report;
  },
};
