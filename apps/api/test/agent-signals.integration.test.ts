/**
 * apps/api/test/agent-signals.integration.test.ts — ADR-0063, voce F4a (decisione E6 di Enzo):
 * i segnalatori osservano il tenant e segnalano a ciascuno nel suo perimetro, senza cambiare nulla.
 *
 * Gira sulla copia di produzione della CI (dati di RTL); l'isolamento transazionale del file
 * annulla tutto ciò che scrive. Si prova:
 *   - il giro non tocca le tabelle di business (post-condizione sui conteggi);
 *   - ogni segnalazione aperta è nel perimetro (sentinella vuota), la successione non va mai al
 *     titolare, chi ha il mandato HR riceve tutto;
 *   - il secondo giro non ripete niente;
 *   - ciò che non è più vero si chiude RISOLTA;
 *   - la guardia del database rifiuta un destinatario fuori catena, uno senza mandato HR e il titolare;
 *   - la casella di una persona mostra solo le sue segnalazioni;
 *   - l'avviso nella casella si riconosce e si compone nelle due lingue;
 *   - giro 3 (G3-14): i tre segnalatori dell'agenda del Capo HR ghost, l'agenda di al massimo tre cose alla
 *     settimana e l'esito che solo il destinatario registra (uno scarto porta il motivo).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "../src/db/client.js";
import {
  AGENDA_PER_SETTIMANA, SEGNALATORI, giro, lunediDi, ordinaAgenda, stagione,
} from "../src/modules/agent-signals/service.js";
import { agentSignalsService as svc } from "../src/modules/agent-signals/service.js";
import type { AgentSignal } from "@heuresys/shared";
import { messaggioDellAvviso } from "../src/lib/notifications/messaggi.js";

const SENZA_AVVISO = Object.entries(SEGNALATORI).filter(([, c]) => c.avviso === false).map(([k]) => k);
const SOLO_CATENA = Object.entries(SEGNALATORI).filter(([, c]) => !c.to.includes("MANDATO_HR")).map(([k]) => k);

const RTL = "RTL_BANK";
let tenantId = "";

const conteggiBusiness = async (): Promise<Record<string, number>> => {
  const r = await pool.query<Record<string, number>>(
    `SELECT (SELECT count(*) FROM sys.sys_positions)::int AS positions,
            (SELECT count(*) FROM sys.sys_user_position_assignments)::int AS assignments,
            (SELECT count(*) FROM sys.sys_organization_units)::int AS units,
            (SELECT count(*) FROM sys.sys_successor_candidates)::int AS candidates,
            (SELECT count(*) FROM sys.sys_succession_pools)::int AS pools`,
  );
  return r.rows[0]!;
};

const apertePerId = async (): Promise<string[]> =>
  (await pool.query<{ id: string }>(
    `SELECT agent_signal_id::text AS id FROM sys.sys_agent_signals WHERE agent_signal_status = 'APERTA' ORDER BY 1`,
  )).rows.map((r) => r.id);

beforeAll(async () => {
  const t = await pool.query<{ tenant_id: string }>(`SELECT tenant_id FROM sys.sys_tenancies WHERE tenant_code = $1`, [RTL]);
  if (!t.rows[0]) throw new Error("tenant RTL_BANK assente nella copia della CI");
  tenantId = t.rows[0].tenant_id;
});

describe("segnalatori F4a: il giro", () => {
  it("segnala nel perimetro, non tocca le tabelle di business e non ripete", async () => {
    const prima = await conteggiBusiness();
    const gia = new Set(await apertePerId());
    const uno = await giro();
    expect(await conteggiBusiness()).toEqual(prima);
    expect(uno.outOfScope).toBe(0);
    expect(uno.detected).toBeGreaterThan(0);
    expect(uno.opened).toBeGreaterThan(0);
    const senzaAvviso = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_agent_signals
        WHERE agent_signal_status = 'APERTA' AND agent_signal_signaler_code = ANY($1::text[]) AND agent_signal_notification_id IS NULL
          AND agent_signal_first_seen_at >= now() - interval '1 hour'`,
      [SENZA_AVVISO],
    );
    expect(uno.notified).toBe(uno.opened - senzaAvviso.rows[0]!.n);

    // la successione non va mai al titolare della posizione
    const titolari = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_agent_signals s
         JOIN sys.sys_user_position_assignments a
           ON a.user_position_assignment_position_id = s.agent_signal_subject_id
          AND a.user_position_assignment_user_id = s.agent_signal_recipient_user_id
          AND a.user_position_assignment_status = 'ACTIVE'
        WHERE s.agent_signal_status = 'APERTA' AND s.agent_signal_signaler_code IN ('POSIZIONE_CRITICA_SENZA_SUCCESSORE', 'BUCO_A_CATENA')`,
    );
    expect(titolari.rows[0]!.n).toBe(0);
    // una segnalazione su una persona non va mai alla persona stessa
    const aSeStessi = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_agent_signals
        WHERE agent_signal_status = 'APERTA' AND agent_signal_subject_id = agent_signal_recipient_user_id`,
    );
    expect(aSeStessi.rows[0]!.n).toBe(0);

    // ogni segnalazione aperta di un segnalatore con avviso ha il suo avviso, di tipo SYSTEM, che si
    // riconosce; i segnalatori del giro 3 senza avviso (G3-14) stanno solo nell'agenda del Capo HR
    const avvisi = await pool.query<{ subject: string; body: string; type: string }>(
      `SELECT n.notification_subject AS subject, n.notification_body AS body, n.notification_type AS type
         FROM sys.sys_agent_signals s JOIN sys.sys_inbox_notifications n ON n.notification_id = s.agent_signal_notification_id
        WHERE s.agent_signal_status = 'APERTA'`,
    );
    // la copia di produzione porta già le sue segnalazioni aperte: la tabella non si presume vuota,
    // e le nuove sono quelle che il primo giro ha aggiunto
    const nuove = (await apertePerId()).filter((id) => !gia.has(id));
    expect(nuove.length).toBe(uno.opened);
    expect(avvisi.rows.length).toBeGreaterThanOrEqual(uno.opened - senzaAvviso.rows[0]!.n);
    for (const a of avvisi.rows) {
      expect(a.type).toBe("SYSTEM");
      expect(messaggioDellAvviso(a.type, a.subject, a.body)?.code).toMatch(/^AGENT_SIGNAL_/);
    }
    // nessun avviso nato da una segnalazione è orfano per la sentinella: la risorsa è la posizione,
    // non la segnalazione (altrimenti la pulizia 000170 lo cancella al deploy)
    const orfani = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_agent_signals s
         JOIN sys.v_inbox_resource_consistency v ON v.notification_id = s.agent_signal_notification_id`,
    );
    expect(orfani.rows[0]!.n).toBe(0);

    const dopoIlPrimo = await apertePerId();
    const due = await giro();
    expect(due.opened).toBe(0);
    expect(due.notified).toBe(0);
    // «non ripete»: il secondo giro lascia le stesse segnalazioni aperte del primo (la copia di produzione
    // ne porta di sue: non si confrontano i conteggi di «kept», che dipendono da cosa c'era già)
    expect(await apertePerId()).toEqual(dopoIlPrimo);
    expect(due.outOfScope).toBe(0);
  });

  it("chi ha il mandato HR riceve ogni segnalazione del suo tenant che gli spetta, salvo la successione della propria posizione", async () => {
    await giro();
    const r = await pool.query<{ mancanti: number }>(
      `WITH hr AS (
         SELECT DISTINCT u.user_id FROM sys.sys_users u
           JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
           JOIN sys.sys_auth_roles ro ON ro.auth_role_id = ur.user_auth_role_role_id
          WHERE u.user_tenant_id = $1 AND u.user_status = 'ACTIVE'
            AND ro.auth_role_code IN ('HRMS_MANAGER','PEOPLE_MANAGER')
       ), chiavi AS (
         SELECT DISTINCT agent_signal_dedupe_key, agent_signal_subject_id, agent_signal_signaler_code
           FROM sys.sys_agent_signals WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA'
            AND NOT (agent_signal_signaler_code = ANY($2::text[]))
       )
       SELECT count(*)::int AS mancanti FROM chiavi c CROSS JOIN hr
        WHERE NOT EXISTS (SELECT 1 FROM sys.sys_agent_signals s
                           WHERE s.agent_signal_recipient_user_id = hr.user_id
                             AND s.agent_signal_dedupe_key = c.agent_signal_dedupe_key AND s.agent_signal_status = 'APERTA')
          AND NOT (c.agent_signal_signaler_code IN ('POSIZIONE_CRITICA_SENZA_SUCCESSORE', 'BUCO_A_CATENA') AND EXISTS (
                SELECT 1 FROM sys.sys_user_position_assignments a
                 WHERE a.user_position_assignment_position_id = c.agent_signal_subject_id
                   AND a.user_position_assignment_user_id = hr.user_id AND a.user_position_assignment_status = 'ACTIVE'))`,
      [tenantId, SOLO_CATENA],
    );
    expect(r.rows[0]!.mancanti).toBe(0);
    // i segnalatori «solo CATENA» non vanno a chi ha il mandato HR come tale
    const hr = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_agent_signals
        WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA'
          AND agent_signal_signaler_code = ANY($2::text[]) AND agent_signal_recipient_basis = 'MANDATO_HR'`,
      [tenantId, SOLO_CATENA],
    );
    expect(hr.rows[0]!.n).toBe(0);
  });

  it("ciò che non è più vero si chiude RISOLTA al giro dopo", async () => {
    await giro();
    // una segnalazione aperta su una condizione che il segnalatore non trova (chiave finta su un soggetto vero)
    const s = await pool.query<{ position_id: string; user_id: string }>(
      `SELECT s.agent_signal_subject_id AS position_id, s.agent_signal_recipient_user_id AS user_id
         FROM sys.sys_agent_signals s
        WHERE s.agent_signal_tenant_id = $1 AND s.agent_signal_status = 'APERTA' AND s.agent_signal_recipient_basis = 'MANDATO_HR'
          AND s.agent_signal_signaler_code = 'POSIZIONE_SCOPERTA'
        LIMIT 1`,
      [tenantId],
    );
    const riga = s.rows[0] ?? (await pool.query<{ position_id: string; user_id: string }>(
      `SELECT agent_signal_subject_id AS position_id, agent_signal_recipient_user_id AS user_id
         FROM sys.sys_agent_signals WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA'
          AND agent_signal_recipient_basis = 'MANDATO_HR' LIMIT 1`, [tenantId])).rows[0]!;
    const ins = await pool.query<{ id: string }>(
      `INSERT INTO sys.sys_agent_signals (agent_signal_tenant_id, agent_signal_signaler_code, agent_signal_domain,
         agent_signal_subject_type, agent_signal_subject_id, agent_signal_recipient_user_id, agent_signal_recipient_basis,
         agent_signal_severity, agent_signal_dedupe_key, agent_signal_expires_on)
       VALUES ($1, 'AMPIEZZA_DI_CONTROLLO', 'ORGANIZZAZIONE', 'POSITION', $2, $3, 'MANDATO_HR', 'MEDIUM',
               $4, current_date + 30)
       RETURNING agent_signal_id AS id`,
      [tenantId, riga.position_id, riga.user_id, `AMPIEZZA_DI_CONTROLLO:prova-${riga.position_id}`],
    );
    const esito = await giro();
    expect(esito.resolved).toBeGreaterThanOrEqual(1);
    const st = await pool.query<{ status: string; closed: boolean }>(
      `SELECT agent_signal_status AS status, agent_signal_closed_at IS NOT NULL AS closed FROM sys.sys_agent_signals WHERE agent_signal_id = $1`,
      [ins.rows[0]!.id],
    );
    expect(st.rows[0]).toEqual({ status: "RISOLTA", closed: true });
  });
});

describe("segnalatori F4a: la guardia del perimetro nel database (000522)", () => {
  let posizione = "";
  let capo = "";
  let estraneo = "";
  let titolareCritica: { position_id: string; user_id: string } | undefined;

  beforeAll(async () => {
    // una posizione attiva con unità e il capo dell'unità; una persona del tenant che non dirige nessuna unità e non ha mandato HR
    const p = await pool.query<{ position_id: string; manager: string }>(
      `SELECT p.position_id, o.organization_unit_manager_user_id AS manager
         FROM sys.sys_positions p JOIN sys.sys_organization_units o ON o.organization_unit_id = p.position_organization_unit_id
        WHERE p.position_tenant_id = $1 AND p.position_is_active AND o.organization_unit_is_active
          AND o.organization_unit_manager_user_id IS NOT NULL AND o.organization_unit_parent_id IS NOT NULL
        ORDER BY p.position_id LIMIT 1`,
      [tenantId],
    );
    posizione = p.rows[0]!.position_id;
    capo = p.rows[0]!.manager;
    const e = await pool.query<{ user_id: string }>(
      `SELECT u.user_id FROM sys.sys_users u
        WHERE u.user_tenant_id = $1 AND u.user_status = 'ACTIVE'
          AND NOT EXISTS (SELECT 1 FROM sys.sys_organization_units o WHERE o.organization_unit_manager_user_id = u.user_id)
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles ur JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
                           WHERE ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
                             AND r.auth_role_code IN ('HRMS_MANAGER','PEOPLE_MANAGER'))
        ORDER BY u.user_id LIMIT 1`,
      [tenantId],
    );
    estraneo = e.rows[0]!.user_id;
    const c = await pool.query<{ position_id: string; user_id: string }>(
      `SELECT p.position_id, a.user_position_assignment_user_id AS user_id
         FROM sys.sys_positions p JOIN sys.sys_user_position_assignments a
           ON a.user_position_assignment_position_id = p.position_id AND a.user_position_assignment_status = 'ACTIVE'
        WHERE p.position_tenant_id = $1 AND p.position_is_active
          AND EXISTS (SELECT 1 FROM sys.sys_critical_positions r WHERE r.critical_position_position_id = p.position_id)
          AND EXISTS (SELECT 1 FROM sys.sys_organization_units o WHERE o.organization_unit_manager_user_id = a.user_position_assignment_user_id)
        ORDER BY 1 LIMIT 1`,
      [tenantId],
    );
    titolareCritica = c.rows[0];
  });

  const inserisci = (recipient: string, basis: string, signaler = "POSIZIONE_SCOPERTA", subject = posizione) =>
    pool.query(
      `INSERT INTO sys.sys_agent_signals (agent_signal_tenant_id, agent_signal_signaler_code, agent_signal_domain,
         agent_signal_subject_type, agent_signal_subject_id, agent_signal_recipient_user_id, agent_signal_recipient_basis,
         agent_signal_severity, agent_signal_dedupe_key, agent_signal_expires_on)
       VALUES ($1, $2, 'ORGANIZZAZIONE', 'POSITION', $3, $4, $5, 'MEDIUM', $6, current_date + 30)`,
      [tenantId, signaler, subject, recipient, basis, `prova-guardia:${recipient}:${signaler}`],
    );

  it("il capo dell'unità del soggetto è ammesso con CATENA", async () => {
    await expect(inserisci(capo, "CATENA")).resolves.toBeDefined();
  });

  it("una persona fuori catena è rifiutata con CATENA (G3)", async () => {
    await expect(inserisci(estraneo, "CATENA")).rejects.toThrow(/fuori perimetro \(G3/);
  });

  it("una persona senza mandato HR è rifiutata con MANDATO_HR (G3)", async () => {
    await expect(inserisci(estraneo, "MANDATO_HR")).rejects.toThrow(/fuori perimetro \(G3/);
  });

  it("la successione non va al titolare della posizione, nemmeno se ne dirige l'unità (G4)", async () => {
    if (!titolareCritica) return; // la copia della CI non ha una posizione critica il cui titolare dirige un'unità
    await expect(
      inserisci(titolareCritica.user_id, "CATENA", "POSIZIONE_CRITICA_SENZA_SUCCESSORE", titolareCritica.position_id),
    ).rejects.toThrow(/fuori perimetro \(G4/);
  });

  it("niente doppioni: una seconda segnalazione aperta per la stessa persona e la stessa chiave è rifiutata (G5)", async () => {
    await inserisci(capo, "CATENA", "AMPIEZZA_DI_CONTROLLO");
    await expect(inserisci(capo, "CATENA", "AMPIEZZA_DI_CONTROLLO")).rejects.toThrow(/sys_agent_signals_open_uq/);
  });
});

describe("segnalatori F4a: la casella", () => {
  it("ognuno vede solo le sue segnalazioni", async () => {
    await giro();
    const due = await pool.query<{ user_id: string }>(
      `SELECT agent_signal_recipient_user_id AS user_id FROM sys.sys_agent_signals
        WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA'
        GROUP BY 1 ORDER BY count(*) DESC LIMIT 2`,
      [tenantId],
    );
    expect(due.rows.length).toBeGreaterThan(0);
    for (const { user_id } of due.rows) {
      const mie = await svc.mie({ userId: user_id, tenantId, roles: [] }, undefined);
      const attese = await pool.query<{ id: string }>(
        `SELECT agent_signal_id AS id FROM sys.sys_agent_signals WHERE agent_signal_recipient_user_id = $1 AND agent_signal_status = 'APERTA'`,
        [user_id],
      );
      expect(new Set(mie.items.map((i) => i.id))).toEqual(new Set(attese.rows.map((r) => r.id)));
      for (const i of mie.items) {
        if (i.subjectType === "USER") {
          expect(i.subjectPersonName).not.toBeNull();
          expect(i.sourceUrl).toBe(`/users/${i.subjectId}`);
        } else {
          expect(i.positionTitle).not.toBeNull();
          expect(i.sourceUrl).toMatch(/^\/positions\//);
        }
      }
    }
  });
});

describe("giro 3 (G3-14): l'agenda del Capo HR ghost", () => {
  const riga = (id: string, severity: AgentSignal["severity"], domain: string, firstSeenAt: string): AgentSignal => ({
    id, signalerCode: "POSIZIONE_SCOPERTA", domain, severity, status: "APERTA", recipientBasis: "CATENA",
    subjectType: "POSITION", subjectId: id, subjectPersonName: null, positionTitle: null, unitName: null, evidence: {},
    sourceUrl: null, firstSeenAt, lastSeenAt: firstSeenAt, expiresOn: "2027-01-01", closedAt: null,
    outcome: null, outcomeReason: null, outcomeAt: null,
  });

  it("l'ordine: prima la gravità, poi il momento dell'anno, poi la più vecchia", () => {
    const r = [
      riga("00000000-0000-4000-8000-000000000001", "MEDIUM", "ORGANIZZAZIONE", "2026-12-01"),
      riga("00000000-0000-4000-8000-000000000002", "MEDIUM", "TALENTI", "2026-12-05"),
      riga("00000000-0000-4000-8000-000000000003", "HIGH", "COMPETENZE", "2026-12-10"),
      riga("00000000-0000-4000-8000-000000000004", "MEDIUM", "TALENTI", "2026-12-02"),
    ];
    expect(ordinaAgenda(r, "VALUTAZIONE_E_TALENTI").map((x) => x.id.slice(-1))).toEqual(["3", "4", "2", "1"]);
    expect(stagione(new Date("2026-02-10T12:00:00Z"))).toBe("OBIETTIVI");
    expect(stagione(new Date("2026-12-14T12:00:00Z"))).toBe("VALUTAZIONE_E_TALENTI");
    // domenica 13/12 alle 23:30 di Roma è ancora la settimana del 7/12; lunedì 14 alle 00:30 di Roma è quella nuova
    expect(lunediDi(new Date("2026-12-13T22:30:00Z"))).toBe("2026-12-07");
    expect(lunediDi(new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-14");
  });

  it("i tre segnalatori nuovi aprono nel perimetro e non mettono avvisi nella casella", async () => {
    await giro();
    const r = await pool.query<{ code: string; n: number; avvisi: number }>(
      `SELECT agent_signal_signaler_code AS code, count(*)::int AS n,
              count(agent_signal_notification_id)::int AS avvisi
         FROM sys.sys_agent_signals
        WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA' AND agent_signal_signaler_code = ANY($2::text[])
        GROUP BY 1`,
      [tenantId, SENZA_AVVISO],
    );
    for (const x of r.rows) expect(x.avvisi).toBe(0);
    expect(await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM sys.v_agent_signals_fuori_perimetro`)
      .then((x) => x.rows[0]!.n)).toBe(0);
  });

  it("al massimo tre cose alla settimana, e un esito ne occupa una; solo il destinatario lo registra", async () => {
    await giro();
    const chi = await pool.query<{ user_id: string }>(
      `SELECT agent_signal_recipient_user_id AS user_id FROM sys.sys_agent_signals
        WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA' AND agent_signal_outcome IS NULL
        GROUP BY 1 HAVING count(*) > $2 ORDER BY count(*) DESC, 1 LIMIT 1`,
      [tenantId, AGENDA_PER_SETTIMANA],
    );
    if (!chi.rows[0]) return; // la copia della CI non ha nessuno con più di tre segnalazioni aperte
    const actor = { userId: chi.rows[0].user_id, tenantId, roles: [] };
    const prima = await svc.agenda(actor);
    expect(prima.items.length).toBe(AGENDA_PER_SETTIMANA);
    expect(prima.others).toBeGreaterThan(0);

    const primo = prima.items[0]!;
    // un altro non può dare l'esito a una segnalazione che non è sua
    const altro = await pool.query<{ user_id: string }>(
      `SELECT user_id FROM sys.sys_users WHERE user_tenant_id = $1 AND user_status = 'ACTIVE' AND user_id <> $2 ORDER BY 1 LIMIT 1`,
      [tenantId, actor.userId],
    );
    expect(await svc.esito({ userId: altro.rows[0]!.user_id, tenantId, roles: [] }, primo.id, { outcome: "ACCETTATA" })).toBeNull();
    // uno scarto senza motivo lo rifiuta anche il database
    await expect(pool.query(
      `UPDATE sys.sys_agent_signals SET agent_signal_outcome = 'SCARTATA', agent_signal_outcome_at = now() WHERE agent_signal_id = $1`,
      [primo.id],
    )).rejects.toThrow(/sys_agent_signals_outcome_check/);

    const fatto = await svc.esito(actor, primo.id, { outcome: "SCARTATA", reason: "Già in lavorazione con l'HR" });
    expect(fatto?.outcome).toBe("SCARTATA");
    expect(fatto?.outcomeReason).toBe("Già in lavorazione con l'HR");

    const dopo = await svc.agenda(actor);
    expect(dopo.items.length).toBe(AGENDA_PER_SETTIMANA - 1);
    expect(dopo.items.map((i) => i.id)).not.toContain(primo.id);
  });

  it("la guardia: una segnalazione su una persona non va alla persona stessa", async () => {
    const p = await pool.query<{ user_id: string }>(
      `SELECT a.user_position_assignment_user_id AS user_id FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id AND u.user_tenant_id = $1
        WHERE a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_status = 'ACTIVE'
          AND EXISTS (SELECT 1 FROM sys.sys_user_auth_roles ur JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
                       WHERE ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
                         AND r.auth_role_code IN ('HRMS_MANAGER','PEOPLE_MANAGER'))
        ORDER BY 1 LIMIT 1`,
      [tenantId],
    );
    if (!p.rows[0]) return;
    const u = p.rows[0].user_id;
    await expect(pool.query(
      `INSERT INTO sys.sys_agent_signals (agent_signal_tenant_id, agent_signal_signaler_code, agent_signal_domain,
         agent_signal_subject_type, agent_signal_subject_id, agent_signal_recipient_user_id, agent_signal_recipient_basis,
         agent_signal_severity, agent_signal_dedupe_key, agent_signal_expires_on)
       VALUES ($1, 'COMPETENZE_NON_RILEVATE', 'COMPETENZE', 'USER', $2, $2, 'MANDATO_HR', 'MEDIUM', 'prova-se-stessi', current_date + 30)`,
      [tenantId, u],
    )).rejects.toThrow(/fuori perimetro \(G4/);
  });
});
