-- RT_00: censimento delle tabelle sys (nomi) e stime righe
select string_agg(relname||':'||n_live_tup, ' ' order by relname) from pg_stat_user_tables where schemaname='sys' and n_live_tup>0;
