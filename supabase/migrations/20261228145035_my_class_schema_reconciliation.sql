-- Reconcile current My Class UI with the live schema without deleting legacy data.
-- Existing public.profiles, class_units and class_announcements remain in place.

-- Existing class_units uses year + lecturer invitation fields; the new UI uses year_of_study + created_by.
alter table public.class_units
  add column if not exists year_of_study smallint,
  add column if not exists created_by text;
update public.class_units
set year_of_study=coalesce(year_of_study,year),
    created_by=coalesce(created_by,nullif(invited_by,''),'legacy')
where year_of_study is null or created_by is null;
alter table public.class_units
  alter column lecturer_email set default '',
  alter column lecturer_user_id set default '',
  alter column invited_by set default '',
  alter column year_of_study set not null;

create or replace function public.sync_class_units_legacy_columns()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then
    new.year:=coalesce(new.year,new.year_of_study);
    new.year_of_study:=coalesce(new.year_of_study,new.year);
    new.invited_by:=coalesce(nullif(new.invited_by,''),nullif(new.created_by,''),(select auth.jwt()->>'sub'),'legacy');
    new.created_by:=coalesce(nullif(new.created_by,''),new.invited_by);
  else
    if new.year is distinct from old.year and new.year_of_study is not distinct from old.year_of_study then new.year_of_study:=new.year;
    elsif new.year_of_study is distinct from old.year_of_study and new.year is not distinct from old.year then new.year:=new.year_of_study;
    end if;
    if new.created_by is distinct from old.created_by and new.invited_by is not distinct from old.invited_by then new.invited_by:=new.created_by;
    elsif new.invited_by is distinct from old.invited_by and new.created_by is not distinct from old.created_by then new.created_by:=new.invited_by;
    end if;
    new.invited_by:=coalesce(nullif(new.invited_by,''),nullif(new.created_by,''),(select auth.jwt()->>'sub'),'legacy');
    new.created_by:=coalesce(nullif(new.created_by,''),new.invited_by);
  end if;
  return new;
end; $$;
drop trigger if exists sync_class_units_legacy_columns on public.class_units;
create trigger sync_class_units_legacy_columns before insert or update on public.class_units
for each row execute function public.sync_class_units_legacy_columns();
create unique index if not exists class_units_scope_unit_code_uidx
on public.class_units(faculty,course,year_of_study,semester,unit_code);

-- Keep the legacy announcement columns synchronized with the current UI contract.
alter table public.class_announcements
  add column if not exists year_of_study smallint,
  add column if not exists body text,
  add column if not exists pinned boolean,
  add column if not exists author_id text,
  add column if not exists attachment_path text not null default '',
  add column if not exists attachment_name text not null default '';
update public.class_announcements
set year_of_study=coalesce(year_of_study,year),
    body=coalesce(body,message),
    pinned=coalesce(pinned,is_pinned),
    author_id=coalesce(author_id,created_by)
where year_of_study is null or body is null or pinned is null or author_id is null;
alter table public.class_announcements
  alter column year_of_study set not null,
  alter column body set default '',
  alter column body set not null,
  alter column pinned set default false,
  alter column pinned set not null,
  alter column author_id set default '',
  alter column author_id set not null;

create or replace function public.sync_class_announcements_legacy_columns()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then
    new.year:=coalesce(new.year,new.year_of_study);
    new.year_of_study:=coalesce(new.year_of_study,new.year);
    new.message:=coalesce(nullif(new.message,''),new.body,'');
    new.body:=coalesce(nullif(new.body,''),new.message,'');
    new.is_pinned:=coalesce(new.pinned,new.is_pinned,false);
    new.pinned:=coalesce(new.pinned,new.is_pinned,false);
    new.created_by:=coalesce(nullif(new.created_by,''),nullif(new.author_id,''),(select auth.jwt()->>'sub'),'legacy');
    new.author_id:=coalesce(nullif(new.author_id,''),new.created_by);
  else
    if new.year_of_study is distinct from old.year_of_study and new.year is not distinct from old.year then new.year:=new.year_of_study;
    elsif new.year is distinct from old.year and new.year_of_study is not distinct from old.year_of_study then new.year_of_study:=new.year;
    end if;
    if new.body is distinct from old.body and new.message is not distinct from old.message then new.message:=new.body;
    elsif new.message is distinct from old.message and new.body is not distinct from old.body then new.body:=new.message;
    end if;
    if new.pinned is distinct from old.pinned and new.is_pinned is not distinct from old.is_pinned then new.is_pinned:=new.pinned;
    elsif new.is_pinned is distinct from old.is_pinned and new.pinned is not distinct from old.pinned then new.pinned:=new.is_pinned;
    end if;
    if new.author_id is distinct from old.author_id and new.created_by is not distinct from old.created_by then new.created_by:=new.author_id;
    elsif new.created_by is distinct from old.created_by and new.author_id is not distinct from old.author_id then new.author_id:=new.created_by;
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists sync_class_announcements_legacy_columns on public.class_announcements;
create trigger sync_class_announcements_legacy_columns before insert or update on public.class_announcements
for each row execute function public.sync_class_announcements_legacy_columns();

-- Verified representative records are derived from the existing profile verification flag.
create table if not exists public.class_representatives (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.profiles(id) on delete cascade,
  faculty text not null, course text not null,
  year_of_study smallint not null check(year_of_study between 1 and 6),
  semester smallint not null check(semester between 1 and 3),
  verified_by text not null default 'profile_verified',
  verified_at timestamptz not null default now(),
  unique(faculty,course,year_of_study,semester)
);
alter table public.class_representatives enable row level security;
grant select on public.class_representatives to anon,authenticated;
drop policy if exists class_representatives_read_own on public.class_representatives;
create policy class_representatives_read_own on public.class_representatives for select to anon,authenticated
using(student_id=(select auth.jwt()->>'sub'));

create or replace function public.sync_class_representative_from_profile()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(new.class_rep_verified,false) and new.class_faculty is not null and new.class_course is not null
     and new.class_year is not null and new.class_semester is not null then
    insert into public.class_representatives(student_id,faculty,course,year_of_study,semester,verified_by,verified_at)
    values(new.id,new.class_faculty,new.class_course,new.class_year,new.class_semester,'profile_verified',now())
    on conflict(faculty,course,year_of_study,semester) do update
      set student_id=excluded.student_id,verified_by=excluded.verified_by,verified_at=excluded.verified_at;
  else
    delete from public.class_representatives where student_id=new.id and verified_by='profile_verified';
  end if;
  return new;
end; $$;
revoke all on function public.sync_class_representative_from_profile() from public,anon,authenticated;
drop trigger if exists sync_class_representative_from_profile on public.profiles;
create trigger sync_class_representative_from_profile
after insert or update of class_rep_verified,class_faculty,class_course,class_year,class_semester
on public.profiles for each row execute function public.sync_class_representative_from_profile();
insert into public.class_representatives(student_id,faculty,course,year_of_study,semester,verified_by,verified_at)
select id,class_faculty,class_course,class_year,class_semester,'profile_verified',now()
from public.profiles where class_rep_verified and class_faculty is not null and class_course is not null
and class_year is not null and class_semester is not null
on conflict(faculty,course,year_of_study,semester) do update
set student_id=excluded.student_id,verified_by=excluded.verified_by,verified_at=excluded.verified_at;

-- Tables required by My Class home, representative tools, and class library.
create table if not exists public.class_timetable (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check(year_of_study between 1 and 6),
 semester smallint not null check(semester between 1 and 3),
 unit_id uuid references public.class_units(id) on delete set null,
 day_of_week smallint not null check(day_of_week between 1 and 7),
 starts_at time not null, ends_at time not null, venue text not null default '',
 lecturer text not null default '',
 class_type text not null default 'Lecture' check(class_type in ('Lecture','Tutorial','Practical','Seminar','Other')),
 created_at timestamptz not null default now(), check(ends_at>starts_at)
);
create index if not exists class_timetable_scope_idx on public.class_timetable(faculty,course,year_of_study,semester,day_of_week,starts_at);

create table if not exists public.class_assessment_timetable (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check(year_of_study between 1 and 6),
 semester smallint not null check(semester between 1 and 3),
 assessment_type text not null check(assessment_type in ('CAT','Exam')),
 unit_id uuid references public.class_units(id) on delete set null,
 title text not null default '', assessment_date date not null, starts_at time not null, ends_at time not null,
 venue text not null default '', instructions text not null default '', created_by text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(ends_at>starts_at), check(char_length(title)<=180), check(char_length(instructions)<=3000)
);
create index if not exists class_assessment_timetable_scope_date_idx
on public.class_assessment_timetable(faculty,course,year_of_study,semester,assessment_date,starts_at);

create table if not exists public.class_library_resources (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check(year_of_study between 1 and 6),
 semester smallint not null check(semester between 1 and 3),
 unit_id uuid not null references public.class_units(id) on delete cascade,
 category text not null check(category in ('Notes','Past papers','CATs','Practicals','Assignments')),
 title text not null check(char_length(title) between 2 and 180),
 description text not null default '', academic_year text not null default '',
 file_name text not null, storage_path text not null unique, uploaded_by text not null,
 created_at timestamptz not null default now()
);
create index if not exists class_library_resources_scope_idx
on public.class_library_resources(faculty,course,year_of_study,semester,unit_id,category);

-- Shared, cross-generation academic library metadata.
create table if not exists public.academic_library_resources (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check(year_of_study between 1 and 6),
 semester smallint not null check(semester between 1 and 3),
 unit_code text not null, unit_name text not null,
 category text not null check(category in ('Notes','Past papers','CATs','Practicals')),
 title text not null check(char_length(title) between 2 and 180),
 description text not null default '', academic_year text not null default '',
 file_name text not null, storage_path text not null unique, uploaded_by text not null,
 created_at timestamptz not null default now()
);
create index if not exists academic_library_resources_scope_idx
on public.academic_library_resources(faculty,course,year_of_study,semester,unit_code,created_at desc);

-- Populate the verified student's current Y3S1 unit list.
insert into public.class_units(faculty,course,year,year_of_study,semester,unit_code,unit_name,
 lecturer_email,lecturer_user_id,invitation_status,invited_by,created_by)
values
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'EENG 342','Electrical Machines II','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'EENG 343','Electrical Motors I','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'EENG 352','Circuit and Network Analysis II','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'EENG 361','Power Systems I','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'EENG 393','Analogue Electronics I','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'EENG 394','Digital Electronics','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'MATH 304','Complex Analysis I','','','pending','catalogue_seed','catalogue_seed'),
('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,3,1,'MATH 322','Ordinary Differential Equations','','','pending','catalogue_seed','catalogue_seed')
on conflict(faculty,course,year_of_study,semester,unit_code) do update set unit_name=excluded.unit_name;

create table if not exists public.class_assignments (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check(year_of_study between 1 and 6),
 semester smallint not null check(semester between 1 and 3),
 unit_id uuid references public.class_units(id) on delete set null,
 title text not null check(char_length(title) between 2 and 180),
 description text not null default '', due_at timestamptz not null,
 attachment_url text not null default '', attachment_path text not null default '',
 attachment_name text not null default '', created_by text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists class_assignments_scope_due_idx on public.class_assignments(faculty,course,year_of_study,semester,due_at);
create table if not exists public.class_assignment_tracker (
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references public.class_assignments(id) on delete cascade,
 student_id text not null references public.profiles(id) on delete cascade,
 status text not null default 'Not started' check(status in ('Not started','In progress','Submitted')),
 submission_note text not null default '', updated_at timestamptz not null default now(),
 unique(assignment_id,student_id)
);
create index if not exists class_assignment_tracker_student_idx on public.class_assignment_tracker(student_id,assignment_id);

create table if not exists public.class_notifications (
 id uuid primary key default gen_random_uuid(), recipient_id text not null references public.profiles(id) on delete cascade,
 faculty text not null, course text not null, year_of_study smallint not null, semester smallint not null,
 category text not null check(category in ('announcement','class_event','assessment','assignment','unit','resource')),
 title text not null, body text not null default '', entity_table text not null, entity_id uuid,
 created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists class_notifications_recipient_created_idx on public.class_notifications(recipient_id,created_at desc);
create table if not exists public.class_notification_preferences (
 recipient_id text primary key references public.profiles(id) on delete cascade,
 daily_summary_enabled boolean not null default true, lesson_reminders_enabled boolean not null default true,
 assessment_reminders_enabled boolean not null default true, browser_notifications_enabled boolean not null default false,
 daily_reminder_time time not null default '06:30', lesson_lead_minutes smallint not null default 15
 check(lesson_lead_minutes between 5 and 120), updated_at timestamptz not null default now()
);

create table if not exists public.class_rep_group_sets (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check(year_of_study between 1 and 6),
 semester smallint not null check(semester between 1 and 3),
 name text not null check(char_length(name) between 2 and 100),
 activity_type text not null default 'General',
 groups jsonb not null default '[]'::jsonb check(jsonb_typeof(groups)='array'),
 created_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists class_rep_group_sets_scope_idx
on public.class_rep_group_sets(faculty,course,year_of_study,semester,updated_at desc);

create or replace function public.get_class_rep_students(p_faculty text,p_course text,p_year_of_study smallint,p_semester smallint)
returns table(id text,full_name text,registration_number text)
language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if not private.is_class_rep(p_faculty,p_course,p_year_of_study,p_semester) then
   raise exception 'Only the verified class representative can view this directory.';
 end if;
 return query select p.id,coalesce(nullif(p.display_name,''),'Student'),coalesce(p.registration_number,'')
 from public.profiles p where p.class_faculty=p_faculty and p.class_course=p_course
 and p.class_year=p_year_of_study and p.class_semester=p_semester
 order by lower(coalesce(p.display_name,'')),p.registration_number;
end; $$;
revoke all on function public.get_class_rep_students(text,text,smallint,smallint) from public,anon;
grant execute on function public.get_class_rep_students(text,text,smallint,smallint) to authenticated;

create or replace function public.validate_class_rep_group_set()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
declare g jsonb; sid text; seen text[]:='{}';
begin
 if not private.is_class_rep(new.faculty,new.course,new.year_of_study,new.semester) then
   raise exception 'Only the verified class representative can manage group arrangements.';
 end if;
 if new.created_by<>(select auth.jwt()->>'sub') then raise exception 'Group owner must be the signed-in class representative.'; end if;
 for g in select value from jsonb_array_elements(new.groups) loop
   if jsonb_typeof(g->'student_ids')<>'array' then raise exception 'Each group needs a student_ids array.'; end if;
   for sid in select jsonb_array_elements_text(g->'student_ids') loop
     if sid=any(seen) then raise exception 'A student can only belong to one group in an arrangement.'; end if;
     seen:=array_append(seen,sid);
     if not exists(select 1 from public.profiles p where p.id=sid and p.class_faculty=new.faculty
       and p.class_course=new.course and p.class_year=new.year_of_study and p.class_semester=new.semester) then
       raise exception 'A group contains a student outside this class.';
     end if;
   end loop;
 end loop;
 new.updated_at:=now(); return new;
end; $$;
revoke all on function public.validate_class_rep_group_set() from public,anon,authenticated;
drop trigger if exists validate_class_rep_group_set_before_write on public.class_rep_group_sets;
create trigger validate_class_rep_group_set_before_write before insert or update on public.class_rep_group_sets
for each row execute function public.validate_class_rep_group_set();

-- RLS and grants.
alter table public.class_timetable enable row level security;
alter table public.class_assessment_timetable enable row level security;
alter table public.class_library_resources enable row level security;
alter table public.academic_library_resources enable row level security;
alter table public.class_assignments enable row level security;
alter table public.class_assignment_tracker enable row level security;
alter table public.class_notifications enable row level security;
alter table public.class_notification_preferences enable row level security;
alter table public.class_rep_group_sets enable row level security;
grant select,insert,update,delete on public.class_timetable,public.class_assessment_timetable,public.class_library_resources,
 public.academic_library_resources,public.class_assignments,public.class_assignment_tracker,
 public.class_notification_preferences,public.class_rep_group_sets to anon,authenticated;
grant select,update on public.class_notifications to anon,authenticated;

drop policy if exists class_timetable_member_read on public.class_timetable;
create policy class_timetable_member_read on public.class_timetable for select to anon,authenticated
using(private.is_class_member(faculty,course,year_of_study,semester));
drop policy if exists class_timetable_rep_manage on public.class_timetable;
create policy class_timetable_rep_manage on public.class_timetable for all to authenticated
using(private.is_class_rep(faculty,course,year_of_study,semester))
with check(private.is_class_rep(faculty,course,year_of_study,semester));

drop policy if exists class_assessment_member_read on public.class_assessment_timetable;
create policy class_assessment_member_read on public.class_assessment_timetable for select to anon,authenticated
using(private.is_class_member(faculty,course,year_of_study,semester));
drop policy if exists class_assessment_rep_manage on public.class_assessment_timetable;
create policy class_assessment_rep_manage on public.class_assessment_timetable for all to authenticated
using(private.is_class_rep(faculty,course,year_of_study,semester))
with check(created_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester));

drop policy if exists class_library_member_read on public.class_library_resources;
create policy class_library_member_read on public.class_library_resources for select to anon,authenticated
using(private.is_class_member(faculty,course,year_of_study,semester));
drop policy if exists class_library_rep_manage on public.class_library_resources;
create policy class_library_rep_manage on public.class_library_resources for all to authenticated
using(private.is_class_rep(faculty,course,year_of_study,semester))
with check(uploaded_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester));

drop policy if exists academic_library_read on public.academic_library_resources;
create policy academic_library_read on public.academic_library_resources for select to anon,authenticated using(true);
drop policy if exists academic_library_rep_insert on public.academic_library_resources;
create policy academic_library_rep_insert on public.academic_library_resources for insert to authenticated
with check(uploaded_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester));
drop policy if exists academic_library_owner_delete on public.academic_library_resources;
create policy academic_library_owner_delete on public.academic_library_resources for delete to authenticated
using(uploaded_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester));

drop policy if exists class_assignments_member_read on public.class_assignments;
create policy class_assignments_member_read on public.class_assignments for select to anon,authenticated
using(private.is_class_member(faculty,course,year_of_study,semester));
drop policy if exists class_assignments_rep_manage on public.class_assignments;
create policy class_assignments_rep_manage on public.class_assignments for all to authenticated
using(private.is_class_rep(faculty,course,year_of_study,semester))
with check(created_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester));

drop policy if exists class_assignment_tracker_read_own on public.class_assignment_tracker;
create policy class_assignment_tracker_read_own on public.class_assignment_tracker for select to anon,authenticated
using(student_id=(select auth.jwt()->>'sub'));
drop policy if exists class_assignment_tracker_write_own on public.class_assignment_tracker;
create policy class_assignment_tracker_write_own on public.class_assignment_tracker for all to authenticated
using(student_id=(select auth.jwt()->>'sub'))
with check(student_id=(select auth.jwt()->>'sub') and exists(
 select 1 from public.class_assignments a where a.id=assignment_id
 and private.is_class_member(a.faculty,a.course,a.year_of_study,a.semester)));

drop policy if exists class_notifications_read_own on public.class_notifications;
create policy class_notifications_read_own on public.class_notifications for select to anon,authenticated
using(recipient_id=(select auth.jwt()->>'sub'));
drop policy if exists class_notifications_update_own on public.class_notifications;
create policy class_notifications_update_own on public.class_notifications for update to authenticated
using(recipient_id=(select auth.jwt()->>'sub')) with check(recipient_id=(select auth.jwt()->>'sub'));

drop policy if exists class_notification_preferences_own on public.class_notification_preferences;
create policy class_notification_preferences_own on public.class_notification_preferences for all to authenticated
using(recipient_id=(select auth.jwt()->>'sub')) with check(recipient_id=(select auth.jwt()->>'sub'));

drop policy if exists class_rep_group_sets_rep_manage on public.class_rep_group_sets;
create policy class_rep_group_sets_rep_manage on public.class_rep_group_sets for all to authenticated
using(created_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester))
with check(created_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year_of_study,semester));

-- Preserve the old announcement policies' membership helpers, but re-create them against current role checks.
drop policy if exists class_announcements_member_read on public.class_announcements;
create policy class_announcements_member_read on public.class_announcements for select to anon,authenticated
using(private.is_class_member(faculty,course,year,semester));
drop policy if exists class_announcements_rep_insert on public.class_announcements;
create policy class_announcements_rep_insert on public.class_announcements for insert to authenticated
with check(created_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year,semester));
drop policy if exists class_announcements_rep_update on public.class_announcements;
create policy class_announcements_rep_update on public.class_announcements for update to authenticated
using(private.is_class_rep(faculty,course,year,semester))
with check(created_by=(select auth.jwt()->>'sub') and private.is_class_rep(faculty,course,year,semester));
drop policy if exists class_announcements_rep_delete on public.class_announcements;
create policy class_announcements_rep_delete on public.class_announcements for delete to authenticated
using(private.is_class_rep(faculty,course,year,semester));

-- Private files: uploads require a verified representative; downloads require a matching class record.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('class-library','class-library',false,20971520,
 array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
 'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png','image/webp','text/plain'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists class_library_upload_verified_rep on storage.objects;
create policy class_library_upload_verified_rep on storage.objects for insert to authenticated
with check(bucket_id='class-library' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub')));
drop policy if exists class_library_read_scoped_records on storage.objects;
create policy class_library_read_scoped_records on storage.objects for select to anon,authenticated
using(bucket_id='class-library' and (
 exists(select 1 from public.academic_library_resources r where r.storage_path=storage.objects.name)
 or exists(select 1 from public.class_library_resources r where r.storage_path=storage.objects.name and private.is_class_member(r.faculty,r.course,r.year_of_study,r.semester))
 or exists(select 1 from public.class_assignments a where a.attachment_path=storage.objects.name and private.is_class_member(a.faculty,a.course,a.year_of_study,a.semester))
 or exists(select 1 from public.class_announcements a where a.attachment_path=storage.objects.name and private.is_class_member(a.faculty,a.course,a.year,a.semester))
));
drop policy if exists class_library_delete_own_rep_files on storage.objects;
create policy class_library_delete_own_rep_files on storage.objects for delete to authenticated
using(bucket_id='class-library' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub')));

-- Notifications for updates to the class space.
create or replace function public.notify_class_members_of_change()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare row_data jsonb; actor_id text; cat text; heading text; detail text;
begin
 row_data:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 actor_id:=coalesce(nullif(row_data->>'created_by',''),nullif(row_data->>'author_id',''),
                    nullif(row_data->>'uploaded_by',''),(select auth.jwt()->>'sub'),'');
 if tg_table_name='class_announcements' then
   cat:='announcement'; heading:=case when tg_op='INSERT' then 'New class announcement' when tg_op='DELETE' then 'Class announcement removed' else 'Class announcement updated' end;
   detail:=coalesce(nullif(row_data->>'title',''),'A class announcement was published');
 elsif tg_table_name='class_timetable' then
   cat:='class_event'; heading:=case when tg_op='INSERT' then 'New class session added' when tg_op='DELETE' then 'Class session removed' else 'Class timetable updated' end;
   detail:=concat_ws(' · ',coalesce(nullif(row_data->>'class_type',''),'Class'),left(row_data->>'starts_at',5),nullif(row_data->>'venue',''));
 elsif tg_table_name='class_assessment_timetable' then
   cat:='assessment'; heading:=case when tg_op='INSERT' then 'New assessment scheduled' when tg_op='DELETE' then 'Assessment cancelled' else 'Assessment timetable updated' end;
   detail:=concat_ws(' · ',coalesce(nullif(row_data->>'title',''),row_data->>'assessment_type','Assessment'),row_data->>'assessment_date',left(row_data->>'starts_at',5),nullif(row_data->>'venue',''));
 elsif tg_table_name='class_assignments' then
   cat:='assignment'; heading:=case when tg_op='INSERT' then 'New class assignment' when tg_op='DELETE' then 'Class assignment removed' else 'Class assignment updated' end;
   detail:=coalesce(nullif(row_data->>'title',''),'A class assignment was updated');
 elsif tg_table_name='class_units' then
   cat:='unit'; heading:=case when tg_op='INSERT' then 'New unit added to your class' when tg_op='DELETE' then 'Class unit removed' else 'Class unit updated' end;
   detail:=concat_ws(' · ',row_data->>'unit_code',row_data->>'unit_name');
 elsif tg_table_name='class_library_resources' then
   cat:='resource'; heading:=case when tg_op='INSERT' then 'New class library resource' when tg_op='DELETE' then 'Class library resource removed' else 'Class library resource updated' end;
   detail:=concat_ws(' · ',row_data->>'title',row_data->>'category',row_data->>'file_name');
 else
   if tg_op='DELETE' then return old; else return new; end if;
 end if;
 insert into public.class_notifications(recipient_id,faculty,course,year_of_study,semester,category,title,body,entity_table,entity_id)
 select p.id,row_data->>'faculty',row_data->>'course',(row_data->>'year_of_study')::smallint,
 (row_data->>'semester')::smallint,cat,heading,detail,tg_table_name,nullif(row_data->>'id','')::uuid
 from public.profiles p where p.class_faculty=row_data->>'faculty' and p.class_course=row_data->>'course'
 and p.class_year=(row_data->>'year_of_study')::smallint and p.class_semester=(row_data->>'semester')::smallint
 and p.id<>actor_id;
 if tg_op='DELETE' then return old; else return new; end if;
end; $$;
revoke all on function public.notify_class_members_of_change() from public,anon,authenticated;
drop trigger if exists notify_class_announcement_change on public.class_announcements;
create trigger notify_class_announcement_change after insert or update or delete on public.class_announcements
for each row execute function public.notify_class_members_of_change();
drop trigger if exists notify_class_timetable_change on public.class_timetable;
create trigger notify_class_timetable_change after insert or update or delete on public.class_timetable
for each row execute function public.notify_class_members_of_change();
drop trigger if exists notify_class_assessment_change on public.class_assessment_timetable;
create trigger notify_class_assessment_change after insert or update or delete on public.class_assessment_timetable
for each row execute function public.notify_class_members_of_change();
drop trigger if exists notify_class_assignment_change on public.class_assignments;
create trigger notify_class_assignment_change after insert or update or delete on public.class_assignments
for each row execute function public.notify_class_members_of_change();
drop trigger if exists notify_class_unit_change on public.class_units;
create trigger notify_class_unit_change after insert or update or delete on public.class_units
for each row execute function public.notify_class_members_of_change();
drop trigger if exists notify_class_library_resource_change on public.class_library_resources;
create trigger notify_class_library_resource_change after insert or update or delete on public.class_library_resources
for each row execute function public.notify_class_members_of_change();

notify pgrst,'reload schema';
