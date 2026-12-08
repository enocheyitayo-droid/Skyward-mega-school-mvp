begin;
create table public.teamville_report_feedback (
 cycle_id uuid references public.teamville_term_cycles(id) on delete cascade,
 pupil_id uuid references public.teamville_pupils(id) on delete cascade,
 feedback jsonb not null,
 primary key (cycle_id, pupil_id)
);
alter table public.teamville_report_feedback enable row level security;
revoke all on public.teamville_report_feedback from public,anon,authenticated;
grant select on public.teamville_report_feedback to authenticated;
create policy staff_report_feedback on public.teamville_report_feedback for select to authenticated using (
 exists(select 1 from public.teamville_term_cycles c where c.id=cycle_id and public.teamville_can_teach(c.class_name))
);
create function public.teamville_save_report_feedback(p_cycle uuid,p_pupil uuid,p_feedback jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare cycle public.teamville_term_cycles; field text; value text;
begin
 select * into cycle from public.teamville_term_cycles where id=p_cycle for update;
 if cycle.id is null or not coalesce(public.teamville_can_teach(cycle.class_name),false)
    or cycle.state not in ('draft','returned') then raise exception 'Editable class sheet required'; end if;
 if not exists(select 1 from public.teamville_pupils where id=p_pupil and current_class=cycle.class_name
   and current_session=cycle.session and enrolment_status='active') then raise exception 'Pupil not in class'; end if;
 if jsonb_typeof(p_feedback) is distinct from 'object' then raise exception 'Invalid feedback'; end if;
 for field,value in select * from jsonb_each_text(p_feedback) loop
  if value is null or jsonb_typeof(p_feedback->field) <> 'string' or (field='comment' and char_length(value)>500)
     or (field<>'comment' and (field not in ('Punctuality','Class participation','Conduct','Homework')
     or value not in ('','Very good','Good','Needs support'))) then raise exception 'Invalid feedback'; end if;
 end loop;
 insert into public.teamville_report_feedback values(p_cycle,p_pupil,p_feedback)
 on conflict (cycle_id,pupil_id) do update set feedback=excluded.feedback;
end;
$$;
revoke all on function public.teamville_save_report_feedback(uuid,uuid,jsonb) from public,anon;
grant execute on function public.teamville_save_report_feedback(uuid,uuid,jsonb) to authenticated;
create function public.teamville_snapshot_report_feedback() returns trigger language plpgsql security definer set search_path='' as $$
declare feedback_data jsonb;
begin
 select f.feedback into feedback_data from public.teamville_report_feedback f
 join public.teamville_report_runs r on r.cycle_id=f.cycle_id
 where r.id=new.run_id and f.pupil_id=new.pupil_id;
 if feedback_data is not null then new.payload=new.payload||jsonb_build_object('teacher_feedback',feedback_data); end if;
 return new;
end;
$$;
revoke all on function public.teamville_snapshot_report_feedback() from public,anon,authenticated;
create trigger snapshot_teacher_feedback before insert on public.teamville_report_snapshots
for each row execute function public.teamville_snapshot_report_feedback();
commit;
