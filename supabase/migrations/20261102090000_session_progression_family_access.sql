begin;
alter table public.teamville_pupils add column historical_session text;
alter table public.teamville_pupils add column enrolment_status text not null default 'active' check(enrolment_status in ('active','leaver'));
alter table public.teamville_pupils alter column current_session drop not null;
alter table public.teamville_pupils drop constraint teamville_pupils_progression_state_check;
alter table public.teamville_pupils add constraint teamville_pupils_progression_state_check check(progression_state in ('advanced','needs_review','leaver_review','confirmed','completed'));
-- Owner confirmed this imported cohort's session and the complete class sequence.
update public.teamville_pupils set historical_session='2025/2026',
  current_class=case upper(trim(historical_class))
    when 'PRESCHOOL' then 'LDC 1' when 'LDC 1' then 'LDC 2' when 'LDC 2' then 'Nursery 1'
    when 'NURSERY 1' then 'Nursery 2' when 'NURSERY 2' then 'Grade 1'
    when 'GRADE 1' then 'Grade 2' when 'GRADE 2' then 'Grade 3' when 'GRADE 3' then 'Grade 4' when 'GRADE 4' then 'Grade 5' else null end,
  current_session=case when upper(trim(historical_class))='GRADE 5' then null else '2026/2027' end,
  enrolment_status=case when upper(trim(historical_class))='GRADE 5' then 'leaver' else 'active' end,
  progression_state=case when upper(trim(historical_class))='GRADE 5' then 'completed' else 'advanced' end;
update public.teamville_result_archive set session_label='2025/2026' where session_label is null;

alter table public.teamville_members drop constraint teamville_members_role_check;
alter table public.teamville_members add constraint teamville_members_role_check check(role in ('admin','teacher','student','parent'));
alter table public.teamville_class_access add column assigned_by uuid references public.teamville_members(user_id);
alter table public.teamville_student_access add column verified_by uuid references public.teamville_members(user_id);
alter table public.teamville_student_access add column verified_at timestamptz;
create table public.teamville_guardian_access(
  user_id uuid not null references public.teamville_members(user_id) on delete cascade,
  pupil_id uuid not null references public.teamville_pupils(id) on delete cascade,
  verified_by uuid not null references public.teamville_members(user_id),
  verified_at timestamptz not null default now(),
  primary key(user_id,pupil_id)
);
alter table public.teamville_guardian_access enable row level security;
revoke all on public.teamville_guardian_access from public,anon,authenticated;
grant select on public.teamville_guardian_access to authenticated;
grant all on public.teamville_guardian_access to service_role;
create policy teamville_guardian_links_read on public.teamville_guardian_access for select to authenticated using(user_id=(select auth.uid()) or (select public.teamville_role())='admin');
create or replace function public.teamville_can_read_pupil(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select case public.teamville_role()
    when 'admin' then true
    when 'teacher' then exists(select 1 from public.teamville_pupils p join public.teamville_class_access a on a.class_name=p.current_class where p.id=p_id and p.enrolment_status='active' and a.teacher_id=(select auth.uid()))
    when 'student' then exists(select 1 from public.teamville_student_access where user_id=(select auth.uid()) and pupil_id=p_id)
    when 'parent' then exists(select 1 from public.teamville_guardian_access where user_id=(select auth.uid()) and pupil_id=p_id)
    else false end;
$$;

create function public.teamville_admin_set_access(p_user_id uuid,p_classes text[],p_pupil_ids uuid[],p_verified boolean) returns void language plpgsql security definer set search_path='' as $$
declare target_role text;
begin
  if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator access required'; end if;
  select role into target_role from public.teamville_members where user_id=p_user_id;
  if target_role is null or target_role='admin' then raise exception 'Invalid account'; end if;
  if target_role='teacher' then
    if coalesce(cardinality(p_classes),0)<1 or cardinality(p_classes)>10 or exists(select 1 from unnest(p_classes) c where c<>all(array['Preschool','LDC 1','LDC 2','Nursery 1','Nursery 2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5'])) then raise exception 'Choose valid classes'; end if;
    delete from public.teamville_class_access where teacher_id=p_user_id;
    insert into public.teamville_class_access(teacher_id,class_name,assigned_by) select p_user_id,c,(select auth.uid()) from (select distinct unnest(p_classes) c) x;
  else
    if p_verified is distinct from true or coalesce(cardinality(p_pupil_ids),0)<1 or cardinality(p_pupil_ids)>20 or (target_role='student' and cardinality(p_pupil_ids)<>1) then raise exception 'Verified pupil links required'; end if;
    if (select count(*) from public.teamville_pupils where id=any(p_pupil_ids))<>cardinality(p_pupil_ids) then raise exception 'Invalid pupil'; end if;
    if target_role='student' then
      delete from public.teamville_student_access where user_id=p_user_id;
      insert into public.teamville_student_access(user_id,pupil_id,verified_by,verified_at) select p_user_id,p,(select auth.uid()),now() from unnest(p_pupil_ids) p;
    elsif target_role='parent' then
      delete from public.teamville_guardian_access where user_id=p_user_id;
      insert into public.teamville_guardian_access(user_id,pupil_id,verified_by) select p_user_id,p,(select auth.uid()) from unnest(p_pupil_ids) p;
    else raise exception 'Invalid account'; end if;
    update public.teamville_pupils set identity_reviewed=true where id=any(p_pupil_ids);
  end if;
end;
$$;
create function public.teamville_admin_set_active(p_user_id uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator access required'; end if;
  if p_user_id=(select auth.uid()) or not exists(select 1 from public.teamville_members where user_id=p_user_id and role<>'admin') then raise exception 'Invalid account'; end if;
  update public.teamville_members set active=p_active where user_id=p_user_id;
end;
$$;
revoke all on function public.teamville_admin_set_access(uuid,text[],uuid[],boolean),public.teamville_admin_set_active(uuid,boolean) from public,anon;
grant execute on function public.teamville_admin_set_access(uuid,text[],uuid[],boolean),public.teamville_admin_set_active(uuid,boolean) to authenticated;
commit;
