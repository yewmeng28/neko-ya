import { exportSaveText, gameSaveAdapter, importSaveText } from '../cloud/gameSave';
import type { GameCloud } from '../cloud';
import { persistence } from '../game/save';

/**
 * The "Account & saves" screen, as a DOM overlay above the game: play as a guest (cloud saves with no sign-up), attach an
 * email so the progress follows you to other devices, sync now, resolve a "this device vs the cloud" conflict, delete your
 * online data, and export / import a save file. Export and import work even when this build has no Supabase settings.
 */
export class AccountUI {
  private el: HTMLElement;
  private msg = '';

  constructor(
    private readonly cloud: GameCloud | null,
    host: HTMLElement,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'acc-overlay acc-hidden';
    this.el.innerHTML = `
      <div class="acc-panel">
        <h2>Account &amp; saves</h2>
        <p class="acc-status" data-r="status"></p>
        <p class="acc-small" data-r="sync"></p>
        <div class="acc-conflict acc-hidden" data-r="conflict">
          <b>Which progress do you want to keep?</b>
          <div class="acc-cmp"><div><em>This device</em><span data-r="cLocal"></span></div><div><em>Cloud save</em><span data-r="cCloud"></span></div></div>
          <div class="acc-row"><button class="acc-btn acc-primary" data-act="keepDevice">Use this device</button><button class="acc-btn" data-act="keepCloud">Use cloud save</button></div>
        </div>
        <div class="acc-actions" data-r="actions"></div>
        <p class="acc-msg" data-r="msg"></p>
        <div class="acc-row">
          <button class="acc-btn" data-act="export">Export save</button>
          <button class="acc-btn" data-act="import">Import save</button>
          <button class="acc-btn acc-primary" data-act="close">Done</button>
        </div>
        <input type="file" accept="application/json,.json" class="acc-hidden" data-r="file" />
      </div>`;
    host.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (b) void this.act(b.dataset.act!);
    });
    this.r<HTMLInputElement>('file').addEventListener('change', () => void this.importFile());
    cloud?.sync.onState(() => this.isOpen && this.render());
    cloud?.client.onChange(() => this.isOpen && this.render());
  }

  get isOpen(): boolean {
    return !this.el.classList.contains('acc-hidden');
  }

  open(message = ''): void {
    this.msg = message || this.cloud?.client.lastAuthError || '';
    if (this.cloud) this.cloud.client.lastAuthError = null;
    this.el.classList.remove('acc-hidden');
    this.render();
  }

  close(): void {
    this.el.classList.add('acc-hidden');
  }

  private r<T extends HTMLElement = HTMLElement>(name: string): T {
    return this.el.querySelector<T>(`[data-r="${name}"]`)!;
  }

  private emailValue(): string {
    return (this.el.querySelector<HTMLInputElement>('[data-r="email"]')?.value ?? '').trim();
  }

  private redirect(): string {
    return location.origin + location.pathname;
  }

  private render(): void {
    const c = this.cloud;
    const user = c?.client.user ?? null;
    const st = c?.sync.state;
    let status: string;
    let actions: string;
    const oauth = (c?.providers ?? []).map((p) => `<button class="acc-btn" data-act="oauth-${p}">Continue with ${p === 'apple' ? 'Apple' : 'Google'}</button>`).join('');
    const emailBox = '<input class="acc-email" data-r="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" />';
    if (!c) {
      status = 'Online saving is not set up in this build. Your progress is saved on this device.';
      actions = '';
    } else if (!user) {
      status = 'Not signed in. Your progress is saved on this device only.';
      actions = `<button class="acc-btn acc-primary" data-act="guest">☁ Save online as a guest</button>
        <div class="acc-or">or</div>
        ${oauth}${emailBox}<button class="acc-btn" data-act="email">Email me a sign-in link</button>`;
    } else if (user.isAnonymous) {
      status = '☁ Playing as a guest. Your progress is backed up online.';
      actions = `<div class="acc-note">Add an email to keep this progress if you switch phones or clear your browser.</div>
        ${oauth}${emailBox}<button class="acc-btn acc-primary" data-act="link">Add an email (keep my progress)</button>
        <button class="acc-btn" data-act="sync">Sync now</button><button class="acc-btn" data-act="signout">Sign out</button>`;
    } else {
      status = `☁ Signed in as ${user.email}.`;
      actions = `<button class="acc-btn acc-primary" data-act="sync">Sync now</button><button class="acc-btn" data-act="signout">Sign out</button><button class="acc-btn acc-danger" data-act="delete">Delete my online data</button>`;
    }
    this.r('status').textContent = status;
    this.r('sync').textContent = c && user && st ? `${st.message}${st.lastSyncAt ? ` · last saved ${new Date(st.lastSyncAt).toLocaleTimeString()}` : ''}` : '';
    this.r('actions').innerHTML = actions;
    const conflict = st?.status === 'conflict' && st.conflict;
    this.r('conflict').classList.toggle('acc-hidden', !conflict);
    if (conflict) {
      this.r('cLocal').textContent = conflict.local;
      this.r('cCloud').textContent = conflict.cloud;
    }
    this.r('msg').textContent = this.msg;
  }

  private say(m: string): void {
    this.msg = m;
    this.r('msg').textContent = m;
  }

  private async act(what: string): Promise<void> {
    const c = this.cloud;
    try {
      switch (what) {
        case 'close':
          this.close();
          break;
        case 'guest':
          this.say('Creating your guest account…');
          await c!.client.signInAnonymously();
          this.say('');
          break;
        case 'email': {
          const email = this.emailValue();
          if (!/^\S+@\S+\.\S+$/.test(email)) return this.say('Please enter a valid email address.');
          await c!.client.signInWithEmail(email, this.redirect());
          this.say(`Check ${email} for a sign-in link, then open it on this device. (Signing in to an account that already has a cloud save will ask which progress to keep.)`);
          break;
        }
        case 'link': {
          const email = this.emailValue();
          if (!/^\S+@\S+\.\S+$/.test(email)) return this.say('Please enter a valid email address.');
          await c!.client.linkEmail(email, this.redirect());
          this.say(`Check ${email} and confirm the link. Your progress stays with this account.`);
          break;
        }
        case 'oauth-apple':
        case 'oauth-google':
          await c!.client.signInWithProvider(what === 'oauth-apple' ? 'apple' : 'google', this.redirect()); // the browser leaves for the provider
          break;
        case 'sync':
          await c!.sync.syncNow();
          break;
        case 'signout':
          if (c!.client.user?.isAnonymous && !confirm('You are playing as a guest. If you sign out you cannot get this cloud save back unless you add an email first. Sign out anyway?')) return;
          await c!.client.signOut();
          c!.sync.stop();
          this.say('Signed out. Your progress is still on this device.');
          break;
        case 'delete':
          if (!confirm('Delete your online account and cloud save? Progress on this device is kept. This cannot be undone.')) return;
          await c!.client.rpc('delete_my_account');
          c!.sync.forget();
          await c!.client.signOut();
          c!.sync.stop();
          this.say('Your online data was deleted.');
          break;
        case 'keepDevice':
          await c!.sync.resolveConflict('device');
          break;
        case 'keepCloud':
          await c!.sync.resolveConflict('cloud');
          break;
        case 'export': {
          const text = exportSaveText(gameSaveAdapter().read());
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
          a.download = 'neko-ya-save.json';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          this.say('Save file downloaded.');
          break;
        }
        case 'import':
          this.r<HTMLInputElement>('file').click();
          break;
      }
    } catch (e) {
      this.say(e instanceof Error ? e.message : 'Something went wrong.');
    }
    this.render();
  }

  private async importFile(): Promise<void> {
    const input = this.r<HTMLInputElement>('file');
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const result = importSaveText(await file.text());
    if (!result.ok) return this.say(result.errors.join(' '));
    const adapter = gameSaveAdapter();
    if (!confirm(`Replace the progress on this device with the file's (${adapter.summary(result.data)})?`)) return;
    adapter.write(result.data);
    this.say('Save imported. Reloading…');
    await persistence.flush(); // write it to the device's own save first, so the reload picks it up
    setTimeout(() => location.reload(), 300);
  }
}
