-- Contatori di scrittura per tabella (sys, audit, staging): si leggono prima e dopo la raccolta per vedere che cosa ha scritto. Sola lettura.
select schemaname||'.'||relname, n_tup_ins, n_tup_upd, n_tup_del from pg_stat_user_tables where schemaname in ('sys','audit','staging') order by 1;
