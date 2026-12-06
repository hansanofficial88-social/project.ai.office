export PGHOST=127.0.0.1 PGPORT=54329 PGUSER=postgres; unset PGDATABASE
S=/home/claude/ai-agent-office/supabase
psql -q -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='e2e'" -c "drop database if exists e2e" -c "create database e2e" >/dev/null 2>&1
export PGDATABASE=e2e
psql -q -v ON_ERROR_STOP=1 -f /tmp/e2e/stub.sql -f $S/migrations/0001_foundation.sql -f $S/migrations/0002_workflow_engine.sql -f $S/seed.sql >/dev/null 2>&1
psql -q -At -c "insert into auth.users(email,raw_user_meta_data) values ('owner@hansan.test','{\"display_name\":\"Hansan\"}')" -c "insert into auth.users(email,raw_user_meta_data) values ('tim@hansan.test','{\"display_name\":\"Tim Produksi\"}')" >/dev/null
pkill -f "postgrest /tmp/e2e" ; pkill -f "/tmp/pgrest/postgrest"; sleep 1
(cd /tmp/e2e && nohup /tmp/pgrest/postgrest pgrst.conf > pgrst.log 2>&1 &); sleep 2
