-- Cloud core: accounts and cloud saves shared by ALL of my apps and games on this Supabase project.
--
--   apps       registry of app ids (add a row to onboard a new game/app)
--   profiles   one row per user (shared across apps)
--   app_saves  one JSON save per (user, app, slot), with a revision number so two devices cannot silently overwrite each other
--
-- Everything is protected by row level security: a signed-in user (anonymous "guest" users included) can only touch their own rows.
-- Apply with:  supabase db push

-- ---------------------------------------------------------------- shared helper
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- apps
create table public.apps (
  id         text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
  name       text not null,
  created_at timestamptz not null default now()
);
alter table public.apps enable row level security;
revoke all on public.apps from anon, authenticated;
grant select on public.apps to authenticated;
create policy apps_read on public.apps for select to authenticated using (true);

insert into public.apps (id, name) values ('in-too-deep', 'In Too Deep') on conflict (id) do nothing;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- every new auth user (email, anonymous, OAuth...) gets a profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- app_saves
create table public.app_saves (
  user_id        uuid        not null references auth.users (id) on delete cascade,
  app_id         text        not null references public.apps (id),
  slot           text        not null default 'main' check (slot ~ '^[a-z0-9_-]{1,32}$'),
  rev            bigint      not null default 1,
  schema_version int         not null default 1,
  data           jsonb       not null,
  device_id      text        check (char_length(device_id) <= 64),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, app_id, slot),
  constraint app_saves_data_is_object check (jsonb_typeof(data) = 'object'),
  constraint app_saves_data_size check (pg_column_size(data) < 1048576)  -- 1 MB: a save is a few KB; this stops abuse
);
alter table public.app_saves enable row level security;
revoke all on public.app_saves from anon, authenticated;
grant select, insert, update, delete on public.app_saves to authenticated;
create policy app_saves_select_own on public.app_saves for select to authenticated using ((select auth.uid()) = user_id);
create policy app_saves_insert_own on public.app_saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy app_saves_update_own on public.app_saves for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy app_saves_delete_own on public.app_saves for delete to authenticated using ((select auth.uid()) = user_id);
create trigger app_saves_touch before update on public.app_saves for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- save_put: compare-and-swap write
-- The client says which revision it last saw (p_expected_rev; 0 = "I have never synced"). If the cloud still has that revision the
-- write goes through and the revision goes up by one. If another device saved in the meantime, nothing is written and the current
-- cloud save comes back so the client can ask the player what to keep.
create or replace function public.save_put(
  p_app          text,
  p_slot         text,
  p_data         jsonb,
  p_expected_rev bigint,
  p_schema       int  default 1,
  p_device       text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cur public.app_saves%rowtype;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  select * into cur from public.app_saves where user_id = uid and app_id = p_app and slot = p_slot for update;

  if not found then
    insert into public.app_saves (user_id, app_id, slot, rev, data, schema_version, device_id)
    values (uid, p_app, p_slot, 1, p_data, p_schema, p_device)
    returning * into cur;
    return jsonb_build_object('ok', true, 'rev', cur.rev, 'updated_at', cur.updated_at);
  end if;

  if cur.rev <> p_expected_rev then
    return jsonb_build_object('ok', false, 'rev', cur.rev, 'updated_at', cur.updated_at, 'data', cur.data, 'schema_version', cur.schema_version);
  end if;

  update public.app_saves
     set data = p_data, rev = cur.rev + 1, schema_version = p_schema, device_id = p_device
   where user_id = uid and app_id = p_app and slot = p_slot
  returning * into cur;
  return jsonb_build_object('ok', true, 'rev', cur.rev, 'updated_at', cur.updated_at);
end;
$$;
revoke all on function public.save_put(text, text, jsonb, bigint, int, text) from public, anon;
grant execute on function public.save_put(text, text, jsonb, bigint, int, text) to authenticated;

-- ---------------------------------------------------------------- delete my account (players can erase their own data)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.users where id = (select auth.uid());  -- cascades to profiles and app_saves
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
