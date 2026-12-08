begin;
-- Revoked recovery/sign-out sessions must stop granting family access immediately,
-- even while their previously issued access JWT has not reached its expiry.
create or replace function public.teamville_session_valid() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.teamville_members m where m.user_id=auth.uid() and m.active and exists(
  select 1 from auth.sessions s where s.user_id=m.user_id and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')
 ));
$$;
create function public.teamville_audit_recovery_link(p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if not exists(select 1 from public.teamville_members where user_id=p_user and active and username is null and role in ('parent','student','teacher')) then raise exception 'Account unavailable';end if;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'account.recovery_link_issued',p_user,'{"identity_checked":true}'::jsonb);
end;$$;
revoke all on function public.teamville_audit_recovery_link(uuid) from public,anon;
grant execute on function public.teamville_audit_recovery_link(uuid) to authenticated;
commit;
