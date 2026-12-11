import { persistence } from '../game/save';
import type { CloudClient, OAuthProvider } from './cloudClient';
import { APP_ID, CLOUD_SCHEMA_VERSION, gameSaveAdapter } from './gameSave';
import { CloudSync } from './saveSync';
import { SupabaseCloud } from './supabaseClient';
import type { SaveData } from '../game/save/SaveSchema';

export interface GameCloud {
  client: CloudClient;
  sync: CloudSync<SaveData>;
  /** The "Continue with ..." buttons to show (only providers you switched on in Supabase and listed in VITE_OAUTH_PROVIDERS). */
  providers: OAuthProvider[];
}

/** Is online saving set up in this build? (Needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time.) */
export function cloudConfigured(): boolean {
  return !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
}

/** "apple, google" -> ['apple', 'google'] (anything else is ignored). */
export function parseProviders(list: string | undefined): OAuthProvider[] {
  return (list ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter((x, i, all): x is OAuthProvider => (x === 'apple' || x === 'google') && all.indexOf(x) === i);
}

/** A random id for this browser, stored once, so cloud saves can say which device wrote them. */
function deviceId(): string {
  try {
    let id = localStorage.getItem('cloud.device.v1');
    if (!id) {
      id = `d${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem('cloud.device.v1', id);
    }
    return id;
  } catch {
    return 'unknown';
  }
}

/** Build the cloud for this game, or null if the build has no Supabase settings (the game then just saves on the device). */
export function createGameCloud(onPulled: () => void): GameCloud | null {
  if (!cloudConfigured()) return null;
  const client = new SupabaseCloud({ url: import.meta.env.VITE_SUPABASE_URL as string, anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string });
  const sync = new CloudSync<SaveData>({
    cloud: client,
    appId: APP_ID,
    adapter: gameSaveAdapter(),
    storage: typeof localStorage === 'undefined' ? undefined : localStorage,
    deviceId: deviceId(),
    schemaVersion: CLOUD_SCHEMA_VERSION,
    onPulled,
  });
  return { client, sync, providers: parseProviders(import.meta.env.VITE_OAUTH_PROVIDERS as string | undefined) };
}

/**
 * Set up online saving at start-up (after the local save has loaded): restore a stored session and keep the cloud save in step
 * while someone is signed in. Never throws and never blocks the game: with no settings, or no network, the game just saves on
 * the device. Returns null when online saving is not set up in this build.
 */
export function startCloud(): GameCloud | null {
  // When a newer cloud save replaces this device's progress, write it to the device's own save, then reload so every scene sees it.
  const cloud = createGameCloud(() => {
    void persistence.flush().finally(() => location.reload());
  });
  if (!cloud) return null;
  cloud.client.onChange((user) => {
    if (user) void cloud.sync.start();
    else cloud.sync.stop();
  });
  // init() restores a stored session; the listener above then starts the sync (it fires when a session is found).
  // Offline at start-up is fine: nothing to do, the game works from the device.
  void cloud.client.init().catch(() => undefined);
  return cloud;
}
