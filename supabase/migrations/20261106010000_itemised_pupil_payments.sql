begin;
alter table public.teamville_fee_payments add column purpose text check(purpose is null or length(purpose) between 1 and 100);
alter table public.teamville_fee_payments add column note text check(note is null or length(note)<=500);
create function public.teamville_record_itemised_payment(p_id uuid,p_pupil uuid,p_bill uuid,p_amount bigint,p_date date,p_method text,p_reference text,p_purpose text,p_note text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.teamville_fee_payments;begin
 if public.teamville_role() is distinct from 'admin' then raise exception 'Administrator required';end if;
 if p_purpose is null or p_purpose not in ('Tuition','Books','Swimming','Uniform','Wednesday sportswear','Friday wear','Chess & Taekwondo','STEM & Robotics','UCMAS','Transport','Other / combined fees') or length(coalesce(p_note,''))>500 then raise exception 'Choose a valid payment purpose';end if;
 if not exists(select 1 from public.teamville_fee_bills where id=p_bill and pupil_id=p_pupil) then raise exception 'Pupil and bill do not match';end if;
 -- The original recorder locks the bill and enforces outstanding/date/reference checks.
 perform public.teamville_record_payment(p_id,p_bill,p_amount,p_date,p_method,p_reference);
 select * into old from public.teamville_fee_payments where id=p_id for update;
 if old.purpose is not null then
  if old.purpose=p_purpose and coalesce(old.note,'')=trim(coalesce(p_note,'')) then return p_id;end if;
  raise exception 'Duplicate request differs';
 end if;
 update public.teamville_fee_payments set purpose=p_purpose,note=nullif(trim(coalesce(p_note,'')),'') where id=p_id;
 insert into public.teamville_operation_audit(actor,action,record_id,detail) values(auth.uid(),'payment.itemised',p_id,jsonb_build_object('pupil',p_pupil,'bill',p_bill,'purpose',p_purpose,'note',nullif(trim(coalesce(p_note,'')),'')));
 return p_id;
end;$$;
revoke all on function public.teamville_record_itemised_payment(uuid,uuid,uuid,bigint,date,text,text,text,text) from public,anon;
grant execute on function public.teamville_record_itemised_payment(uuid,uuid,uuid,bigint,date,text,text,text,text) to authenticated;
commit;
