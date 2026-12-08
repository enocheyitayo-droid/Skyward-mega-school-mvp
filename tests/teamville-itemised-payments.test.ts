import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {it,expect} from 'vitest';
import {statementTotals,statementCsvRows,type PupilStatement} from '@/lib/teamville-school/fee-statement';
import {csvCell} from '@/lib/teamville-school/export';
it('records dated itemised payments exactly once, enforces balances and isolates linked families',async()=>{
 const db=new PGlite(),admin='10000000-0000-4000-8000-000000000001',parent='10000000-0000-4000-8000-000000000002',other='10000000-0000-4000-8000-000000000003',pupil='20000000-0000-4000-8000-000000000001',bill='30000000-0000-4000-8000-000000000001',pay='40000000-0000-4000-8000-000000000001';
 const act=async(id:string)=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');};
 try{await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 for(const f of ['20261102010000_school_records.sql','20261102090000_session_progression_family_access.sql','20261102140000_school_daily_operations.sql','20261106010000_itemised_pupil_payments.sql'])await db.exec(readFileSync(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 for(const [id,role] of [[admin,'admin'],[parent,'parent'],[other,'parent']]){await db.query('insert into auth.users values($1)',[id]);await db.query("insert into teamville_members(user_id,name,role,password_ready) values($1,'QA',$2,true)",[id,role]);}
 await db.query("insert into teamville_pupils(id,candidate_key,name,historical_class,progression_state) values($1,'qa','QA child','Grade 1','advanced')",[pupil]);await db.query('insert into teamville_guardian_access(user_id,pupil_id,verified_by) values($1,$2,$3)',[parent,pupil,admin]);
 await act(admin);await db.query("select teamville_issue_bill($1,$2,'2026/2027',1,'Books',1000000,current_date)",[bill,pupil]);
 const rpc="select teamville_record_itemised_payment($1,$2,$3,$4,current_date,'cash','QA-BOOKS','Books','Paper record')";
 await db.query(rpc,[pay,pupil,bill,800000]);await db.query(rpc,[pay,pupil,bill,800000]);
 expect((await db.query('select purpose,note,amount_kobo::int amount,payment_date=current_date dated from teamville_fee_payments')).rows).toEqual([{purpose:'Books',note:'Paper record',amount:800000,dated:true}]);
 await expect(db.query("select teamville_record_itemised_payment($1,$2,$3,800000,current_date,'cash','QA-BOOKS','Swimming','Paper record')",[pay,pupil,bill])).rejects.toThrow('Duplicate request differs');
 await expect(db.query(rpc,['40000000-0000-4000-8000-000000000002',pupil,bill,300000])).rejects.toThrow('exceeds');
 await expect(db.query("select teamville_record_itemised_payment(gen_random_uuid(),$1,$2,1,current_date,'cash','QA-BAD','Invalid','')",[pupil,bill])).rejects.toThrow('valid payment purpose');
 await expect(db.query(rpc,['40000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002',bill,100000])).rejects.toThrow('do not match');
 await act(parent);expect((await db.query('select purpose from teamville_fee_payments')).rows).toEqual([{purpose:'Books'}]);await expect(db.query(rpc,[pay,pupil,bill,800000])).rejects.toThrow('Administrator');await expect(db.query("update teamville_fee_payments set amount_kobo=1")).rejects.toThrow();
 await act(other);expect((await db.query('select id from teamville_fee_payments')).rows).toEqual([]);
 }finally{await db.close();}
},60000);
it('statement totals exclude voids and CSV preserves dates, purposes, unknown opening dates and safe cells',()=>{
 const s={pupil:{id:'p',name:'=Bad formula',current_class:'Grade 1',admission_number:null},bills:[{id:'b',pupil_id:'p',session:'2026/2027',term:1,description:'Books',amount_kobo:1000000,due_date:'2026-11-06',voided_at:null,void_reason:null},{id:'v',pupil_id:'p',session:'2026/2027',term:1,description:'Voided',amount_kobo:200000,due_date:'2026-11-06',voided_at:'now',void_reason:'QA'}],payments:[{id:'one',bill_id:'b',amount_kobo:600000,payment_date:'2026-11-06',method:'cash',reference:'R1',purpose:'Books',note:'Part paid',voided_at:null,void_reason:null},{id:'two',bill_id:'b',amount_kobo:100000,payment_date:'2026-11-05',payment_date_verified:false,method:'opening_record',reference:'R2',voided_at:'now',void_reason:'QA'},{id:'three',bill_id:'v',amount_kobo:200000,payment_date:'2026-11-06',method:'cash',reference:'R3',voided_at:null,void_reason:null}],lines:[]} as PupilStatement;
 expect(statementTotals(s.bills,s.payments)).toEqual({billed:1000000,paid:600000,balance:400000});
 const rows=statementCsvRows(s);expect(rows.every(r=>r.length===16)).toBe(true);expect(rows[2]).toContain('Books');expect(rows[2]).toContain('2026-11-06');expect(rows[3]).toContain('Not supplied');expect(rows[3]).toContain('Voided');expect(rows[2].map(csvCell).join(',')).toContain("'=Bad formula");
});
