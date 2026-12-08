import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {expect,it} from "vitest";
import {proposedProgression,validSchoolActivation} from "@/lib/teamville-school/model";
import {isPublicSchoolPhoto} from "@/lib/teamville-school/config";

it("allows the existing public photographs without exempting private pupil or account paths",()=>{
  expect(isPublicSchoolPhoto("/school/class-of-2026.png")).toBe(true);
  expect(isPublicSchoolPhoto("/school/head-of-school.png")).toBe(true);
  for(const path of ["/school","/school/login","/school/pupils/test.png","/school/staff","/school/unknown.png","/school/export.csv"])expect(isPublicSchoolPhoto(path)).toBe(false);
});

it("accepts Supabase's generated invitation hash lengths without allowing arbitrary tokens or types",()=>{
  expect(validSchoolActivation("a".repeat(56),"invite")).toBe(true);
  expect(validSchoolActivation("b".repeat(64),"recovery")).toBe(true);
  for(const hash of ["", "a".repeat(55),"z".repeat(56),"a".repeat(65)])expect(validSchoolActivation(hash,"invite")).toBe(false);
  expect(validSchoolActivation("a".repeat(56),"signup")).toBe(false);
});

it("uses the school-confirmed progression and retains Grade 5 leavers",()=>{
  expect(proposedProgression("GRADE 1")).toEqual({currentClass:"Grade 2",state:"advanced"});
  expect(proposedProgression("Grade 4")).toEqual({currentClass:"Grade 5",state:"advanced"});
  expect(proposedProgression("GRADE 5")).toEqual({currentClass:null,state:"completed"});
  for(const [name,next] of [["PRESCHOOL","LDC 1"],["LDC 1","LDC 2"],["LDC 2","Nursery 1"],["NURSERY 1","Nursery 2"],["NURSERY 2","Grade 1"]])expect(proposedProgression(name)).toEqual({currentClass:next,state:"advanced"});
  expect(proposedProgression("Unknown")).toEqual({currentClass:null,state:"needs_review"});
});

it("enforces admin, assigned-teacher, linked-student and suspension boundaries in the database",async()=>{
  const db=new PGlite();
  const admin="10000000-0000-4000-8000-000000000001",teacher="10000000-0000-4000-8000-000000000002",other="10000000-0000-4000-8000-000000000003",student="10000000-0000-4000-8000-000000000004",outsider="10000000-0000-4000-8000-000000000005";
  const pupilA="20000000-0000-4000-8000-000000000001",pupilB="20000000-0000-4000-8000-000000000002";
  try{
    await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261102010000_school_records.sql",import.meta.url),"utf8"));
    for(const id of [admin,teacher,other,student,outsider])await db.query("insert into auth.users values($1)",[id]);
    for(const [id,role] of [[admin,"admin"],[teacher,"teacher"],[other,"teacher"],[student,"student"]])await db.query("insert into public.teamville_members(user_id,name,role,password_ready) values($1,'Test account',$2,true)",[id,role]);
    await db.query("insert into public.teamville_pupils(id,candidate_key,name,historical_class,current_class,progression_state) values($1,'one','Test pupil A','GRADE 1','Grade 2','advanced'),($2,'two','Test pupil B','GRADE 2','Grade 3','advanced')",[pupilA,pupilB]);
    await db.query("insert into public.teamville_class_access values($1,'Grade 2'),($2,'Grade 3')",[teacher,other]);
    await db.query("insert into public.teamville_student_access values($1,$2)",[student,pupilA]);
    await db.query("insert into public.teamville_result_archive(id,pupil_id,export_set,original_class,verified,subjects,entered_subjects,source_file,source_row) values('30000000-0000-4000-8000-000000000001',$1,'first','GRADE 1',false,'[]',0,'test.csv',2),('30000000-0000-4000-8000-000000000002',$1,'second','GRADE 1',true,'[]',0,'test.csv',3),('30000000-0000-4000-8000-000000000003',$2,'first','GRADE 2',true,'[]',0,'test.csv',4)",[pupilA,pupilB]);
    const counts=async(id:string)=>{
      await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec("set role authenticated");
      const pupils=await db.query<{id:string}>("select id from public.teamville_pupils order by id");
      const archive=await db.query("select id from public.teamville_result_archive");
      return {pupils:pupils.rows.map(p=>p.id),archive:archive.rows.length};
    };
    expect(await counts(admin)).toEqual({pupils:[pupilA,pupilB],archive:3});
    expect(await counts(teacher)).toEqual({pupils:[pupilA],archive:2});
    await expect(db.query("update public.teamville_members set role='admin' where user_id=$1",[teacher])).rejects.toThrow(/permission denied/);
    expect(await counts(other)).toEqual({pupils:[pupilB],archive:1});
    expect(await counts(student)).toEqual({pupils:[pupilA],archive:1});
    await expect(db.query("insert into public.teamville_student_access values($1,$2)",[student,pupilB])).rejects.toThrow(/permission denied/);
    expect(await counts(outsider)).toEqual({pupils:[],archive:0});
    await db.exec("reset role");await db.query("update public.teamville_members set active=false where user_id=$1",[teacher]);
    expect(await counts(teacher)).toEqual({pupils:[],archive:0});
    await db.exec("reset role;set role anon");
    await expect(db.query("select * from public.teamville_pupils")).rejects.toThrow(/permission denied/);
    await expect(db.query("select * from public.teamville_result_archive")).rejects.toThrow(/permission denied/);
  }finally{await db.close();}
},30_000);
