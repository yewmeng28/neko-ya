import { TUNING, type AdoptionConfig } from '../tuning';

/** How many resident cats the café has room for at a level: more as it grows. */
export const residentCap = (level: number, cfg: Pick<AdoptionConfig, 'residentBase'> = TUNING.adoption): number => cfg.residentBase + Math.max(1, level);
