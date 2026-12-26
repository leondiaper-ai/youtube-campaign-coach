/**
 * One deck, one opinion. Two pages that give different advice about the same thing lose the reader, whichever one is
 * right. The choices more than one page depends on are made here once, and `clashes` reads a finished deck back.
 */
import { cap, DAY, t, type Analysis } from './analyse';
import type { Answers, Clip, Deck, Era, Format, Slide } from './types';

const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
/** The video a new visitor should see first: the newest official one that's found an audience, or the best recent thing there is. */
export function leadOf(A: Analysis, era: Era): Clip {
  const long = A.long.filter(c => c.fmt !== 'trailer'), pool = long.filter(c => A.now - t(c.at) < 540 * DAY), vids = pool.filter(c => c.fmt === 'omv' && c.song), most = by(vids)[0];
  return (most && vids.filter(c => c.views >= most.views * 0.2).sort((p, q) => t(q.at) - t(p.at))[0]) ?? by(pool.filter(c => c.song && c.fmt === 'live'))[0] ?? by(pool.filter(c => c.song))[0] ?? by(era.clips.filter(c => !c.short && c.fmt !== 'trailer'))[0] ?? A.top[0];
}

type Release = { name: string; line: string; when: string | null; out: boolean };
const date = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** What the page should be about: the release they told us, the one the channel's trailing, or the newest thing out. */
export function releaseOf(A: Analysis, era: Era, ans: Answers): Release | null {
  if (ans.next !== 'none' && ans.nextName) { const w = ans.nextDate ? `${ans.next === 'tour' ? 'From' : 'Out'} ${date(ans.nextDate)}` : null; return { name: ans.nextName, line: `${ans.nextName}. ${{ album: 'The new album', single: 'The new single', tour: 'The tour' }[ans.next]}${w ? `, ${w.toLowerCase().replace(/ (january|february|march|april|may|june|july|august|september|october|november|december)/, m => ` ${cap(m.trim())}`)}` : ', coming soon'}.`, when: w ?? 'Coming soon', out: false }; }
  if (A.coming) { const on = A.coming.date ? new Date(A.coming.date).toISOString() : null, w = on ? `Out ${date(on)}` : null; return { name: A.coming.name, line: `${A.coming.name}. The new ${A.coming.kind}${w ? `, out ${date(on!)}` : ', coming soon'}.`, when: w ?? 'Coming soon', out: false }; }
  const fresh = A.now - t(era.drop ?? era.start) < 540 * DAY;
  if (era.named && fresh) return { name: era.name, line: `${era.name}. ${era.kind === 'singles' ? '' : `The new ${era.kind}. `}Out now.`, when: 'Out now', out: true };
  const song = fresh ? leadOf(A, era) : null;
  return song ? { name: song.label, line: `${song.label}. Out now.`, when: 'Out now', out: true } : null;
}

type Move = { key: string; title: string; do: string; clip?: string; makes?: Make[]; fmt?: Format };
/** A song and the kind of video we've said to make for it. */
export type Make = { song: string; name: string; fmt: Format };
export const digits = (s = '') => (s.match(/\d[\d.,]*[KMB%]?/g) ?? []).filter(d => !/^(?:19|20)\d\d$/.test(d) && d.length > 1);

/** Everywhere two pages of a finished deck disagree. Empty is what we want. */
export function clashes(deck: Pick<Deck, 'slides' | 'more'>): string[] {
  // The pages behind the button at the end count too.
  deck = { slides: [...deck.slides, ...(deck.more ?? []).map(m => m.slide)] };
  const at = (id: string) => deck.slides.find(s => s.id === id) as Slide | undefined, out: string[] = [], moves = (at('moves')?.data?.moves ?? []) as Move[];
  const says = [...moves, ...deck.slides.map(s => s.next as Move | undefined).filter((n): n is Move => !!n)];
  // The top video.
  const home = at('home')?.data as { lead?: { label: string }; release?: string } | undefined;
  if (home?.lead) for (const m of says.filter(q => q.key === 'front' && /first video|top video|see first/.test(q.do))) if (!m.do.includes(home.lead.label)) out.push(`top video: “${m.do}” but the mock-up shows ${home.lead.label}`);
  // One kind of video for each song, whichever page it's on.
  const kind = new Map<string, string>(), cards = ((at('plan')?.data?.cards ?? []) as { name: string; what: string }[]);
  const put = (name: string, fmt: string, where: string) => { const had = kind.get(name); if (had && had !== fmt) out.push(`${name}: ${had}, then ${fmt} (${where})`); else kind.set(name, fmt); };
  for (const m of says) for (const k of m.makes ?? []) put(k.name, k.fmt, m.key);
  const names = new Set(kind.keys());
  for (const c of cards) { const f = c.what.split('.')[0].toLowerCase(); const fmt = /lyric/.test(f) ? 'lyric' : /visualiser/.test(f) ? 'visualiser' : /^live/.test(f) ? 'live' : /acoustic/.test(f) ? 'acoustic' : /remix/.test(f) ? 'remix' : /behind/.test(f) ? 'bts' : ''; if (fmt && names.has(c.name)) put(c.name, fmt, 'calendar'); }
  // What we've told them to make first has to be in the calendar.
  if (cards.length && !(at('plan')!.data!.out as number | null)) for (const k of moves.flatMap(m => m.makes ?? []).slice(0, 2)) if (!cards.some(c => c.name === k.name)) out.push(`${k.name} is on the last page and not in the calendar`);
  // Never lead with the kind that does worst here.
  const low = new Set(((at('works')?.data?.rows ?? []) as { name: string; tone: string }[]).filter(r => r.tone === 'low').map(r => r.name.toLowerCase()));
  const many: Record<string, string> = { live: 'live videos', lyric: 'lyric videos', visualiser: 'visualisers', acoustic: 'acoustic videos', remix: 'remixes', bts: 'behind-the-scenes films' };
  for (const m of moves) for (const k of m.makes ?? []) if (low.has(many[k.fmt])) { out.push(`“${m.title}”, but ${many[k.fmt]} do worst here`); break; }
  // The headline about what works has to match the figures under it.
  const size = ((at('works')?.data?.rows ?? []) as { size: number; tone: string; tag: string }[]), main = size.find(r => r.tone === 'main'), sound = size.find(r => r.tag === 'Doing its job'), works = at('works')?.say.head ?? '';
  if (main && sound && /without a picture/.test(works) && main.size > sound.size) out.push('“without a picture”, but the videos with pictures do better');
  // The same figure in both halves of one page is padding.
  for (const s of deck.slides) if (s.say.body && s.say.punch) { const twice = digits(s.say.body).find(d => digits(s.say.punch).includes(d)); if (twice) out.push(`${s.id} says ${twice} twice`); }
  // Two of the three saying the same thing.
  const titles = moves.map(m => m.title); for (const m of moves) if (titles.filter(q => q === m.title).length > 1) { out.push(`“${m.title}” is there twice`); break; }
  // Nor two of the three asking for the same kind of video, once for now and once for next time.
  const kinds = moves.slice(0, 2).map(m => m.fmt ?? m.makes?.[0]?.fmt); if (kinds[0] && kinds[0] === kinds[1] && moves.some(m => m.key === 'mix')) out.push(`two of the three are ${kinds[0]}`);
  // The old videos point at one thing.
  const aim = says.map(m => m.title.match(/^Point the top ten at (.+)$/)?.[1]).find(Boolean), first = says.map(m => m.do.match(/Put (.+?) in the first line/)?.[1]).find(Boolean); if (aim && first && aim !== first) out.push(`old videos point at ${aim}, then at ${first}`);
  const waits = [at('rhythm')?.data?.facts, at('last')?.data?.steps].map((x, i) => (i ? ((x ?? []) as { gap?: number; end?: boolean }[]).find(q => q.end)?.gap : Number(((x ?? []) as { big: string }[])[2]?.big.match(/^(\d+) weeks/)?.[1]) || undefined));
  if (waits[0] && waits[1] && waits[0] !== waits[1] && Math.abs(waits[0] - waits[1]) <= 2) out.push(`${waits[0]} weeks on one page, ${waits[1]} on another`);
  return out;
}
