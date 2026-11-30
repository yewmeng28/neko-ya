import { AudioSystem } from './AudioSystem';

/** The one shared audio system. Scenes import this rather than creating their own. */
export const audio = new AudioSystem();
