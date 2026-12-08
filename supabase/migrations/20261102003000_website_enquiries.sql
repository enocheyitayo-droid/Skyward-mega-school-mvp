-- Public enquiries are written only through the school's server, never directly by visitors.
begin;
create table if not exists public.website_enquiries (
  id uuid primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (char_length(phone) <= 30),
  topic text not null check (topic in ('Admissions','Arrange a visit','General enquiry')),
  class_interest text not null check (class_interest in ('Not sure yet','Nursery 1','Nursery 2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5')),
  message text not null check (char_length(message) between 10 and 3000),
  contact_consent_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','in_progress','resolved'))
);
create index if not exists website_enquiries_email_created on public.website_enquiries(email,created_at);
alter table public.website_enquiries enable row level security;
revoke all on public.website_enquiries from public,anon,authenticated;
grant all on public.website_enquiries to service_role;

create table if not exists public.website_enquiry_limits (
  ip_hash text primary key check (ip_hash ~ '^[a-f0-9]{64}$'),
  window_start timestamptz not null,
  submissions integer not null check (submissions >= 0)
);
create index if not exists website_enquiry_limits_window on public.website_enquiry_limits(window_start);
alter table public.website_enquiry_limits enable row level security;
revoke all on public.website_enquiry_limits from public,anon,authenticated;
grant all on public.website_enquiry_limits to service_role;

create or replace function public.submit_website_enquiry(
  p_request_id uuid,p_name text,p_email text,p_phone text,p_topic text,p_class_interest text,p_message text,p_ip_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid submission'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_ip_hash,0));
  if exists(select 1 from public.website_enquiries where id=p_request_id) then return jsonb_build_object('status','received'); end if;
  delete from public.website_enquiry_limits where window_start < now() - interval '7 days';
  select submissions into v_count from public.website_enquiry_limits where ip_hash=p_ip_hash and window_start=date_trunc('hour',now());
  if coalesce(v_count,0)>=5 or (select count(*) from public.website_enquiries where email=lower(p_email) and created_at>now()-interval '1 day')>=5 then
    return jsonb_build_object('status','rate_limited');
  end if;
  insert into public.website_enquiries(id,name,email,phone,topic,class_interest,message)
    values(p_request_id,p_name,lower(p_email),p_phone,p_topic,p_class_interest,p_message);
  insert into public.website_enquiry_limits(ip_hash,window_start,submissions) values(p_ip_hash,date_trunc('hour',now()),1)
    on conflict(ip_hash) do update set submissions=case when website_enquiry_limits.window_start=excluded.window_start then website_enquiry_limits.submissions+1 else 1 end,window_start=excluded.window_start;
  return jsonb_build_object('status','received');
end;
$$;
revoke all on function public.submit_website_enquiry(uuid,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_website_enquiry(uuid,text,text,text,text,text,text,text) to service_role;
comment on table public.website_enquiries is 'School website enquiries. Contains contact details; available only to trusted server code and authorised database operators.';
commit;
