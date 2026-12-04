import { Economy, freshEconomy } from '../systems/Economy';

/**
 * The café's purse, pantry, upgrades and experience, kept outside any scene so every screen sees the same ones, and saved
 * with the rest of the world (see save/). Plain logic, no sprites.
 */
export const economy = new Economy();

/** Replace everything with a saved state (loading a save). */
export function setEconomy(state: Economy['state']): void {
  economy.state = { fish: state.fish, xp: state.xp, stock: { ...state.stock }, upgrades: [...state.upgrades] };
}

/** Back to a new café: no fish, no experience, a stocked pantry (tests, and a future "reset game"). */
export function resetEconomy(): void {
  economy.state = freshEconomy();
}
