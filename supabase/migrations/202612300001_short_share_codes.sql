-- Short viewing codes: a 5-letter code (for example KQZRM) opens an aquarium
-- instead of the long id-and-key link. Long links keep working.
-- A 5-letter code is guessable, so wrong guesses are limited per device session.
begin;
create table ocean_private.share_codes (
 code text primary key check (code ~ '^[A-Z]{5}$'),
 aquarium_id uuid not null unique references public.ocean_aquariums(id) on delete cascade
);
create table ocean_private.share_code_misses (
 user_id uuid not null references auth.users(id) on delete cascade,
 missed_at timestamptz not null default now()
);
create index share_code_misses_user on ocean_private.share_code_misses(user_id,missed_at);
revoke all on ocean_private.share_codes, ocean_private.share_code_misses from public, anon, authenticated;
alter table ocean_private.share_codes enable row level security;
alter table ocean_private.share_code_misses enable row level security;

-- Gives the owner's aquarium a code. Returns the aquarium's existing code if it
-- already has one, the requested code if it is free, or null if it is taken.
create function public.claim_ocean_share_code(p_id uuid,p_code text)
 returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
 if auth.uid() is null or not exists (select 1 from public.ocean_aquariums where id = p_id and owner_id = auth.uid())
  then raise exception 'This aquarium cannot be edited by this browser.'; end if;
 select code into v_code from ocean_private.share_codes where aquarium_id = p_id;
 if v_code is not null then return v_code; end if;
 if p_code is null or p_code !~ '^[A-Z]{5}$' then raise exception 'Invalid viewing code.'; end if;
 insert into ocean_private.share_codes(code,aquarium_id) values (p_code,p_id) on conflict do nothing;
 select code into v_code from ocean_private.share_codes where aquarium_id = p_id;
 return v_code;
end;
$$;
revoke all on function public.claim_ocean_share_code(uuid,text) from public,anon;
grant execute on function public.claim_ocean_share_code(uuid,text) to authenticated;

-- Opens an aquarium by code. Errors are returned, not raised, so that a wrong
-- guess is recorded instead of being rolled back with the exception.
create function public.read_ocean_share(p_code text)
 returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_id uuid;
begin
 if v_user is null then raise exception 'Connect this device before opening a shared aquarium.'; end if;
 delete from ocean_private.share_code_misses where user_id = v_user and missed_at < now() - interval '1 hour';
 if (select count(*) from ocean_private.share_code_misses where user_id = v_user) >= 20
  then return jsonb_build_object('error','limit'); end if;
 select aquarium_id into v_id from ocean_private.share_codes where code = upper(coalesce(p_code,''));
 if v_id is null then
  insert into ocean_private.share_code_misses(user_id) values (v_user);
  return jsonb_build_object('error','invalid');
 end if;
 insert into public.ocean_viewers(aquarium_id,user_id) values (v_id,v_user) on conflict do nothing;
 return jsonb_build_object('id',v_id,'fish',coalesce((
  select jsonb_agg(to_jsonb(f) order by f.created_at desc,f.id) from public.ocean_fish f where f.aquarium_id = v_id
 ),'[]'::jsonb));
end;
$$;
revoke all on function public.read_ocean_share(text) from public,anon;
grant execute on function public.read_ocean_share(text) to authenticated;
commit;
