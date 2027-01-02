/**
 * apps/api/src/modules/dashboard/blocchi.ts — #142 F3b: i dati dentro le viste.
 *
 * F2 ha modellato le otto famiglie e le loro 27 viste; F3a ha consegnato il catalogo, dove
 * ogni vista esce già con la propria **modalità** (`open` / `masked` / `denied`). Qui la
 * granularità smette di essere un modello e diventa una query: ogni vista `open` porta il
 * proprio contenuto reale, letto dal database di produzione.
 *
 * COSA NON FA QUESTO FILE, e va detto perché è il difetto che F3a ha già pagato una volta:
 * **non decide chi vede cosa**. La modalità è già decisa da `modalitaDellaVista` (matrix.ts),
 * unica fonte, e il service riempie SOLO le viste `open`. Un fornitore qui dentro non
 * conosce M1, non conosce i domini e non deve conoscerli: se lo facesse, ci sarebbero due
 * posti dove si decide una mascheratura, e il giorno in cui divergono vince quello sbagliato.
 *
 * IL PERIMETRO — un solo oggetto, tre casi, nessuna eccezione sparsa:
 *  · `platform`  → cross-tenant (`tenantId` nullo): lo apre solo il permesso di famiglia
 *  · `self`      → il solo `userId` dell'attore: è il pavimento universale (I17)
 *  · tutte le altre → il tenant dell'attore, ristretto alle `unitaDelPerimetro` quando
 *    l'attore governa una catena invece dell'intera azienda (I19: la catena, e niente
 *    delle catene sorelle). Perimetro vuoto = l'intero tenant, non «niente».
 *
 * I valori di stato usati nei filtri sono stati MISURATI sul database il 2026-08-19, non
 * ricordati: assegnazioni `ACTIVE`/`ENDED` · valutazioni `COMPLETED` · formazione
 * `ASSIGNED`/`IN_PROGRESS`/`COMPLETED` · approvazioni `PENDING`/`APPROVED`/`APPLIED`/`REJECTED`
 * · permessi `PENDING`/`APPROVED` · buste paga **minuscole** (`paid`/`available`).
 */

import type { DashboardBlockContent } from "@heuresys/shared";
import type { DbConnector } from "./repository.js";
import { soloPersone } from "../../lib/scope/persone.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

/** Il perimetro su cui un fornitore calcola il proprio contenuto. */
export interface PerimetroBlocchi {
  /** `null` = cross-tenant: solo la famiglia `platform` lo riceve. */
  tenantId: string | null;
  /** L'attore, per le viste self-service. */
  userId: string;
  /** Le unità organizzative che l'attore governa. Vuoto = l'intero tenant. */
  unitaDelPerimetro: string[];
}

type Fornitore = (q: DbConnector, p: PerimetroBlocchi) => Promise<DashboardBlockContent>;

/* ------------------------------------------------------------------ *
 * Aiutanti — un solo posto per le forme che si ripetono
 * ------------------------------------------------------------------ */

const contatori = (
  c: Array<{ key: string; label: string; value: number }>,
): DashboardBlockContent => ({ kind: "counters", counters: c });

const serie = (p: Array<{ bucket: string; value: number }>): DashboardBlockContent => ({
  kind: "series",
  points: p,
});

const elenco = (
  r: Array<{ id: string; label: string; detail: string | null; value: number | null; kind?: string; subject?: string; occurredAt?: string }>,
): DashboardBlockContent => ({ kind: "list", rows: r });

const n = (v: unknown): number => Number(v ?? 0);
const s = (v: unknown): string => String(v ?? "");
const sn = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/**
 * Il filtro di perimetro, in una forma sola. `$1` = tenant (nullo → tutti), `$2` = unità
 * (vuoto → tutte). Passarli sempre entrambi, anche quando una query ne usa uno solo, tiene
 * la posizione dei parametri stabile e le query leggibili una accanto all'altra.
 */
const P = (p: PerimetroBlocchi): [string | null, string[]] => [p.tenantId, p.unitaDelPerimetro];

/**
 * D9: gli eventi della storia di una persona che non entrano nelle viste «attivita» dei cruscotti
 * di famiglia. Sono retributivi o di valutazione (classi COMPENSATION/EVALUATION): una vista aperta
 * non li mostra mentre l'organico accanto e' trattenuto.
 */
const TIPI_EVENTO_RISERVATI = ["SALARY_CHANGE", "LEVEL_CHANGE", "REVIEW_COMPLETED"];

/** Il tipo di evento in italiano: il codice interno non si mostra (R4). */
const ETICHETTA_EVENTO: Record<string, string> = {
  COURSE_COMPLETED: "Corso completato",
  CERTIFICATION_EARNED: "Certificazione ottenuta",
  HIRE: "Assunzione",
  SALARY_CHANGE: "Variazione retributiva",
  LEVEL_CHANGE: "Cambio di livello",
  REVIEW_COMPLETED: "Valutazione conclusa",
};
const etichettaEvento = (tipo: unknown): string => ETICHETTA_EVENTO[s(tipo)] ?? "Evento";

/**
 * C14 (giro qa-web 18/11): la frase dell'evento comincia già col suo tipo («Corso completato: …»,
 * «Assunto come …»), e la colonna «Tipo» la ripeteva. Il tipo si aggiunge solo se la frase non lo dice:
 * si confrontano le prime cinque lettere della prima parola, senza maiuscole.
 */
export const tipoRipetuto = (frase: unknown, tipo: unknown): boolean => {
  const radice = (t: string): string => t.trim().split(/\s+/)[0]?.toLowerCase().slice(0, 5) ?? "";
  const a = radice(s(frase));
  return a !== "" && a === radice(etichettaEvento(tipo));
};

/**
 * C22 (giro qa-web 18/11, G-RENDER): la frase di un evento della storia («Corso completato: …») e'
 * un testo scritto in italiano e salvato nel dato: in una pagina inglese restava italiano. L'API non
 * compone frasi per chi guarda: restituisce il tipo e il soggetto, e il web compone la frase con i18n
 * nella lingua della persona (come `dashboard.activityKind`). Il soggetto e' cio' che segue il
 * prefisso noto del tipo; se la frase non comincia col prefisso, non si inventa niente e la riga
 * resta com'e'.
 */
const PREFISSI_EVENTO: Record<string, string> = {
  COURSE_COMPLETED: "Corso completato: ",
  CERTIFICATION_EARNED: "Certificazione conseguita: ",
  HIRE: "Assunto come ",
};
export const parametriEvento = (tipo: unknown, frase: unknown): { kind: string; subject: string } | null => {
  const prefisso = PREFISSI_EVENTO[s(tipo)];
  const testo = s(frase);
  if (!prefisso || !testo.startsWith(prefisso)) return null;
  const subject = testo.slice(prefisso.length).trim();
  return subject === "" ? null : { kind: s(tipo), subject };
};

/** Una riga di evento: tipo e soggetto per il web, e la frase intera come ripiego. */
const rigaEvento = (x: { id: unknown; label: unknown; tipo: unknown; occorso?: unknown; giorno?: unknown }, detail: string | null) => {
  const p = parametriEvento(x.tipo, x.label);
  return {
    id: s(x.id),
    label: s(x.label),
    detail,
    value: null,
    ...(p ? { kind: p.kind, subject: p.subject } : {}),
    ...(x.giorno ? { occurredAt: s(x.giorno) } : {}),
  };
};

/** Le unità del perimetro, espanse alla discendenza: I19 vuole la catena, non il solo livello. */
const CTE_UNITA = `
  WITH RECURSIVE perimetro AS (
    SELECT u.organization_unit_id
      FROM sys.sys_organization_units u
     WHERE (cardinality($2::uuid[]) = 0 OR u.organization_unit_id = ANY($2::uuid[]))
       AND ($1::uuid IS NULL OR u.organization_unit_tenant_id = $1::uuid)
     UNION
    SELECT f.organization_unit_id
      FROM sys.sys_organization_units f
      JOIN perimetro p ON f.organization_unit_parent_id = p.organization_unit_id
  )`;

/* ------------------------------------------------------------------ *
 * AZIENDA (company) — 4 viste
 * ------------------------------------------------------------------ */

/**
 * D5: «Rapporti conclusi» sono le persone che nel perimetro hanno avuto un rapporto e oggi non ne
 * hanno nessuno attivo. Una persona con un'assegnazione conclusa e una attiva (un cambio di
 * posizione) NON e' un rapporto concluso: il conteggio per stato di assegnazione dava 140 uscite
 * dove nessuno era uscito. Le utenze di servizio non sono persone (D1).
 */
const companyHeadcount: Fornitore = async (q, p) => {
  const r = await q.query<{ attivi: string; cessati: string; posizioni: string; unita: string }>(
    `${CTE_UNITA}
     SELECT
       (SELECT count(DISTINCT a.user_position_assignment_user_id)
          FROM sys.sys_user_position_assignments a
          JOIN sys.sys_users su ON su.user_id = a.user_position_assignment_user_id
          JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
         WHERE a.user_position_assignment_status = 'ACTIVE'
           AND ${soloPersone("su")}
           AND pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)) AS attivi,
       (SELECT count(DISTINCT a.user_position_assignment_user_id)
          FROM sys.sys_user_position_assignments a
          JOIN sys.sys_users su ON su.user_id = a.user_position_assignment_user_id
          JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
         WHERE a.user_position_assignment_status = 'ENDED'
           AND ${soloPersone("su")}
           AND pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
           AND NOT EXISTS (
             SELECT 1 FROM sys.sys_user_position_assignments b
              WHERE b.user_position_assignment_user_id = a.user_position_assignment_user_id
                AND b.user_position_assignment_status = 'ACTIVE')) AS cessati,
       (SELECT count(*) FROM sys.sys_positions pos
         WHERE pos.position_is_active
           AND pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)) AS posizioni,
       (SELECT count(*) FROM perimetro) AS unita`,
    P(p),
  );
  const x = r.rows[0];
  return contatori([
    { key: "attivi", label: "Persone in servizio", value: n(x?.attivi) },
    { key: "cessati", label: "Rapporti conclusi", value: n(x?.cessati) },
    { key: "posizioni", label: "Posizioni attive", value: n(x?.posizioni) },
    { key: "unita", label: "Unità organizzative", value: n(x?.unita) },
  ]);
};

/**
 * D5: l'andamento dell'organico e' l'organico a fine mese (le persone in servizio quel giorno),
 * non il numero di assegnazioni iniziate: un cambio di posizione non e' un'assunzione, e il
 * consolidamento di agosto 2026 (135 nuove assegnazioni) non e' un picco di persone. Il rapporto
 * di una persona va dalla sua prima assegnazione alla fine dell'ultima, se non ne ha una attiva.
 */
const companyAndamentoOrganico: Fornitore = async (q, p) => {
  const r = await q.query<{ bucket: string; value: string }>(
    `${CTE_UNITA},
     rapporti AS (
       SELECT a.user_position_assignment_user_id AS uid,
              min(a.user_position_assignment_start_date) AS dal,
              CASE WHEN bool_or(a.user_position_assignment_status = 'ACTIVE') THEN NULL
                   ELSE coalesce(max(a.user_position_assignment_end_date), max(a.user_position_assignment_start_date))
              END AS al
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users su ON su.user_id = a.user_position_assignment_user_id
         JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
        WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
          AND a.user_position_assignment_start_date IS NOT NULL
          AND ${soloPersone("su")}
        GROUP BY 1
     ),
     mesi AS (
       SELECT to_char(m, 'YYYY-MM') AS bucket,
              least((m + INTERVAL '1 month' - INTERVAL '1 day')::date, ${OGGI_A_ROMA_SQL}) AS fine
         FROM generate_series(date_trunc('month', ${OGGI_A_ROMA_SQL}) - INTERVAL '23 months',
                              date_trunc('month', ${OGGI_A_ROMA_SQL}), INTERVAL '1 month') AS m
     )
     SELECT mesi.bucket, count(r.uid) AS value
       FROM mesi
       LEFT JOIN rapporti r ON r.dal <= mesi.fine AND (r.al IS NULL OR r.al >= mesi.fine)
      GROUP BY 1 ORDER BY 1`,
    P(p),
  );
  return serie(r.rows.map((x) => ({ bucket: s(x.bucket), value: n(x.value) })));
};

const companyCoperturaCompetenze: Fornitore = async (q, p) => {
  // ⚠ `user_skill_proficiency` è **varchar**, non un numero: RD-08 vuole i campi categorici
  // come `varchar + CHECK`, mai un ENUM né una scala numerica. La prima stesura ne faceva la
  // media e il database ha risposto «function avg(character varying) does not exist» — un
  // errore che nessun typecheck poteva vedere, perché il tipo vive nello schema, non nel TS.
  // La copertura si misura quindi contando le PERSONE, e il livello prevalente si nomina.
  const r = await q.query<{ id: string; label: string; detail: string; value: string }>(
    `${CTE_UNITA}
     SELECT sk.skill_id::text AS id, sk.skill_name AS label,
            mode() WITHIN GROUP (ORDER BY us.user_skill_proficiency) AS detail,
            count(DISTINCT us.user_skill_user_id) AS value
       FROM sys.sys_user_skills us
       JOIN sys.sys_skills sk ON sk.skill_id = us.user_skill_skill_id
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = us.user_skill_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
      GROUP BY 1, 2 ORDER BY count(DISTINCT us.user_skill_user_id) DESC, 2 LIMIT 15`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({
      id: s(x.id),
      label: s(x.label),
      detail: `livello prevalente: ${s(x.detail)}`,
      value: n(x.value),
    })),
  );
};

const companyAndamentoValutazioni: Fornitore = async (q, p) => {
  const r = await q.query<{ bucket: string; value: string }>(
    `${CTE_UNITA}
     SELECT to_char(date_trunc('quarter', av.assessment_period_end), 'YYYY-"Q"Q') AS bucket,
            count(*) AS value
       FROM sys.sys_assessments av
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = av.assessment_subject_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
        AND av.assessment_period_end IS NOT NULL
      GROUP BY 1 ORDER BY 1`,
    P(p),
  );
  return serie(r.rows.map((x) => ({ bucket: s(x.bucket), value: n(x.value) })));
};

/* ------------------------------------------------------------------ *
 * PROCESSI (process) — 3 viste
 * ------------------------------------------------------------------ */

/**
 * V3 del piano processi e progetti (2026-11-20). «Processi attivi» sono i processi del tenant al
 * primo livello (sys_tenant_processes, 000498): per RTL i 21 processi unici. Prima la vista contava i
 * processi del modello, che sono un altro oggetto (il catalogo da cui il tenant parte, 23 per RTL), e
 * nessuna pagina li chiamava allo stesso modo. Il dettaglio dice quanti sottoprocessi e quante unita'
 * partecipano; il valore e' il numero di attivita' del processo.
 */
const processProcessiAttivi: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; sotto: string; unita: string; value: string }>(
    `SELECT tp.tenant_process_id::text AS id,
            tp.tenant_process_name AS label,
            (SELECT count(*) FROM sys.sys_tenant_processes c
              WHERE c.tenant_process_parent_id = tp.tenant_process_id AND c.tenant_process_is_active) AS sotto,
            (SELECT count(DISTINCT oup.org_unit_process_org_unit_id) FROM sys.sys_organization_unit_processes oup
              WHERE oup.org_unit_process_tenant_process_id = tp.tenant_process_id) AS unita,
            (SELECT count(*) FROM sys.sys_tenant_process_steps st
               JOIN sys.sys_tenant_processes x ON x.tenant_process_id = st.tenant_process_step_process_id
              WHERE x.tenant_process_id = tp.tenant_process_id
                 OR (x.tenant_process_parent_id = tp.tenant_process_id AND x.tenant_process_is_active)) AS value
       FROM sys.sys_tenant_processes tp
      WHERE ($1::uuid IS NULL OR tp.tenant_process_tenant_id = $1::uuid)
        AND tp.tenant_process_level = 1 AND tp.tenant_process_is_active
      ORDER BY tp.tenant_process_name`,
    [p.tenantId],
  );
  const plurale = (k: number, uno: string, molti: string): string => `${k} ${k === 1 ? uno : molti}`;
  return elenco(
    r.rows.map((x) => ({
      id: s(x.id),
      label: s(x.label),
      detail: `${plurale(n(x.sotto), "sottoprocesso", "sottoprocessi")} · ${plurale(n(x.unita), "unità", "unità")}`,
      value: n(x.value),
    })),
  );
};

/**
 * V3: la vista «Attivita' dei processi» mostra le attivita' vere dei processi (sys_tenant_process_steps),
 * in ordine di processo e di passo, con chi le esegue. Prima si chiamava «Attivita' recenti» e mostrava
 * gli eventi della storia delle persone (corsi, assunzioni): un altro oggetto con lo stesso nome, la
 * confusione segnalata da Enzo il 2026-11-18. Il codice della vista resta `attivita-recenti` perche' e'
 * la chiave delle classi di dato (000316); cambia il nome mostrato. Per un perimetro ristretto si vedono
 * le attivita' delle sole unita' del perimetro. L'elenco e' intero: niente troncamento silenzioso (R5).
 */
const processAttivitaRecenti: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; processo: string; esecutore: string | null }>(
    `SELECT st.tenant_process_step_id::text AS id,
            st.tenant_process_step_name AS label,
            tp.tenant_process_name AS processo,
            coalesce(ou.organization_unit_name, pos.position_title, jr.job_role_name, st.tenant_process_step_executor_text) AS esecutore
       FROM sys.sys_tenant_process_steps st
       JOIN sys.sys_tenant_processes tp ON tp.tenant_process_id = st.tenant_process_step_process_id
       LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = st.tenant_process_step_org_unit_id
       LEFT JOIN sys.sys_positions pos ON pos.position_id = st.tenant_process_step_executor_position_id
       LEFT JOIN sys.sys_job_roles jr ON jr.job_role_id = st.tenant_process_step_executor_job_role_id
      WHERE ($1::uuid IS NULL OR st.tenant_process_step_tenant_id = $1::uuid)
        AND tp.tenant_process_is_active
        AND (cardinality($2::uuid[]) = 0 OR st.tenant_process_step_org_unit_id = ANY($2::uuid[]))
      ORDER BY tp.tenant_process_name, st.tenant_process_step_ordinal`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({
      id: s(x.id),
      label: s(x.label),
      detail: x.esecutore ? `${s(x.processo)} · ${s(x.esecutore)}` : s(x.processo),
      value: null,
    })),
  );
};

/**
 * D10: la vista si chiama «in coda», quindi mostra le richieste in attesa di una decisione. Prima
 * raggruppava ogni stato e la coda risultava piena di richieste gia' concluse (578 applicate,
 * 138 approvate, 25 respinte, nessuna in attesa). Se non ce n'e' nessuna lo dice con uno zero.
 */
const processApprovazioniInCoda: Fornitore = async (q, p) => {
  const r = await q.query<{ value: string }>(
    `SELECT count(*) AS value
       FROM sys.sys_approval_requests
      WHERE ($1::uuid IS NULL OR approval_request_tenant_id = $1::uuid)
        AND approval_request_status = 'PENDING'`,
    [p.tenantId],
  );
  return contatori([{ key: "pending", label: "In attesa di una decisione", value: n(r.rows[0]?.value) }]);
};

/* ------------------------------------------------------------------ *
 * ORGANIZZAZIONE (org) — 3 viste
 * ------------------------------------------------------------------ */

const orgStrutturaUnita: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; detail: string; value: string }>(
    `${CTE_UNITA}
     SELECT u.organization_unit_id::text AS id,
            u.organization_unit_name AS label,
            u.organization_unit_type AS detail,
            (SELECT count(*) FROM sys.sys_positions pos
              WHERE pos.position_organization_unit_id = u.organization_unit_id
                AND pos.position_is_active) AS value
       FROM sys.sys_organization_units u
      WHERE u.organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
        AND u.organization_unit_is_active
      ORDER BY 4 DESC, 2 LIMIT 30`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({
      id: s(x.id),
      label: s(x.label),
      detail: s(x.detail),
      value: n(x.value),
    })),
  );
};

const orgPosizioniScoperte: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; detail: string }>(
    `${CTE_UNITA}
     SELECT pos.position_id::text AS id, pos.position_title AS label,
            u.organization_unit_name AS detail
       FROM sys.sys_positions pos
       JOIN sys.sys_organization_units u ON u.organization_unit_id = pos.position_organization_unit_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
        AND pos.position_is_active
        AND NOT EXISTS (
          SELECT 1 FROM sys.sys_user_position_assignments a
           WHERE a.user_position_assignment_position_id = pos.position_id
             AND a.user_position_assignment_status = 'ACTIVE')
      ORDER BY 3, 2 LIMIT 30`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({ id: s(x.id), label: s(x.label), detail: s(x.detail), value: null })),
  );
};

const orgCatenaDiRiporto: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; detail: string; value: string }>(
    `${CTE_UNITA}
     SELECT u.organization_unit_id::text AS id,
            u.organization_unit_name AS label,
            -- R1: la persona si scrive «Cognome, Nome».
            coalesce(nullif(concat_ws(', ', nullif(m.user_last_name, ''), nullif(m.user_first_name, '')), ''), m.user_display_name, '(nessun responsabile)') AS detail,
            (SELECT count(*) FROM sys.sys_organization_units f
              WHERE f.organization_unit_parent_id = u.organization_unit_id) AS value
       FROM sys.sys_organization_units u
       LEFT JOIN sys.sys_users m ON m.user_id = u.organization_unit_manager_user_id
      WHERE u.organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
        AND u.organization_unit_is_active
      ORDER BY 4 DESC, 2 LIMIT 30`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({
      id: s(x.id),
      label: s(x.label),
      detail: s(x.detail),
      value: n(x.value),
    })),
  );
};

/* ------------------------------------------------------------------ *
 * FILIALE (branch) — 3 viste. Il perimetro è lo stesso, ristretto al tipo BRANCH.
 * ------------------------------------------------------------------ */

const CTE_FILIALI = `
  WITH RECURSIVE perimetro AS (
    SELECT u.organization_unit_id
      FROM sys.sys_organization_units u
     WHERE (cardinality($2::uuid[]) = 0 OR u.organization_unit_id = ANY($2::uuid[]))
       AND ($1::uuid IS NULL OR u.organization_unit_tenant_id = $1::uuid)
     UNION
    SELECT f.organization_unit_id
      FROM sys.sys_organization_units f
      JOIN perimetro p ON f.organization_unit_parent_id = p.organization_unit_id
  ),
  filiali AS (
    SELECT u.organization_unit_id, u.organization_unit_name
      FROM sys.sys_organization_units u
     WHERE u.organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
       AND u.organization_unit_type = 'BRANCH'
  )`;

const branchOrganico: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; value: string }>(
    `${CTE_FILIALI}
     SELECT f.organization_unit_id::text AS id, f.organization_unit_name AS label,
            count(DISTINCT a.user_position_assignment_user_id) AS value
       FROM filiali f
       LEFT JOIN sys.sys_positions pos ON pos.position_organization_unit_id = f.organization_unit_id
       LEFT JOIN sys.sys_user_position_assignments a
              ON a.user_position_assignment_position_id = pos.position_id
             AND a.user_position_assignment_status = 'ACTIVE'
             AND EXISTS (SELECT 1 FROM sys.sys_users su
                          WHERE su.user_id = a.user_position_assignment_user_id AND ${soloPersone("su")})
      GROUP BY 1, 2 ORDER BY 3 DESC, 2`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({ id: s(x.id), label: s(x.label), detail: null, value: n(x.value) })),
  );
};

const branchAttivita: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; detail: string; giorno: string }>(
    `${CTE_FILIALI}
     SELECT e.user_timeline_event_id::text AS id,
            e.user_timeline_event_summary AS label,
            e.user_timeline_event_type AS detail,
            to_char(e.user_timeline_event_occurred_at, 'YYYY-MM-DD') AS giorno
       FROM sys.sys_user_timeline_events e
       JOIN sys.sys_users su ON su.user_id = e.user_timeline_event_user_id
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = e.user_timeline_event_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM filiali)
        AND ${soloPersone("su")}
        AND e.user_timeline_event_type <> ALL($3::text[])
      ORDER BY e.user_timeline_event_occurred_at DESC NULLS LAST LIMIT 15`,
    [...P(p), TIPI_EVENTO_RISERVATI],
  );
  return elenco(
    r.rows.map((x) => rigaEvento(
      { id: x.id, label: x.label, tipo: x.detail, giorno: x.giorno },
      tipoRipetuto(x.label, x.detail) ? null : etichettaEvento(x.detail),
    )),
  );
};

const branchCompetenze: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; value: string }>(
    `${CTE_FILIALI}
     SELECT sk.skill_id::text AS id, sk.skill_name AS label,
            count(DISTINCT us.user_skill_user_id) AS value
       FROM sys.sys_user_skills us
       JOIN sys.sys_skills sk ON sk.skill_id = us.user_skill_skill_id
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = us.user_skill_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM filiali)
      GROUP BY 1, 2 ORDER BY 3 DESC, 2 LIMIT 15`,
    P(p),
  );
  return elenco(
    r.rows.map((x) => ({ id: s(x.id), label: s(x.label), detail: null, value: n(x.value) })),
  );
};

/* ------------------------------------------------------------------ *
 * HR MANAGEMENT (hr) — 5 viste
 * ------------------------------------------------------------------ */

/** D5: le persone in servizio e i rapporti conclusi, con la stessa definizione di «company/headcount». */
const hrOrganico: Fornitore = async (q, p) => {
  const c = await companyHeadcount(q, p);
  if (c.kind !== "counters") return c;
  return contatori(c.counters.filter((x) => x.key === "attivi" || x.key === "cessati"));
};

const hrRetribuzioni: Fornitore = async (q, p) => {
  // B8 (2026-09-09): ordinare per il TESTO del periodo (`ORDER BY 1 DESC`) e' alfabetico,
  // non cronologico — tre periodi scritti in prosa ("September 2025" invece di "2025-09")
  // finivano in cima e spingevano fuori dalla finestra i mesi veri. Si ordina per la DATA
  // reale (`user_pay_slip_period_start`), non per il testo che la descrive: regge anche se
  // un periodo malformato dovesse ricomparire.
  const r = await q.query<{ bucket: string; value: string }>(
    `${CTE_UNITA}
     SELECT ps.user_pay_slip_period AS bucket, count(*) AS value
       FROM sys.sys_user_pay_slips ps
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = ps.user_pay_slip_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
      GROUP BY 1 ORDER BY min(ps.user_pay_slip_period_start) DESC LIMIT 12`,
    P(p),
  );
  return serie(r.rows.map((x) => ({ bucket: s(x.bucket), value: n(x.value) })).reverse());
};

const hrValutazioni: Fornitore = async (q, p) => {
  const r = await q.query<{ stato: string; value: string }>(
    `${CTE_UNITA}
     SELECT av.assessment_status AS stato, count(*) AS value
       FROM sys.sys_assessments av
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = av.assessment_subject_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
      GROUP BY 1 ORDER BY 2 DESC`,
    P(p),
  );
  return contatori(
    r.rows.map((x) => ({ key: s(x.stato).toLowerCase(), label: s(x.stato), value: n(x.value) })),
  );
};

const hrFormazione: Fornitore = async (q, p) => {
  const r = await q.query<{ stato: string; value: string }>(
    `${CTE_UNITA}
     SELECT la.user_learning_assignment_status AS stato, count(*) AS value
       FROM sys.sys_user_learning_assignments la
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = la.user_learning_assignment_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
      GROUP BY 1 ORDER BY 2 DESC`,
    P(p),
  );
  return contatori(
    r.rows.map((x) => ({ key: s(x.stato).toLowerCase(), label: s(x.stato), value: n(x.value) })),
  );
};

const hrAssenze: Fornitore = async (q, p) => {
  const r = await q.query<{ stato: string; tipo: string; value: string }>(
    `${CTE_UNITA}
     SELECT t.request_status AS stato, t.request_leave_type AS tipo, count(*) AS value
       FROM sys.sys_time_off_requests t
       JOIN sys.sys_user_position_assignments a
         ON a.user_position_assignment_user_id = t.request_subject_user_id
        AND a.user_position_assignment_status = 'ACTIVE'
       JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
      WHERE pos.position_organization_unit_id IN (SELECT organization_unit_id FROM perimetro)
      GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 12`,
    P(p),
  );
  return contatori(
    r.rows.map((x) => ({
      key: `${s(x.stato)}:${s(x.tipo)}`.toLowerCase(),
      label: `${s(x.tipo)} — ${s(x.stato)}`,
      value: n(x.value),
    })),
  );
};

/* ------------------------------------------------------------------ *
 * PLATFORM MANAGEMENT (platform) — 3 viste. Cross-tenant per costruzione.
 * ------------------------------------------------------------------ */

const platformSaluteSistema: Fornitore = async (q) => {
  const r = await q.query<{
    tenant_attivi: string; utenti: string; unita: string; posizioni: string; competenze: string;
  }>(
    `SELECT
       (SELECT count(*) FROM sys.sys_tenancies WHERE tenant_status = 'ACTIVE') AS tenant_attivi,
       (SELECT count(*) FROM sys.sys_users u WHERE u.user_status = 'ACTIVE' AND ${soloPersone("u")}) AS utenti,
       (SELECT count(*) FROM sys.sys_organization_units WHERE organization_unit_is_active) AS unita,
       (SELECT count(*) FROM sys.sys_positions WHERE position_is_active) AS posizioni,
       (SELECT count(*) FROM sys.sys_skills) AS competenze`,
  );
  const x = r.rows[0];
  return contatori([
    { key: "tenant", label: "Aziende attive", value: n(x?.tenant_attivi) },
    { key: "utenti", label: "Persone attive", value: n(x?.utenti) },
    { key: "unita", label: "Unità organizzative", value: n(x?.unita) },
    { key: "posizioni", label: "Posizioni attive", value: n(x?.posizioni) },
    { key: "competenze", label: "Competenze a catalogo", value: n(x?.competenze) },
  ]);
};

const platformCredenziali: Fornitore = async (q) => {
  const r = await q.query<{ correnti: string; da_ruotare: string; algoritmi: string }>(
    `SELECT
       count(*) FILTER (WHERE auth_credential_is_current) AS correnti,
       count(*) FILTER (WHERE auth_credential_must_rotate) AS da_ruotare,
       count(DISTINCT auth_credential_algorithm) AS algoritmi
       FROM sys.sys_auth_credentials`,
  );
  const x = r.rows[0];
  return contatori([
    { key: "correnti", label: "Credenziali correnti", value: n(x?.correnti) },
    { key: "da_ruotare", label: "Da ruotare", value: n(x?.da_ruotare) },
    { key: "algoritmi", label: "Algoritmi in uso", value: n(x?.algoritmi) },
  ]);
};

const platformJob: Fornitore = async (q) => {
  const r = await q.query<{ id: string; label: string; detail: string }>(
    `SELECT ir.import_run_id::text AS id,
            -- import_run_wave e' smallint, non testo: senza il cast il coalesce non compila
            -- (misurato, non previsto: la prova live e' uscita 500 proprio su questa riga).
            coalesce(ir.import_run_classification_scope, 'ondata ' || ir.import_run_wave::text, 'corsa') AS label,
            ir.import_run_status || ' · ' || to_char(ir.import_run_started_at, 'DD/MM/YYYY HH24:MI') AS detail
       FROM reference_sync.import_runs ir
      ORDER BY ir.import_run_started_at DESC NULLS LAST LIMIT 15`,
  );
  return elenco(
    r.rows.map((x) => ({ id: s(x.id), label: s(x.label), detail: s(x.detail), value: null })),
  );
};

/* ------------------------------------------------------------------ *
 * TENANT MANAGEMENT (tenant) — 3 viste
 * ------------------------------------------------------------------ */

const tenantConfigurazione: Fornitore = async (q, p) => {
  const r = await q.query<{
    id: string; codice: string; nome: string; stato: string; industry: string; taglia: string;
  }>(
    `SELECT t.tenant_id::text AS id, t.tenant_code AS codice, t.tenant_name AS nome,
            t.tenant_status AS stato, coalesce(ic.industry_name, t.tenant_industry_code, '—') AS industry,
            coalesce(t.tenant_size_band, '—') AS taglia
       FROM sys.sys_tenancies t
       LEFT JOIN sys.sys_industry_codes ic ON ic.industry_code = t.tenant_industry_code
      WHERE ($1::uuid IS NULL OR t.tenant_id = $1::uuid)
      ORDER BY t.tenant_name`,
    [p.tenantId],
  );
  // C1: a video il nome e il settore per nome, la fascia in parole; lo stato lo traduce la pagina.
  const FASCIA: Record<string, string> = { XS: "micro", S: "piccola", M: "media", L: "grande", XL: "molto grande" };
  return elenco(
    r.rows.map((x) => ({
      id: s(x.id),
      label: s(x.nome),
      detail: `${s(x.stato)} · settore ${s(x.industry)} · dimensione ${FASCIA[s(x.taglia)] ?? s(x.taglia)}`,
      value: null,
    })),
  );
};

const tenantBlueprintAdottati: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; detail: string }>(
    `SELECT tb.tenant_blueprint_id::text AS id,
            tb.tenant_blueprint_name AS label,
            tb.tenant_blueprint_status AS detail
       FROM sys.sys_tenant_blueprints tb
      WHERE ($1::uuid IS NULL OR tb.tenant_blueprint_tenant_id = $1::uuid)
      ORDER BY tb.tenant_blueprint_name LIMIT 30`,
    [p.tenantId],
  );
  return elenco(
    r.rows.map((x) => ({ id: s(x.id), label: s(x.label), detail: s(x.detail), value: null })),
  );
};

const tenantUtenti: Fornitore = async (q, p) => {
  const r = await q.query<{ stato: string; value: string }>(
    `SELECT user_status AS stato, count(*) AS value
       FROM sys.sys_users
      WHERE ($1::uuid IS NULL OR user_tenant_id = $1::uuid)
      GROUP BY 1 ORDER BY 2 DESC`,
    [p.tenantId],
  );
  return contatori(
    r.rows.map((x) => ({ key: s(x.stato).toLowerCase(), label: s(x.stato), value: n(x.value) })),
  );
};

/* ------------------------------------------------------------------ *
 * SELF-SERVICE (self) — 3 viste. Perimetro: la sola persona che guarda (I17).
 * ------------------------------------------------------------------ */

const selfProfilo: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; detail: string }>(
    `SELECT u.user_id::text AS id,
            coalesce(nullif(concat_ws(', ', nullif(u.user_last_name, ''), nullif(u.user_first_name, '')), ''), u.user_display_name, u.user_email) AS label,
            coalesce(pos.position_title, '(nessuna posizione attiva)') || ' · ' ||
            coalesce(ou.organization_unit_name, '—') AS detail
       FROM sys.sys_users u
       LEFT JOIN sys.sys_user_position_assignments a
              ON a.user_position_assignment_user_id = u.user_id
             AND a.user_position_assignment_status = 'ACTIVE'
       LEFT JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
       LEFT JOIN sys.sys_organization_units ou
              ON ou.organization_unit_id = pos.position_organization_unit_id
      WHERE u.user_id = $1::uuid`,
    [p.userId],
  );
  return elenco(
    r.rows.map((x) => ({ id: s(x.id), label: s(x.label), detail: sn(x.detail), value: null })),
  );
};

const selfAttivita: Fornitore = async (q, p) => {
  const r = await q.query<{ id: string; label: string; tipo: string; occorso: string; giorno: string }>(
    `SELECT e.user_timeline_event_id::text AS id,
            e.user_timeline_event_summary AS label,
            e.user_timeline_event_type AS tipo,
            to_char(e.user_timeline_event_occurred_at, 'DD/MM/YYYY') AS occorso,
            to_char(e.user_timeline_event_occurred_at, 'YYYY-MM-DD') AS giorno
       FROM sys.sys_user_timeline_events e
      WHERE e.user_timeline_event_user_id = $1::uuid
      ORDER BY e.user_timeline_event_occurred_at DESC NULLS LAST LIMIT 15`,
    [p.userId],
  );
  return elenco(
    r.rows.map((x) => rigaEvento(
      { id: x.id, label: x.label, tipo: x.tipo, giorno: x.giorno },
      tipoRipetuto(x.label, x.tipo) ? s(x.occorso) : `${etichettaEvento(x.tipo)} · ${s(x.occorso)}`,
    )),
  );
};

const selfFormazione: Fornitore = async (q, p) => {
  const r = await q.query<{ stato: string; value: string }>(
    `SELECT user_learning_assignment_status AS stato, count(*) AS value
       FROM sys.sys_user_learning_assignments
      WHERE user_learning_assignment_user_id = $1::uuid
      GROUP BY 1 ORDER BY 2 DESC`,
    [p.userId],
  );
  return contatori(
    r.rows.map((x) => ({ key: s(x.stato).toLowerCase(), label: s(x.stato), value: n(x.value) })),
  );
};

/* ------------------------------------------------------------------ *
 * La mappa. Chiave: `<famiglia>/<vista>`, gli stessi codici che stanno nel database.
 * ------------------------------------------------------------------ */

type Colonne = { label: string; detail?: string; value?: string };
/** Un elenco con le sue intestazioni (R2): la pagina non deve indovinare che cosa misura. */
const conColonne = (f: Fornitore, columns: Colonne): Fornitore => async (q, p) => {
  const c = await f(q, p);
  return c.kind === "list" ? { ...c, columns } : c;
};

export const FORNITORI: Readonly<Record<string, Fornitore>> = Object.freeze({
  "company/headcount": companyHeadcount,
  "company/andamento-organico": companyAndamentoOrganico,
  "company/copertura-competenze": conColonne(companyCoperturaCompetenze, { label: "Competenza", detail: "Livello", value: "Persone" }),
  "company/andamento-valutazioni": companyAndamentoValutazioni,

  "process/processi-attivi": conColonne(processProcessiAttivi, { label: "Processo", detail: "Sottoprocessi e unità", value: "Attività" }),
  "process/attivita-recenti": conColonne(processAttivitaRecenti, { label: "Attività", detail: "Processo ed esecutore" }),
  "process/approvazioni-in-coda": processApprovazioniInCoda,

  "org/struttura-unita": conColonne(orgStrutturaUnita, { label: "Unità", detail: "Tipo", value: "Posizioni attive" }),
  "org/posizioni-scoperte": conColonne(orgPosizioniScoperte, { label: "Posizione scoperta", detail: "Unità" }),
  "org/catena-di-riporto": conColonne(orgCatenaDiRiporto, { label: "Unità", detail: "Responsabile", value: "Unità dipendenti" }),

  "branch/organico-filiale": conColonne(branchOrganico, { label: "Filiale", value: "Persone" }),
  "branch/attivita-filiale": conColonne(branchAttivita, { label: "Attività", detail: "Tipo" }),
  "branch/competenze-filiale": conColonne(branchCompetenze, { label: "Competenza", value: "Persone" }),

  "hr/organico": hrOrganico,
  "hr/retribuzioni": hrRetribuzioni,
  "hr/valutazioni": hrValutazioni,
  "hr/formazione": hrFormazione,
  "hr/assenze": hrAssenze,

  "platform/salute-sistema": platformSaluteSistema,
  "platform/credenziali-e-accessi": platformCredenziali,
  "platform/job-e-corse": conColonne(platformJob, { label: "Corsa", detail: "Stato e inizio" }),

  "tenant/configurazione-tenant": conColonne(tenantConfigurazione, { label: "Tenant", detail: "Stato, settore e dimensione" }),
  "tenant/blueprint-adottati": conColonne(tenantBlueprintAdottati, { label: "Modello di impianto", detail: "Stato" }),
  "tenant/utenti-del-tenant": tenantUtenti,

  "self/il-mio-profilo": conColonne(selfProfilo, { label: "Persona", detail: "Posizione e unità" }),
  "self/le-mie-attivita": conColonne(selfAttivita, { label: "Attività", detail: "Data" }),
  "self/la-mia-formazione": selfFormazione,
});

/** La chiave di un fornitore. Un solo posto che la costruisce, o due la scriverebbero diversa. */
export const chiaveFornitore = (famiglia: string, vista: string): string => `${famiglia}/${vista}`;
