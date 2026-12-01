-- 000553_interruttore_del_secondo_fattore_per_tenant.sql
-- ADR-0050, emendamento D9 (2026-12-01, richiesta di Enzo): un tenant può dichiarare di non
-- richiedere il secondo fattore al login. Serve ai giri di verifica sul tenant demo (RTL Bank,
-- dati generati), dove si entra con la sola password; per tutti gli altri tenant non cambia
-- niente: il valore predefinito è «richiesto».
--
-- Colonna su sys.sys_tenancies: `tenant_second_factor_required boolean NOT NULL DEFAULT true`.
-- Spenta = il login di quel tenant salta l'intero cancello del secondo fattore (compreso il
-- mandato forte di ADR-0050 D2) e D5 non chiede la conferma recente. I fattori già iscritti, la
-- politica MFA del tenant e le esenzioni restano intatti: riaccendere è un solo UPDATE.
--
-- Idempotente: ADD COLUMN IF NOT EXISTS, nessun dato esistente cambia (tutte le righe a true).
-- Il valore per RTL non sta qui: una migrazione si riapplica a ogni deploy e riaccenderebbe o
-- rispegnerebbe l'interruttore da sola. Si imposta con `db/scripts/secondo-fattore-tenant.sh`.
-- Rollback dichiarato: ALTER TABLE sys.sys_tenancies DROP COLUMN tenant_second_factor_required;

BEGIN;

ALTER TABLE sys.sys_tenancies
  ADD COLUMN IF NOT EXISTS tenant_second_factor_required boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN sys.sys_tenancies.tenant_second_factor_required IS
  'ADR-0050 D9 (mig 000553): false = il login del tenant non chiede il secondo fattore (tenant demo, giri di verifica). Predefinito true.';

COMMIT;
