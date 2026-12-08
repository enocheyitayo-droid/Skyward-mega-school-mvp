begin;
alter table public.teamville_members add column is_head_of_school boolean not null default false;
alter table public.teamville_members add constraint school_hos_is_admin check(not is_head_of_school or role='admin');
create function public.teamville_is_hos() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.teamville_members where user_id=auth.uid() and role='admin' and is_head_of_school and active and password_ready) and public.teamville_session_valid();
$$;
revoke all on function public.teamville_is_hos() from public,anon;
grant execute on function public.teamville_is_hos() to authenticated;
drop policy school_salary_read on public.teamville_salary_records;
create policy school_salary_read on public.teamville_salary_records for select to authenticated using(public.teamville_is_hos());
drop policy school_audit_read on public.teamville_operation_audit;
create policy school_audit_read on public.teamville_operation_audit for select to authenticated using(public.teamville_role()='admin' and (action not like 'salary.%' or public.teamville_is_hos()));
do $$declare f record;definition text;guard text:='if public.teamville_role() is distinct from ''admin'' then raise exception ''Administrator required'';end if;';begin
 for f in select oid from pg_proc where pronamespace='public'::regnamespace and proname in ('teamville_issue_salary','teamville_pay_salary') loop
  definition=pg_get_functiondef(f.oid);if strpos(definition,guard)=0 then raise exception 'Expected payroll authorization guard missing';end if;
  execute replace(definition,guard,'if not public.teamville_is_hos() then raise exception ''Head of School required'';end if;');
 end loop;
 select pg_get_functiondef(oid) into definition from pg_proc where pronamespace='public'::regnamespace and proname='teamville_void_office_record';
 if strpos(definition,guard)=0 then raise exception 'Expected correction authorization guard missing';end if;
 execute replace(definition,guard,guard||' if p_kind=''salary'' and not public.teamville_is_hos() then raise exception ''Head of School required'';end if;');
end;$$;
create function public.teamville_enrol_directory_hos(p_staff uuid,p_user uuid,p_username text,p_actor uuid) returns void language plpgsql security definer set search_path='' as $$
declare staff public.teamville_staff_directory;email text;password_hash text;begin
 if not exists(select 1 from public.teamville_members where user_id=p_actor and role='admin' and active and password_ready) then raise exception 'Existing administrator required';end if;
 select * into staff from public.teamville_staff_directory where id=p_staff and position='HOS' for update;
 if staff.id is null or staff.account_id is not null then raise exception 'Unassigned Head of School required';end if;
 select u.email,u.encrypted_password into email,password_hash from auth.users u where id=p_user;
 if email is null or email not like '%@teamville-login.invalid' or password_hash is null or password_hash='' then raise exception 'Internal password identity required';end if;
 insert into public.teamville_members(user_id,name,role,active,password_ready,username,is_head_of_school) values(p_user,staff.name,'admin',true,false,p_username,true);
 insert into public.teamville_username_credentials(user_id,auth_email,initial_password_hash,temporary_expires_at) values(p_user,email,password_hash,now()+interval '7 days');
 update public.teamville_staff_directory set account_id=p_user where id=staff.id;
 insert into public.teamville_operation_audit(actor,action,record_id) values(p_actor,'school_hos.provisioned',p_user);
end;$$;
revoke all on function public.teamville_enrol_directory_hos(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.teamville_enrol_directory_hos(uuid,uuid,text,uuid) to service_role;
alter table public.teamville_fee_payments add column payment_date_verified boolean not null default true;
alter table public.teamville_fee_payments drop constraint teamville_fee_payments_method_check;
alter table public.teamville_fee_payments add constraint teamville_fee_payments_method_check check(method in ('cash','bank_transfer','pos','opening_record'));
alter table public.teamville_fee_payments add constraint school_opening_payment_date check(method<>'opening_record' or not payment_date_verified);
create table public.teamville_fee_bill_lines(
 bill_id uuid not null references public.teamville_fee_bills(id),category text not null,description text not null,amount_kobo bigint not null check(amount_kobo>0),primary key(bill_id,category)
);
alter table public.teamville_fee_bill_lines enable row level security;
revoke all on public.teamville_fee_bill_lines from public,anon,authenticated;
grant select on public.teamville_fee_bill_lines to authenticated;grant all on public.teamville_fee_bill_lines to service_role;
create policy school_fee_lines_read on public.teamville_fee_bill_lines for select to authenticated using(exists(select 1 from public.teamville_fee_bills b where b.id=bill_id));
do $$declare c record;begin for c in select conname from pg_constraint where conrelid='public.teamville_fee_status'::regclass and contype='c' and pg_get_constraintdef(oid) like '%opening_bill_id%' loop execute format('alter table public.teamville_fee_status drop constraint %I',c.conname);end loop;end;$$;
alter table public.teamville_fee_status add constraint school_fee_status_bill_has_pupil check(opening_bill_id is null or pupil_id is not null);
alter table public.teamville_fee_status add column opening_payment_id uuid unique references public.teamville_fee_payments(id);
update public.teamville_fee_rates r set amount_kobo=v.amount from (values('LDC 1',1300000::bigint),('LDC 2',3000000::bigint),('Nursery 1',3100000::bigint),('Nursery 2',4080000::bigint),('Grade 1',4440000::bigint),('Grade 2',4440000::bigint),('Grade 3',4290000::bigint),('Grade 4',4080000::bigint),('Grade 5',4310000::bigint)) v(class_name,amount) where r.session='2026/2027' and r.term=1 and r.category='books' and r.class_name=v.class_name;
delete from public.teamville_fee_rates where session='2026/2027' and term=1 and class_name='Preschool' and category='books';
create function public.teamville_set_opening_payment_internal(p_pupil uuid,p_paid bigint,p_actor uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.teamville_fee_status;b uuid;old_paid bigint;new_payment uuid;gross bigint;core bigint;class text;line record;begin
 if not exists(select 1 from public.teamville_members where user_id=p_actor and role='admin' and active and password_ready) then raise exception 'Administrator required';end if;
 if p_paid is null or p_paid<0 or p_paid>10000000000 then raise exception 'Invalid opening total';end if;
 select * into r from public.teamville_fee_status where pupil_id=p_pupil and session='2026/2027' and term=1 for update;
 if not found then raise exception 'Confirmed school opening record required';end if;
 select current_class into class from public.teamville_pupils where id=p_pupil;
 select sum(amount_kobo) into core from public.teamville_fee_rates where session=r.session and term=r.term and class_name=class;
 if core is null or (select count(*) from public.teamville_fee_rates where session=r.session and term=r.term and class_name=class)<>2 then raise exception 'Tuition and book rates required';end if;
 gross=r.reported_balance_kobo+p_paid;
 if gross<=0 or (p_paid>0 and gross<core) then raise exception 'Opening paid total and remaining debt do not cover confirmed assigned fees; check the school record';end if;
 b=r.opening_bill_id;
 if b is null then
  b=gen_random_uuid();insert into public.teamville_fee_bills(id,pupil_id,session,term,description,amount_kobo,due_date,due_date_verified,created_by) values(b,p_pupil,r.session,r.term,'Term 1 school-confirmed opening account',gross,r.as_of,false,p_actor);
 else
  perform 1 from public.teamville_fee_bills where id=b and voided_at is null for update;if not found then raise exception 'Active opening bill required';end if;
 end if;
 select amount_kobo into old_paid from public.teamville_fee_payments where id=r.opening_payment_id and voided_at is null;
 if old_paid is not distinct from p_paid and old_paid is not null then return b;end if;
 if r.opening_payment_id is not null then update public.teamville_fee_payments set voided_at=now(),void_reason='Opening paid total corrected against the school record' where id=r.opening_payment_id and voided_at is null;end if;
 update public.teamville_fee_bills set amount_kobo=gross,description=case when p_paid=0 then 'Term 1 outstanding at 5 Nov 2026 - breakdown pending' else 'Term 1 school-confirmed opening account' end where id=b;
 delete from public.teamville_fee_bill_lines where bill_id=b;
 if p_paid=0 then
  insert into public.teamville_fee_bill_lines values(b,'opening_outstanding','Reported outstanding - original payment breakdown pending',gross);
 else
  for line in select category,amount_kobo from public.teamville_fee_rates where session=r.session and term=r.term and class_name=class loop insert into public.teamville_fee_bill_lines values(b,line.category,case when line.category='tuition' then 'Tuition' else 'Books' end,line.amount_kobo);end loop;
  if gross>core then insert into public.teamville_fee_bill_lines values(b,'other_opening','Additional confirmed opening charges - breakdown pending',gross-core);end if;
  new_payment=gen_random_uuid();insert into public.teamville_fee_payments(id,bill_id,amount_kobo,payment_date,payment_date_verified,method,reference,recorded_by) values(new_payment,b,p_paid,r.as_of,false,'opening_record','OPEN-'||new_payment::text,p_actor);
 end if;
 update public.teamville_fee_status set opening_bill_id=b,opening_payment_id=new_payment where id=r.id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(p_actor,'fee.opening_paid_total_recorded',r.id,jsonb_build_object('previous_opening_paid_kobo',coalesce(old_paid,0),'opening_paid_kobo',p_paid,'reported_remaining_kobo',r.reported_balance_kobo,'original_payment_date_supplied',false));return b;
end;$$;
revoke all on function public.teamville_set_opening_payment_internal(uuid,bigint,uuid) from public,anon,authenticated;
grant execute on function public.teamville_set_opening_payment_internal(uuid,bigint,uuid) to service_role;
create function public.teamville_update_opening_payment(p_pupil uuid,p_paid bigint,p_checked boolean) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if public.teamville_role() is distinct from 'admin' or p_checked is distinct from true then raise exception 'Administrator and checked school record required';end if;
 return public.teamville_set_opening_payment_internal(p_pupil,p_paid,auth.uid());
end;$$;
revoke all on function public.teamville_update_opening_payment(uuid,bigint,boolean) from public,anon;
grant execute on function public.teamville_update_opening_payment(uuid,bigint,boolean) to authenticated;
commit;
