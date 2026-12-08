begin;
alter table public.teamville_fee_bills add column due_date_verified boolean not null default true;
create table public.teamville_fee_rates(
 session text not null,term integer not null check(term between 1 and 3),class_name text not null,
 category text not null check(category in ('tuition','books')),amount_kobo bigint not null check(amount_kobo>0),
 primary key(session,term,class_name,category)
);
create table public.teamville_fee_status(
 id uuid primary key,pupil_id uuid references public.teamville_pupils(id),session text not null,term integer not null check(term between 1 and 3),
 source_name text not null,reported_balance_kobo bigint not null check(reported_balance_kobo>=0),
 source_ref text not null,source_row integer not null,as_of date not null,
 opening_bill_id uuid unique references public.teamville_fee_bills(id),
 recorded_by uuid not null references public.teamville_members(user_id),note text not null default '',
 unique(pupil_id,session,term),unique(source_ref,source_row),
 check(opening_bill_id is null or (pupil_id is not null and reported_balance_kobo>0))
);
alter table public.teamville_fee_rates enable row level security;
alter table public.teamville_fee_status enable row level security;
revoke all on public.teamville_fee_rates,public.teamville_fee_status from public,anon,authenticated;
grant select on public.teamville_fee_rates,public.teamville_fee_status to authenticated;
grant all on public.teamville_fee_rates,public.teamville_fee_status to service_role;
create policy fee_rates_read on public.teamville_fee_rates for select to authenticated using(public.teamville_role() is not null);
create policy fee_status_read on public.teamville_fee_status for select to authenticated using(public.teamville_role() in ('admin','developer') or (public.teamville_role() in ('parent','student') and public.teamville_can_read_pupil(pupil_id)));
insert into public.teamville_fee_rates(session,term,class_name,category,amount_kobo)
select '2026/2027',1,c,'tuition',case when c in ('LDC 1','LDC 2') then 8500000 when c in ('Nursery 1','Nursery 2') then 8900000 when c='Grade 1' then 9600000 else 11500000 end
from unnest(array['LDC 1','LDC 2','Nursery 1','Nursery 2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5']) c;
insert into public.teamville_fee_rates(session,term,class_name,category,amount_kobo)
select '2026/2027',1,c,'books',800000 from unnest(array['Preschool','LDC 1','LDC 2','Nursery 1','Nursery 2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5']) c;
commit;
