import type { GameCloud } from '../cloud';
import { AccountUI } from './AccountUI';

let ui: AccountUI | null = null;

/** Create the account screen (once, at start-up). `cloud` is null when this build has no Supabase settings. */
export function initAccount(cloud: GameCloud | null): void {
  if (!ui) ui = new AccountUI(cloud, document.body);
}

/** Open the account screen (from the title screen's ☁ button). */
export function openAccount(message?: string): void {
  ui?.open(message);
}
