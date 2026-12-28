-- Chuka Comrades Academic Library: private ingestion and processing foundation.
-- Existing public Library resources and Class Rep RLS policies are intentionally unchanged.

create schema if not exists private;

create table if not exists private.library_sources (
 id uuid primary key default gen_random_uuid(),
 source_key text not null unique check(length(btrim(source_key)) between 2 and 120),
 source_name text not null check(length(btrim(source_name)) between 2 and 200),
 source_type text not null check(source_type in ('university_library','institutional_repository','public_web','manual_upload','other')),
 trust_class text not null default 'unreviewed' check(trust_class in ('official_university','academic_repository','public_web','user_submitted','unreviewed')),
 base_url text, source_config jsonb not null default '{}'::jsonb check(jsonb_typeof(source_config)='object'),
 is_active boolean not null default true, last_discovered_at timestamptz, last_success_at timestamptz,
 last_error text, created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists private.library_documents (
 id uuid primary key default gen_random_uuid(),
 source_id uuid references private.library_sources(id) on delete set null,
 external_id text, canonical_url text,
 title text not null check(length(btrim(title)) between 2 and 500),
 description text not null default '', authors text[] not null default '{}',
 published_at timestamptz, academic_year text, mime_type text, original_file_name text,
 file_size_bytes bigint check(file_size_bytes is null or file_size_bytes>=0),
 sha256 text check(sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
 storage_bucket text, storage_path text, language_code text,
 document_status text not null default 'discovered' check(document_status in ('discovered','queued','processing','extracted','needs_review','approved','rejected','failed','archived')),
 rights_status text not null default 'unknown' check(rights_status in ('unknown','open_access','permission_required','permission_granted','restricted','public_domain','rejected')),
 source_verified boolean not null default false, content_verified boolean not null default false,
 metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
 discovered_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
 created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(source_id,external_id)
);
create unique index if not exists library_documents_canonical_url_uidx on private.library_documents(lower(canonical_url)) where canonical_url is not null;
create index if not exists library_documents_status_idx on private.library_documents(document_status,discovered_at desc);
create index if not exists library_documents_sha256_idx on private.library_documents(sha256) where sha256 is not null;
create index if not exists library_documents_source_idx on private.library_documents(source_id,last_seen_at desc);

create table if not exists private.library_document_units (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references private.library_documents(id) on delete cascade,
 unit_code text not null check(length(btrim(unit_code)) between 2 and 30), unit_name text,
 faculty text, programme text, year_of_study smallint check(year_of_study is null or year_of_study between 1 and 8),
 semester smallint check(semester is null or semester between 1 and 3),
 match_confidence numeric(5,4) check(match_confidence is null or match_confidence between 0 and 1),
 match_method text not null default 'manual' check(match_method in ('title_pattern','metadata','text_extraction','semantic','manual')),
 mapping_status text not null default 'suggested' check(mapping_status in ('suggested','confirmed','rejected')),
 reviewed_by text, reviewed_at timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists library_document_units_mapping_uidx on private.library_document_units(document_id,unit_code,coalesce(faculty,''),coalesce(programme,''));
create index if not exists library_document_units_code_idx on private.library_document_units(upper(replace(unit_code,' ','')));

create table if not exists private.library_document_topics (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references private.library_documents(id) on delete cascade,
 topic_name text not null check(length(btrim(topic_name)) between 2 and 160), topic_path text,
 confidence numeric(5,4) check(confidence is null or confidence between 0 and 1),
 mapping_method text not null default 'manual' check(mapping_method in ('keyword','metadata','text_extraction','semantic','manual')),
 is_confirmed boolean not null default false, created_at timestamptz not null default now(),
 unique(document_id,topic_name)
);
create index if not exists library_document_topics_name_idx on private.library_document_topics(lower(topic_name));

create table if not exists private.library_ingestion_jobs (
 id uuid primary key default gen_random_uuid(),
 source_id uuid references private.library_sources(id) on delete set null,
 document_id uuid references private.library_documents(id) on delete cascade,
 job_type text not null check(job_type in ('discover','fetch_metadata','download','deduplicate','extract_text','ocr','classify_units','classify_topics','extract_questions','build_search_index','generate_revision_pack')),
 status text not null default 'queued' check(status in ('queued','processing','completed','failed','cancelled','needs_attention')),
 priority smallint not null default 100 check(priority between 0 and 1000),
 attempt_count smallint not null default 0 check(attempt_count>=0), max_attempts smallint not null default 4 check(max_attempts between 1 and 20),
 scheduled_at timestamptz not null default now(), locked_at timestamptz, locked_by text, heartbeat_at timestamptz,
 started_at timestamptz, completed_at timestamptz, last_error text,
 input_payload jsonb not null default '{}'::jsonb check(jsonb_typeof(input_payload)='object'),
 output_payload jsonb not null default '{}'::jsonb check(jsonb_typeof(output_payload)='object'),
 created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(source_id is not null or document_id is not null)
);
create index if not exists library_ingestion_jobs_queue_idx on private.library_ingestion_jobs(priority asc,scheduled_at asc,created_at asc) where status='queued';
create index if not exists library_ingestion_jobs_document_idx on private.library_ingestion_jobs(document_id,created_at desc);
create unique index if not exists library_ingestion_jobs_active_uidx on private.library_ingestion_jobs(document_id,job_type) where document_id is not null and status in ('queued','processing');

create table if not exists private.library_content_chunks (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references private.library_documents(id) on delete cascade,
 chunk_index integer not null check(chunk_index>=0), page_start integer check(page_start is null or page_start>=1),
 page_end integer check(page_end is null or page_end>=coalesce(page_start,1)), heading text,
 content_text text not null check(length(btrim(content_text))>0),
 content_tsv tsvector generated always as (to_tsvector('simple'::regconfig,coalesce(content_text,''))) stored,
 extraction_method text not null default 'text' check(extraction_method in ('text','ocr','html','manual')),
 extraction_confidence numeric(5,4) check(extraction_confidence is null or extraction_confidence between 0 and 1),
 metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
 created_at timestamptz not null default now(), unique(document_id,chunk_index)
);
create index if not exists library_content_chunks_search_idx on private.library_content_chunks using gin(content_tsv);
create index if not exists library_content_chunks_document_idx on private.library_content_chunks(document_id,chunk_index);

create table if not exists private.library_review_queue (
 id uuid primary key default gen_random_uuid(),
 source_id uuid references private.library_sources(id) on delete cascade,
 document_id uuid references private.library_documents(id) on delete cascade,
 review_type text not null check(review_type in ('source_metadata','document_metadata','content_quality','copyright_rights','unit_mapping','topic_mapping','question_quality')),
 review_status text not null default 'pending' check(review_status in ('pending','in_review','approved','rejected','changes_requested')),
 priority smallint not null default 100 check(priority between 0 and 1000), assigned_to text,
 review_payload jsonb not null default '{}'::jsonb check(jsonb_typeof(review_payload)='object'),
 reviewer_notes text, reviewed_by text, reviewed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((source_id is not null)::integer+(document_id is not null)::integer=1)
);
create index if not exists library_review_queue_pending_idx on private.library_review_queue(priority asc,created_at asc) where review_status in ('pending','in_review');
create unique index if not exists library_review_queue_open_uidx on private.library_review_queue(coalesce(source_id,document_id),review_type) where review_status in ('pending','in_review','changes_requested');

create table if not exists private.library_questions (
 id uuid primary key default gen_random_uuid(), document_id uuid not null references private.library_documents(id) on delete cascade,
 question_number text, question_type text not null default 'written' check(question_type in ('multiple_choice','short_answer','essay','calculation','practical','written')),
 question_text text not null check(length(btrim(question_text)) between 3 and 12000),
 options jsonb not null default '[]'::jsonb check(jsonb_typeof(options)='array'), suggested_answer text, explanation text,
 marks numeric(7,2) check(marks is null or marks>=0), page_start integer check(page_start is null or page_start>=1),
 page_end integer check(page_end is null or page_end>=coalesce(page_start,1)), unit_code text, topic_name text,
 extraction_confidence numeric(5,4) check(extraction_confidence is null or extraction_confidence between 0 and 1),
 question_status text not null default 'candidate' check(question_status in ('candidate','approved','rejected')),
 reviewed_by text, reviewed_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists library_questions_document_idx on private.library_questions(document_id,question_status);

create table if not exists private.library_processing_events (
 id bigint generated always as identity primary key,
 source_id uuid references private.library_sources(id) on delete set null,
 document_id uuid references private.library_documents(id) on delete set null,
 job_id uuid references private.library_ingestion_jobs(id) on delete set null,
 event_type text not null check(length(btrim(event_type)) between 2 and 100),
 actor_type text not null default 'system' check(actor_type in ('system','worker','reviewer','admin')),
 actor_id text, details jsonb not null default '{}'::jsonb check(jsonb_typeof(details)='object'),
 created_at timestamptz not null default now()
);
create index if not exists library_processing_events_document_idx on private.library_processing_events(document_id,created_at desc);
create index if not exists library_processing_events_job_idx on private.library_processing_events(job_id,created_at desc);

comment on table private.library_sources is 'Backend-managed Academic Library source registry.';
comment on table private.library_documents is 'Discovered document records, rights metadata, deduplication hashes and review status.';
comment on table private.library_ingestion_jobs is 'Durable asynchronous queue for discovery, download, extraction, OCR, classification and question extraction.';
comment on table private.library_content_chunks is 'Page-aware extracted text chunks with PostgreSQL full-text search.';
comment on table private.library_review_queue is 'Human review workflow; discovery never automatically publishes unverified content.';
comment on table private.library_questions is 'Candidate extracted questions that require review before use.';

-- Do not revoke USAGE on private schema: existing Class RLS policies call
-- private.is_class_member and private.is_class_rep. Restrict only these tables.
revoke all on table private.library_sources,private.library_documents,private.library_document_units,
 private.library_document_topics,private.library_ingestion_jobs,private.library_content_chunks,
 private.library_review_queue,private.library_questions,private.library_processing_events
 from public,anon,authenticated;
grant usage on schema private to service_role;
grant select,insert,update,delete on table private.library_sources,private.library_documents,
 private.library_document_units,private.library_document_topics,private.library_ingestion_jobs,
 private.library_content_chunks,private.library_review_queue,private.library_questions,
 private.library_processing_events to service_role;
grant usage,select on sequence private.library_processing_events_id_seq to service_role;

alter table private.library_sources enable row level security;
alter table private.library_documents enable row level security;
alter table private.library_document_units enable row level security;
alter table private.library_document_topics enable row level security;
alter table private.library_ingestion_jobs enable row level security;
alter table private.library_content_chunks enable row level security;
alter table private.library_review_queue enable row level security;
alter table private.library_questions enable row level security;
alter table private.library_processing_events enable row level security;

create policy library_sources_service_role_all on private.library_sources for all to service_role using(true) with check(true);
create policy library_documents_service_role_all on private.library_documents for all to service_role using(true) with check(true);
create policy library_document_units_service_role_all on private.library_document_units for all to service_role using(true) with check(true);
create policy library_document_topics_service_role_all on private.library_document_topics for all to service_role using(true) with check(true);
create policy library_ingestion_jobs_service_role_all on private.library_ingestion_jobs for all to service_role using(true) with check(true);
create policy library_content_chunks_service_role_all on private.library_content_chunks for all to service_role using(true) with check(true);
create policy library_review_queue_service_role_all on private.library_review_queue for all to service_role using(true) with check(true);
create policy library_questions_service_role_all on private.library_questions for all to service_role using(true) with check(true);
create policy library_processing_events_service_role_all on private.library_processing_events for all to service_role using(true) with check(true);

-- Register the official discovery sources and the separate public-web provider.
insert into private.library_sources
 (source_key,source_name,source_type,trust_class,base_url,source_config,is_active)
values
 ('chuka_library_wordpress','Chuka University Library','university_library','official_university',
  'https://library.chuka.ac.ke/wp-json/wp/v2/pages',
  '{"connector":"wordpress_rest","discovery_endpoint":"https://library.chuka.ac.ke/wp-json/wp/v2/pages","metadata_only":true,"requires_human_review":true}'::jsonb,true),
 ('chuka_university_dspace','Chuka University Institutional Repository','institutional_repository','academic_repository',
  'https://repository.chuka.ac.ke/server/api',
  '{"connector":"dspace_rest","discovery_endpoint":"https://repository.chuka.ac.ke/server/api/discover/search/objects","metadata_only":true,"requires_human_review":true}'::jsonb,true),
 ('ddgs_public_web','Public Web Discovery (DDGS)','public_web','public_web',
  'https://duckduckgo.com/',
  '{"connector":"ddgs_text_search","metadata_only":true,"requires_human_review":true}'::jsonb,true)
on conflict (source_key) do update set
 source_name=excluded.source_name,source_type=excluded.source_type,trust_class=excluded.trust_class,
 base_url=excluded.base_url,source_config=excluded.source_config,is_active=excluded.is_active,updated_at=now();
