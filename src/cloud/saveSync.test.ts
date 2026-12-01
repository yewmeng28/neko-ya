import { describe, expect, it } from 'vitest';
import { CloudSync, decide, type SaveAdapter } from './saveSync';
import { CloudError, type CloudClient } from './cloudClient';

// ---- the decision table
describe('decide', () => {
  const d = (localEmpty: boolean, localDirty: boolean, remoteRev: number | null, metaRev: number) => decide({ localEmpty, localDirty, remoteRev, metaRev });

  it('seeds an empty cloud from a device that has progress, and leaves two empty sides alone', () => {
    expect(d(false, true, null, 0)).toBe('push');
    expect(d(true, false, null, 0)).toBe('nothing');
  });

  it('when the cloud is where we left it: push only if this device changed', () => {
    expect(d(false, true, 3, 3)).toBe('push');
    expect(d(false, false, 3, 3)).toBe('nothing');
  });

  it('when the cloud has moved on: take it if this device only has an empty or unchanged save, otherwise ask', () => {
    expect(d(true, true, 5, 0)).toBe('pull'); // a fresh install signing in
    expect(d(false, false, 5, 3)).toBe('pull'); // in sync before, only the cloud changed
    expect(d(false, true, 5, 3)).toBe('conflict'); // both changed
    expect(d(false, true, 2, 0)).toBe('conflict'); // first sign-in on a device that already has progress
  });
});

// ---- the sync engine against a fake cloud
interface Data {
  progress: string;
}
const adapter = (initial: Data) => {
  let cur = { ...initial };
  const a: SaveAdapter<Data> & { set: (p: string) => void; get: () => Data } = {
    read: () => ({ ...cur }),
    write: (d) => {
      cur = { ...d };
    },
    isEmpty: (d) => d.progress === '',
    fingerprint: (d) => d.progress,
    summary: (d) => `progress ${d.progress || 'none'}`,
    parse: (raw) => (raw && typeof raw === 'object' && typeof (raw as Data).progress === 'string' ? { progress: (raw as Data).progress } : null),
    set: (p) => {
      cur = { progress: p };
    },
    get: () => ({ ...cur }),
  };
  return a;
};

interface Row {
  rev: number;
  data: unknown;
  updated_at: string;
  schema_version: number;
}

function fakeCloud(row: Row | null) {
  const state = { row, calls: [] as { fn: string; args: Record<string, unknown> }[], user: { id: 'u1' } as { id: string } | null, failWith: null as unknown };
  const cloud = {
    get user() {
      return state.user;
    },
    async loadSave() {
      if (state.failWith) throw state.failWith;
      return state.row;
    },
    async rpc(fn: string, args: Record<string, unknown>) {
      state.calls.push({ fn, args });
      if (state.failWith) throw state.failWith;
      const cur = state.row;
      if (!cur || cur.rev === args.p_expected_rev) {
        state.row = { rev: (cur?.rev ?? 0) + 1, data: args.p_data, updated_at: 'now', schema_version: 1 };
        return { ok: true, rev: state.row.rev, updated_at: 'now' };
      }
      return { ok: false, rev: cur.rev, updated_at: cur.updated_at, data: cur.data, schema_version: 1 };
    },
  };
  return { cloud: cloud as unknown as CloudClient, state };
}

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

function setup(local: Data, remote: Row | null, storage = mem()) {
  const fc = fakeCloud(remote);
  const ad = adapter(local);
  const pulled = { n: 0 };
  const sync = new CloudSync<Data>({ cloud: fc.cloud, appId: 'game', adapter: ad, storage, deviceId: 'dev', onPulled: () => pulled.n++ });
  return { ...fc, calls: fc.state.calls, ad, sync, pulled, storage };
}
const row = (rev: number, progress: string): Row => ({ rev, data: { progress }, updated_at: 't', schema_version: 1 });

describe('CloudSync', () => {
  it('does nothing when both sides are empty', async () => {
    const s = setup({ progress: '' }, null);
    await s.sync.reconcile();
    expect(s.calls).toHaveLength(0);
    expect(s.sync.state.status).toBe('idle');
  });

  it('seeds the cloud from a device with progress, then is quiet until something changes', async () => {
    const s = setup({ progress: 'A' }, null);
    await s.sync.reconcile();
    expect(s.calls[0]).toMatchObject({ fn: 'save_put', args: { p_app: 'game', p_slot: 'main', p_expected_rev: 0, p_device: 'dev', p_data: { progress: 'A' } } });
    expect(s.state.row?.rev).toBe(1);
    expect(s.sync.dirty).toBe(false);
    await s.sync.reconcile();
    expect(s.calls).toHaveLength(1); // nothing new to send
    s.ad.set('B');
    expect(s.sync.dirty).toBe(true);
    await s.sync.reconcile();
    expect(s.calls[1].args.p_expected_rev).toBe(1); // compare-and-swap on the revision it last saw
    expect(s.state.row?.rev).toBe(2);
    expect(s.sync.state.lastSyncAt).not.toBeNull();
  });

  it('a fresh install signing in simply takes the cloud save and asks the app to reload', async () => {
    const s = setup({ progress: '' }, row(4, 'CLOUD'));
    await s.sync.reconcile();
    expect(s.ad.get().progress).toBe('CLOUD');
    expect(s.pulled.n).toBe(1);
    expect(s.sync.dirty).toBe(false); // what was just loaded counts as synced
    expect(s.calls).toHaveLength(0);
  });

  it('takes a newer cloud save when this device has not changed since the last sync', async () => {
    const s = setup({ progress: 'A' }, null);
    await s.sync.reconcile(); // synced at rev 1
    s.state.row = row(7, 'FROM-PHONE'); // another device saved
    await s.sync.reconcile();
    expect(s.ad.get().progress).toBe('FROM-PHONE');
    expect(s.pulled.n).toBe(1);
  });

  it('asks when both changed, and each answer does the right thing', async () => {
    // first sign-in on a device that already has progress, cloud also has progress
    const a = setup({ progress: 'LOCAL' }, row(3, 'CLOUD'));
    await a.sync.reconcile();
    expect(a.sync.state.status).toBe('conflict');
    expect(a.sync.state.conflict).toEqual({ local: 'progress LOCAL', cloud: 'progress CLOUD' });
    expect(a.calls).toHaveLength(0); // nothing is overwritten until the player chooses
    await a.sync.resolveConflict('cloud');
    expect(a.ad.get().progress).toBe('CLOUD');
    expect(a.pulled.n).toBe(1);
    expect(a.sync.state.status).toBe('idle');

    const b = setup({ progress: 'LOCAL' }, row(3, 'CLOUD'));
    await b.sync.reconcile();
    await b.sync.resolveConflict('device');
    expect(b.calls[0].args.p_expected_rev).toBe(3); // overwriting the revision it was shown, knowingly
    expect(b.state.row?.data).toEqual({ progress: 'LOCAL' });
    expect(b.ad.get().progress).toBe('LOCAL');
    expect(b.pulled.n).toBe(0);
  });

  it('a save that loses a race with another device becomes a conflict instead of overwriting', async () => {
    const s = setup({ progress: 'A' }, null);
    await s.sync.reconcile(); // rev 1
    s.ad.set('B');
    s.state.row = row(2, 'OTHER'); // someone saved between our check and our write
    // simulate the stale view: skip reconcile's read by pushing through a tick-like path
    (s.sync as unknown as { busy: boolean }).busy = false;
    await (s.sync as unknown as { push: (k: boolean) => Promise<void> }).push(false);
    expect(s.sync.state.status).toBe('conflict');
    expect(s.sync.state.conflict?.cloud).toBe('progress OTHER');
    expect(s.state.row?.data).toEqual({ progress: 'OTHER' }); // untouched
  });

  it('keeps going offline: the player is told, and progress stays local', async () => {
    const s = setup({ progress: 'A' }, null);
    s.state.failWith = new CloudError(0, 'You appear to be offline.');
    await s.sync.reconcile();
    expect(s.sync.state.status).toBe('error');
    expect(s.sync.state.message).toMatch(/offline/i);
    expect(s.sync.dirty).toBe(true); // still unsynced, so it will retry
    s.state.failWith = null;
    await s.sync.reconcile();
    expect(s.sync.state.status).toBe('idle');
    expect(s.sync.dirty).toBe(false);
  });

  it('refuses to load a cloud save it cannot read, rather than clobbering local data', async () => {
    const s = setup({ progress: '' }, { rev: 2, data: { nonsense: true }, updated_at: 't', schema_version: 99 });
    await s.sync.reconcile();
    expect(s.sync.state.status).toBe('error');
    expect(s.ad.get().progress).toBe('');
    expect(s.pulled.n).toBe(0);
  });

  it('keeps separate bookkeeping per player, so signing in as someone else starts from scratch', async () => {
    const storage = mem();
    const s = setup({ progress: 'A' }, null, storage);
    await s.sync.reconcile(); // user u1 synced at rev 1
    s.state.user = { id: 'u2' };
    s.state.row = row(9, 'U2-SAVE');
    await s.sync.reconcile();
    expect(s.sync.state.status).toBe('conflict'); // u2 has never synced on this device, and both sides have progress
    s.state.user = { id: 'u1' };
    s.state.row = row(1, 'A');
    s.sync.stop();
    await s.sync.reconcile();
    expect(s.sync.state.status).toBe('idle'); // u1's bookkeeping is still there
  });

  it('forget() clears the bookkeeping', async () => {
    const s = setup({ progress: 'A' }, null);
    await s.sync.reconcile();
    s.sync.forget();
    expect(s.sync.dirty).toBe(true);
  });
});
