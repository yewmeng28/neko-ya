# Online accounts and cloud saves (Supabase)

Players can play as a **guest** (a real account with no sign-up, so cloud saving works at once), add an **email** so their progress follows them to another phone, and **sync** automatically. Without any setup the game still works and saves on the device (IndexedDB, see `src/game/save`); online saving switches on when the build has your Supabase settings.

This is set up the same way as In Too Deep: **one Supabase project shared by all your apps and games**, with one set of user accounts and a generic per-app save table. Neko-ya is simply another app in it. The generic client (`src/cloud/cloudClient.ts`, `supabaseClient.ts`, `saveSync.ts`) is copied unchanged and has no game code; Neko-ya's own part is `src/cloud/gameSave.ts` (a "save adapter") and the account screen in `src/ui/`.

## One-time setup

The shared project already has the accounts and the save table (they came from In Too Deep's `cloud_core` migration). Neko-ya only has to **register itself as an app**. From this repo's root:

```bash
supabase init        # only if supabase/config.toml does not exist yet (keep the migrations folder as it is)
supabase link --project-ref stlkufqtsvezqcolkboq
supabase db push     # applies supabase/migrations/*_register_neko_ya.sql (asks for the database password)
```

`supabase/migrations/` holds two files: `…_cloud_core.sql`, a **copy** of the shared core (already applied to the project, so `db push` skips it; it is here so this repo's migration history matches the project's), and `…_register_neko_ya.sql`, one row in `public.apps`. If `db push` ever complains that the project has migrations this repo does not, copy those files in from the repo that made them (or use `supabase migration repair`).

Then, in the Supabase dashboard of that project:

1. **Authentication → Sign In / Providers:** *Allow anonymous sign-ins* and *Email* must be on. (They are project-wide: if In Too Deep already works, this is done.)
2. **Authentication → URL Configuration → Redirect URLs:** add `https://yewmeng28.github.io/neko-ya/` and `http://localhost:5173/`. Magic links only work for listed URLs. (The *Site URL* is one value for the whole project; leave it as it is. The game always says where to redirect.)
3. **Project Settings → API:** the **Project URL** and the public **anon / publishable** key. Never use the `service_role` / secret key in the game: it bypasses all security.

Give the game those two values:

- **Local development:** copy `docs/cloud.env.example` to `.env.local` in the repo root (it is git-ignored) and paste the anon key.
- **The deployed game (GitHub Pages):** this repo's **Settings → Secrets and variables → Actions → Variables** → add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (as *variables*; the anon key is public by design), and optionally `OAUTH_PROVIDERS`. The deploy workflow passes them to the build. (Variables are per repository, so they must be added here even if In Too Deep already has them.)

**Check it works:** run `npm run dev`, tap **☁ account & saves** on the title screen → **Save online as a guest**, pet a cat for a minute or so, and look in the dashboard's **Table Editor → app_saves** for your row (`app_id = neko-ya`).

## Sign in with Apple / Google (optional)

Works exactly as described for In Too Deep: switch on *Allow manual linking* and the provider in Supabase, then list it in `VITE_OAUTH_PROVIDERS` (and the `OAUTH_PROVIDERS` repository variable). Providers you leave out are not shown, so players never see a button that cannot work.

## What is stored

| Table | One row per | Holds |
|---|---|---|
| `apps` | app/game id | the registry of your apps (`in-too-deep`, `neko-ya`, ...) |
| `profiles` | user | a display name (unused so far); created automatically |
| `app_saves` | user × app × slot | the save as JSON, a revision number, the writing device's random id, timestamps |

A player's data here: the whole café as the game saves it (each cat's friendship, hunger, happiness, energy and position; the bowls; fish, experience, pantry stock and upgrades; the furniture owned and where it stands; the regulars the café knows and the cats it has adopted; and the staff's hats), a random device id, and their account (an anonymous id, or their email). Players can delete their online data from the account screen (`delete_my_account()` removes the account and its saves). It is worth saying this in a privacy note if you publish the game.

## How syncing works

- The cloud save is the game's normal save (`SaveData` in `src/game/save/SaveSchema.ts`) stored as JSON, so a cloud save goes through the same **validation and version migrations** as one loaded from the device: an older save is upgraded, a newer one is refused with a clear message.
- The cloud row has a **revision**. The game remembers the revision it last synced and a fingerprint of the local progress.
- **What counts as a change is real progress only:** friendship, café experience and level, upgrades bought, furniture owned or moved, regulars met and cats adopted, and hats bought or changed. Position, hunger, fish and pantry stock drift every second and mean nothing on another phone; syncing on them would rewrite the cloud save constantly. They travel along inside the save whenever real progress changes.
  - only this device changed → it saves to the cloud (about every 15 s while friendship is growing, and when the player leaves the page);
  - only the cloud changed (you played on another phone) → it loads the cloud save, writes it to the device, and reloads;
  - **both** changed, or the first sign-in on a device that already has friends → it asks *"This device (Mochi 2/5 · Yuki 1/5) or the cloud?"* and never overwrites silently.
- The write is a compare-and-swap in the database (`save_put`): if another device saved in between, nothing is written and the player is asked.
- A fresh install (nothing played yet) signing in simply takes the cloud save.
- The row's `schema_version` is the game's save version when it was written (`CLOUD_SCHEMA_VERSION` in `src/cloud/gameSave.ts`). An older cloud save (any version since 1) is upgraded when it is loaded; one from a *newer* game is refused with a clear message and nothing on the device changes.
- Offline is fine: progress stays on the device, the account screen says so, and it syncs when the connection returns.
- **Export / Import** a save file on the same screen is the manual backup, and works even in a build with no Supabase settings.

Row level security means a signed-in player (guests included) can only read and write their own rows; nobody can read anyone else's save, and anonymous (not signed-in) requests can touch nothing.

## Not done yet (ideas)

- **CAPTCHA** on sign-ups, a **custom email sender** (Supabase's built-in email is heavily rate-limited), leaderboards and realtime: see the same list in In Too Deep's `docs/CLOUD.md`; they apply here unchanged.
- The account screen is a compact version of In Too Deep's. It is a plain DOM overlay, opened from a small button on the title screen; the in-game settings screen (Phase 6) should link to it too.

## Status

The client, the save adapter and the sync engine are unit-tested here against a faked Supabase client (no network), and the build is verified, but **it has not been run against your live project**: the environment this was written in has no network access. Expect a few minutes on the first real sign-in, and tell me what the account screen or the browser console shows if something is off.
