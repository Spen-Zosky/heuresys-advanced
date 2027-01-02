-- 000549_un_profilo_alla_volta.sql
-- ADR-0066 (2026-12-01): chi ha più ruoli sceglie il profilo con cui lavorare; la sessione porta
-- solo quel ruolo e USER, mai l'unione dei permessi.
--
-- 1) Il profilo vive sulla sessione, cioè sulla famiglia dei token di rinnovo: la riga nasce con
--    il profilo scelto e il rinnovo lo copia sulla riga nuova, dopo aver ricontrollato che la
--    concessione sia ancora attiva (ADR-0066 D3). NULL = la persona ha un solo profilo, oppure
--    la sessione è nata prima di questa migrazione (al rinnovo chi ha più profili riparte dalla
--    scelta).
-- 2) Il registro degli accessi conosce la scelta e il cambio di profilo (ADR-0066 D7). Il
--    vincolo si estende con la guardia di 000103 e 000108: si riscrive solo se manca il tipo
--    nuovo, così una passata successiva non lo riporta mai a un elenco più corto. I due file
--    precedenti hanno guardie sui propri tipi (`LOGIN_MFA_ENROLLMENT_REQUIRED`,
--    `MFA_FACTOR_ENROLLED`), che questo elenco contiene: alla seconda passata restano fermi.
--
-- I motivi di revoca `ROLE_SWITCH` e `ROLE_UNAVAILABLE` stanno in 000005, che riafferma quel
-- vincolo a ogni passata (ADR-0035: si emenda il file che crea l'oggetto).
--
-- Idempotente: ADD COLUMN IF NOT EXISTS, vincolo con guardia.
-- Rollback dichiarato: DROP COLUMN auth_refresh_token_active_role_code; il vincolo dei tipi di
-- evento si riporta all'elenco di 000108 solo se nel registro non ci sono righe dei due tipi
-- nuovi. Nessun dato esistente cambia.

BEGIN;

ALTER TABLE sys.sys_auth_refresh_tokens
  ADD COLUMN IF NOT EXISTS auth_refresh_token_active_role_code varchar(64);

COMMENT ON COLUMN sys.sys_auth_refresh_tokens.auth_refresh_token_active_role_code IS
  'ADR-0066 D3 (mig 000549): il profilo (codice di sys.sys_auth_roles) con cui lavora questa sessione. NULL = un solo profilo, o sessione nata prima di 000549.';

DO $lec$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sys_auth_login_events_type_check'
      AND pg_get_constraintdef(oid) LIKE '%ROLE_SWITCHED%'
  ) THEN
    ALTER TABLE sys.sys_auth_login_events
      DROP CONSTRAINT IF EXISTS sys_auth_login_events_type_check;
    ALTER TABLE sys.sys_auth_login_events
      ADD CONSTRAINT sys_auth_login_events_type_check
      CHECK (auth_login_event_type IN (
        'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGIN_UNKNOWN_USER', 'LOGOUT',
        'REFRESH_OK', 'REFRESH_REPLAY_DETECTED', 'REFRESH_EXPIRED',
        'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED', 'PASSWORD_CHANGED_BY_USER',
        'MFA_OK', 'MFA_FAIL', 'REVOKED_BY_ADMIN', 'ACCOUNT_LOCKED',
        'ROLE_GRANTED', 'ROLE_REVOKED',
        'LOGIN_MFA_ENROLLMENT_REQUIRED',
        'MFA_FACTOR_ENROLLED',
        'ROLE_SELECTED', 'ROLE_SWITCHED'
      ));
  END IF;
END;
$lec$;

DO $post$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'sys' AND table_name = 'sys_auth_refresh_tokens'
                    AND column_name = 'auth_refresh_token_active_role_code') THEN
    RAISE EXCEPTION '000549: colonna auth_refresh_token_active_role_code assente';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'sys_auth_login_events_type_check'
                    AND pg_get_constraintdef(oid) LIKE '%ROLE_SELECTED%'
                    AND pg_get_constraintdef(oid) LIKE '%MFA_FACTOR_ENROLLED%') THEN
    RAISE EXCEPTION '000549: tipi di evento ROLE_SELECTED/ROLE_SWITCHED assenti';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'sys_auth_refresh_tokens_revoke_reason_check'
                    AND pg_get_constraintdef(oid) LIKE '%ROLE_SWITCH%') THEN
    RAISE EXCEPTION '000549: motivo di revoca ROLE_SWITCH assente (va in 000005)';
  END IF;
  RAISE NOTICE '000549 ok — un profilo alla volta (ADR-0066)';
END;
$post$;

COMMIT;
