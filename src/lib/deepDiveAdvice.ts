import DECKS from '../../public/intelligence/advice.json';
import type { RecentUpload } from './artists';
import { classifyUploadFormat } from './formatClassifier';
import { normaliseName } from './intelligence/deepDives';

/**
 * What our deep dive on an artist said to do, in a line each. One list, in public/intelligence/advice.json, read by the hub,
 * the artist's page and Ask, so they can't say different things. The hub is public: no figures, dates or plans in it.
 */
type Tip = { say: string; /** Done once a full video of this kind goes up. */ kind?: string; /** Done once a full video has this in its title. */ seen?: string };
type Deck = { name: string; also?: string[]; href: string; made: string; do: Tip[] };
export type DeepDiveAdvice = { href: string; made: string; tips: string[] };

export function adviceFor(artist: string, uploads: RecentUpload[] = []): DeepDiveAdvice | null {
  const key = normaliseName(artist), deck = key && (DECKS as Deck[]).find(d => [d.name, ...(d.also ?? [])].some(n => normaliseName(n) === key));
  if (!deck) return null;
  const full = uploads.filter(u => u.live !== 'upcoming' && u.durationSec > 62 && classifyUploadFormat(u) !== 'short');
  // By the end of that month at the latest, the deck was written. Anything newer is something it hadn't seen.
  const [year, month] = deck.made.split('-').map(Number), after = Date.UTC(year, month, 1);
  const done = (t: Tip) => full.some(u => (t.kind && Date.parse(u.publishedAt) >= after && classifyUploadFormat(u) === t.kind) || (t.seen && new RegExp(t.seen, 'i').test(u.title)));
  return { href: deck.href, made: new Date(`${deck.made}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), tips: deck.do.filter(t => !done(t)).map(t => t.say) };
}
