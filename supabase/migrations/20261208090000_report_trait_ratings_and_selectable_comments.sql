begin;

create or replace function public.teamville_save_report_feedback(p_cycle uuid,p_pupil uuid,p_feedback jsonb)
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
  if jsonb_typeof(p_feedback->field) is distinct from 'string' then raise exception 'Invalid feedback'; end if;
  if field='comment' then
   if char_length(value)>500 then raise exception 'Invalid feedback'; end if;
  elsif field in ('Punctuality','Class participation','Conduct','Homework') then
   if value not in ('','Very good','Good','Needs support') then raise exception 'Invalid classroom rating'; end if;
  elsif field in (
   'Affective: Attentiveness','Affective: Honesty','Affective: Neatness','Affective: Politeness',
   'Affective: Punctuality','Affective: Self-control',
   'Psychomotor: Handling of tools','Psychomotor: Drawing and painting','Psychomotor: Handwriting',
   'Psychomotor: Speech fluency','Psychomotor: Sports and games'
  ) then
   if value not in ('','5','4','3','2','1') then raise exception 'Invalid trait rating'; end if;
  else
   raise exception 'Invalid feedback field';
  end if;
 end loop;
 insert into public.teamville_report_feedback(cycle_id,pupil_id,feedback)
 values(p_cycle,p_pupil,p_feedback)
 on conflict (cycle_id,pupil_id) do update
 set feedback=public.teamville_report_feedback.feedback||excluded.feedback;
end;
$$;

create or replace function public.teamville_save_hos_report_comments(p_cycle uuid,p_comments jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare cycle public.teamville_term_cycles; item record; pupil uuid;
begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required'; end if;
 select * into cycle from public.teamville_term_cycles where id=p_cycle for update;
 if cycle.id is null or cycle.state is distinct from 'submitted' then raise exception 'Submitted class sheet required'; end if;
 if jsonb_typeof(p_comments) is distinct from 'object' or jsonb_object_length(p_comments)>150 then
  raise exception 'Invalid Head of School comments';
 end if;
 for item in select * from jsonb_each_text(p_comments) loop
  pupil=item.key::uuid;
  if item.value is null or item.value not in (
   'An impressive result. Keep shining like a star, {name}.',
   'Excellent effort, {name}. Keep aiming high and doing your best.',
   'A commendable performance, {name}. Keep up the good work.',
   'Wonderful progress, {name}. Stay curious and keep learning.',
   'Well done, {name}. Your effort is paying off; keep moving forward.'
  ) then raise exception 'Invalid Head of School comment'; end if;
  if not exists(select 1 from public.teamville_pupils where id=pupil and current_class=cycle.class_name
    and current_session=cycle.session and enrolment_status='active') then raise exception 'Pupil not in class'; end if;
  insert into public.teamville_report_feedback(cycle_id,pupil_id,feedback)
   values(p_cycle,pupil,jsonb_build_object('hos_comment',item.value))
   on conflict (cycle_id,pupil_id) do update
   set feedback=public.teamville_report_feedback.feedback||excluded.feedback;
 end loop;
end;
$$;

alter function public.teamville_save_report_feedback(uuid,uuid,jsonb) owner to postgres;
alter function public.teamville_save_hos_report_comments(uuid,jsonb) owner to postgres;
revoke all on function public.teamville_save_report_feedback(uuid,uuid,jsonb) from public,anon;
grant execute on function public.teamville_save_report_feedback(uuid,uuid,jsonb) to authenticated;
revoke all on function public.teamville_save_hos_report_comments(uuid,jsonb) from public,anon;
grant execute on function public.teamville_save_hos_report_comments(uuid,jsonb) to authenticated;

commit;
