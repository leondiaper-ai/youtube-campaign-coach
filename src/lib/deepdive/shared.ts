import { accessOf, canOpen, SLUG } from './people';
import { load } from './store';
import type { Shared } from './card';
import type { Deck } from './types';

/** A deep dive as a stranger would see it. A private one says nothing about who it's for, and a slow answer never holds the page up. */
export async function sharedDeck(id: string): Promise<Shared | null> {
  if (!SLUG.test(id)) return null;
  const read = Promise.all([load<Deck>(`dd:deck:${id}`), accessOf(id)]).then(([d, a]) => (d?.artist && canOpen(a, { me: null, device: null }) ? d : null)).catch(() => null);
  return Promise.race([read, new Promise<null>(done => { setTimeout(() => done(null), 2500); })]);
}
