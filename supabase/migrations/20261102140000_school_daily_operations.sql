begin;
create function public.teamville_can_teach(p_class text) returns boolean language sql stable security definer set search_path='' as $$
 select public.teamville_role()='admin' or (public.teamville_role()='teacher' and exists(select 1 from public.teamville_class_access where teacher_id=auth.uid() and class_name=p_class));
$$;
create table public.teamville_staff_directory(
 id uuid primary key default gen_random_uuid(),name text not null,position text not null,class_name text,
 account_id uuid unique references public.teamville_members(user_id) on delete set null
);
insert into public.teamville_staff_directory(name,position,class_name) values
 ('Mrs Elizabeth Adebayo','Teacher','LDC 1'),('Ms Kelechi Uzochukwu','Teacher','LDC 1'),('Ms Vivian Elias','Teacher','LDC 2'),
 ('Ms Oluwakemi Odeyemi','Teacher','Nursery 1'),('Ms Oluwafunmilayo Ige','Teacher','Nursery 2'),('Ms Oluwaseun Adedokun','Teacher','Grade 1'),
 ('Mr Ubong-Abasi Emeh','Teacher','Grade 2'),('Mr Godswill Erakumeh','Teacher','Grade 3'),('Ms Oluwapelumi Ogunlade','Teacher','Grade 4'),('Mr Samuel Oduola','Teacher','Grade 5'),
 ('Ms Martha Patrick','School Admin',null),('Ms Oluwatosin Olawuyi','Assistant HOS',null),('Mrs Titilope Eleshinnla','HOS',null),
 ('Ms Adeola Abe','Bus Attendant',null),('Ms Rachael','School Cleaner',null),('Mr Michael Ezekiel','Security',null);
create table public.teamville_operation_audit(
 id uuid primary key default gen_random_uuid(),actor uuid not null references auth.users(id),action text not null,record_id uuid,
 detail jsonb not null default '{}'::jsonb,created_at timestamptz not null default now()
);
create table public.teamville_lesson_notes(
 id uuid primary key default gen_random_uuid(),class_name text not null,session text not null,term integer not null check(term between 1 and 3),
 week_start date not null,subject text not null check(char_length(subject) between 1 and 100),title text not null check(char_length(title) between 2 and 160),
 body text not null check(char_length(body) between 10 and 20000),state text not null default 'draft' check(state in ('draft','submitted','approved','returned')),
 author uuid not null references public.teamville_members(user_id),review_note text,updated_at timestamptz not null default now()
);
create table public.teamville_attendance(
 pupil_id uuid not null references public.teamville_pupils(id),school_date date not null,class_name text not null,session text not null,
 term integer not null check(term between 1 and 3),status text not null check(status in ('present','late','absent','excused')),
 recorded_by uuid not null references public.teamville_members(user_id),updated_at timestamptz not null default now(),primary key(pupil_id,school_date)
);
create table public.teamville_assessments(
 id uuid primary key default gen_random_uuid(),class_name text not null,session text not null,term integer not null check(term between 1 and 3),
 subject text not null check(char_length(subject) between 1 and 100),title text not null check(char_length(title) between 2 and 160),
 component text not null check(component in ('midterm','continuous','exam')),max_score numeric(8,2) not null check(max_score>0 and max_score<=1000),
 state text not null default 'draft' check(state in ('draft','submitted','published','returned')),created_by uuid not null references public.teamville_members(user_id),
 review_note text,updated_at timestamptz not null default now()
);
create table public.teamville_scores(
 assessment_id uuid not null references public.teamville_assessments(id) on delete cascade,pupil_id uuid not null references public.teamville_pupils(id),
 score numeric(8,2) not null check(score>=0),recorded_by uuid not null references public.teamville_members(user_id),updated_at timestamptz not null default now(),
 primary key(assessment_id,pupil_id)
);
create table public.teamville_fee_bills(
 id uuid primary key, pupil_id uuid not null references public.teamville_pupils(id),session text not null,term integer not null check(term between 1 and 3),
 description text not null check(char_length(description) between 2 and 200),amount_kobo bigint not null check(amount_kobo>0 and amount_kobo<=10000000000),due_date date not null,
 created_by uuid not null references public.teamville_members(user_id),created_at timestamptz not null default now(),void_reason text,voided_at timestamptz
);
create table public.teamville_fee_payments(
 id uuid primary key,bill_id uuid not null references public.teamville_fee_bills(id),amount_kobo bigint not null check(amount_kobo>0 and amount_kobo<=10000000000),
 payment_date date not null,method text not null check(method in ('cash','bank_transfer','pos')),reference text not null unique check(char_length(reference) between 3 and 100),
 recorded_by uuid not null references public.teamville_members(user_id),created_at timestamptz not null default now(),void_reason text,voided_at timestamptz
);
create index teamville_attendance_date on public.teamville_attendance(class_name,school_date);
create index teamville_fee_pupil on public.teamville_fee_bills(pupil_id);
create index teamville_fee_bill on public.teamville_fee_payments(bill_id);
create unique index teamville_fee_bill_category on public.teamville_fee_bills(pupil_id,session,term,lower(description)) where voided_at is null;
do $$declare t text;begin
 foreach t in array array['teamville_staff_directory','teamville_operation_audit','teamville_lesson_notes','teamville_attendance','teamville_assessments','teamville_scores','teamville_fee_bills','teamville_fee_payments'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end;$$;
create policy school_directory_read on public.teamville_staff_directory for select to authenticated using(public.teamville_role()='admin');
create policy school_audit_read on public.teamville_operation_audit for select to authenticated using(public.teamville_role()='admin');
create policy school_lesson_read on public.teamville_lesson_notes for select to authenticated using(public.teamville_role()='admin' or (author=auth.uid() and public.teamville_can_teach(class_name)));
create policy school_attendance_read on public.teamville_attendance for select to authenticated using(public.teamville_can_read_pupil(pupil_id));
create function public.teamville_can_read_assessment(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.teamville_assessments a where a.id=p_id and (public.teamville_can_teach(a.class_name) or (a.state='published' and exists(select 1 from public.teamville_scores s where s.assessment_id=a.id and public.teamville_can_read_pupil(s.pupil_id)))));
$$;
create policy school_assessment_read on public.teamville_assessments for select to authenticated using(public.teamville_can_read_assessment(id));
create policy school_scores_read on public.teamville_scores for select to authenticated using(public.teamville_can_read_pupil(pupil_id) and exists(select 1 from public.teamville_assessments a where a.id=assessment_id and (public.teamville_can_teach(a.class_name) or a.state='published')));
create policy school_bills_read on public.teamville_fee_bills for select to authenticated using(public.teamville_role()='admin' or (public.teamville_role() in ('parent','student') and public.teamville_can_read_pupil(pupil_id)));
create policy school_payments_read on public.teamville_fee_payments for select to authenticated using(exists(select 1 from public.teamville_fee_bills b where b.id=bill_id));

create function public.teamville_save_attendance(p_class text,p_date date,p_session text,p_term integer,p_rows jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r jsonb;pid uuid;st text;school_today date=(now() at time zone 'Africa/Lagos')::date;
begin
 if not coalesce(public.teamville_can_teach(p_class),false) then raise exception 'Class access required';end if;
 if p_term is null or p_term not between 1 and 3 or p_date is null or p_date>school_today or p_date<school_today-365 or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>150 or jsonb_array_length(p_rows)=0 then raise exception 'Invalid attendance';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) then raise exception 'Duplicate pupil';end if;
 for r in select * from jsonb_array_elements(p_rows) loop
  pid=(r->>'id')::uuid;st=r->>'status';
  if st is null or st not in ('','present','late','absent','excused') or not exists(select 1 from public.teamville_pupils where id=pid and current_class=p_class and current_session=p_session and enrolment_status='active') then raise exception 'Invalid pupil or status';end if;
  if st='' then delete from public.teamville_attendance where pupil_id=pid and school_date=p_date;
  else insert into public.teamville_attendance(pupil_id,school_date,class_name,session,term,status,recorded_by) values(pid,p_date,p_class,p_session,p_term,st,auth.uid())
   on conflict(pupil_id,school_date) do update set status=excluded.status,term=excluded.term,recorded_by=auth.uid(),updated_at=now();end if;
 end loop;
 insert into public.teamville_operation_audit(actor,action,detail) values(auth.uid(),'attendance.saved',jsonb_build_object('class',p_class,'date',p_date,'rows',p_rows));
end;$$;
create function public.teamville_save_lesson(p_id uuid,p_class text,p_session text,p_term integer,p_week date,p_subject text,p_title text,p_body text,p_submit boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare note public.teamville_lesson_notes;rid uuid;
begin
 if not coalesce(public.teamville_can_teach(p_class),false) then raise exception 'Class access required';end if;
 if p_week is null or p_session !~ '^20[0-9]{2}/20[0-9]{2}$' then raise exception 'Invalid lesson';end if;
 if p_id is null then
  insert into public.teamville_lesson_notes(class_name,session,term,week_start,subject,title,body,state,author) values(p_class,p_session,p_term,p_week,trim(p_subject),trim(p_title),trim(p_body),case when p_submit then 'submitted' else 'draft' end,auth.uid()) returning id into rid;
 else
  select * into note from public.teamville_lesson_notes where id=p_id for update;
  if note.id is null or note.author<>auth.uid() or note.class_name<>p_class or note.state not in ('draft','returned') then raise exception 'Lesson is not editable';end if;
  update public.teamville_lesson_notes set subject=trim(p_subject),title=trim(p_title),body=trim(p_body),week_start=p_week,term=p_term,state=case when p_submit then 'submitted' else 'draft' end,updated_at=now() where id=p_id;rid=p_id;
 end if;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),case when p_submit then 'lesson.submitted' else 'lesson.saved' end,rid);return rid;
end;$$;
create function public.teamville_create_assessment(p_class text,p_session text,p_term integer,p_subject text,p_title text,p_component text,p_max numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if not exists(select 1 from public.teamville_pupils where current_class=p_class and current_session=p_session and enrolment_status='active') then raise exception 'Invalid class';end if;
 insert into public.teamville_assessments(class_name,session,term,subject,title,component,max_score,created_by) values(p_class,p_session,p_term,trim(p_subject),trim(p_title),p_component,p_max,auth.uid()) returning id into rid;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'assessment.created',rid);return rid;
end;$$;
create function public.teamville_save_scores(p_assessment uuid,p_rows jsonb,p_submit boolean) returns void language plpgsql security definer set search_path='' as $$
declare a public.teamville_assessments;r jsonb;pid uuid;mark numeric;
begin
 select * into a from public.teamville_assessments where id=p_assessment for update;
 if a.id is null or not coalesce(public.teamville_can_teach(a.class_name),false) then raise exception 'Class access required';end if;
 if a.state not in ('draft','returned') then raise exception 'Assessment is locked';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 150 then raise exception 'Invalid marks';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) then raise exception 'Duplicate pupil';end if;
 for r in select * from jsonb_array_elements(p_rows) loop
  pid=(r->>'id')::uuid;
  if not exists(select 1 from public.teamville_pupils where id=pid and current_class=a.class_name and current_session=a.session and enrolment_status='active') then raise exception 'Invalid pupil';end if;
  if r->>'score' is null or r->>'score'='' then delete from public.teamville_scores where assessment_id=a.id and pupil_id=pid;
  else
   if (r->>'score') !~ '^[0-9]+([.][0-9]{1,2})?$' then raise exception 'Invalid mark';end if;
   mark=(r->>'score')::numeric;if mark<0 or mark>a.max_score then raise exception 'Mark exceeds maximum';end if;
   insert into public.teamville_scores(assessment_id,pupil_id,score,recorded_by) values(a.id,pid,mark,auth.uid()) on conflict(assessment_id,pupil_id) do update set score=excluded.score,recorded_by=auth.uid(),updated_at=now();
  end if;
 end loop;
 if p_submit and not exists(select 1 from public.teamville_scores where assessment_id=a.id) then raise exception 'Enter at least one score';end if;
 update public.teamville_assessments set state=case when p_submit then 'submitted' else 'draft' end,updated_at=now() where id=a.id;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),case when p_submit then 'scores.submitted' else 'scores.saved' end,a.id);
end;$$;
create function public.teamville_review_work(p_kind text,p_id uuid,p_approve boolean,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare old_state text;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if char_length(coalesce(p_note,''))>2000 or (not p_approve and char_length(trim(coalesce(p_note,'')))<3) then raise exception 'Review note required';end if;
 if p_kind='lesson' then
  select state into old_state from public.teamville_lesson_notes where id=p_id for update;
  if old_state is distinct from 'submitted' then raise exception 'Work must be submitted';end if;
  update public.teamville_lesson_notes set state=case when p_approve then 'approved' else 'returned' end,review_note=p_note,updated_at=now() where id=p_id;
 elsif p_kind='assessment' then
  select state into old_state from public.teamville_assessments where id=p_id for update;
  if old_state is null or (p_approve and old_state<>'submitted') or (not p_approve and old_state not in ('submitted','published')) then raise exception 'Work must be submitted';end if;
  update public.teamville_assessments set state=case when p_approve then 'published' else 'returned' end,review_note=p_note,updated_at=now() where id=p_id;
 else raise exception 'Invalid work type';end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),p_kind||case when p_approve then '.approved' else '.returned' end,p_id,jsonb_build_object('note',p_note));
end;$$;
create function public.teamville_issue_bill(p_id uuid,p_pupil uuid,p_session text,p_term integer,p_description text,p_amount bigint,p_due date) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.teamville_fee_bills;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_session is null or p_session !~ '^20[0-9]{2}/20[0-9]{2}$' or p_due is null then raise exception 'Invalid bill';end if;
 select * into existing from public.teamville_fee_bills where id=p_id;
 if existing.id is not null then
  if existing.pupil_id=p_pupil and existing.session=p_session and existing.term=p_term and existing.description=trim(p_description) and existing.amount_kobo=p_amount and existing.due_date=p_due then return p_id;end if;
  raise exception 'Duplicate request differs';
 end if;
 insert into public.teamville_fee_bills(id,pupil_id,session,term,description,amount_kobo,due_date,created_by) values(p_id,p_pupil,p_session,p_term,trim(p_description),p_amount,p_due,auth.uid());
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'bill.issued',p_id,jsonb_build_object('amount_kobo',p_amount,'pupil',p_pupil));return p_id;
end;$$;
create function public.teamville_issue_class_bills(p_request uuid,p_class text,p_session text,p_term integer,p_description text,p_amount bigint,p_due date) returns integer language plpgsql security definer set search_path='' as $$
declare p record;n integer=0;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_request is null then raise exception 'Request id required';end if;
 for p in select id from public.teamville_pupils where current_class=p_class and current_session=p_session and enrolment_status='active' loop
  perform public.teamville_issue_bill(md5(p_request::text||p.id::text)::uuid,p.id,p_session,p_term,p_description,p_amount,p_due);n=n+1;
 end loop;
 if n=0 then raise exception 'Class has no active pupils';end if;return n;
end;$$;
create function public.teamville_record_payment(p_id uuid,p_bill uuid,p_amount bigint,p_date date,p_method text,p_reference text) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.teamville_fee_bills;paid bigint;existing public.teamville_fee_payments;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into b from public.teamville_fee_bills where id=p_bill for update;
 if b.id is null or b.voided_at is not null or p_date is null or p_date>(now() at time zone 'Africa/Lagos')::date then raise exception 'Invalid bill or payment date';end if;
 select * into existing from public.teamville_fee_payments where id=p_id;
 if existing.id is not null then
  if existing.bill_id=p_bill and existing.amount_kobo=p_amount and existing.payment_date=p_date and existing.method=p_method and existing.reference=trim(p_reference) then return p_id;end if;
  raise exception 'Duplicate request differs';
 end if;
 select coalesce(sum(amount_kobo),0) into paid from public.teamville_fee_payments where bill_id=p_bill and voided_at is null;
 if p_amount is null or p_amount<=0 or paid+p_amount>b.amount_kobo then raise exception 'Payment exceeds outstanding balance';end if;
 insert into public.teamville_fee_payments(id,bill_id,amount_kobo,payment_date,method,reference,recorded_by) values(p_id,p_bill,p_amount,p_date,p_method,trim(p_reference),auth.uid());
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'payment.recorded',p_id,jsonb_build_object('amount_kobo',p_amount,'bill',p_bill));return p_id;
end;$$;
create function public.teamville_void_finance(p_kind text,p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare bill uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if char_length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Correction reason required';end if;
 if p_kind='bill' then
  perform 1 from public.teamville_fee_bills where id=p_id and voided_at is null for update;if not found then raise exception 'Bill unavailable';end if;
  if exists(select 1 from public.teamville_fee_payments where bill_id=p_id and voided_at is null) then raise exception 'Void payments before correcting the bill';end if;
  update public.teamville_fee_bills set voided_at=now(),void_reason=trim(p_reason) where id=p_id;
 elsif p_kind='payment' then
  select bill_id into bill from public.teamville_fee_payments where id=p_id;
  perform 1 from public.teamville_fee_bills where id=bill for update;
  update public.teamville_fee_payments set voided_at=now(),void_reason=trim(p_reason) where id=p_id and voided_at is null;if not found then raise exception 'Payment unavailable';end if;
 else raise exception 'Invalid correction';end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),p_kind||'.voided',p_id,jsonb_build_object('reason',p_reason));
end;$$;
do $$declare f record;begin
 for f in select oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and proname in ('teamville_can_teach','teamville_can_read_assessment','teamville_save_attendance','teamville_save_lesson','teamville_create_assessment','teamville_save_scores','teamville_review_work','teamville_issue_bill','teamville_issue_class_bills','teamville_record_payment','teamville_void_finance') loop
  execute format('revoke all on function %s from public,anon',f.sig);
  execute format('grant execute on function %s to authenticated',f.sig);
 end loop;
end;$$;
commit;
