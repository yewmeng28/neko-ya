/**
 * What the game needs from "the cloud": who is signed in, a few ways to sign in, a database call and one read. Everything else in
 * src/cloud (the sync engine, the account screen) talks to this interface, not to a particular library, so the backend can be swapped.
 * The Supabase implementation is in supabaseClient.ts.
 */

export interface CloudUser {
  id: string;
  email: string | null;
  /** a guest: signed in without an email or provider. Their progress is safe in the cloud until they sign out. */
  isAnonymous: boolean;
}

export type OAuthProvider = 'apple' | 'google';

export class CloudError extends Error {
  constructor(
    /** HTTP status, or 0 if the network was unreachable */
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'CloudError';
  }
}

/** a row of the `app_saves` table, as the sync engine reads it */
export interface SaveRow {
  rev: number;
  data: unknown;
  updated_at: string;
  schema_version: number;
}

export interface CloudClient {
  readonly user: CloudUser | null;
  /** set when a sign-in redirect came back with an error (e.g. an expired email link); the account screen shows and clears it */
  lastAuthError: string | null;
  /** Subscribe to sign-in / sign-out / account changes. Returns an unsubscribe function. */
  onChange(cb: (u: CloudUser | null) => void): () => void;
  /** Call once at startup: finishes a sign-in redirect or restores the stored session. */
  init(): Promise<CloudUser | null>;
  /** Play as a guest: a real account with no email, so cloud saves work at once. */
  signInAnonymously(): Promise<CloudUser>;
  /** Email a magic sign-in link (creating the account if new). */
  signInWithEmail(email: string, redirectTo?: string): Promise<void>;
  /** Attach an email to the CURRENT (guest) account, keeping its id and data. A confirmation link is emailed. */
  linkEmail(email: string, redirectTo?: string): Promise<void>;
  /** Sign in with Apple or Google (or, for a guest, attach that identity to the guest account). Redirects the browser. */
  signInWithProvider(provider: OAuthProvider, redirectTo?: string): Promise<void>;
  /** Sign out of THIS device only. */
  signOut(): Promise<void>;
  /** Call a Postgres function. `keepalive` lets the request finish while the page is closing. */
  rpc<T>(fn: string, args?: object, opts?: { keepalive?: boolean }): Promise<T>;
  /** The player's cloud save for an app and slot, or null if there is none. */
  loadSave(appId: string, slot: string): Promise<SaveRow | null>;
}
