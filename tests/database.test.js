import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import '../src/fish.js';
import {ALL_TYPES} from '../src/artCatalogue.js';
import {PGlite} from '@electric-sql/pglite';

const owner='11111111-1111-4111-8111-111111111111',viewer='22222222-2222-4222-8222-222222222222',stranger='33333333-3333-4333-8333-333333333333';
const aquarium='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',token='ab'.repeat(32);
const artwork=`${owner}/${aquarium}/fish-1.webp`;

test('Supabase policies isolate aquariums, authorize linked viewers, and keep viewer writes forbidden',async()=>{
 const db=new PGlite();
 try{
  // Actual Postgres RLS; only Supabase's surrounding auth/storage tables are supplied here.
  await db.exec(`
   create role anon; create role authenticated;
   create schema auth; create schema storage;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth,storage,public to anon,authenticated;
   grant execute on function auth.uid() to anon,authenticated;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
   alter table storage.objects enable row level security;
   grant select,insert,update,delete on storage.objects to anon,authenticated;
   create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
   insert into auth.users values ('${owner}'),('${viewer}'),('${stranger}');
  `);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const file of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort())await db.exec(await readFile(new URL(file,migrations),'utf8'));
  const as=async(user,fn)=>{
   await db.exec(`set role authenticated; set request.jwt.claim.sub='${user}';`);
   try{return await fn();}finally{await db.exec('reset role; reset request.jwt.claim.sub;');}
  };
  await as(owner,async()=>{
   await db.query('select public.create_ocean_aquarium($1,$2)',[aquarium,token]);
   // Retrying setup must preserve the same identity and viewing key.
   await db.query('select public.create_ocean_aquarium($1,$2)',[aquarium,token]);
   await db.query(`insert into public.ocean_fish(aquarium_id,id,name,type,created_at,artwork_path,revision) values ($1,'fish-1','Bubbles','puffer',1,$2,gen_random_uuid())`,[aquarium,artwork]);
   await db.query(`insert into storage.objects(bucket_id,name) values ('ocean-artwork',$1)`,[artwork]);
  });
  // Every world's drawings can be shared; anything else is refused.
  await as(owner,async()=>{
   const add=type=>db.query(`insert into public.ocean_fish(aquarium_id,id,name,type,created_at,artwork_path,revision,model_version,template_lines) values ($1,$2,'Friend',$3,1,$4,gen_random_uuid(),2,false)`,[aquarium,type,type,`${owner}/${aquarium}/${type}.webp`]);
   for(const type of Object.keys(ALL_TYPES))await add(type);
   await assert.rejects(add('dragon'),/ocean_fish_type_check/);
   await db.query("delete from ocean_fish where id<>'fish-1'");
  });
  assert.equal((await db.query("select public from storage.buckets where id='ocean-artwork'")).rows[0].public,false);
  await as(stranger,async()=>{
   assert.equal((await db.query('select * from ocean_fish')).rows.length,0);
   assert.equal((await db.query('select * from ocean_aquariums')).rows.length,0);
   assert.equal((await db.query('select * from storage.objects')).rows.length,0);
   await assert.rejects(db.query('select public.read_ocean_aquarium($1,$2)',[aquarium,'ff'.repeat(32)]),/invalid/);
   await assert.rejects(db.query('select public.create_ocean_aquarium($1,$2)',[aquarium,token]),/cannot be edited/);
  });
  await as(viewer,async()=>{
   const result=await db.query('select public.read_ocean_aquarium($1,$2) as aquarium',[aquarium,token]);
   assert.equal(result.rows[0].aquarium.fish[0].name,'Bubbles');
   assert.equal((await db.query('select * from ocean_fish')).rows.length,1);
   assert.equal((await db.query('select * from storage.objects')).rows.length,1);
   assert.equal((await db.query("update ocean_fish set name='Changed' returning id")).rows.length,0);
   assert.equal((await db.query('delete from ocean_fish returning id')).rows.length,0);
   assert.equal((await db.query('delete from storage.objects returning id')).rows.length,0);
   await assert.rejects(db.query(`insert into storage.objects(bucket_id,name) values ('ocean-artwork',$1)`,[artwork]),/row-level security/);
   await assert.rejects(db.query('select * from ocean_private.share_tokens'),/permission denied/);
  });
  // Joining one aquarium does not expose a different owner's collection.
  await as(stranger,async()=>{
   const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
   await db.query('select public.create_ocean_aquarium($1,$2)',[other,'cd'.repeat(32)]);
   await db.query(`insert into public.ocean_fish(aquarium_id,id,name,type,created_at,artwork_path,revision) values ($1,'fish-2','Private','puffer',1,$2,gen_random_uuid())`,[other,`${stranger}/${other}/fish-2.webp`]);
  });
  await as(viewer,async()=>assert.equal((await db.query('select * from ocean_fish')).rows.length,1));
  // Short codes: one per aquarium, owner-only, and wrong guesses are limited.
  await as(stranger,async()=>assert.rejects(db.query('select public.claim_ocean_share_code($1,$2)',[aquarium,'KQZRM']),/cannot be edited/));
  await as(owner,async()=>{
   assert.equal((await db.query('select public.claim_ocean_share_code($1,$2) as c',[aquarium,'KQZRM'])).rows[0].c,'KQZRM');
   // Already coded: the existing code is kept.
   assert.equal((await db.query('select public.claim_ocean_share_code($1,$2) as c',[aquarium,'ABCDE'])).rows[0].c,'KQZRM');
  });
  await as(stranger,async()=>{
   const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
   // A taken code is refused with null, so the client picks another.
   assert.equal((await db.query('select public.claim_ocean_share_code($1,$2) as c',[other,'KQZRM'])).rows[0].c,null);
   await assert.rejects(db.query('select public.claim_ocean_share_code($1,$2)',[other,'kq1']),/Invalid viewing code/);
  });
  const viewerTwo='44444444-4444-4444-8444-444444444444';
  await db.exec(`insert into auth.users values ('${viewerTwo}')`);
  await as(viewerTwo,async()=>{
   const open=async code=>(await db.query('select public.read_ocean_share($1) as a',[code])).rows[0].a;
   assert.equal((await open('kqzrm')).fish[0].name,'Bubbles');
   assert.equal((await db.query('select * from ocean_fish')).rows.length,1);
   await assert.rejects(db.query('select * from ocean_private.share_codes'),/permission denied/);
   for(let i=0;i<20;i++)assert.equal((await open('ZZZZZ')).error,'invalid');
   // After 20 misses in an hour even the right code waits.
   assert.equal((await open('KQZRM')).error,'limit');
  });
  await db.exec('set role anon;');
  await assert.rejects(db.query('select public.read_ocean_share($1)',['KQZRM']),/permission denied/);
  await db.exec('reset role;');
  await db.exec('set role anon;');
  await assert.rejects(db.query('select public.read_ocean_aquarium($1,$2)',[aquarium,token]),/permission denied/);
  await assert.rejects(db.query('select * from ocean_fish'),/permission denied/);
  await db.exec('reset role;');
  await as(owner,async()=>{
   assert.equal((await db.query('delete from ocean_fish returning id')).rows.length,1);
   assert.equal((await db.query('delete from storage.objects returning id')).rows.length,1);
  });
 }finally{await db.close();}
});
