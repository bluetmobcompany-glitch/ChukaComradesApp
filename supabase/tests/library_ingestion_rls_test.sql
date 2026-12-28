begin;
select plan(6);

select is(
  (select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='private' and c.relkind='r' and c.relname like 'library_%'),
  9,
  'all nine ingestion foundation tables exist'
);

select ok(
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='private' and c.relkind='r' and c.relname like 'library_%'),
  'RLS is enabled on every ingestion table'
);

select ok(
  not has_table_privilege('anon','private.library_sources','select')
  and not has_table_privilege('anon','private.library_documents','select')
  and not has_table_privilege('anon','private.library_content_chunks','select'),
  'anon cannot read source metadata, documents or extracted text'
);

select ok(
  not has_table_privilege('authenticated','private.library_sources','select')
  and not has_table_privilege('authenticated','private.library_documents','select')
  and not has_table_privilege('authenticated','private.library_review_queue','select'),
  'authenticated clients cannot bypass the backend review workflow'
);

select ok(
  has_table_privilege('service_role','private.library_sources','select,insert,update,delete')
  and has_table_privilege('service_role','private.library_documents','select,insert,update,delete')
  and has_table_privilege('service_role','private.library_ingestion_jobs','select,insert,update,delete'),
  'backend service role can manage source, document and job records'
);

select is(
  (select count(*)::integer from pg_policies
   where schemaname='private' and tablename like 'library_%'),
  9,
  'each ingestion table has an explicit service-role RLS policy'
);

select * from finish();
rollback;
