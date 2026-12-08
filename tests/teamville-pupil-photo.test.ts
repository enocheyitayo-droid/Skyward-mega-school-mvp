import {it,expect} from 'vitest';
import sharp from 'sharp';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {preparePupilPhoto,pupilPhotoLimit} from '@/lib/teamville-school/pupil-photo-image';
it('sanitizes and resizes real photos, rejects disguised, oversized and animated uploads',async()=>{
 const input=await sharp({create:{width:900,height:600,channels:3,background:'blue'}}).png().withMetadata().toBuffer();
 const output=await preparePupilPhoto('portrait.png','image/png',input),meta=await sharp(output).metadata();expect(meta.format).toBe('jpeg');expect(meta.width).toBe(512);expect(meta.exif).toBeUndefined();
 await expect(preparePupilPhoto('fake.jpg','image/jpeg',Buffer.from('<svg/>'))).rejects.toThrow();
 await expect(preparePupilPhoto('file.svg','image/png',input)).rejects.toThrow();
 await expect(preparePupilPhoto('large.jpg','image/jpeg',new Uint8Array(pupilPhotoLimit+1))).rejects.toThrow();
});
it('restricts uploading to admin and viewing to pupils already accessible to the account',async()=>{
 const db=new PGlite(),pupil='10000000-0000-4000-8000-000000000001',path=pupil+'/20000000-0000-4000-8000-000000000001.jpg';
 try{await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select '30000000-0000-4000-8000-000000000001'::uuid$$;create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage,auth to authenticated;grant select,insert,delete on storage.objects to authenticated;create table public.teamville_pupils(id uuid primary key);create table public.teamville_operation_audit(actor uuid,action text,record_id uuid);create function public.teamville_role() returns text language sql stable as $$select current_setting('test.role')$$;create function public.teamville_can_read_pupil(uuid) returns boolean language sql stable as $$select current_setting('test.role')='admin' or current_setting('test.linked')='yes'$$;`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261104030000_pupil_photos.sql',import.meta.url),'utf8'));
 await db.query('insert into teamville_pupils values($1)',[pupil]);await db.exec("set test.role='admin';set test.linked='no';set role authenticated;");
 await db.query(`insert into storage.objects values('teamville-pupil-photos',$1,'{"size":500,"mimetype":"image/jpeg"}')`,[path]);
 await db.query('select teamville_set_pupil_photo($1,$2)',[pupil,path]);expect((await db.query('select * from teamville_pupil_photos')).rows).toHaveLength(1);
 await db.exec("set test.role='teacher';set test.linked='no';");expect((await db.query('select * from teamville_pupil_photos')).rows).toHaveLength(0);expect((await db.query('select * from storage.objects')).rows).toHaveLength(0);
 await expect(db.query('select teamville_set_pupil_photo($1,$2)',[pupil,path])).rejects.toThrow('Administrator required');
 await expect(db.query(`insert into storage.objects values('teamville-pupil-photos',$1,'{}')`,[path])).rejects.toThrow();
 await db.exec("set test.role='parent';set test.linked='yes';");expect((await db.query('select * from storage.objects')).rows).toHaveLength(1);
 await expect(db.query('update teamville_pupil_photos set path=$1',[path])).rejects.toThrow();
 }finally{await db.close();}
},60000);
