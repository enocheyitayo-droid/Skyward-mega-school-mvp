import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {it,expect} from 'vitest';
import {directorySurname,normaliseSchoolUsername} from '@/lib/teamville-school/usernames';
it('uses validated uppercase surnames without interpreting email addresses as usernames',()=>{
 expect(directorySurname('Mrs Elizabeth Adebayo')).toBe('ADEBAYO');expect(normaliseSchoolUsername('  uzochukwu ')).toBe('UZOCHUKWU');
 for(const v of ['ab','admin@example.com','<script>','A B','A'.repeat(41)])expect(normaliseSchoolUsername(v)).toBeNull();
});
it('blocks school data until a password changes, keeps setup private, and revokes old teacher sessions on reset',async()=>{
 const db=new PGlite(),admin='10000000-0000-4000-8000-000000000001',teacher='10000000-0000-4000-8000-000000000002',session='20000000-0000-4000-8000-000000000001',next='20000000-0000-4000-8000-000000000002',pupil='30000000-0000-4000-8000-000000000001';
 const act=async(id:string,sid='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({sub:id,session_id:sid})]);await db.exec('set role authenticated');};
 try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;");
  for(const file of ['20261102010000_school_records.sql','20261102090000_session_progression_family_access.sql','20261102140000_school_daily_operations.sql','20261102180000_teacher_username_accounts.sql'])await db.exec(readFileSync(new URL(`../supabase/migrations/${file}`,import.meta.url),'utf8'));
  await db.query("insert into auth.users values($1,'admin@example.invalid','owner-hash'),($2,'teacher@teamville-login.invalid','temporary-hash')",[admin,teacher]);
  await db.query("insert into public.teamville_members(user_id,name,role,password_ready) values($1,'Owner','admin',true)",[admin]);
  const staff=(await db.query<{id:string}>("select id from public.teamville_staff_directory where name='Mrs Elizabeth Adebayo'")).rows[0].id;
  await db.query('select public.teamville_enrol_directory_teacher($1,$2,$3,$4)',[staff,teacher,'ADEBAYO',admin]);
  await db.query("insert into public.teamville_pupils(id,candidate_key,name,historical_class,current_class,current_session,progression_state,historical_session) values($1,'test','Test pupil','PRESCHOOL','LDC 1','2026/2027','advanced','2025/2026')",[pupil]);
  await db.query('insert into auth.sessions values($1,$2)',[session,teacher]);
  await act(teacher,session);expect((await db.query('select public.teamville_session_valid() ok')).rows[0]).toEqual({ok:true});
  expect((await db.query('select public.teamville_role() role')).rows[0]).toEqual({role:null});expect((await db.query('select id from public.teamville_pupils')).rows).toHaveLength(0);
  await expect(db.query('select * from public.teamville_username_credentials')).rejects.toThrow(/permission denied/);
  await expect(db.query('select public.teamville_finish_setup()')).rejects.toThrow(/Choose a new password/);
  await expect(db.query("select public.teamville_save_attendance('LDC 1',current_date,'2026/2027',1,$1::jsonb)",[JSON.stringify([{id:pupil,status:'present'}])])).rejects.toThrow(/Class access/);
  await db.exec('reset role');await db.query("update auth.users set encrypted_password='personal-hash' where id=$1",[teacher]);await act(teacher,session);await db.query('select public.teamville_finish_setup()');
  expect((await db.query('select public.teamville_role() role')).rows[0]).toEqual({role:'teacher'});expect((await db.query('select id from public.teamville_pupils')).rows).toHaveLength(1);
  await expect(db.query('select public.teamville_begin_teacher_reset($1)',[teacher])).rejects.toThrow(/Administrator/);
  await expect(db.query('select public.teamville_capture_teacher_password($1,$2)',[teacher,admin])).rejects.toThrow(/permission denied/);
  await act(admin);await db.query('select public.teamville_begin_teacher_reset($1)',[teacher]);
  await act(teacher,session);expect((await db.query('select public.teamville_session_valid() ok')).rows[0]).toEqual({ok:false});expect((await db.query('select id from public.teamville_pupils')).rows).toHaveLength(0);await expect(db.query('select public.teamville_finish_setup()')).rejects.toThrow(/Active session/);
  await db.exec('reset role');await db.query("update auth.users set encrypted_password='fresh-temporary-hash' where id=$1",[teacher]);await db.query('select public.teamville_capture_teacher_password($1,$2)',[teacher,admin]);await db.query('insert into auth.sessions values($1,$2)',[next,teacher]);
  await act(teacher,next);await expect(db.query('select public.teamville_finish_setup()')).rejects.toThrow(/Choose a new password/);
  await db.exec('reset role');await db.query("update auth.users set encrypted_password='fresh-personal-hash' where id=$1",[teacher]);await act(teacher,next);await db.query('select public.teamville_finish_setup()');expect((await db.query('select id from public.teamville_pupils')).rows).toHaveLength(1);
  await act(teacher,session);expect((await db.query('select id from public.teamville_pupils')).rows).toHaveLength(0);
  await act(admin);await expect(db.query('select public.teamville_begin_teacher_reset($1)',[admin])).rejects.toThrow(/Active username teacher/);
  await db.query('select public.teamville_begin_teacher_reset($1)',[teacher]);await db.exec('reset role');
  await db.query("update auth.users set encrypted_password='expired-temporary-hash' where id=$1",[teacher]);await db.query('select public.teamville_capture_teacher_password($1,$2)',[teacher,admin]);
  await db.query("update public.teamville_username_credentials set temporary_expires_at=now()-interval '1 day' where user_id=$1",[teacher]);await db.query("update auth.users set encrypted_password='late-personal-hash' where id=$1",[teacher]);await db.query('insert into auth.sessions values($1,$2)',[next,teacher]);await act(teacher,next);
  await expect(db.query('select public.teamville_finish_setup()')).rejects.toThrow(/Choose a new password/);expect((await db.query('select id from public.teamville_pupils')).rows).toHaveLength(0);
 }finally{await db.close();}
},60000);
