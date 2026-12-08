begin;
create function public.teamville_issue_selected_bills(p_request uuid,p_pupils uuid[],p_session text,p_term integer,p_description text,p_amount bigint,p_due date) returns integer language plpgsql security definer set search_path='' as $$
declare pupil uuid;n integer=0;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_request is null or coalesce(cardinality(p_pupils),0) not between 1 and 200 or cardinality(p_pupils)<>(select count(distinct x) from unnest(p_pupils) x) then raise exception 'Choose pupils once';end if;
 for pupil in select unnest(p_pupils) order by 1 loop
  if not exists(select 1 from public.teamville_pupils where id=pupil and enrolment_status='active' and current_session=p_session) then raise exception 'Active pupil required';end if;
  perform public.teamville_issue_bill(md5(p_request::text||pupil::text)::uuid,pupil,p_session,p_term,p_description,p_amount,p_due);n=n+1;
 end loop;return n;
end;$$;
create table public.teamville_expense_imports(request_id uuid primary key,actor uuid not null references auth.users(id),payload jsonb not null,created_at timestamptz not null default now());
alter table public.teamville_expense_imports enable row level security;
create function public.teamville_import_expenses(p_request uuid,p_rows jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare row jsonb;idx integer=0;rid uuid;old public.teamville_expense_imports;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_request is null or p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'Invalid expense rows';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into old from public.teamville_expense_imports where request_id=p_request;
 if found then if old.actor=auth.uid() and old.payload=p_rows then return jsonb_array_length(p_rows);end if;raise exception 'Import request differs';end if;
 for row in select value from jsonb_array_elements(p_rows) loop
  idx=idx+1;rid=md5(p_request::text||':'||idx::text)::uuid;
  if row->>'description' is null or row->>'category' is null or row->>'payee' is null or row->>'amount_kobo' is null or row->>'due_date' is null then raise exception 'Incomplete expense row';end if;
  perform public.teamville_issue_expense(rid,row->>'description',row->>'category',row->>'payee',(row->>'amount_kobo')::bigint,(row->>'due_date')::date);
  if row->>'paid_kobo' is not null then
   perform public.teamville_pay_expense(md5(rid::text||':payment')::uuid,rid,(row->>'paid_kobo')::bigint,(row->>'payment_date')::date,row->>'reference');
  elsif row->>'payment_date' is not null or row->>'reference' is not null then raise exception 'Payment amount required';end if;
 end loop;
 insert into public.teamville_expense_imports(request_id,actor,payload) values(p_request,auth.uid(),p_rows);return idx;
end;$$;
revoke all on function public.teamville_issue_selected_bills(uuid,uuid[],text,integer,text,bigint,date),public.teamville_import_expenses(uuid,jsonb) from public,anon;
grant execute on function public.teamville_issue_selected_bills(uuid,uuid[],text,integer,text,bigint,date),public.teamville_import_expenses(uuid,jsonb) to authenticated;
commit;
