-- Register Neko-ya as an app on the shared Supabase project.
-- The accounts, the per-app save table (app_saves), save_put and delete_my_account all come from the shared cloud_core migration;
-- an app only needs a row in public.apps. (The id is lowercase letters, digits and dashes.)
-- Apply with:  supabase db push
insert into public.apps (id, name) values ('neko-ya', 'Neko-ya') on conflict (id) do nothing;
