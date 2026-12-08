import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe,expect,it,vi } from "vitest";
import { handleWebsiteEnquiry } from "@/lib/website-enquiry-server";

const origin="https://teamvillemontessorischool.com";
const valid=()=>({requestId:randomUUID(),name:"Test Parent",email:"test@example.invalid",phone:"",topic:"Admissions",classInterest:"Grade 1",message:"A test enquiry about arranging a school visit.",consent:true,website:""});
const env={TEAMVILLE_SUPABASE_URL:"https://bhruwbwvizegjqzrhxab.supabase.co",TEAMVILLE_SUPABASE_SECRET_KEY:"test-server-key",TEAMVILLE_ENQUIRY_RATE_SECRET:"test-only-secret-with-at-least-32-characters"};
const request=(value:unknown,headers:Record<string,string>={})=>new Request(`${origin}/api/enquiries`,{method:"POST",headers:{origin,"content-type":"application/json","x-vercel-forwarded-for":"192.0.2.10",...headers},body:JSON.stringify(value)});

describe("school enquiry endpoint",()=>{
  it("checks origin, format, size, consent and fields before contacting storage",async()=>{
    const fetcher=vi.fn();
    expect((await handleWebsiteEnquiry(request(valid(),{origin:"https://other.example"}),{env,fetcher})).status).toBe(403);
    expect((await handleWebsiteEnquiry(request(valid(),{"content-type":"text/plain"}),{env,fetcher})).status).toBe(415);
    expect((await handleWebsiteEnquiry(request({...valid(),message:"x".repeat(12_001)}),{env,fetcher})).status).toBe(413);
    const invalid=await handleWebsiteEnquiry(request({...valid(),email:"invalid",consent:false}),{env,fetcher});
    expect(invalid.status).toBe(400);expect((await invalid.json()).errors).toHaveProperty("email");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("absorbs honeypot spam without saving anything",async()=>{
    const fetcher=vi.fn();
    expect((await handleWebsiteEnquiry(request({...valid(),website:"bot.invalid"}),{env,fetcher})).status).toBe(200);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not report success when storage is missing, fails, or returns unexpected data",async()=>{
    expect((await handleWebsiteEnquiry(request(valid()),{env:{}})).status).toBe(503);
    for(const fetcher of [vi.fn().mockResolvedValue(Response.json({error:"private diagnostic"},{status:500})),vi.fn().mockRejectedValue(new Error("private diagnostic")),vi.fn().mockResolvedValue(Response.json({}))]){
      const response=await handleWebsiteEnquiry(request(valid()),{env,fetcher});
      expect(response.status).toBe(503);expect(await response.text()).not.toContain("private diagnostic");
    }
  });
  it("normalises fields, hashes the client IP, and keeps the server key out of the response",async()=>{
    const fetcher=vi.fn().mockResolvedValue(Response.json({status:"received"}));
    const response=await handleWebsiteEnquiry(request({...valid(),email:" Test@Example.invalid "}),{env,fetcher});
    expect(response.status).toBe(201);
    const [url,options]=fetcher.mock.calls[0];
    expect(url).toBe(`${env.TEAMVILLE_SUPABASE_URL}/rest/v1/rpc/submit_website_enquiry`);
    const saved=JSON.parse(options.body);
    expect(saved.p_email).toBe("test@example.invalid");expect(saved.p_ip_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(options.body).not.toContain("192.0.2.10");
    const body=await response.text();expect(body).not.toContain(env.TEAMVILLE_SUPABASE_SECRET_KEY);expect(body).not.toContain("test@example.invalid");
  });
  it("returns an actionable retry response when the database rate limit is reached",async()=>{
    const fetcher=vi.fn().mockResolvedValue(Response.json({status:"rate_limited"}));
    expect((await handleWebsiteEnquiry(request(valid()),{env,fetcher})).status).toBe(429);
  });
});

it("isolates enquiries from visitors and enforces atomic quotas and retry deduplication",async()=>{
  const db=new PGlite();
  try {
    await db.exec("create role anon; create role authenticated; create role service_role;");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261102003000_website_enquiries.sql",import.meta.url),"utf8"));
    const grants=await db.query<{read:boolean;write:boolean;call:boolean}>("select has_table_privilege('anon','public.website_enquiries','select') as read,has_table_privilege('authenticated','public.website_enquiries','insert') as write,has_function_privilege('anon','public.submit_website_enquiry(uuid,text,text,text,text,text,text,text)','execute') as call");
    expect(grants.rows[0]).toEqual({read:false,write:false,call:false});
    const rls=await db.query<{enabled:boolean}>("select relrowsecurity as enabled from pg_class where oid='public.website_enquiries'::regclass");expect(rls.rows[0].enabled).toBe(true);
    const submit=async(id:string)=>{const result=await db.query<{outcome:{status:string}}>("select public.submit_website_enquiry($1,'Test Parent','test@example.invalid',null,'Admissions','Grade 1','Test enquiry for a school visit.',$2) as outcome",[id,"a".repeat(64)]);return result.rows[0].outcome.status;};
    const first=randomUUID();expect(await submit(first)).toBe("received");expect(await submit(first)).toBe("received");
    for(let index=0;index<4;index++) expect(await submit(randomUUID())).toBe("received");
    expect(await submit(randomUUID())).toBe("rate_limited");
    const count=await db.query<{count:number}>("select count(*)::integer as count from public.website_enquiries");expect(count.rows[0].count).toBe(5);
  } finally {await db.close();}
},30_000);
