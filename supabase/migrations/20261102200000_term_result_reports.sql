begin;
create table public.teamville_term_rules(
 session text not null,term integer not null check(term between 1 and 3),ca_max numeric not null check(ca_max>=0),exam_max numeric not null check(exam_max>0),midterm_max numeric not null check(midterm_max>0),
 bands jsonb not null check(jsonb_typeof(bands)='array'),source_note text not null,primary key(session,term),check(ca_max+exam_max=100)
);
-- Explicitly confirmed by the school owner in this conversation on 2 November 2026.
insert into public.teamville_term_rules values('2026/2027',1,40,60,100,'[{"grade":"A","min":80},{"grade":"B","min":70},{"grade":"C","min":60},{"grade":"D","min":50},{"grade":"E","min":0}]','Owner confirmed A80/B70/C60/D50/Ebelow50 and CA40+Exam60 for Term 1. Midterm is a separate percentage report.');
create table public.teamville_term_cycles(
 id uuid primary key default gen_random_uuid(),class_name text not null,session text not null,term integer not null,
 kind text not null check(kind in ('midterm','exam')),subjects text[] not null check(cardinality(subjects) between 1 and 35),
 state text not null default 'draft' check(state in ('draft','submitted','published','returned')),review_note text,midterm_max numeric not null default 100 check(midterm_max>0 and midterm_max<=1000),
 current_run uuid,created_by uuid not null references public.teamville_members(user_id),updated_at timestamptz not null default now(),
 unique(class_name,session,term,kind),foreign key(session,term) references public.teamville_term_rules(session,term)
);
create table public.teamville_term_marks(
 cycle_id uuid not null references public.teamville_term_cycles(id),pupil_id uuid not null references public.teamville_pupils(id),subject text not null,
 ca numeric(8,2),exam numeric(8,2),midterm numeric(8,2),recorded_by uuid not null references public.teamville_members(user_id),updated_at timestamptz not null default now(),primary key(cycle_id,pupil_id,subject)
);
create table public.teamville_report_runs(
 id uuid primary key default gen_random_uuid(),cycle_id uuid not null references public.teamville_term_cycles(id),version integer not null,
 published_by uuid not null references public.teamville_members(user_id),published_at timestamptz not null default now(),pupil_count integer not null,cohort_count integer not null,
 note text,unique(cycle_id,version)
);
alter table public.teamville_term_cycles add foreign key(current_run) references public.teamville_report_runs(id);
create table public.teamville_report_snapshots(
 id uuid primary key default gen_random_uuid(),run_id uuid not null references public.teamville_report_runs(id),pupil_id uuid not null references public.teamville_pupils(id),payload jsonb not null,unique(run_id,pupil_id)
);
create index teamville_report_pupil on public.teamville_report_snapshots(pupil_id);
create function public.teamville_report_is_current(p_run uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.teamville_term_cycles c where c.current_run=p_run and c.state='published');$$;
do $$declare t text;begin foreach t in array array['teamville_term_rules','teamville_term_cycles','teamville_term_marks','teamville_report_runs','teamville_report_snapshots'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);execute format('grant all on public.%I to service_role',t);
end loop;end;$$;
create policy term_rules_read on public.teamville_term_rules for select to authenticated using(public.teamville_role() is not null);
create policy term_snapshot_read on public.teamville_report_snapshots for select to authenticated using(public.teamville_can_read_pupil(pupil_id) and (public.teamville_role() in ('admin','teacher') or public.teamville_report_is_current(run_id)));
create policy term_runs_read on public.teamville_report_runs for select to authenticated using(exists(select 1 from public.teamville_term_cycles c where c.id=teamville_report_runs.cycle_id and public.teamville_can_teach(c.class_name)) or exists(select 1 from public.teamville_report_snapshots s where s.run_id=teamville_report_runs.id and public.teamville_can_read_pupil(s.pupil_id) and public.teamville_report_is_current(s.run_id)));
-- Use a definer helper to avoid the cycle/run/snapshot read policies recursing.
create function public.teamville_can_read_cycle(p_cycle uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.teamville_term_cycles c where c.id=p_cycle and (public.teamville_can_teach(c.class_name) or (c.state='published' and exists(select 1 from public.teamville_report_snapshots s where s.run_id=c.current_run and public.teamville_can_read_pupil(s.pupil_id)))));
$$;
create policy term_cycles_read on public.teamville_term_cycles for select to authenticated using(public.teamville_can_read_cycle(id));
create policy term_marks_read on public.teamville_term_marks for select to authenticated using(exists(select 1 from public.teamville_term_cycles c where c.id=cycle_id and public.teamville_can_teach(c.class_name)));

create function public.teamville_open_term_cycle(p_class text,p_session text,p_term integer,p_kind text,p_subjects text[],p_midterm_max numeric default 100) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;begin
 if not coalesce(public.teamville_can_teach(p_class),false) then raise exception 'Class access required';end if;
 if not exists(select 1 from public.teamville_pupils where current_class=p_class and current_session=p_session and enrolment_status='active') then raise exception 'No active class pupils';end if;
 if cardinality(p_subjects) not between 1 and 35 or exists(select 1 from unnest(p_subjects) s where char_length(trim(s)) not between 1 and 100) or (select count(distinct lower(trim(s))) from unnest(p_subjects) s)<>cardinality(p_subjects) then raise exception 'Choose unique subject names';end if;
 select id into rid from public.teamville_term_cycles where class_name=p_class and session=p_session and term=p_term and kind=p_kind;
 if rid is not null then return rid;end if;
 insert into public.teamville_term_cycles(class_name,session,term,kind,subjects,midterm_max,created_by) values(p_class,p_session,p_term,p_kind,array(select trim(s) from unnest(p_subjects) s),p_midterm_max,auth.uid()) returning id into rid;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'results.cycle_opened',rid,jsonb_build_object('class',p_class,'kind',p_kind,'subjects',p_subjects));return rid;
end;$$;
create function public.teamville_save_term_marks(p_cycle uuid,p_rows jsonb,p_submit boolean) returns void language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;rules public.teamville_term_rules;r jsonb;pid uuid;s text;ca numeric;ex numeric;mid numeric;begin
 select * into c from public.teamville_term_cycles where id=p_cycle for update;
 if c.id is null or not coalesce(public.teamville_can_teach(c.class_name),false) then raise exception 'Class access required';end if;
 if c.state not in ('draft','returned') then raise exception 'Submitted results are locked';end if;
 select * into rules from public.teamville_term_rules where session=c.session and term=c.term;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'Invalid score rows';end if;
 if (select count(distinct (x->>'id')||'/'||(x->>'subject')) from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) then raise exception 'Duplicate pupil subject';end if;
 for r in select * from jsonb_array_elements(p_rows) loop
  pid=(r->>'id')::uuid;s=trim(r->>'subject');
  if s is null or not (s=any(c.subjects)) or not exists(select 1 from public.teamville_pupils where id=pid and current_class=c.class_name and current_session=c.session and enrolment_status='active') then raise exception 'Pupil or subject not in this class';end if;
  ca=null;ex=null;mid=null;
  if c.kind='exam' then
   if coalesce(r->>'midterm','')<>'' then raise exception 'Use CA and exam columns for examination reports';end if;
   if coalesce(r->>'ca','')<>'' then if (r->>'ca') !~ '^[0-9]+([.][0-9]{1,2})?$' then raise exception 'Invalid CA mark';end if;ca=(r->>'ca')::numeric;end if;
   if coalesce(r->>'exam','')<>'' then if (r->>'exam') !~ '^[0-9]+([.][0-9]{1,2})?$' then raise exception 'Invalid exam mark';end if;ex=(r->>'exam')::numeric;end if;
   if ca<0 or ca>rules.ca_max or ex<0 or ex>rules.exam_max then raise exception 'Marks exceed approved maximum';end if;
  else
   if coalesce(r->>'ca','')<>'' or coalesce(r->>'exam','')<>'' then raise exception 'Use the midterm column for midterm reports';end if;
   if coalesce(r->>'midterm','')<>'' then if (r->>'midterm') !~ '^[0-9]+([.][0-9]{1,2})?$' then raise exception 'Invalid midterm mark';end if;mid=(r->>'midterm')::numeric;end if;
   if mid<0 or mid>c.midterm_max then raise exception 'Marks exceed approved maximum';end if;
  end if;
  insert into public.teamville_term_marks(cycle_id,pupil_id,subject,ca,exam,midterm,recorded_by) values(c.id,pid,s,ca,ex,mid,auth.uid()) on conflict(cycle_id,pupil_id,subject) do update set ca=excluded.ca,exam=excluded.exam,midterm=excluded.midterm,recorded_by=auth.uid(),updated_at=now();
 end loop;
 if p_submit and not exists(select 1 from public.teamville_term_marks m where m.cycle_id=c.id and (m.ca is not null or m.exam is not null or m.midterm is not null)) then raise exception 'Enter marks before submitting';end if;
 update public.teamville_term_cycles set state=case when p_submit then 'submitted' else 'draft' end,updated_at=now() where id=c.id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),case when p_submit then 'results.submitted' else 'results.marks_saved' end,c.id,jsonb_build_object('rows',jsonb_array_length(p_rows)));
end;$$;
create function public.teamville_submit_term_cycle(p_cycle uuid) returns void language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;begin
 select * into c from public.teamville_term_cycles where id=p_cycle for update;
 if c.id is null or not coalesce(public.teamville_can_teach(c.class_name),false) then raise exception 'Class access required';end if;
 if c.state not in ('draft','returned') or not exists(select 1 from public.teamville_term_marks where cycle_id=c.id and (ca is not null or exam is not null or midterm is not null)) then raise exception 'Editable results with marks required';end if;
 update public.teamville_term_cycles set state='submitted',updated_at=now() where id=c.id;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'results.submitted',c.id);
end;$$;
create function public.teamville_review_term_cycle(p_cycle uuid,p_publish boolean,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;rules public.teamville_term_rules;p record;total numeric;average numeric;grade text;subjects jsonb;complete boolean;run uuid;version integer;n integer=0;cohort integer;
begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into c from public.teamville_term_cycles where id=p_cycle for update;
 if c.id is null then raise exception 'Result cycle unavailable';end if;
 if not p_publish then
  if c.state not in ('submitted','published') or char_length(trim(coalesce(p_note,''))) not between 3 and 2000 then raise exception 'Feedback required';end if;
  update public.teamville_term_cycles set state='returned',review_note=p_note,current_run=null,updated_at=now() where id=c.id;
  insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'results.returned',c.id,jsonb_build_object('note',p_note));return null;
 end if;
 if c.state<>'submitted' then raise exception 'Submit results before publication';end if;
 select * into rules from public.teamville_term_rules where session=c.session and term=c.term;
 select count(*) into cohort from public.teamville_pupils where current_class=c.class_name and current_session=c.session and enrolment_status='active';
 select coalesce(max(r.version),0)+1 into version from public.teamville_report_runs r where r.cycle_id=c.id;
 insert into public.teamville_report_runs(cycle_id,version,published_by,pupil_count,cohort_count,note) values(c.id,version,auth.uid(),0,cohort,p_note) returning id into run;
 for p in select * from public.teamville_pupils where current_class=c.class_name and current_session=c.session and enrolment_status='active' loop
  select bool_and(case when c.kind='exam' then m.ca is not null and m.exam is not null else m.midterm is not null end),
   sum(case when c.kind='exam' then m.ca+m.exam else m.midterm/c.midterm_max*100 end),
   jsonb_agg(jsonb_build_object('subject',s,'ca',m.ca,'exam',m.exam,'midterm',m.midterm,'total',case when c.kind='exam' then m.ca+m.exam else round(m.midterm/c.midterm_max*100,2) end,'grade',(select b->>'grade' from jsonb_array_elements(rules.bands) b where (b->>'min')::numeric<=case when c.kind='exam' then m.ca+m.exam else m.midterm/c.midterm_max*100 end order by (b->>'min')::numeric desc limit 1)) order by ordinal)
   into complete,total,subjects from unnest(c.subjects) with ordinality as u(s,ordinal) left join public.teamville_term_marks m on m.cycle_id=c.id and m.pupil_id=p.id and m.subject=s;
  if complete is distinct from true then continue;end if;
  average=round(total/cardinality(c.subjects),2);select b->>'grade' into grade from jsonb_array_elements(rules.bands) b where (b->>'min')::numeric<=average order by (b->>'min')::numeric desc limit 1;
  insert into public.teamville_report_snapshots(run_id,pupil_id,payload) values(run,p.id,jsonb_build_object('pupil_name',p.name,'admission_number',p.admission_number,'class_name',c.class_name,'session',c.session,'term',c.term,'kind',c.kind,'subjects',subjects,'total',round(total,2),'maximum',cardinality(c.subjects)*100,'average',average,'grade',grade,'ca_max',rules.ca_max,'exam_max',rules.exam_max,'midterm_max',c.midterm_max,'bands',rules.bands,'version',version));n=n+1;
 end loop;
 if n=0 then raise exception 'No complete pupil reports to publish';end if;
 update public.teamville_report_runs set pupil_count=n where id=run;
 with positions as(select id,rank() over(order by (payload->>'total')::numeric desc) position from public.teamville_report_snapshots where run_id=run)
 update public.teamville_report_snapshots s set payload=s.payload||jsonb_build_object('position',pos.position,'ranked_pupils',n,'cohort_pupils',cohort,'provisional',n<cohort) from positions pos where s.id=pos.id;
 update public.teamville_term_cycles set state='published',current_run=run,review_note=p_note,updated_at=now() where id=c.id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'results.published',c.id,jsonb_build_object('run',run,'version',version,'reports',n,'cohort',cohort));return run;
end;$$;
create function public.teamville_replace_cycle_subjects(p_cycle uuid,p_subjects text[],p_note text,p_midterm_max numeric default null) returns void language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into c from public.teamville_term_cycles where id=p_cycle for update;if c.id is null then raise exception 'Class sheet unavailable';end if;
 if cardinality(p_subjects) not between 1 and 35 or exists(select 1 from unnest(p_subjects) s where char_length(trim(s)) not between 1 and 100) or (select count(distinct lower(trim(s))) from unnest(p_subjects) s)<>cardinality(p_subjects) or char_length(trim(coalesce(p_note,'')))<3 then raise exception 'Valid subjects and correction note required';end if;
 if p_midterm_max is not null and (p_midterm_max<=0 or p_midterm_max>1000 or exists(select 1 from public.teamville_term_marks m where m.cycle_id=p_cycle and m.midterm>p_midterm_max)) then raise exception 'Maximum must include all recorded marks';end if;
 update public.teamville_term_cycles set subjects=array(select trim(s) from unnest(p_subjects) s),midterm_max=coalesce(p_midterm_max,midterm_max),state=case when state='draft' then 'draft' else 'returned' end,current_run=null,review_note=p_note,updated_at=now() where id=p_cycle;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'results.subjects_corrected',p_cycle,jsonb_build_object('old_subjects',c.subjects,'new_subjects',p_subjects,'note',p_note));
end;$$;
create unique index teamville_verified_archive_term on public.teamville_result_archive(pupil_id,session_label,term) where verified;
create function public.teamville_review_historical_report(p_report uuid,p_term integer,p_publish boolean,p_checked boolean) returns void language plpgsql security definer set search_path='' as $$
declare pid uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_publish and (p_checked is distinct from true or p_term is null or p_term not between 1 and 3) then raise exception 'Check pupil, source marks and term first';end if;
 update public.teamville_result_archive set verified=p_publish,term=case when p_publish then p_term else term end where id=p_report returning pupil_id into pid;
 if pid is null then raise exception 'Historical record unavailable';end if;
 if p_publish then update public.teamville_pupils set identity_reviewed=true where id=pid;end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),case when p_publish then 'history.published' else 'history.withdrawn' end,p_report,jsonb_build_object('term',p_term));
end;$$;
do $$declare f record;begin for f in select oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and proname in ('teamville_report_is_current','teamville_can_read_cycle','teamville_open_term_cycle','teamville_save_term_marks','teamville_submit_term_cycle','teamville_review_term_cycle','teamville_review_historical_report','teamville_replace_cycle_subjects') loop
 execute format('revoke all on function %s from public,anon',f.sig);execute format('grant execute on function %s to authenticated',f.sig);
end loop;end;$$;
commit;
