begin;
create or replace function public.teamville_review_term_cycle(p_cycle uuid,p_publish boolean,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
declare run uuid;c public.teamville_term_cycles;mid_run uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into c from public.teamville_term_cycles where id=p_cycle;
 perform 1 from public.teamville_term_cycles where (class_name,session,term)=(c.class_name,c.session,c.term) order by id for update;
 select * into c from public.teamville_term_cycles where id=p_cycle;
 if p_publish and c.kind='exam' then
  select current_run into mid_run from public.teamville_term_cycles where (class_name,session,term)=(c.class_name,c.session,c.term) and kind='midterm';
  if mid_run is null or exists(select 1 from public.teamville_pupils p where p.current_class=c.class_name and p.current_session=c.session and p.enrolment_status='active'
   and not exists(select 1 from unnest(c.subjects) as u(name) left join public.teamville_term_marks m on m.cycle_id=c.id and m.pupil_id=p.id and m.subject=u.name where m.ca is null or m.exam is null)
   and not exists(select 1 from public.teamville_report_snapshots s where s.run_id=mid_run and s.pupil_id=p.id and not exists(select 1 from unnest(c.subjects) as u(name) join public.teamville_term_marks m on m.cycle_id=c.id and m.pupil_id=p.id and m.subject=u.name where not exists(select 1 from jsonb_array_elements(s.payload->'subjects') r where r->>'subject'=u.name and (r->>'midterm')::numeric=m.ca)))) then raise exception 'Publish the matching updated midterm CA reports before the final reports';end if;
 end if;
 run=public.teamville_review_term_cycle_base(p_cycle,p_publish,p_note);
 if run is not null then update public.teamville_report_snapshots s set payload=payload||jsonb_build_object('ca_is_midterm',true,'raw_total',(select sum((r->>'midterm')::numeric) from jsonb_array_elements(payload->'subjects') r),'raw_maximum',jsonb_array_length(payload->'subjects')*40) where s.run_id=run and payload->>'kind'='midterm';end if;
 return run;
end;$$;
commit;
