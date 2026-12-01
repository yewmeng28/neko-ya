import { MOCHI_START } from '../data/cafeLayout';
import { Persistence } from './Persistence';
import { IdbStore } from './stores';

/** Where a cat starts when there is no (valid) saved position. Only Mochi exists so far. */
const defaultPosition = (): { x: number; y: number } => ({ x: MOCHI_START.x, y: MOCHI_START.y });

/** The one shared persistence instance: IndexedDB database "neko-ya", object store "saves". */
export const persistence = new Persistence(new IdbStore('neko-ya', 'saves'), defaultPosition);
