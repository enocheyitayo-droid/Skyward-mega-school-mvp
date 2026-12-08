begin;
create table public.teamville_members(
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check(char_length(name) between 2 and 120),
  role text not null check(role in ('admin','teacher','student')),
  active boolean not null default true,
  password_ready boolean not null default false
);
create table public.teamville_class_access(
  teacher_id uuid not null references public.teamville_members(user_id) on delete cascade,
  class_name text not null,
  primary key(teacher_id,class_name)
);
create table public.teamville_pupils(
  id uuid primary key,
  candidate_key text not null unique,
  name text not null,
  historical_class text not null,
  current_class text,
  current_session text not null default '2026/2027',
  progression_state text not null check(progression_state in ('advanced','needs_review','leaver_review','confirmed')),
  identity_reviewed boolean not null default false,
  admission_number text unique
);
create table public.teamville_student_access(
  user_id uuid not null references public.teamville_members(user_id) on delete cascade,
  pupil_id uuid not null references public.teamville_pupils(id) on delete cascade,
  primary key(user_id,pupil_id)
);
create table public.teamville_result_archive(
  id uuid primary key,
  pupil_id uuid not null references public.teamville_pupils(id),
  export_set text not null check(export_set in ('first','second','unlabelled')),
  original_class text not null,
  session_label text,
  term integer check(term between 1 and 3),
  verified boolean not null default false,
  subjects jsonb not null check(jsonb_typeof(subjects)='array'),
  source_overall jsonb not null default '{}'::jsonb,
  entered_subjects integer not null,
  source_file text not null,
  source_row integer not null,
  review_count integer not null default 0,
  unique(pupil_id,export_set)
);
create index teamville_archive_pupil on public.teamville_result_archive(pupil_id);
create index teamville_pupils_class on public.teamville_pupils(current_class);
alter table public.teamville_members enable row level security;
alter table public.teamville_class_access enable row level security;
alter table public.teamville_pupils enable row level security;
alter table public.teamville_student_access enable row level security;
alter table public.teamville_result_archive enable row level security;
revoke all on public.teamville_members,public.teamville_class_access,public.teamville_pupils,public.teamville_student_access,public.teamville_result_archive from public,anon,authenticated;
grant select on public.teamville_members,public.teamville_class_access,public.teamville_pupils,public.teamville_student_access,public.teamville_result_archive to authenticated;
grant all on public.teamville_members,public.teamville_class_access,public.teamville_pupils,public.teamville_student_access,public.teamville_result_archive to service_role;

create function public.teamville_role() returns text language sql stable security definer set search_path='' as $$
  select role from public.teamville_members where user_id=(select auth.uid()) and active=true;
$$;
create function public.teamville_can_read_pupil(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select case public.teamville_role()
    when 'admin' then true
    when 'teacher' then exists(select 1 from public.teamville_pupils p join public.teamville_class_access a on a.class_name=p.current_class where p.id=p_id and a.teacher_id=(select auth.uid()))
    when 'student' then exists(select 1 from public.teamville_student_access where user_id=(select auth.uid()) and pupil_id=p_id)
    else false end;
$$;
revoke all on function public.teamville_role() from public,anon;
revoke all on function public.teamville_can_read_pupil(uuid) from public,anon;
grant execute on function public.teamville_role(), public.teamville_can_read_pupil(uuid) to authenticated,service_role;
create policy teamville_members_read on public.teamville_members for select to authenticated using(user_id=(select auth.uid()) or (select public.teamville_role())='admin');
create policy teamville_classes_read on public.teamville_class_access for select to authenticated using(teacher_id=(select auth.uid()) or (select public.teamville_role())='admin');
create policy teamville_pupils_read on public.teamville_pupils for select to authenticated using(public.teamville_can_read_pupil(id));
create policy teamville_student_links_read on public.teamville_student_access for select to authenticated using(user_id=(select auth.uid()) or (select public.teamville_role())='admin');
create policy teamville_archive_read on public.teamville_result_archive for select to authenticated using(public.teamville_can_read_pupil(pupil_id) and ((select public.teamville_role()) in ('admin','teacher') or verified=true));

create function public.teamville_finish_setup() returns void language plpgsql security definer set search_path='' as $$
begin
  if (select public.teamville_role()) is null then raise exception 'Access denied'; end if;
  update public.teamville_members set password_ready=true where user_id=(select auth.uid()) and active=true;
end;
$$;
revoke all on function public.teamville_finish_setup() from public,anon;
grant execute on function public.teamville_finish_setup() to authenticated;
comment on table public.teamville_pupils is 'Previous-year pupil candidates. Current class progression is separate from historical result class. No admission numbers or identities inferred.';
comment on table public.teamville_result_archive is 'Unverified historical exports. Unknown academic year and terms remain null. Student access requires verification and a trusted pupil-account link.';
commit;
