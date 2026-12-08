begin;
alter table public.teamville_members drop constraint teamville_members_role_check;
alter table public.teamville_members add constraint teamville_members_role_check check(role in ('admin','teacher','student','parent','developer'));
-- Read-only policies are separate from can_teach: that helper also authorizes writes.
do $$declare t text;begin foreach t in array array['teamville_members','teamville_staff_directory','teamville_pupils','teamville_attendance','teamville_lesson_notes','teamville_term_rules','teamville_term_cycles','teamville_term_marks','teamville_report_runs','teamville_report_snapshots','teamville_fee_bills','teamville_fee_payments'] loop
 execute format('create policy developer_view_only on public.%I for select to authenticated using(public.teamville_role()=''developer'')',t);
end loop;end;$$;
comment on policy developer_view_only on public.teamville_pupils is 'Developer previews may read records. No changes, impersonation tokens or credential access are granted.';
commit;
