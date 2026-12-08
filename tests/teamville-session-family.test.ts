import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {expect,it} from "vitest";
import {parseCsv} from "@/lib/demo/csv";
import {makeSchoolCsv,csvCell} from "@/lib/teamville-school/export";
import {parseAccountAccess} from "@/lib/teamville-school/access-input";
import type {SchoolPupil,ArchiveResult} from "@/lib/teamville-school/model";

it("exports a complete quoted historical record without moving its original class or recalculating blanks",()=>{
  const pupil={id:"one",name:'Parent, "Example"',historical_class:"GRADE 1",historical_session:"2025/2026",current_class:"Grade 2",current_session:"2026/2027",enrolment_status:"active",progression_state:"advanced",identity_reviewed:false,admission_number:null} as SchoolPupil;
  const record={id:"result",pupil_id:"one",export_set:"first",original_class:"GRADE 1",session_label:"2025/2026",term:null,verified:false,subjects:[{subject:"Reading",source_column:4,has_entered_components:false,ca1:"",ca2:"",ca3:"",exam:"",sum:"0",cumulative:"0",position:"1st"}],source_overall:{"Overall Sum":"0"},source_file:"first.csv",source_row:2,review_count:0,entered_subjects:0} as ArchiveResult;
  const rows=parseCsv(makeSchoolCsv([pupil],[record],"results")),entry=Object.fromEntries(rows[0].map((key,index)=>[key,rows[1][index]]));
  expect(rows).toHaveLength(2);expect(entry["Pupil name"]).toBe(pupil.name);expect(entry["Historical session"]).toBe("2025/2026");expect(entry["Recorded class"]).toBe("GRADE 1");expect(entry["Current class"]).toBe("Grade 2");expect(entry["Term (unconfirmed if blank)"]).toBe("");expect(entry["Subject 1: Marks entered"]).toBe("no");expect(entry["Subject 1: CA 1"]).toBe("");expect(entry["Subject 1: Total supplied"]).toBe("0");
  for(const formula of ["=SUM(1,2)","+test","@test","-test","\tformula"])expect(csvCell(formula).startsWith('"\'')).toBe(true);
});

it("does not accept administrator roles, unverified family links or multi-pupil student accounts from forms",()=>{
  const form=new FormData();form.set("role","admin");expect(parseAccountAccess(form)).toBeNull();
  form.set("role","teacher");form.append("classes","Grade 2");expect(parseAccountAccess(form)?.classes).toEqual(["Grade 2"]);
  form.set("role","parent");form.append("pupil_ids","20000000-0000-4000-8000-000000000001");expect(parseAccountAccess(form)).toBeNull();
  form.set("verified","yes");expect(parseAccountAccess(form)?.role).toBe("parent");form.append("pupil_ids","20000000-0000-4000-8000-000000000002");expect(parseAccountAccess(form)?.pupils).toHaveLength(2);
  form.set("role","student");expect(parseAccountAccess(form)).toBeNull();
});

it("archives the confirmed session, promotes early-years pupils, retains leavers and restricts parent/administrator operations",async()=>{
  const db=new PGlite();
  const admin="10000000-0000-4000-8000-000000000001",teacher="10000000-0000-4000-8000-000000000002",student="10000000-0000-4000-8000-000000000003",parent="10000000-0000-4000-8000-000000000004";
  const a="20000000-0000-4000-8000-000000000001",b="20000000-0000-4000-8000-000000000002",c="20000000-0000-4000-8000-000000000003";
  const act=async(id:string)=>{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec("set role authenticated");};
  try{
    await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261102010000_school_records.sql",import.meta.url),"utf8"));
    await db.query("insert into public.teamville_pupils(id,candidate_key,name,historical_class,current_class,progression_state) values($1,'a','Test A','PRESCHOOL',null,'needs_review'),($2,'b','Test B','NURSERY 2',null,'needs_review'),($3,'c','Test C','GRADE 5',null,'leaver_review')",[a,b,c]);
    await db.query("insert into public.teamville_result_archive(id,pupil_id,export_set,original_class,subjects,entered_subjects,source_file,source_row) values('30000000-0000-4000-8000-000000000001',$1,'first','GRADE 5','[]',0,'example.csv',2)",[c]);
    await db.exec(readFileSync(new URL("../supabase/migrations/20261102090000_session_progression_family_access.sql",import.meta.url),"utf8"));
    const placements=await db.query("select current_class,current_session,enrolment_status,historical_session from public.teamville_pupils order by candidate_key");
    expect(placements.rows).toEqual([{current_class:"LDC 1",current_session:"2026/2027",enrolment_status:"active",historical_session:"2025/2026"},{current_class:"Grade 1",current_session:"2026/2027",enrolment_status:"active",historical_session:"2025/2026"},{current_class:null,current_session:null,enrolment_status:"leaver",historical_session:"2025/2026"}]);
    const original=await db.query("select original_class,session_label,term,verified from public.teamville_result_archive");expect(original.rows[0]).toEqual({original_class:"GRADE 5",session_label:"2025/2026",term:null,verified:false});
    for(const [id,role] of [[admin,"admin"],[teacher,"teacher"],[student,"student"],[parent,"parent"]]){await db.query("insert into auth.users values($1)",[id]);await db.query("insert into public.teamville_members(user_id,name,role,password_ready) values($1,'Test account',$2,true)",[id,role]);}
    await act(admin);
    await db.query("select public.teamville_admin_set_access($1,array['LDC 1'],array[]::uuid[],true)",[teacher]);
    await db.query("select public.teamville_admin_set_access($1,array[]::text[],array[$2,$3]::uuid[],true)",[parent,a,c]);
    await expect(db.query("select public.teamville_admin_set_access($1,array[]::text[],array[$2,$3]::uuid[],true)",[student,a,b])).rejects.toThrow(/Verified pupil/);
    await act(teacher);expect((await db.query("select id from public.teamville_pupils")).rows).toHaveLength(1);
    await expect(db.query("select public.teamville_admin_set_access($1,array['Grade 1'],array[]::uuid[],true)",[teacher])).rejects.toThrow(/Administrator/);
    await act(parent);expect((await db.query("select id from public.teamville_pupils")).rows).toHaveLength(2);expect((await db.query("select id from public.teamville_result_archive")).rows).toHaveLength(0);
    await expect(db.query("select public.teamville_admin_set_active($1,false)",[teacher])).rejects.toThrow(/Administrator/);
    await db.exec("reset role");await db.query("update public.teamville_result_archive set verified=true,term=1 where pupil_id=$1",[c]);
    await act(parent);expect((await db.query("select id from public.teamville_result_archive")).rows).toHaveLength(1);
    await act(admin);await db.query("select public.teamville_admin_set_active($1,false)",[parent]);
    await act(parent);expect((await db.query("select id from public.teamville_pupils")).rows).toHaveLength(0);
  }finally{await db.close();}
},30_000);
