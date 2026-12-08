begin;
alter table public.teamville_members add column username text unique check(username ~ '^[A-Z][A-Z0-9_]{2,39}$');
create table public.teamville_username_credentials(
 user_id uuid primary key references public.teamville_members(user_id) on delete cascade,
 auth_email text not null unique,
 initial_password_hash text,
 temporary_expires_at timestamptz,
 issued_at timestamptz not null default now()
);
alter table public.teamville_username_credentials enable row level security;
revoke all on public.teamville_username_credentials from public,anon,authenticated;
grant all on public.teamville_username_credentials to service_role;

create function public.teamville_session_valid() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.teamville_members m where m.user_id=auth.uid() and m.active and
  (m.username is null or exists(select 1 from auth.sessions s where s.user_id=m.user_id and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id'))));
$$;
create or replace function public.teamville_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.teamville_members where user_id=auth.uid() and active and password_ready and public.teamville_session_valid();
$$;
create or replace function public.teamville_finish_setup() returns void language plpgsql security definer set search_path='' as $$
declare credentials public.teamville_username_credentials;actual_hash text;
begin
 if not public.teamville_session_valid() then raise exception 'Active session required';end if;
 select * into credentials from public.teamville_username_credentials where user_id=auth.uid() for update;
 if found and exists(select 1 from public.teamville_members where user_id=auth.uid() and not password_ready) then
  select encrypted_password into actual_hash from auth.users where id=auth.uid();
  if credentials.initial_password_hash is null or credentials.temporary_expires_at is null or credentials.temporary_expires_at<now() or actual_hash is not distinct from credentials.initial_password_hash then raise exception 'Choose a new password before continuing';end if;
 end if;
 update public.teamville_members set password_ready=true where user_id=auth.uid() and active;
 update public.teamville_username_credentials set initial_password_hash=null,temporary_expires_at=null where user_id=auth.uid();
end;$$;

-- The provisioner is server-only. Technical auth identifiers are not teacher contact addresses.
create function public.teamville_enrol_directory_teacher(p_staff uuid,p_user uuid,p_username text,p_actor uuid) returns void language plpgsql security definer set search_path='' as $$
declare staff public.teamville_staff_directory;email text;password_hash text;
begin
 if not exists(select 1 from public.teamville_members where user_id=p_actor and role='admin' and active and password_ready) then raise exception 'Administrator required';end if;
 select * into staff from public.teamville_staff_directory where id=p_staff and position='Teacher' for update;
 if staff.id is null or staff.account_id is not null or staff.class_name is null then raise exception 'Unassigned directory teacher required';end if;
 select u.email,u.encrypted_password into email,password_hash from auth.users u where id=p_user;
 if email is null or email not like '%@teamville-login.invalid' or password_hash is null or password_hash='' then raise exception 'Internal password identity required';end if;
 insert into public.teamville_members(user_id,name,role,active,password_ready,username) values(p_user,staff.name,'teacher',true,false,p_username);
 insert into public.teamville_class_access(teacher_id,class_name,assigned_by) values(p_user,staff.class_name,p_actor);
 insert into public.teamville_username_credentials(user_id,auth_email,initial_password_hash,temporary_expires_at) values(p_user,email,password_hash,now()+interval '7 days');
 update public.teamville_staff_directory set account_id=p_user where id=staff.id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(p_actor,'teacher.provisioned',p_user,jsonb_build_object('username',p_username,'class',staff.class_name));
end;$$;

create function public.teamville_begin_teacher_reset(p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if not exists(select 1 from public.teamville_members where user_id=p_user and role='teacher' and username is not null and active) then raise exception 'Active username teacher required';end if;
 update public.teamville_members set password_ready=false where user_id=p_user;
 update public.teamville_username_credentials set initial_password_hash=null,temporary_expires_at=null where user_id=p_user;
 delete from auth.sessions where user_id=p_user;
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'teacher.password_reset_started',p_user);
end;$$;
create function public.teamville_capture_teacher_password(p_user uuid,p_actor uuid) returns void language plpgsql security definer set search_path='' as $$
declare password_hash text;
begin
 if not exists(select 1 from public.teamville_members where user_id=p_actor and role='admin' and active and password_ready) then raise exception 'Administrator required';end if;
 if not exists(select 1 from public.teamville_members where user_id=p_user and role='teacher' and username is not null and active and not password_ready) then raise exception 'Pending username teacher required';end if;
 select encrypted_password into password_hash from auth.users where id=p_user;
 if password_hash is null or password_hash='' then raise exception 'Password required';end if;
 update public.teamville_username_credentials set initial_password_hash=password_hash,temporary_expires_at=now()+interval '7 days',issued_at=now() where user_id=p_user;
 if not found then raise exception 'Username credentials required';end if;
 insert into public.teamville_operation_audit(actor,action,record_id) values(p_actor,'teacher.temporary_password_issued',p_user);
end;$$;
revoke all on function public.teamville_session_valid(),public.teamville_begin_teacher_reset(uuid) from public,anon;
grant execute on function public.teamville_session_valid(),public.teamville_begin_teacher_reset(uuid) to authenticated;
revoke all on function public.teamville_enrol_directory_teacher(uuid,uuid,text,uuid),public.teamville_capture_teacher_password(uuid,uuid) from public,anon,authenticated;
grant execute on function public.teamville_enrol_directory_teacher(uuid,uuid,text,uuid),public.teamville_capture_teacher_password(uuid,uuid) to service_role;
commit;
