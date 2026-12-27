-- Class notifications and reminder preferences.
create table if not exists public.class_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id text not null references public.student_profiles(id) on delete cascade,
  faculty text not null,
  course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  category text not null check (category in ('announcement','class_event','assessment','assignment','unit','resource')),
  title text not null,
  body text not null default '',
  entity_table text not null,
  entity_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists class_notifications_recipient_created_idx
  on public.class_notifications(recipient_id, created_at desc);
create index if not exists class_notifications_unread_idx
  on public.class_notifications(recipient_id, created_at desc) where read_at is null;

alter table public.class_notifications enable row level security;
revoke all on public.class_notifications from anon, authenticated;
grant select, update on public.class_notifications to authenticated;
drop policy if exists "Students read own class notifications" on public.class_notifications;
create policy "Students read own class notifications"
  on public.class_notifications for select to authenticated
  using (recipient_id = (select auth.jwt()->>'sub'));
drop policy if exists "Students mark own class notifications read" on public.class_notifications;
create policy "Students mark own class notifications read"
  on public.class_notifications for update to authenticated
  using (recipient_id = (select auth.jwt()->>'sub'))
  with check (recipient_id = (select auth.jwt()->>'sub'));

create table if not exists public.class_notification_preferences (
  recipient_id text primary key references public.student_profiles(id) on delete cascade,
  daily_summary_enabled boolean not null default true,
  lesson_reminders_enabled boolean not null default true,
  assessment_reminders_enabled boolean not null default true,
  browser_notifications_enabled boolean not null default false,
  daily_reminder_time time not null default '06:30',
  lesson_lead_minutes smallint not null default 15 check (lesson_lead_minutes between 5 and 120),
  updated_at timestamptz not null default now()
);
alter table public.class_notification_preferences enable row level security;
revoke all on public.class_notification_preferences from anon, authenticated;
grant select, insert, update on public.class_notification_preferences to authenticated;
drop policy if exists "Students manage own class notification preferences" on public.class_notification_preferences;
create policy "Students manage own class notification preferences"
  on public.class_notification_preferences for all to authenticated
  using (recipient_id = (select auth.jwt()->>'sub'))
  with check (recipient_id = (select auth.jwt()->>'sub'));

-- Create one durable in-app notification for every student in the affected class.
create or replace function public.notify_class_members_of_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $class_notify$
declare
  current_row jsonb := to_jsonb(new);
  previous_row jsonb;
  actor_id text;
  notification_category text;
  notification_title text;
  notification_body text;
begin
  if tg_op = 'DELETE' then
    current_row := to_jsonb(old);
  elsif tg_op = 'UPDATE' then
    previous_row := to_jsonb(old);
    if current_row = previous_row then
      return new;
    end if;
  end if;

  actor_id := coalesce(
    nullif(current_row->>'created_by',''),
    nullif(current_row->>'author_id',''),
    nullif(current_row->>'uploaded_by',''),
    (select auth.jwt()->>'sub')
  );

  if tg_table_name = 'class_announcements' then
    notification_category := 'announcement';
    notification_title := case when tg_op = 'INSERT' then 'New class announcement' when tg_op = 'DELETE' then 'Class announcement removed' else 'Class announcement updated' end;
    notification_body := coalesce(nullif(current_row->>'title',''),'A class announcement was published');
  elsif tg_table_name = 'class_timetable' then
    notification_category := 'class_event';
    notification_title := case when tg_op = 'INSERT' then 'New class session added' when tg_op = 'DELETE' then 'Class session removed' else 'Class timetable updated' end;
    notification_body := concat_ws(' · ',
      coalesce(nullif(current_row->>'class_type',''),'Class'),
      case current_row->>'day_of_week'
        when '1' then 'Monday' when '2' then 'Tuesday' when '3' then 'Wednesday'
        when '4' then 'Thursday' when '5' then 'Friday' when '6' then 'Saturday'
        when '7' then 'Sunday' else null end,
      left(current_row->>'starts_at',5),
      nullif(current_row->>'venue','')
    );
  elsif tg_table_name = 'class_assessment_timetable' then
    notification_category := 'assessment';
    notification_title := case
      when tg_op = 'INSERT' then 'New ' || lower(coalesce(current_row->>'assessment_type','assessment')) || ' scheduled'
      when tg_op = 'DELETE' then initcap(lower(coalesce(current_row->>'assessment_type','assessment'))) || ' cancelled'
      else initcap(lower(coalesce(current_row->>'assessment_type','assessment'))) || ' timetable updated'
    end;
    notification_body := concat_ws(' · ',
      coalesce(nullif(current_row->>'title',''), current_row->>'assessment_type', 'Assessment'),
      current_row->>'assessment_date',
      left(current_row->>'starts_at',5),
      nullif(current_row->>'venue','')
    );
  elsif tg_table_name = 'class_assignments' then
    notification_category := 'assignment';
    notification_title := case when tg_op = 'INSERT' then 'New class assignment' when tg_op = 'DELETE' then 'Class assignment removed' else 'Class assignment updated' end;
    notification_body := coalesce(nullif(current_row->>'title',''),'A class assignment was updated');
  elsif tg_table_name = 'class_units' then
    notification_category := 'unit';
    notification_title := case when tg_op = 'INSERT' then 'New unit added to your class' when tg_op = 'DELETE' then 'Class unit removed' else 'Class unit updated' end;
    notification_body := concat_ws(' · ', current_row->>'unit_code', current_row->>'unit_name');
  elsif tg_table_name = 'class_library_resources' then
    notification_category := 'resource';
    notification_title := case when tg_op = 'INSERT' then 'New class library resource' when tg_op = 'DELETE' then 'Class library resource removed' else 'Class library resource updated' end;
    notification_body := concat_ws(' · ', current_row->>'title', current_row->>'category', current_row->>'file_name');
  else
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  insert into public.class_notifications
    (recipient_id, faculty, course, year_of_study, semester, category, title, body, entity_table, entity_id)
  select p.id, current_row->>'faculty', current_row->>'course',
    (current_row->>'year_of_study')::smallint, (current_row->>'semester')::smallint,
    notification_category, notification_title, notification_body, tg_table_name,
    nullif(current_row->>'id','')::uuid
  from public.student_profiles p
  where p.faculty = current_row->>'faculty'
    and p.course = current_row->>'course'
    and p.year_of_study = (current_row->>'year_of_study')::smallint
    and p.semester = (current_row->>'semester')::smallint
    and p.id <> coalesce(actor_id,'');

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$class_notify$;
revoke all on function public.notify_class_members_of_change() from public, anon, authenticated;

drop trigger if exists notify_class_announcement_change on public.class_announcements;
create trigger notify_class_announcement_change
  after insert or update or delete on public.class_announcements
  for each row execute function public.notify_class_members_of_change();

drop trigger if exists notify_class_timetable_change on public.class_timetable;
create trigger notify_class_timetable_change
  after insert or update or delete on public.class_timetable
  for each row execute function public.notify_class_members_of_change();

drop trigger if exists notify_class_assessment_change on public.class_assessment_timetable;
create trigger notify_class_assessment_change
  after insert or update or delete on public.class_assessment_timetable
  for each row execute function public.notify_class_members_of_change();

drop trigger if exists notify_class_assignment_change on public.class_assignments;
create trigger notify_class_assignment_change
  after insert or update or delete on public.class_assignments
  for each row execute function public.notify_class_members_of_change();

drop trigger if exists notify_class_unit_change on public.class_units;
create trigger notify_class_unit_change
  after insert or update or delete on public.class_units
  for each row execute function public.notify_class_members_of_change();

drop trigger if exists notify_class_library_resource_change on public.class_library_resources;
create trigger notify_class_library_resource_change
  after insert or update or delete on public.class_library_resources
  for each row execute function public.notify_class_members_of_change();
