begin;
-- Never reinterpret previously entered marks on a different scale.
do $$begin
 if exists(select 1 from public.teamville_term_cycles c join public.teamville_term_marks m on m.cycle_id=c.id where c.kind='midterm' and c.midterm_max<>40 and m.midterm is not null) then raise exception 'Existing midterm marks use a different maximum; review before converting';end if;
 if exists(select 1 from public.teamville_term_cycles a join public.teamville_term_cycles b on (a.class_name,a.session,a.term)=(b.class_name,b.session,b.term) where a.kind='midterm' and b.kind='exam' and a.subjects<>b.subjects) then raise exception 'Align the existing midterm and exam subjects before linking CA';end if;
end;$$;
update public.teamville_term_cycles set midterm_max=40 where kind='midterm';
alter table public.teamville_term_cycles alter column midterm_max set default 40;
alter table public.teamville_term_cycles add constraint midterm_is_ca40 check(kind<>'midterm' or midterm_max=40);
update public.teamville_term_rules set midterm_max=40,source_note='Owner confirmed on 3 November 2026: midterm is CA /40; end-of-term report combines the same CA /40 with exam /60. Separate published downloads.' where session='2026/2027' and term=1;
insert into public.teamville_term_cycles(class_name,session,term,kind,subjects,midterm_max,created_by)
 select class_name,session,term,case kind when 'midterm' then 'exam' else 'midterm' end,subjects,40,created_by from public.teamville_term_cycles c where not exists(select 1 from public.teamville_term_cycles p where (p.class_name,p.session,p.term)=(c.class_name,c.session,c.term) and p.kind<>c.kind);

alter function public.teamville_open_term_cycle(text,text,integer,text,text[],numeric) rename to teamville_open_term_cycle_unlinked;
revoke execute on function public.teamville_open_term_cycle_unlinked(text,text,integer,text,text[],numeric) from authenticated;
create function public.teamville_open_term_cycle(p_class text,p_session text,p_term integer,p_kind text,p_subjects text[],p_midterm_max numeric default 40) returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid;ex uuid;begin
 if p_kind not in ('midterm','exam') or not coalesce(public.teamville_can_teach(p_class),false) then raise exception 'Class access required';end if;
 if p_kind='midterm' and p_midterm_max<>40 then raise exception 'Midterm CA is out of 40';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_class||'/'||p_session||'/'||p_term,0));
 mid=public.teamville_open_term_cycle_unlinked(p_class,p_session,p_term,'midterm',p_subjects,40);
 ex=public.teamville_open_term_cycle_unlinked(p_class,p_session,p_term,'exam',p_subjects,40);
 return case p_kind when 'midterm' then mid else ex end;
end;$$;
revoke all on function public.teamville_open_term_cycle(text,text,integer,text,text[],numeric) from public,anon;grant execute on function public.teamville_open_term_cycle(text,text,integer,text,text[],numeric) to authenticated;

create function public.teamville_sync_ca_marks() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;paired public.teamville_term_cycles;score numeric;begin
 if pg_trigger_depth()>1 then return new;end if;
 select * into c from public.teamville_term_cycles where id=new.cycle_id;
 if tg_op='UPDATE' then
  if (c.kind='midterm' and new.midterm is not distinct from old.midterm) or (c.kind='exam' and new.ca is not distinct from old.ca) then return new;end if;
 end if;
 select * into paired from public.teamville_term_cycles where (class_name,session,term)=(c.class_name,c.session,c.term) and kind<>c.kind for update;
 if paired.id is null or not (new.subject=any(paired.subjects)) then raise exception 'Matching midterm and final subject sheet required';end if;
 score=case c.kind when 'midterm' then new.midterm else new.ca end;
 if score is null and not exists(select 1 from public.teamville_term_marks where cycle_id=paired.id and pupil_id=new.pupil_id and subject=new.subject) then return new;end if;
 update public.teamville_term_cycles set state=case when state in ('submitted','published') then 'returned' else state end,review_note=case when state in ('submitted','published') then 'CA updated in the linked report. Check and submit a new version for approval.' else review_note end,updated_at=now() where id=paired.id;
 if c.kind='midterm' then
  insert into public.teamville_term_marks(cycle_id,pupil_id,subject,ca,recorded_by) values(paired.id,new.pupil_id,new.subject,score,new.recorded_by) on conflict(cycle_id,pupil_id,subject) do update set ca=excluded.ca,recorded_by=excluded.recorded_by,updated_at=now();
 else
  insert into public.teamville_term_marks(cycle_id,pupil_id,subject,midterm,recorded_by) values(paired.id,new.pupil_id,new.subject,score,new.recorded_by) on conflict(cycle_id,pupil_id,subject) do update set midterm=excluded.midterm,recorded_by=excluded.recorded_by,updated_at=now();
 end if;
 return new;
end;$$;
revoke all on function public.teamville_sync_ca_marks() from public,anon,authenticated;
create trigger teamville_ca_link after insert or update on public.teamville_term_marks for each row execute function public.teamville_sync_ca_marks();

-- Preserve entered values if this is applied after CA-only entry.
do $$begin
 if exists(select 1 from public.teamville_term_marks m join public.teamville_term_cycles a on a.id=m.cycle_id join public.teamville_term_cycles b on (a.class_name,a.session,a.term)=(b.class_name,b.session,b.term) and b.kind='exam' join public.teamville_term_marks e on e.cycle_id=b.id and e.pupil_id=m.pupil_id and e.subject=m.subject where a.kind='midterm' and m.midterm is not null and e.ca is not null and m.midterm<>e.ca) then raise exception 'Conflicting CA marks require review';end if;
end;$$;
update public.teamville_term_marks m set midterm=m.midterm from public.teamville_term_cycles c where c.id=m.cycle_id and c.kind='midterm' and m.midterm is not null;
-- Explicit backfill where one of the paired sheets has no row yet.
insert into public.teamville_term_marks(cycle_id,pupil_id,subject,ca,recorded_by)
 select b.id,m.pupil_id,m.subject,m.midterm,m.recorded_by from public.teamville_term_marks m join public.teamville_term_cycles a on a.id=m.cycle_id and a.kind='midterm' join public.teamville_term_cycles b on (a.class_name,a.session,a.term)=(b.class_name,b.session,b.term) and b.kind='exam' where m.midterm is not null on conflict(cycle_id,pupil_id,subject) do update set ca=coalesce(public.teamville_term_marks.ca,excluded.ca);
insert into public.teamville_term_marks(cycle_id,pupil_id,subject,midterm,recorded_by)
 select b.id,m.pupil_id,m.subject,m.ca,m.recorded_by from public.teamville_term_marks m join public.teamville_term_cycles a on a.id=m.cycle_id and a.kind='exam' join public.teamville_term_cycles b on (a.class_name,a.session,a.term)=(b.class_name,b.session,b.term) and b.kind='midterm' where m.ca is not null on conflict(cycle_id,pupil_id,subject) do update set midterm=coalesce(public.teamville_term_marks.midterm,excluded.midterm);

create or replace function public.teamville_report_is_current(p_run uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.teamville_term_cycles where current_run=p_run);$$;
create or replace function public.teamville_can_read_cycle(p_cycle uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.teamville_term_cycles c where c.id=p_cycle and (public.teamville_can_teach(c.class_name) or exists(select 1 from public.teamville_report_snapshots s where s.run_id=c.current_run and public.teamville_can_read_pupil(s.pupil_id))));$$;
create function public.teamville_reopen_term_cycle(p_cycle uuid,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;begin
 select * into c from public.teamville_term_cycles where id=p_cycle for update;
 if c.id is null or not coalesce(public.teamville_can_teach(c.class_name),false) then raise exception 'Class access required';end if;
 if c.state not in ('submitted','published') or char_length(trim(coalesce(p_note,''))) not between 3 and 2000 then raise exception 'Correction reason required';end if;
 update public.teamville_term_cycles set state='returned',review_note=p_note,updated_at=now() where id=c.id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'results.reopened',c.id,jsonb_build_object('reason',p_note,'published_version_kept',c.current_run));
end;$$;
revoke all on function public.teamville_reopen_term_cycle(uuid,text) from public,anon;grant execute on function public.teamville_reopen_term_cycle(uuid,text) to authenticated;

alter function public.teamville_review_term_cycle(uuid,boolean,text) rename to teamville_review_term_cycle_base;
revoke execute on function public.teamville_review_term_cycle_base(uuid,boolean,text) from authenticated;
create function public.teamville_review_term_cycle(p_cycle uuid,p_publish boolean,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
declare run uuid;c public.teamville_term_cycles;mid_run uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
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
revoke all on function public.teamville_review_term_cycle(uuid,boolean,text) from public,anon;grant execute on function public.teamville_review_term_cycle(uuid,boolean,text) to authenticated;

alter function public.teamville_replace_cycle_subjects(uuid,text[],text,numeric) rename to teamville_replace_cycle_subjects_base;
revoke execute on function public.teamville_replace_cycle_subjects_base(uuid,text[],text,numeric) from authenticated;
create function public.teamville_replace_cycle_subjects(p_cycle uuid,p_subjects text[],p_note text,p_midterm_max numeric default null) returns void language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;other_id uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_midterm_max is not null and p_midterm_max<>40 then raise exception 'Midterm CA is out of 40';end if;
 select * into c from public.teamville_term_cycles where id=p_cycle;
 select id into other_id from public.teamville_term_cycles where (class_name,session,term)=(c.class_name,c.session,c.term) and kind<>c.kind;
 perform public.teamville_replace_cycle_subjects_base(p_cycle,p_subjects,p_note,40);
 if other_id is not null then perform public.teamville_replace_cycle_subjects_base(other_id,p_subjects,p_note,40);end if;
end;$$;
revoke all on function public.teamville_replace_cycle_subjects(uuid,text[],text,numeric) from public,anon;grant execute on function public.teamville_replace_cycle_subjects(uuid,text[],text,numeric) to authenticated;
commit;
