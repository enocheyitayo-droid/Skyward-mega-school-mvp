begin;
update public.teamville_members as member
set name = 'Mr Godswill Erakhumen', username = 'ERAKHUMEN'
from public.teamville_staff_directory as staff
where member.user_id = staff.account_id
  and member.role = 'teacher'
  and member.username = 'ERAKUMEH'
  and staff.name = 'Mr Godswill Erakumeh'
  and staff.class_name = 'Grade 3';

update public.teamville_staff_directory
set name = 'Mr Godswill Erakhumen'
where name = 'Mr Godswill Erakumeh' and class_name = 'Grade 3' and position = 'Teacher';
commit;
