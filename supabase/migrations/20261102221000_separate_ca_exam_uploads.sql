begin;
create function public.teamville_upload_term_marks(p_cycle uuid,p_rows jsonb,p_component text) returns void language plpgsql security definer set search_path='' as $$
declare c public.teamville_term_cycles;merged jsonb;begin
 select * into c from public.teamville_term_cycles where id=p_cycle for update;
 if c.id is null or not coalesce(public.teamville_can_teach(c.class_name),false) then raise exception 'Class access required';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'Invalid score rows';end if;
 if (c.kind='exam' and p_component not in ('ca','exam','both')) or (c.kind='midterm' and p_component<>'midterm') or p_component is null then raise exception 'Invalid upload component';end if;
 if p_component in ('ca','exam') then
  select jsonb_agg(jsonb_build_object('id',r->>'id','subject',r->>'subject','ca',case when p_component='ca' then coalesce(r->>'ca','') else coalesce(m.ca::text,'') end,'exam',case when p_component='exam' then coalesce(r->>'exam','') else coalesce(m.exam::text,'') end,'midterm','')) into merged from jsonb_array_elements(p_rows) r left join public.teamville_term_marks m on m.cycle_id=c.id and m.pupil_id=(r->>'id')::uuid and m.subject=r->>'subject';
 else merged=p_rows;end if;
 perform public.teamville_save_term_marks(p_cycle,merged,false);
end;$$;
revoke all on function public.teamville_upload_term_marks(uuid,jsonb,text) from public,anon;grant execute on function public.teamville_upload_term_marks(uuid,jsonb,text) to authenticated;
commit;
