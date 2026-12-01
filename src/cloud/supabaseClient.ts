/**
 * The Supabase implementation of CloudClient, on the official @supabase/supabase-js. App-agnostic (no game code): copy it, with
 * cloudClient.ts and saveSync.ts, into another project.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { CloudError, type CloudClient, type CloudUser, type OAuthProvider, type SaveRow } from './cloudClient';

export interface SupabaseCloudOptions {
  url: string;
  /** the project's public anon / publishable key (safe in a web app; row level security protects the data) */
  anonKey: string;
  /** inject a client (tests); otherwise one is created */
  client?: SupabaseClient;
}

const userFrom = (u: User): CloudUser => ({ id: u.id, email: u.email || null, isAnonymous: !!u.is_anonymous && !u.email });

/** Turn a supabase-js error into a CloudError; a dead network becomes status 0 so the UI can say "offline". */
export function toCloudError(e: { message?: string; status?: number; code?: string; name?: string } | null | undefined): CloudError {
  const message = e?.message ?? 'Something went wrong.';
  const offline = e?.name === 'AuthRetryableFetchError' || e?.status === 0 || /failed to fetch|network ?error|load failed|networkerror|offline/i.test(message);
  if (offline) return new CloudError(0, 'You appear to be offline.');
  return new CloudError(e?.status ?? 400, message, e?.code);
}

/** If the page was opened from a failed sign-in redirect (`#error=...&error_description=...`), the message; else null. */
export function readUrlAuthError(hash: string, search = ''): string | null {
  for (const part of [hash.replace(/^#/, ''), search.replace(/^\?/, '')]) {
    const p = new URLSearchParams(part);
    const msg = p.get('error_description') ?? p.get('error');
    if (msg) return msg.replace(/\+/g, ' ');
  }
  return null;
}

/**
 * A fetch that, when asked, sends the next request with `keepalive` (so a save can finish while the page closes). A request too big for
 * keepalive (the browser limit is about 64 KB) falls back to a normal one.
 */
export function keepaliveFetch(wantKeepalive: () => boolean, base: typeof fetch = (...a) => fetch(...a)): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (wantKeepalive()) {
      try {
        return await base(input, { ...init, keepalive: true });
      } catch {
        /* too large for keepalive, or offline: try normally */
      }
    }
    return base(input, init);
  }) as typeof fetch;
}

export class SupabaseCloud implements CloudClient {
  private readonly sb: SupabaseClient;
  private cur: CloudUser | null = null;
  private lastKey = '';
  private listeners = new Set<(u: CloudUser | null) => void>();
  private keepaliveNext = false;
  lastAuthError: string | null = null;

  constructor(opts: SupabaseCloudOptions) {
    if (typeof location !== 'undefined') {
      this.lastAuthError = readUrlAuthError(location.hash, location.search);
      if (this.lastAuthError && typeof history !== 'undefined') history.replaceState(null, '', location.pathname); // do not leave the error in the address bar
    }
    this.sb =
      opts.client ??
      createClient(opts.url, opts.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
        global: {
          fetch: keepaliveFetch(() => {
            const k = this.keepaliveNext;
            this.keepaliveNext = false;
            return k;
          }),
        },
      });
    // (never call back into supabase-js from inside this handler: defer, as its docs warn)
    this.sb.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => this.setUser(session?.user ?? null), 0);
    });
  }

  get user(): CloudUser | null {
    return this.cur;
  }

  onChange(cb: (u: CloudUser | null) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** remember the user, and tell listeners only if who they are (or their guest/email state) really changed - not on every token refresh */
  private setUser(u: User | null): void {
    const next = u ? userFrom(u) : null;
    const key = next ? `${next.id}|${next.email ?? ''}|${next.isAnonymous}` : '';
    this.cur = next;
    if (key === this.lastKey) return;
    this.lastKey = key;
    for (const cb of this.listeners) cb(next);
  }

  async init(): Promise<CloudUser | null> {
    const { data, error } = await this.sb.auth.getSession(); // waits for any sign-in redirect in the URL to be processed
    if (error && !this.lastAuthError) this.lastAuthError = toCloudError(error).message;
    this.setUser(data.session?.user ?? null);
    return this.cur;
  }

  async signInAnonymously(): Promise<CloudUser> {
    const { data, error } = await this.sb.auth.signInAnonymously();
    if (error || !data.user) throw toCloudError(error);
    this.setUser(data.user);
    return userFrom(data.user);
  }

  async signInWithEmail(email: string, redirectTo?: string): Promise<void> {
    const { error } = await this.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
    if (error) throw toCloudError(error);
  }

  async linkEmail(email: string, redirectTo?: string): Promise<void> {
    const { error } = await this.sb.auth.updateUser({ email }, { emailRedirectTo: redirectTo });
    if (error) throw toCloudError(error);
  }

  async signInWithProvider(provider: OAuthProvider, redirectTo?: string): Promise<void> {
    // a guest links the identity to the SAME account (keeping its data); anyone else just signs in (requires "manual linking" to be enabled)
    const { error } = this.cur?.isAnonymous ? await this.sb.auth.linkIdentity({ provider, options: { redirectTo } }) : await this.sb.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw toCloudError(error);
  }

  async signOut(): Promise<void> {
    const { error } = await this.sb.auth.signOut({ scope: 'local' }); // this device only: the default would sign the player out everywhere
    this.setUser(null);
    if (error && toCloudError(error).status !== 0) throw toCloudError(error);
  }

  async rpc<T>(fn: string, args: object = {}, opts: { keepalive?: boolean } = {}): Promise<T> {
    this.keepaliveNext = !!opts.keepalive;
    try {
      const { data, error } = await this.sb.rpc(fn, args as Record<string, unknown>);
      if (error) throw toCloudError(error);
      return data as T;
    } finally {
      this.keepaliveNext = false;
    }
  }

  async loadSave(appId: string, slot: string): Promise<SaveRow | null> {
    const { data, error } = await this.sb.from('app_saves').select('rev,data,updated_at,schema_version').eq('app_id', appId).eq('slot', slot).maybeSingle();
    if (error) throw toCloudError(error);
    return (data as SaveRow | null) ?? null;
  }
}
