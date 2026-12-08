begin;
create table public.teamville_pupil_photos (
 pupil_id uuid primary key references public.teamville_pupils(id) on delete cascade,
 path text not null unique, updated_at timestamptz not null default now()
);
alter table public.teamville_pupil_photos enable row level security;
grant select on public.teamville_pupil_photos to authenticated;
create policy pupil_photo_read on public.teamville_pupil_photos for select to authenticated using(public.teamville_can_read_pupil(pupil_id));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('teamville-pupil-photos','teamville-pupil-photos',false,3145728,array['image/jpeg']);
create policy pupil_photo_upload on storage.objects for insert to authenticated with check(bucket_id='teamville-pupil-photos' and public.teamville_role()='admin' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$');
create policy pupil_photo_file_read on storage.objects for select to authenticated using(bucket_id='teamville-pupil-photos' and (public.teamville_role()='admin' or exists(select 1 from public.teamville_pupil_photos p where p.path=name)));
create policy pupil_photo_cleanup on storage.objects for delete to authenticated using(bucket_id='teamville-pupil-photos' and public.teamville_role()='admin' and not exists(select 1 from public.teamville_pupil_photos p where p.path=name));
create function public.teamville_set_pupil_photo(p_pupil uuid,p_path text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 perform 1 from public.teamville_pupils where id=p_pupil for update;
 if not found then raise exception 'Pupil not found';end if;
 if p_path is null or split_part(p_path,'/',1)<>p_pupil::text or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$' or not exists(select 1 from storage.objects where bucket_id='teamville-pupil-photos' and name=p_path and metadata->>'mimetype'='image/jpeg' and (metadata->>'size')::bigint between 1 and 3145728) then raise exception 'Invalid photo';end if;
 insert into public.teamville_pupil_photos(pupil_id,path) values(p_pupil,p_path) on conflict(pupil_id) do update set path=excluded.path,updated_at=now();
 insert into public.teamville_operation_audit(actor,action,record_id) values(auth.uid(),'pupil_photo_updated',p_pupil);
end;$$;
revoke all on function public.teamville_set_pupil_photo(uuid,text) from public,anon;
grant execute on function public.teamville_set_pupil_photo(uuid,text) to authenticated;
commit;
