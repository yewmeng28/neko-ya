/**
 * Cloud save sync: keeps one JSON save per (player, app, slot) in Supabase (table `app_saves`, see supabase/migrations) in step with
 * whatever the app keeps locally. App-agnostic: the app provides a SaveAdapter that reads/writes its own local data.
 *
 * The rules (see `decide`):
 *   - The cloud save has a revision number. We remember the revision we last synced and a fingerprint of the local data at that moment.
 *   - If the local data changed since, it is "dirty"; if the cloud revision moved on, the cloud changed on another device.
 *   - Only dirty -> push. Only cloud changed -> pull. BOTH changed (or first sign-in on a device that already has progress) -> ask the player.
 * The server makes the push a compare-and-swap (`save_put`), so two devices can never silently overwrite each other.
 */
import { CloudError, type CloudClient, type SaveRow } from './cloudClient';

export interface SaveAdapter<T> {
  /** the app's current local data */
  read(): T;
  /** replace the local data (the app reloads itself afterwards) */
  write(data: T): void;
  /** true if there is no real progress yet (a fresh install), so the cloud copy can simply win */
  isEmpty(data: T): boolean;
  /** a string that changes whenever the data changes (cheap to compare) */
  fingerprint(data: T): string;
  /** a one-line human description, for "keep this device or the cloud?" */
  summary(data: T): string;
  /** check data that came from the cloud or a file before it is trusted; return null if it is not valid */
  parse(raw: unknown): T | null;
}

export type Decision = 'nothing' | 'push' | 'pull' | 'conflict';

export function decide(input: { localEmpty: boolean; localDirty: boolean; remoteRev: number | null; metaRev: number }): Decision {
  const { localEmpty, localDirty, remoteRev, metaRev } = input;
  if (remoteRev === null) return localEmpty ? 'nothing' : 'push'; // nothing in the cloud yet: seed it from this device
  if (remoteRev === metaRev) return localDirty ? 'push' : 'nothing'; // the cloud is where we left it
  // the cloud has moved on (or this device has never synced)
  if (localEmpty) return 'pull';
  if (!localDirty && metaRev > 0) return 'pull'; // we were in sync, only the cloud changed
  return 'conflict';
}

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error' | 'conflict';

export interface SyncState {
  status: SyncStatus;
  message: string;
  /** ms since the epoch of the last successful sync */
  lastSyncAt: number | null;
  /** set while status === 'conflict': one-line summaries of each side */
  conflict: { local: string; cloud: string } | null;
}

interface Meta {
  rev: number;
  fingerprint: string;
}

type RemoteRow = SaveRow;

type PutResult = { ok: boolean; rev: number; updated_at: string; data?: unknown; schema_version?: number };

export interface SyncOptions<T> {
  cloud: CloudClient;
  appId: string;
  slot?: string;
  adapter: SaveAdapter<T>;
  /** where to remember {rev, fingerprint} between visits */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** a stable random id for this device (shown in the cloud row) */
  deviceId: string;
  schemaVersion?: number;
  /** called after the local data was replaced from the cloud: the app should reload itself */
  onPulled?: () => void;
  now?: () => number;
}

export class CloudSync<T> {
  state: SyncState = { status: 'off', message: 'Not signed in.', lastSyncAt: null, conflict: null };
  private listeners = new Set<(s: SyncState) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private pendingRemote: RemoteRow | null = null;
  private readonly slot: string;
  private lastPush = 0;

  constructor(private readonly o: SyncOptions<T>) {
    this.slot = o.slot ?? 'main';
  }

  /** the bookkeeping is per player: signing in as someone else must not reuse another account's revision */
  private get metaKey(): string {
    return `cloud.sync.${this.o.appId}.${this.slot}.${this.o.cloud.user?.id ?? 'none'}.v1`;
  }

  onState(cb: (s: SyncState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private set(patch: Partial<SyncState>): void {
    this.state = { ...this.state, ...patch };
    for (const cb of this.listeners) cb(this.state);
  }

  private meta(): Meta {
    try {
      const m = JSON.parse(this.o.storage?.getItem(this.metaKey) ?? 'null') as Meta | null;
      if (m && Number.isFinite(m.rev) && typeof m.fingerprint === 'string') return m;
    } catch {
      /* fall through */
    }
    return { rev: 0, fingerprint: '' };
  }

  private saveMeta(m: Meta): void {
    try {
      this.o.storage?.setItem(this.metaKey, JSON.stringify(m));
    } catch {
      /* private mode */
    }
  }

  private nowMs(): number {
    return (this.o.now ?? Date.now)();
  }

  /** Is the local data different from what was last synced? */
  get dirty(): boolean {
    return this.o.adapter.fingerprint(this.o.adapter.read()) !== this.meta().fingerprint;
  }

  /** Begin syncing for a signed-in player: reconcile once now, then keep watching for changes. */
  async start(): Promise<void> {
    this.stop();
    this.set({ status: 'idle', message: 'Connecting…' });
    await this.reconcile();
    this.timer = setInterval(() => void this.tick(), 15000);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onHide);
    if (typeof window !== 'undefined') window.addEventListener('pagehide', this.onPageHide);
  }

  /** Stop syncing (signed out). */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onHide);
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.onPageHide);
    this.pendingRemote = null;
    this.set({ status: 'off', message: 'Not signed in.', conflict: null });
  }

  private onHide = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') void this.flush();
  };
  private onPageHide = (): void => void this.flush();

  /** push right away if there is something unsaved (when the player leaves the page) */
  private async flush(): Promise<void> {
    if (this.state.status === 'conflict' || this.busy || !this.dirty) return;
    await this.push(true);
  }

  private async tick(): Promise<void> {
    if (this.busy || this.state.status === 'conflict') return;
    if (this.dirty && this.nowMs() - this.lastPush > 10000) await this.push(false);
  }

  private async fetchRemote(): Promise<RemoteRow | null> {
    return this.o.cloud.loadSave(this.o.appId, this.slot);
  }

  /** Compare the cloud with this device and do the right thing (push, pull, ask, or nothing). */
  async reconcile(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.set({ status: 'syncing', message: 'Checking your cloud save…' });
    try {
      const remote = await this.fetchRemote();
      const local = this.o.adapter.read();
      const meta = this.meta();
      const action = decide({
        localEmpty: this.o.adapter.isEmpty(local),
        localDirty: this.o.adapter.fingerprint(local) !== meta.fingerprint,
        remoteRev: remote ? remote.rev : null,
        metaRev: meta.rev,
      });
      if (action === 'nothing') this.done('Saved to the cloud.');
      else if (action === 'push') await this.pushInner(meta.rev, false);
      else if (action === 'pull') this.pull(remote!);
      else {
        const cloud = this.o.adapter.parse(remote!.data);
        this.pendingRemote = remote;
        this.set({ status: 'conflict', message: 'This device and the cloud both have progress.', conflict: { local: this.o.adapter.summary(local), cloud: cloud ? this.o.adapter.summary(cloud) : 'a save this version cannot read' } });
      }
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy = false;
    }
  }

  /** Save to the cloud now. */
  async syncNow(): Promise<void> {
    if (this.state.status === 'conflict') return;
    await this.reconcile();
  }

  private done(message: string): void {
    this.set({ status: 'idle', message, lastSyncAt: this.nowMs(), conflict: null });
  }

  private fail(e: unknown): void {
    const offline = e instanceof CloudError && e.status === 0;
    this.set({ status: 'error', message: offline ? 'Offline: your progress is safe on this device and will sync when you are back online.' : `Cloud save problem: ${e instanceof Error ? e.message : 'unknown error'}` });
  }

  private async push(keepalive: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.set({ status: 'syncing', message: 'Saving to the cloud…' });
    try {
      await this.pushInner(this.meta().rev, keepalive);
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy = false;
    }
  }

  /** the write itself: compare-and-swap on the revision we last saw */
  private async pushInner(expectedRev: number, keepalive: boolean): Promise<void> {
    const local = this.o.adapter.read();
    const res = await this.o.cloud.rpc<PutResult>(
      'save_put',
      { p_app: this.o.appId, p_slot: this.slot, p_data: local, p_expected_rev: expectedRev, p_schema: this.o.schemaVersion ?? 1, p_device: this.o.deviceId },
      { keepalive },
    );
    this.lastPush = this.nowMs();
    if (res.ok) {
      this.saveMeta({ rev: res.rev, fingerprint: this.o.adapter.fingerprint(local) });
      this.done('Saved to the cloud.');
      return;
    }
    // someone else saved first: ask the player
    const cloud = this.o.adapter.parse(res.data);
    this.pendingRemote = { rev: res.rev, data: res.data, updated_at: res.updated_at, schema_version: res.schema_version ?? 1 };
    this.set({ status: 'conflict', message: 'This device and the cloud both have progress.', conflict: { local: this.o.adapter.summary(local), cloud: cloud ? this.o.adapter.summary(cloud) : 'a save this version cannot read' } });
  }

  private pull(remote: RemoteRow): void {
    const data = this.o.adapter.parse(remote.data);
    if (!data) {
      this.set({ status: 'error', message: 'The cloud save is from a newer or unknown version of the game and cannot be read here.' });
      return;
    }
    this.o.adapter.write(data);
    this.saveMeta({ rev: remote.rev, fingerprint: this.o.adapter.fingerprint(this.o.adapter.read()) });
    this.done('Loaded your cloud save.');
    this.o.onPulled?.();
  }

  /** The player's answer to a conflict: keep this device's progress (overwriting the cloud) or take the cloud's. */
  async resolveConflict(keep: 'device' | 'cloud'): Promise<void> {
    const remote = this.pendingRemote;
    if (this.state.status !== 'conflict' || !remote) return;
    this.pendingRemote = null;
    if (keep === 'cloud') {
      this.pull(remote);
      return;
    }
    this.busy = true;
    this.set({ status: 'syncing', message: 'Saving this device to the cloud…', conflict: null });
    try {
      await this.pushInner(remote.rev, false); // knowingly overwrite the revision we just saw
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy = false;
    }
  }

  /** Forget the sync bookkeeping (e.g. when switching accounts), so the next sign-in reconciles from scratch. */
  forget(): void {
    try {
      this.o.storage?.removeItem(this.metaKey);
    } catch {
      /* ignore */
    }
  }
}
