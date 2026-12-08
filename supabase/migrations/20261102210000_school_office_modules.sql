begin;
create table public.teamville_notices(
 id uuid primary key default gen_random_uuid(),title text not null check(char_length(title) between 2 and 160),body text not null check(char_length(body) between 5 and 10000),
 audience text not null check(audience in ('all','staff','families')),class_name text,active boolean not null default true,created_by uuid not null references public.teamville_members(user_id),created_at timestamptz not null default now()
);
create table public.teamville_salary_records(
 id uuid primary key,staff_id uuid not null references public.teamville_staff_directory(id),period date not null check(extract(day from period)=1),
 basic_kobo bigint not null check(basic_kobo>=0),allowance_kobo bigint not null check(allowance_kobo>=0),deduction_kobo bigint not null check(deduction_kobo>=0),
 state text not null default 'issued' check(state in ('issued','paid','voided')),paid_date date,reference text,void_reason text,created_by uuid not null references public.teamville_members(user_id),created_at timestamptz not null default now(),
 check(basic_kobo+allowance_kobo-deduction_kobo>=0),check(basic_kobo+allowance_kobo<=10000000000),check(state<>'paid' or (paid_date is not null and reference is not null and char_length(reference)>=3))
);
create unique index school_salary_once on public.teamville_salary_records(staff_id,period) where state<>'voided';
create unique index school_salary_reference on public.teamville_salary_records(reference) where state='paid';
create table public.teamville_expenses(
 id uuid primary key,description text not null check(char_length(description) between 2 and 200),category text not null check(char_length(category) between 2 and 80),payee text not null check(char_length(payee) between 2 and 160),
 amount_kobo bigint not null check(amount_kobo>0 and amount_kobo<=10000000000),due_date date not null,voided_at timestamptz,void_reason text,created_by uuid not null references public.teamville_members(user_id),created_at timestamptz not null default now()
);
create table public.teamville_expense_payments(
 id uuid primary key,expense_id uuid not null references public.teamville_expenses(id),amount_kobo bigint not null check(amount_kobo>0 and amount_kobo<=10000000000),payment_date date not null,
 reference text not null unique check(char_length(reference) between 3 and 100),voided_at timestamptz,void_reason text,recorded_by uuid not null references public.teamville_members(user_id),created_at timestamptz not null default now()
);
-- Admission requests do not create pupil records or family login rights until administrator approval.
create table public.teamville_admission_requests(
 id uuid primary key default gen_random_uuid(),name text not null check(char_length(name) between 2 and 160),class_name text not null,admission_number text,
 guardian_name text,guardian_phone text,state text not null default 'pending' check(state in ('pending','approved','returned')),review_note text,
 proposed_by uuid not null references public.teamville_members(user_id),pupil_id uuid references public.teamville_pupils(id),created_at timestamptz not null default now()
);
alter table public.teamville_pupils add column guardian_name text;
alter table public.teamville_pupils add column guardian_phone text;
drop policy school_directory_read on public.teamville_staff_directory;
create policy school_directory_read on public.teamville_staff_directory for select to authenticated using(public.teamville_role()='admin' or (public.teamville_role() is not null and account_id=auth.uid()));
do $$declare t text;begin foreach t in array array['teamville_notices','teamville_salary_records','teamville_expenses','teamville_expense_payments','teamville_admission_requests'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);execute format('grant all on public.%I to service_role',t);
end loop;end;$$;
create policy school_notice_read on public.teamville_notices for select to authenticated using(public.teamville_role()='admin' or (active and public.teamville_role() is not null and (audience='all' or audience='staff' and public.teamville_role()='teacher' or audience='families' and public.teamville_role() in ('parent','student')) and (class_name is null or public.teamville_can_teach(class_name) or exists(select 1 from public.teamville_pupils p where p.current_class=teamville_notices.class_name and public.teamville_can_read_pupil(p.id)))));
create policy school_salary_read on public.teamville_salary_records for select to authenticated using(public.teamville_role()='admin' or (public.teamville_role()='teacher' and state in ('issued','paid') and exists(select 1 from public.teamville_staff_directory d where d.id=staff_id and d.account_id=auth.uid())));
create policy school_expense_read on public.teamville_expenses for select to authenticated using(public.teamville_role()='admin');
create policy school_expense_payment_read on public.teamville_expense_payments for select to authenticated using(public.teamville_role()='admin');
create policy school_admission_read on public.teamville_admission_requests for select to authenticated using(public.teamville_role()='admin' or (public.teamville_role()='teacher' and proposed_by=auth.uid() and public.teamville_can_teach(class_name)));
create function public.teamville_save_notice(p_id uuid,p_title text,p_body text,p_audience text,p_class text,p_active boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_class is not null and p_class<>all(array['Preschool','LDC 1','LDC 2','Nursery 1','Nursery 2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5']) then raise exception 'Invalid class';end if;
 if p_id is null then insert into public.teamville_notices(title,body,audience,class_name,active,created_by) values(trim(p_title),trim(p_body),p_audience,p_class,p_active,auth.uid()) returning id into rid;
 else update public.teamville_notices set title=trim(p_title),body=trim(p_body),audience=p_audience,class_name=p_class,active=p_active where id=p_id returning id into rid;if rid is null then raise exception 'Notice unavailable';end if;end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'notice.saved',rid,jsonb_build_object('title',p_title,'audience',p_audience,'active',p_active));return rid;
end;$$;
create function public.teamville_issue_salary(p_id uuid,p_staff uuid,p_period date,p_basic bigint,p_allowance bigint,p_deduction bigint) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.teamville_salary_records;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into existing from public.teamville_salary_records where id=p_id;if existing.id is not null then
 if existing.staff_id=p_staff and existing.period=p_period and existing.basic_kobo=p_basic and existing.allowance_kobo=p_allowance and existing.deduction_kobo=p_deduction then return p_id;end if;raise exception 'Duplicate request differs';end if;
 insert into public.teamville_salary_records(id,staff_id,period,basic_kobo,allowance_kobo,deduction_kobo,created_by) values(p_id,p_staff,p_period,p_basic,p_allowance,p_deduction,auth.uid());
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'salary.issued',p_id);return p_id;
end;$$;
create function public.teamville_pay_salary(p_id uuid,p_date date,p_reference text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_date is null or p_date>(now() at time zone 'Africa/Lagos')::date or p_reference is null or char_length(trim(p_reference)) not between 3 and 100 then raise exception 'Verified payment date and reference required';end if;
 update public.teamville_salary_records set state='paid',paid_date=p_date,reference=trim(p_reference) where id=p_id and state='issued';if not found then raise exception 'Unpaid salary required';end if;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'salary.payment_recorded',p_id);
end;$$;
create function public.teamville_issue_expense(p_id uuid,p_description text,p_category text,p_payee text,p_amount bigint,p_due date) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.teamville_expenses;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into existing from public.teamville_expenses where id=p_id;if existing.id is not null then
 if existing.description=trim(p_description) and existing.category=trim(p_category) and existing.payee=trim(p_payee) and existing.amount_kobo=p_amount and existing.due_date=p_due then return p_id;end if;raise exception 'Duplicate request differs';end if;
 insert into public.teamville_expenses(id,description,category,payee,amount_kobo,due_date,created_by) values(p_id,trim(p_description),trim(p_category),trim(p_payee),p_amount,p_due,auth.uid());
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'expense.issued',p_id);return p_id;
end;$$;
create function public.teamville_pay_expense(p_id uuid,p_expense uuid,p_amount bigint,p_date date,p_reference text) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.teamville_expenses;paid bigint;old public.teamville_expense_payments;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into e from public.teamville_expenses where id=p_expense for update;if e.id is null or e.voided_at is not null or p_date is null or p_date>(now() at time zone 'Africa/Lagos')::date then raise exception 'Active expense and valid date required';end if;
 select * into old from public.teamville_expense_payments where id=p_id;if old.id is not null then if old.expense_id=p_expense and old.amount_kobo=p_amount and old.payment_date=p_date and old.reference=trim(p_reference) then return p_id;end if;raise exception 'Duplicate request differs';end if;
 select coalesce(sum(amount_kobo),0) into paid from public.teamville_expense_payments where expense_id=p_expense and voided_at is null;
 if p_amount is null or p_amount<=0 or paid+p_amount>e.amount_kobo then raise exception 'Payment exceeds payable';end if;
 insert into public.teamville_expense_payments(id,expense_id,amount_kobo,payment_date,reference,recorded_by) values(p_id,p_expense,p_amount,p_date,trim(p_reference),auth.uid());
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'expense.payment_recorded',p_id);return p_id;
end;$$;
create function public.teamville_void_office_record(p_kind text,p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare expense uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if char_length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Correction reason required';end if;
 if p_kind='salary' then update public.teamville_salary_records set state='voided',void_reason=p_reason where id=p_id and state<>'voided';if not found then raise exception 'Salary unavailable';end if;
 elsif p_kind='expense' then
  perform 1 from public.teamville_expenses where id=p_id and voided_at is null for update;if not found then raise exception 'Expense unavailable';end if;
  if exists(select 1 from public.teamville_expense_payments where expense_id=p_id and voided_at is null) then raise exception 'Void expense payments first';end if;
  update public.teamville_expenses set voided_at=now(),void_reason=p_reason where id=p_id;
 elsif p_kind='expense_payment' then
  select expense_id into expense from public.teamville_expense_payments where id=p_id;perform 1 from public.teamville_expenses where id=expense for update;
  update public.teamville_expense_payments set voided_at=now(),void_reason=p_reason where id=p_id and voided_at is null;if not found then raise exception 'Payment unavailable';end if;
 else raise exception 'Invalid correction';end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),p_kind||'.voided',p_id,jsonb_build_object('reason',p_reason));
end;$$;
create function public.teamville_request_admission(p_name text,p_class text,p_admission text,p_guardian text,p_phone text) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;begin
 if not coalesce(public.teamville_can_teach(p_class),false) or p_class<>all(array['Preschool','LDC 1','LDC 2','Nursery 1','Nursery 2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5']) then raise exception 'Class access required';end if;
 if char_length(coalesce(p_admission,''))>50 or char_length(coalesce(p_guardian,''))>160 or char_length(coalesce(p_phone,''))>40 then raise exception 'Invalid admission details';end if;
 insert into public.teamville_admission_requests(name,class_name,admission_number,guardian_name,guardian_phone,proposed_by) values(trim(p_name),p_class,nullif(trim(p_admission),''),nullif(trim(p_guardian),''),nullif(trim(p_phone),''),auth.uid()) returning id into rid;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'admission.requested',rid);return rid;
end;$$;
create function public.teamville_review_admission(p_id uuid,p_approve boolean,p_note text,p_checked boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.teamville_admission_requests;pid uuid;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 select * into r from public.teamville_admission_requests where id=p_id for update;if r.id is null or r.state<>'pending' then raise exception 'Pending admission required';end if;
 if p_approve then
  if p_checked is distinct from true then raise exception 'Verify identity and check duplicates first';end if;
  pid=gen_random_uuid();
  insert into public.teamville_pupils(id,candidate_key,name,historical_class,historical_session,current_class,current_session,enrolment_status,progression_state,identity_reviewed,admission_number,guardian_name,guardian_phone)
   values(pid,'admission:'||r.id,r.name,'No historical record',null,r.class_name,'2026/2027','active','confirmed',true,r.admission_number,r.guardian_name,r.guardian_phone);
  update public.teamville_admission_requests set state='approved',pupil_id=pid,review_note=p_note where id=r.id;
 else
  if char_length(trim(coalesce(p_note,'')))<3 then raise exception 'Review feedback required';end if;
  update public.teamville_admission_requests set state='returned',review_note=p_note where id=r.id;
 end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),case when p_approve then 'admission.approved' else 'admission.returned' end,r.id,jsonb_build_object('pupil_id',pid,'note',p_note));return pid;
end;$$;
do $$declare f record;begin for f in select oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and proname in ('teamville_save_notice','teamville_issue_salary','teamville_pay_salary','teamville_issue_expense','teamville_pay_expense','teamville_void_office_record','teamville_request_admission','teamville_review_admission') loop
 execute format('revoke all on function %s from public,anon',f.sig);execute format('grant execute on function %s to authenticated',f.sig);
end loop;end;$$;
commit;
