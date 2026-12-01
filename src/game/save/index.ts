import { catDef } from '../data/cats';
import { Persistence } from './Persistence';
import { IdbStore } from './stores';

/** Where a cat starts when there is no (valid) saved position. */
export const defaultPosition = (catId: string): { x: number; y: number } => ({ ...catDef(catId).start });

/** The one shared persistence instance: IndexedDB database "neko-ya", object store "saves". */
export const persistence = new Persistence(new IdbStore('neko-ya', 'saves'), defaultPosition);
