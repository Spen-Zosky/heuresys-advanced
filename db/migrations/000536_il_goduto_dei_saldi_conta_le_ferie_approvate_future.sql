-- ─────────────────────────────────────────────────────────────────────────────
-- 000536 — Il goduto di un saldo conta anche le richieste approvate che non sono
-- ancora presenze.
--
-- ── IL DIFETTO ──────────────────────────────────────────────────────────────
-- All'approvazione di una richiesta di ferie l'API somma i giorni al goduto
-- (`applyUsageToBalance`, `used += giorni`). Ma il seed
-- `db/seeds/storia36/01_attendance_timeoff.sql` (6b), che l'avanzamento
-- riesegue ogni notte, riporta il goduto al CONTEGGIO DELLE PRESENZE: per le ferie
-- future le presenze non esistono ancora, quindi la notte dopo il saldo torna a
-- mostrare più giorni di quelli davvero impegnati. Con il passaggio d'anno
-- (000535) il difetto riguarda proprio le richieste di gennaio, fatte a dicembre.
--
-- ── LA REGOLA, IN UN POSTO SOLO ─────────────────────────────────────────────
--   goduto = giorni di presenza nell'anno con lo stato del tipo
--          + per ogni richiesta APPROVED del tipo che inizia nell'anno e finisce
--            dopo l'ultima presenza registrata del suo tenant: i giorni richiesti MENO le
--            presenze già registrate dentro quella richiesta
-- Così una richiesta non si conta due volte (le sue presenze passate stanno già
-- nel primo addendo) e una richiesta interamente futura conta per intero.
-- La usano il seed 01 (6b) e il controllo C1c(ii) di verify-storia36.sql.
--
-- ⚠ DICHIARATO: una richiesta a cavallo di due anni conta per intero nell'anno
--   in cui inizia (come fa l'API); non è spezzata fra i due.
--
-- ROLLBACK: non scrive dati. Se la funzione si toglie, il seed e il controllo
-- vanno riportati al conteggio delle sole presenze (git revert).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION staging.saldo_goduto(p_user uuid, p_tipo varchar, p_anno int)
RETURNS numeric
LANGUAGE sql STABLE AS $$
  SELECT
    COALESCE((
      SELECT count(*)::numeric FROM sys.sys_attendance a
       WHERE a.attendance_subject_user_id = p_user
         AND extract(year FROM a.attendance_date)::int = p_anno
         AND a.attendance_status = CASE p_tipo
               WHEN 'VACATION' THEN 'VACATION'
               WHEN 'SICK' THEN 'SICK'
               ELSE 'PAID_LEAVE' END), 0)
    + COALESCE((
      SELECT sum(GREATEST(r.request_days_requested - COALESCE((
               SELECT count(*) FROM sys.sys_attendance a2
                WHERE a2.attendance_subject_user_id = r.request_subject_user_id
                  AND a2.attendance_date BETWEEN r.request_start_date AND r.request_end_date
                  AND a2.attendance_status = CASE r.request_leave_type
                        WHEN 'VACATION' THEN 'VACATION'
                        WHEN 'SICK' THEN 'SICK'
                        ELSE 'PAID_LEAVE' END), 0), 0))
        FROM sys.sys_time_off_requests r
       WHERE r.request_subject_user_id = p_user
         AND r.request_status = 'APPROVED'
         AND r.request_leave_type = p_tipo
         AND extract(year FROM r.request_start_date)::int = p_anno
         -- la frontiera e' quella del TENANT della richiesta: usa l'indice (tenant, data) invece
         -- di scorrere le presenze di tutti (misurato: +55 s sul seed 01 con il massimo globale)
         AND r.request_end_date > (SELECT max(a3.attendance_date) FROM sys.sys_attendance a3
                                    WHERE a3.attendance_tenant_id = r.request_tenant_id)), 0)
$$;

COMMENT ON FUNCTION staging.saldo_goduto(uuid, varchar, int) IS
  'Goduto di un saldo (000536): presenze dell''anno + giorni delle richieste approvate non ancora presenze. Usata dal seed storia36 01 (6b) e dal controllo C1c(ii).';
