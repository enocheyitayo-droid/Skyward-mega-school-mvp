begin;
create function public.teamville_enrol_directory_admin(p_staff uuid,p_user uuid,p_username text,p_actor uuid) returns void language plpgsql security definer set search_path='' as $$
declare staff public.teamville_staff_directory;email text;password_hash text;begin
 if not exists(select 1 from public.teamville_members where user_id=p_actor and role='admin' and active and password_ready) then raise exception 'Existing administrator required';end if;
 select * into staff from public.teamville_staff_directory where id=p_staff and position='School Admin' for update;
 if staff.id is null or staff.account_id is not null then raise exception 'Unassigned school administrator required';end if;
 select u.email,u.encrypted_password into email,password_hash from auth.users u where id=p_user;
 if email is null or email not like '%@teamville-login.invalid' or password_hash is null or password_hash='' then raise exception 'Internal password identity required';end if;
 insert into public.teamville_members(user_id,name,role,active,password_ready,username) values(p_user,staff.name,'admin',true,false,p_username);
 insert into public.teamville_username_credentials(user_id,auth_email,initial_password_hash,temporary_expires_at) values(p_user,email,password_hash,now()+interval '7 days');
 update public.teamville_staff_directory set account_id=p_user where id=staff.id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(p_actor,'school_admin.provisioned',p_user,jsonb_build_object('username',p_username,'finance_access',true));
end;$$;
revoke all on function public.teamville_enrol_directory_admin(uuid,uuid,text,uuid) from public,anon,authenticated;grant execute on function public.teamville_enrol_directory_admin(uuid,uuid,text,uuid) to service_role;
commit;
