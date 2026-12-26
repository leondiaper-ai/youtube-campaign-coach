import type { Ask } from './writer';

/** A record nobody knows about yet goes to the headline writer under a stand-in name, and comes back as itself. */
export const STAND_IN = 'Untitled Release';
const loose = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’‘]/g, '[\'’‘]').replace(/["“”]/g, '(?:\\\\?"|[“”])').replace(/\s+/g, '\\s+');
/** Too short to swap safely without mangling other words. */
export const hideable = (name: string) => name.replace(/[\s\W_]/g, '').length >= 3;
export function veil(ask: Ask, name: string): Ask {
  const out = new RegExp(`(^|[^A-Za-z0-9])${loose(name.trim())}(?![A-Za-z0-9])`, 'gi'), back = new RegExp(STAND_IN, 'g');
  return async (system, user, kind) => (await ask(system, user.replace(out, (_, a: string) => `${a}${STAND_IN}`), kind)).replace(back, () => JSON.stringify(name.trim()).slice(1, -1));
}
