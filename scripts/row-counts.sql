-- One line per table: "<schema.table> <rows>". Used by backup-db.sh and restore-drill.sh.
do $$
declare t record; n bigint;
begin
  create temp table zivora_counts(name text, n bigint);
  for t in select table_schema, table_name from information_schema.tables
           where table_type = 'BASE TABLE'
             and (table_schema = 'public' or (table_schema = 'auth' and table_name in ('users', 'identities')))
  loop
    execute format('select count(*) from %I.%I', t.table_schema, t.table_name) into n;
    insert into zivora_counts values (t.table_schema || '.' || t.table_name, n);
  end loop;
end $$;
select name, n from zivora_counts order by name;
