import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const project='bhruwbwvizegjqzrhxab';
const keys=JSON.parse(execFileSync('cmd.exe',['/d','/s','/c',`npx --yes supabase projects api-keys --remote=${project} --reveal --output json`],{env:{...process.env,NODE_USE_SYSTEM_CA:'1'},encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const client=createClient(`https://${project}.supabase.co`,keys.find(k=>k.type==='secret').api_key,{auth:{persistSession:false,autoRefreshToken:false}});
const directory=await client.auth.admin.listUsers({page:1,perPage:1000});if(directory.error)throw new Error('Account directory unavailable');
const owner=directory.data.users.find(u=>u.email==='admin@teamvillemontessorischool.com');if(!owner)throw new Error('School owner not found');
const ownerMember=await client.from('teamville_members').select('role,active,password_ready').eq('user_id',owner.id).single();if(ownerMember.error||ownerMember.data.role!=='admin'||!ownerMember.data.active||!ownerMember.data.password_ready)throw new Error('Active school administrator required');
const staff=await client.from('teamville_staff_directory').select('id,name,class_name,account_id').eq('position','Teacher').order('name');if(staff.error||staff.data.length!==10)throw new Error('Expected ten approved directory teachers');
const names=staff.data.map(s=>s.name.trim().split(/\s+/).at(-1).toUpperCase());if(new Set(names).size!==10||names.some(n=>!/^[A-Z][A-Z0-9_]{2,39}$/.test(n)))throw new Error('Teacher surnames need disambiguation');
const folder='.data/teamville-teacher-access-2026-11-02';mkdirSync(folder,{recursive:true,mode:0o700});
const file=`${folder}/credentials.json`,records=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
for(const [index,person] of staff.data.entries()){
 if(person.account_id)continue;
 const username=names[index],password=`Tv!${randomBytes(15).toString('base64url')}`,email=`teacher-${randomUUID()}@teamville-login.invalid`;
 const created=await client.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{school_login:'username',name:person.name}});if(created.error||!created.data.user)throw new Error(`Account creation failed for ${username}`);
 const id=created.data.user.id,added=await client.rpc('teamville_enrol_directory_teacher',{p_staff:person.id,p_user:id,p_username:username,p_actor:owner.id});
 if(added.error){await client.auth.admin.deleteUser(id);throw new Error(`Class assignment failed for ${username}`);}
 records.push({name:person.name,username,password,class:person.class_name,userId:id,issuedAt:new Date().toISOString()});
 writeFileSync(file,JSON.stringify(records,null,2),{mode:0o600});
}
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cards=records.map(r=>`<article><h2>${escape(r.name)}</h2><p>Assigned class: <strong>${escape(r.class)}</strong></p><p>Username: <strong>${escape(r.username)}</strong></p><p>Temporary password: <code>${escape(r.password)}</code></p><p>Sign in: <a href="https://teamvillemontessorischool.com/school/login">teamvillemontessorischool.com/school/login</a></p><p>Choose your own password on the first login. This temporary password expires seven days after issue.</p></article>`).join('');
writeFileSync(`${folder}/Teacher-login-sheet.html`,`<!doctype html><html lang="en"><meta charset="utf-8"><title>Private Teamville teacher login sheet</title><style>body{font:15px/1.7 Arial,sans-serif;max-width:850px;margin:35px auto;color:#173457;padding:20px}article{padding:25px;border:1px solid #cbd7e7;border-radius:10px;margin:20px 0;break-inside:avoid}h1{font-size:26px}h2{font-size:20px}code{font-size:17px;background:#eef2f9;padding:6px}a{color:#3859b5}@media print{body{margin:0}article{break-inside:avoid}}</style><h1>Private teacher login sheet</h1><p>Give each teacher only their own login card. Each person has a separate temporary password. Initial access requires a password change; administrators can issue a fresh temporary password in Accounts & access.</p>${cards}</html>`,{mode:0o600});
console.log(JSON.stringify({createdOrPreviouslyPrepared:records.length,directoryTeachers:staff.data.length,privateLoginSheet:`${folder}/Teacher-login-sheet.html`,passwordsPrinted:false}));
