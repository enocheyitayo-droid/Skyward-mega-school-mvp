import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {it,expect} from 'vitest';
import {resultGrade,makePupilReport,rankPupilReports,type TermRules,type TermCycle,type TermMark} from '@/lib/teamville-school/term-results';
import {parseResultCsv} from '@/lib/teamville-school/result-csv';
import type {SchoolPupil} from '@/lib/teamville-school/model';
const bands=[{grade:'A',min:80},{grade:'B',min:70},{grade:'C',min:60},{grade:'D',min:50},{grade:'E',min:0}];
it('uses approved grade boundaries, keeps zeros, excludes incomplete reports and gives competition positions',()=>{
 for(const [score,grade] of [[100,'A'],[80,'A'],[79.99,'B'],[70,'B'],[69.99,'C'],[60,'C'],[59.99,'D'],[50,'D'],[49.99,'E'],[0,'E']] as const)expect(resultGrade(score,bands)).toBe(grade);
 const rules={ca_max:40,exam_max:60,midterm_max:100,bands} as TermRules,cycle={kind:'exam',subjects:['Math'],class_name:'Grade 2',session:'2026/2027',term:1} as TermCycle,pupil={id:'p',name:'Test pupil',admission_number:null} as SchoolPupil;
 expect(makePupilReport(pupil,cycle,[{pupil_id:'p',subject:'Math',ca:0,exam:null}] as TermMark[],rules)).toBeNull();
 const zero=makePupilReport(pupil,cycle,[{pupil_id:'p',subject:'Math',ca:0,exam:0}] as TermMark[],rules)!;expect(zero.average).toBe(0);expect(zero.grade).toBe('E');
 const ranked=rankPupilReports([{pupil_id:'a',report:{...zero,total:90}},{pupil_id:'b',report:{...zero,total:80}},{pupil_id:'c',report:{...zero,total:80}},{pupil_id:'d',report:zero}],5);expect(ranked.map(r=>r.report.position)).toEqual([1,2,2,4]);expect(ranked.every(r=>r.report.provisional)).toBe(true);
 expect(parseResultCsv('\ufeffpupil_id,subject,ca,exam,midterm\r\np,"English, writing",0,60,\r\n')[1]).toEqual(['p','English, writing','0','60','']);
});
it('publishes immutable real-score snapshots, restricts class uploads and hides peer identities and returned versions from families',async()=>{
 const db=new PGlite(),admin='10000000-0000-4000-8000-000000000001',teacher='10000000-0000-4000-8000-000000000002',parent='10000000-0000-4000-8000-000000000003',a='20000000-0000-4000-8000-000000000001',b='20000000-0000-4000-8000-000000000002',c='20000000-0000-4000-8000-000000000003',outside='20000000-0000-4000-8000-000000000004';
 const act=async(id:string)=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');};
 try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;");
  for(const f of ['20261102010000_school_records.sql','20261102090000_session_progression_family_access.sql','20261102140000_school_daily_operations.sql','20261102180000_teacher_username_accounts.sql','20261102200000_term_result_reports.sql','20261102221000_separate_ca_exam_uploads.sql'])await db.exec(readFileSync(new URL(`../supabase/migrations/${f}`,import.meta.url),'utf8'));
  for(const [id,role] of [[admin,'admin'],[teacher,'teacher'],[parent,'parent']]){await db.query('insert into auth.users(id) values($1)',[id]);await db.query("insert into public.teamville_members(user_id,name,role,password_ready) values($1,'Test member',$2,true)",[id,role]);}
  for(const [id,cls] of [[a,'Grade 2'],[b,'Grade 2'],[c,'Grade 2'],[outside,'Grade 3']])await db.query("insert into public.teamville_pupils(id,candidate_key,name,historical_class,historical_session,current_class,current_session,progression_state) values($1::uuid,$1::text,'Test child','GRADE 1','2025/2026',$2,'2026/2027','advanced')",[id,cls]);
  await db.query("insert into public.teamville_class_access(teacher_id,class_name) values($1,'Grade 2')",[teacher]);await db.query('insert into public.teamville_guardian_access(user_id,pupil_id,verified_by) values($1,$2,$3)',[parent,a,admin]);
  await act(teacher);const cycle=(await db.query<{id:string}>("select public.teamville_open_term_cycle('Grade 2','2026/2027',1,'exam',array['Math','English']) id")).rows[0].id;
  await expect(db.query("select public.teamville_open_term_cycle('Grade 3','2026/2027',1,'exam',array['Math'])")).rejects.toThrow(/Class access/);
  await expect(db.query("select public.teamville_open_term_cycle('Grade 2','2026/2027',2,'exam',array['Math'])")).rejects.toThrow();
  const rows=[{id:a,subject:'Math',ca:'40',exam:'40'},{id:a,subject:'English',ca:'30',exam:'50'},{id:b,subject:'Math',ca:'35',exam:'45'},{id:b,subject:'English',ca:'20',exam:'60'},{id:c,subject:'Math',ca:'0',exam:''}];
  await db.query('select public.teamville_save_term_marks($1,$2::jsonb,false)',[cycle,JSON.stringify(rows)]);
  await db.query('select public.teamville_upload_term_marks($1,$2::jsonb,$3)',[cycle,JSON.stringify([{id:a,subject:'Math',ca:'39',exam:''}]),'ca']);expect((await db.query('select ca,exam from public.teamville_term_marks where cycle_id=$1 and pupil_id=$2 and subject=$3',[cycle,a,'Math'])).rows[0]).toEqual({ca:'39.00',exam:'40.00'});
  await db.query('select public.teamville_upload_term_marks($1,$2::jsonb,$3)',[cycle,JSON.stringify([{id:a,subject:'Math',ca:'',exam:'41'}]),'exam']);expect((await db.query('select ca,exam from public.teamville_term_marks where cycle_id=$1 and pupil_id=$2 and subject=$3',[cycle,a,'Math'])).rows[0]).toEqual({ca:'39.00',exam:'41.00'});
  await db.query('select public.teamville_save_term_marks($1,$2::jsonb,false)',[cycle,JSON.stringify(rows)]);
  await expect(db.query('select public.teamville_save_term_marks($1,$2::jsonb,false)',[cycle,JSON.stringify([{id:a,subject:'Math',ca:'20',exam:'40'},{id:outside,subject:'Math',ca:'20',exam:'40'}])])).rejects.toThrow(/not in this class/);
  expect((await db.query('select ca from public.teamville_term_marks where cycle_id=$1 and pupil_id=$2 and subject=$3',[cycle,a,'Math'])).rows[0]).toEqual({ca:'40.00'});
  await expect(db.query('select public.teamville_save_term_marks($1,$2::jsonb,false)',[cycle,JSON.stringify([{id:a,subject:'Math',ca:'41',exam:'60'}])])).rejects.toThrow(/maximum/);
  await db.query('select public.teamville_submit_term_cycle($1)',[cycle]);await expect(db.query('select public.teamville_save_term_marks($1,$2::jsonb,false)',[cycle,JSON.stringify(rows)])).rejects.toThrow(/locked/);
  await expect(db.query("select public.teamville_review_term_cycle($1,true,'Checked')",[cycle])).rejects.toThrow(/Administrator/);
  await act(parent);expect((await db.query('select id from public.teamville_term_cycles')).rows).toHaveLength(0);expect((await db.query('select * from public.teamville_term_marks')).rows).toHaveLength(0);
  await act(admin);const run=(await db.query<{id:string}>("select public.teamville_review_term_cycle($1,true,'School checked') id",[cycle])).rows[0].id;
  let snap=(await db.query<{payload:{position:number;average:number;grade:string;provisional:boolean}}>('select payload from public.teamville_report_snapshots where run_id=$1 order by pupil_id',[run])).rows;expect(snap).toHaveLength(2);expect(snap.every(s=>s.payload.position===1&&s.payload.average===80&&s.payload.grade==='A'&&s.payload.provisional)).toBe(true);
  await act(parent);expect((await db.query('select id from public.teamville_term_cycles')).rows).toHaveLength(1);expect((await db.query('select id from public.teamville_report_runs')).rows).toHaveLength(1);expect((await db.query('select id from public.teamville_report_snapshots')).rows).toHaveLength(1);expect((await db.query('select * from public.teamville_term_marks')).rows).toHaveLength(0);
  await expect(db.query('update public.teamville_report_snapshots set payload=\'{}\'')).rejects.toThrow(/permission denied/);
  await act(admin);await db.query("select public.teamville_review_term_cycle($1,false,'Recheck pupil C and corrected marks')",[cycle]);await act(parent);expect((await db.query('select id from public.teamville_report_snapshots')).rows).toHaveLength(0);
  await act(teacher);await db.query('select public.teamville_save_term_marks($1,$2::jsonb,true)',[cycle,JSON.stringify([{id:a,subject:'Math',ca:'20',exam:'40'},{id:c,subject:'Math',ca:'0',exam:'0'},{id:c,subject:'English',ca:'0',exam:'0'}])]);
  await act(admin);const next=(await db.query<{id:string}>("select public.teamville_review_term_cycle($1,true,'Corrected and checked') id",[cycle])).rows[0].id;
  snap=(await db.query('select payload from public.teamville_report_snapshots where run_id=$1 order by pupil_id',[next])).rows as typeof snap;expect(snap.map(s=>s.payload.position)).toEqual([2,1,3]);expect(snap[2].payload.grade).toBe('E');expect(snap[2].payload.provisional).toBe(false);
  const old=await db.query<{payload:{total:number}}>('select payload from public.teamville_report_snapshots where run_id=$1 and pupil_id=$2',[run,a]);expect(old.rows[0].payload.total).toBe(160);
  await act(parent);expect((await db.query('select id from public.teamville_report_snapshots')).rows).toHaveLength(1);expect((await db.query('select version from public.teamville_report_runs')).rows).toEqual([{version:2}]);
  await act(teacher);const mid=(await db.query<{id:string}>("select public.teamville_open_term_cycle('Grade 2','2026/2027',1,'midterm',array['Math'],20) id")).rows[0].id;
  await db.query('select public.teamville_save_term_marks($1,$2::jsonb,true)',[mid,JSON.stringify([{id:a,subject:'Math',midterm:'20'}])]);await act(admin);const midRun=(await db.query<{id:string}>("select public.teamville_review_term_cycle($1,true,'Midterm checked') id",[mid])).rows[0].id;
  const midResult=(await db.query<{payload:{average:number;grade:string;kind:string;midterm_max:number}}>('select payload from public.teamville_report_snapshots where run_id=$1',[midRun])).rows[0].payload;expect(midResult).toMatchObject({average:100,grade:'A',kind:'midterm',midterm_max:20});
  await db.query("select public.teamville_replace_cycle_subjects($1,array['Math','English','Science'],'New subject verified',null)",[cycle]);await act(parent);expect((await db.query('select id from public.teamville_report_snapshots')).rows).toHaveLength(1); // only the separate midterm remains published
 }finally{await db.close();}
},60000);
