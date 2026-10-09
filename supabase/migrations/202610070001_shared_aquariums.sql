-- Optional sharing. No service-role key is used by the browser.
begin;
create schema if not exists ocean_private;
revoke all on schema ocean_private from public, anon, authenticated;

create table public.ocean_aquariums (
 id uuid primary key,
 owner_id uuid not null unique references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table ocean_private.share_tokens (
 aquarium_id uuid primary key references public.ocean_aquariums(id) on delete cascade,
 token_hash bytea not null
);
revoke all on ocean_private.share_tokens from public, anon, authenticated;
alter table ocean_private.share_tokens enable row level security;

create table public.ocean_viewers (
 aquarium_id uuid not null references public.ocean_aquariums(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 primary key (aquarium_id,user_id)
);
alter table public.ocean_viewers enable row level security;
revoke all on public.ocean_viewers from anon,authenticated;
grant select on public.ocean_viewers to authenticated;
create policy "Devices read their own viewing access" on public.ocean_viewers
 for select to authenticated using (user_id = (select auth.uid()));

create table public.ocean_fish (
 aquarium_id uuid not null references public.ocean_aquariums(id) on delete cascade,
 id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
 name text not null check (char_length(name) between 1 and 24),
 artist text not null default '' check (char_length(artist) <= 24),
 type text not null check (type in ('tropical','puffer','dolphin','jellyfish')),
 template_version integer,
 legacy_model text check (legacy_model in ('angel','tropical')),
 created_at bigint not null check (created_at >= 0),
 artwork_path text not null,
 revision uuid not null,
 primary key (aquarium_id,id)
);
alter table public.ocean_aquariums enable row level security;
alter table public.ocean_fish enable row level security;
revoke all on public.ocean_aquariums, public.ocean_fish from anon, authenticated;
grant select on public.ocean_aquariums to authenticated;
grant select,insert,update,delete on public.ocean_fish to authenticated;

create policy "Owners and granted devices read their aquarium" on public.ocean_aquariums
 for select to authenticated using (
  owner_id = (select auth.uid()) or exists (
   select 1 from public.ocean_viewers v where v.aquarium_id = ocean_aquariums.id and v.user_id = (select auth.uid())
  )
 );
create policy "Owners and granted devices read their fish" on public.ocean_fish
 for select to authenticated using (
  exists (select 1 from public.ocean_aquariums a where a.id = ocean_fish.aquarium_id and a.owner_id = (select auth.uid()))
  or exists (select 1 from public.ocean_viewers v where v.aquarium_id = ocean_fish.aquarium_id and v.user_id = (select auth.uid()))
 );
create policy "Owners add their fish" on public.ocean_fish
 for insert to authenticated with check (
  exists (select 1 from public.ocean_aquariums a where a.id = aquarium_id and a.owner_id = (select auth.uid()))
  and artwork_path = (select auth.uid())::text || '/' || aquarium_id::text || '/' || id || '.webp'
 );
create policy "Owners update their fish" on public.ocean_fish
 for update to authenticated using (
  exists (select 1 from public.ocean_aquariums a where a.id = aquarium_id and a.owner_id = (select auth.uid()))
 ) with check (
  exists (select 1 from public.ocean_aquariums a where a.id = aquarium_id and a.owner_id = (select auth.uid()))
  and artwork_path = (select auth.uid())::text || '/' || aquarium_id::text || '/' || id || '.webp'
 );
create policy "Owners remove their fish" on public.ocean_fish
 for delete to authenticated using (exists (
  select 1 from public.ocean_aquariums a where a.id = aquarium_id and a.owner_id = (select auth.uid())
 ));

create function public.create_ocean_aquarium(p_id uuid,p_share_token text)
 returns uuid language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
 if v_owner is null then raise exception 'Sign in before creating an aquarium.'; end if;
 if p_share_token is null or p_share_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid viewing key.'; end if;
 -- Retry setup safely after a connection interruption.
 if exists (select 1 from public.ocean_aquariums where id = p_id) then
  if not exists (
   select 1 from public.ocean_aquariums a join ocean_private.share_tokens t on t.aquarium_id = a.id
   where a.id = p_id and a.owner_id = v_owner and t.token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_share_token,'UTF8'))
  ) then raise exception 'This aquarium cannot be edited by this browser.'; end if;
  return p_id;
 end if;
 insert into public.ocean_aquariums(id,owner_id) values (p_id,v_owner);
 insert into ocean_private.share_tokens(aquarium_id,token_hash) values (p_id,pg_catalog.sha256(pg_catalog.convert_to(p_share_token,'UTF8')));
 return p_id;
end;
$$;
revoke all on function public.create_ocean_aquarium(uuid,text) from public,anon;
grant execute on function public.create_ocean_aquarium(uuid,text) to authenticated;

create function public.read_ocean_aquarium(p_id uuid,p_share_token text)
 returns jsonb language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Connect this device before opening a shared aquarium.'; end if;
 if p_share_token is null or p_share_token !~ '^[0-9a-f]{64}$' or not exists (
  select 1 from ocean_private.share_tokens
  where aquarium_id = p_id and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_share_token,'UTF8'))
 ) then raise exception 'This aquarium link is invalid or no longer available.'; end if;
 insert into public.ocean_viewers(aquarium_id,user_id) values (p_id,auth.uid()) on conflict do nothing;
 return jsonb_build_object('id',p_id,'fish',coalesce((
  select jsonb_agg(to_jsonb(f) order by f.created_at desc,f.id) from public.ocean_fish f where f.aquarium_id = p_id
 ),'[]'::jsonb));
end;
$$;
revoke all on function public.read_ocean_aquarium(uuid,text) from public,anon;
grant execute on function public.read_ocean_aquarium(uuid,text) to authenticated;

-- Artwork is private. Only the owning session or a device granted viewing access
-- by the secret link can download it. Viewers cannot upload or delete.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('ocean-artwork','ocean-artwork',false,524288,array['image/webp','image/png','image/jpeg']);
create policy "Owners and granted devices download private artwork" on storage.objects
 for select to authenticated using (
  bucket_id = 'ocean-artwork' and exists (
   select 1 from public.ocean_aquariums a
   where a.id::text = (storage.foldername(objects.name))[2] and a.owner_id::text = (storage.foldername(objects.name))[1]
   and (
    a.owner_id = (select auth.uid())
    or exists (select 1 from public.ocean_viewers v where v.aquarium_id = a.id and v.user_id = (select auth.uid()))
   )
  )
 );
create policy "Owners upload their aquarium artwork" on storage.objects
 for insert to authenticated with check (
  bucket_id = 'ocean-artwork' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.ocean_aquariums a where a.id::text = (storage.foldername(name))[2] and a.owner_id = (select auth.uid()))
 );
create policy "Owners update their aquarium artwork" on storage.objects
 for update to authenticated using (
  bucket_id = 'ocean-artwork' and (storage.foldername(name))[1] = (select auth.uid())::text
 ) with check (
  bucket_id = 'ocean-artwork' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.ocean_aquariums a where a.id::text = (storage.foldername(name))[2] and a.owner_id = (select auth.uid()))
 );
create policy "Owners delete their aquarium artwork" on storage.objects
 for delete to authenticated using (
  bucket_id = 'ocean-artwork' and (storage.foldername(name))[1] = (select auth.uid())::text
 );
commit;
