import { CATS } from '../data/cats';
import { visitorKind } from '../data/visitors';
import { catStateFor } from '../state/catState';
import { economy } from '../state/economyState';
import { regulars } from '../state/regularsState';
import { TUNING } from '../tuning';

let applied = false;

/**
 * Dev only (stripped from production builds): shortcuts in the address for trying things without playing for ages. Applied once,
 * when the page starts, whichever scene it opens on (so `/?scene=Kitchen&hearts=3` and `/?scene=Play&cat=yuki&hearts=3` work too).
 *
 *   `?hearts=3`   every cat has at least that many hearts (staff need 2 for a trial shift, 4 to be skilled)
 *   `?fish=50`    that many extra fish
 *   `?level=3`    the café jumps to that level
 *   `?regular=4`  a regular the café already knows, with that many hearts of trust (4 is enough to invite them to stay)
 */
export function applyDevFlags(search: string = location.search): void {
  if (!import.meta.env.DEV || applied) return;
  applied = true;
  const params = new URLSearchParams(search);
  const num = (name: string): number => {
    const n = Number(params.get(name));
    return Number.isFinite(n) ? n : 0;
  };
  const hearts = num('hearts');
  if (hearts > 0) {
    for (const def of CATS) {
      const st = catStateFor(def.id);
      st.friendship = Math.max(st.friendship, hearts * TUNING.friendship.pointsPerHeart);
    }
  }
  const level = num('level');
  if (level > 1) economy.addXp(Math.max(0, TUNING.economy.levelXp[Math.min(level, TUNING.economy.levelXp.length) - 1] - economy.state.xp));
  const regular = num('regular');
  if (regular > 0 && regulars.state.regulars.length === 0) regulars.remember(visitorKind('kitten'), 'calico', 1).trust = regular * TUNING.adoption.trustPerHeart;
  const fish = num('fish');
  if (fish > 0) economy.earn(fish);
}
