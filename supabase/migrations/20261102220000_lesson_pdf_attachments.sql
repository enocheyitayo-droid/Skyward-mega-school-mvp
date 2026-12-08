begin;
alter table public.teamville_lesson_notes add column pdf_path text,add column pdf_name text,add column pdf_size integer;
alter table public.teamville_lesson_notes add constraint lesson_pdf_fields check((pdf_path is null and pdf_name is null and pdf_size is null) or (pdf_path is not null and char_length(pdf_name) between 1 and 160 and pdf_size between 9 and 3145728));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('teamville-lesson-pdfs','teamville-lesson-pdfs',false,3145728,array['application/pdf']);
create function public.teamville_can_read_lesson_pdf(p_path text) returns boolean language sql stable security definer set search_path='' as $$select public.teamville_role() in ('admin','teacher') and exists(select 1 from public.teamville_lesson_notes n where n.pdf_path=p_path and (public.teamville_role()='admin' or n.author=auth.uid()));$$;
revoke all on function public.teamville_can_read_lesson_pdf(text) from public,anon;grant execute on function public.teamville_can_read_lesson_pdf(text) to authenticated;
create policy teamville_pdf_insert on storage.objects for insert to authenticated with check(bucket_id='teamville-lesson-pdfs' and public.teamville_role() in ('admin','teacher') and split_part(name,'/',1)=auth.uid()::text and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$');
create policy teamville_pdf_read on storage.objects for select to authenticated using(bucket_id='teamville-lesson-pdfs' and (public.teamville_can_read_lesson_pdf(name) or (public.teamville_role() in ('admin','teacher') and split_part(name,'/',1)=auth.uid()::text)));
create policy teamville_pdf_delete on storage.objects for delete to authenticated using(bucket_id='teamville-lesson-pdfs' and public.teamville_role() in ('admin','teacher') and split_part(name,'/',1)=auth.uid()::text and not exists(select 1 from public.teamville_lesson_notes where pdf_path=name));
create function public.teamville_save_lesson_pdf(p_id uuid,p_class text,p_session text,p_term integer,p_week date,p_subject text,p_title text,p_body text,p_submit boolean,p_path text,p_name text,p_size integer) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;begin
 if not coalesce(public.teamville_can_teach(p_class),false) then raise exception 'Class access required';end if;
 if p_path is not null then
  if p_name is null or p_size is null or split_part(p_path,'/',1)<>auth.uid()::text or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$' or char_length(p_name) not between 1 and 160 or p_name !~* '[.]pdf$' or p_size not between 9 and 3145728 or not exists(select 1 from storage.objects where bucket_id='teamville-lesson-pdfs' and name=p_path and (metadata->>'size')::bigint=p_size and metadata->>'mimetype'='application/pdf') then raise exception 'Invalid PDF attachment';end if;
 end if;
 rid=public.teamville_save_lesson(p_id,p_class,p_session,p_term,p_week,p_subject,p_title,case when char_length(trim(coalesce(p_body,'')))<10 and p_path is not null then 'Lesson content supplied in the attached PDF.' else p_body end,p_submit);
 if p_path is not null then update public.teamville_lesson_notes set pdf_path=p_path,pdf_name=p_name,pdf_size=p_size where id=rid;end if;
 return rid;
end;$$;
revoke all on function public.teamville_save_lesson_pdf(uuid,text,text,integer,date,text,text,text,boolean,text,text,integer) from public,anon;grant execute on function public.teamville_save_lesson_pdf(uuid,text,text,integer,date,text,text,text,boolean,text,text,integer) to authenticated;
commit;
