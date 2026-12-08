import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {currentSchoolSession,historicalSchoolSession,proposedProgression,readablePupilName,type ArchiveSubject} from "../src/lib/teamville-school/model";

type Candidate={review_candidate_id:string;candidate_consistent:boolean;name_variants:string[];classes:string[];references:{file:string;row:number}[]};
type Source={file:string;row:number;group:string;class:string;subjects:ArchiveSubject[];entered_subjects:number;source_overall:Record<string,string>};
const root=process.cwd(),source=join(root,".data/teamville-migration-review/2026-11-01"),out=join(root,".data/teamville-roster-import");
const candidates=JSON.parse(readFileSync(join(source,"pupil-identity-candidates.json"),"utf8")) as Candidate[];
const records=JSON.parse(readFileSync(join(source,"historical-results-staging.json"),"utf8")) as Source[];
const issues=(JSON.parse(readFileSync(join(source,"review-issues.json"),"utf8")) as {data_issues:{file?:string;row?:number}[]}).data_issues;
function uuid(key:string){const hash=createHash("sha256").update(`teamville-archive-v1:${key}`).digest("hex").slice(0,32);return `${hash.slice(0,8)}-${hash.slice(8,12)}-5${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20)}`;}
const pupils=[],archive=[];
for(const candidate of candidates){
  if(!candidate.candidate_consistent || candidate.classes.length!==1 || candidate.name_variants.length!==1 || candidate.references.length!==3)throw new Error("An identity candidate needs manual resolution before import.");
  const id=uuid(candidate.review_candidate_id),recordedClass=candidate.classes[0],progression=proposedProgression(recordedClass);
  pupils.push({id,candidate_key:candidate.review_candidate_id,name:readablePupilName(candidate.name_variants[0]),historical_class:recordedClass,historical_session:historicalSchoolSession,current_class:progression.currentClass,current_session:progression.state==="completed"?null:currentSchoolSession,enrolment_status:progression.state==="completed"?"leaver":"active",progression_state:progression.state});
  for(const ref of candidate.references){
    const record=records.find(r=>r.file===ref.file && r.row===ref.row);
    if(!record || record.class!==recordedClass)throw new Error("Source record linkage failed.");
    const exportSet=record.group.startsWith("1st")?"first":record.group.startsWith("2nd")?"second":"unlabelled";
    archive.push({id:uuid(`${candidate.review_candidate_id}:${exportSet}`),pupil_id:id,export_set:exportSet,original_class:record.class,session_label:historicalSchoolSession,subjects:record.subjects,source_overall:record.source_overall,entered_subjects:record.entered_subjects,source_file:record.file,source_row:record.row,review_count:issues.filter(issue=>issue.file===ref.file && issue.row===ref.row).length});
  }
}
if(pupils.length!==91 || archive.length!==273 || new Set(pupils.map(p=>p.id)).size!==pupils.length)throw new Error("Unexpected import counts or identities.");
const literal=(value:unknown)=>`'${JSON.stringify(value).replace(/'/g,"''")}'::jsonb`;
const sql=`begin;\ninsert into public.teamville_pupils(id,candidate_key,name,historical_class,historical_session,current_class,current_session,enrolment_status,progression_state) select id,candidate_key,name,historical_class,historical_session,current_class,current_session,enrolment_status,progression_state from jsonb_to_recordset(${literal(pupils)}) as p(id uuid,candidate_key text,name text,historical_class text,historical_session text,current_class text,current_session text,enrolment_status text,progression_state text) on conflict(candidate_key) do nothing;\ninsert into public.teamville_result_archive(id,pupil_id,export_set,original_class,session_label,subjects,source_overall,entered_subjects,source_file,source_row,review_count) select id,pupil_id,export_set,original_class,session_label,subjects,source_overall,entered_subjects,source_file,source_row,review_count from jsonb_to_recordset(${literal(archive)}) as r(id uuid,pupil_id uuid,export_set text,original_class text,session_label text,subjects jsonb,source_overall jsonb,entered_subjects integer,source_file text,source_row integer,review_count integer) on conflict(pupil_id,export_set) do nothing;\ncommit;\n`;
mkdirSync(out,{recursive:true});writeFileSync(join(out,"import.sql"),sql);
writeFileSync(join(out,"manifest.json"),JSON.stringify({pupils:pupils.length,records:archive.length,historicalSession:historicalSchoolSession,currentSession:currentSchoolSession,advanced:pupils.filter(p=>p.current_class).length,leavers:pupils.filter(p=>p.enrolment_status==="leaver").length,placementReview:pupils.filter(p=>p.progression_state==="needs_review").length,yearConfirmed:true,termsConfirmed:false,sqlSha256:createHash("sha256").update(sql).digest("hex")},null,2));
console.log(`Prepared private import: ${pupils.length} pupil candidates, ${archive.length} historical records; ${pupils.filter(p=>p.current_class).length} continuing pupils advanced, ${pupils.filter(p=>p.enrolment_status==="leaver").length} leavers retained. No records published.`);
