import { NextRequest, NextResponse } from 'next/server';
import { analyse, sortClips } from '@/lib/deepdive/analyse';
import { askClaude, writerOn } from '@/lib/deepdive/claude';
import { mini, planOn, type Idea, type Mini } from '@/lib/deepdive/ideas';
import { buildLive, cleanCamp, focusOf, windowOf, type Camp, type CampDate, type Live, type Reading } from '@/lib/deepdive/live';
import { accessOf, canEdit, canOpen, canSee, claim, ours, whois } from '@/lib/deepdive/people';
import { load, mayEdit, mayPeek, mayTranslate, save, visitor } from '@/lib/deepdive/store';
import { english } from '@/lib/deepdive/tongue';
import type { ChannelRead, Deck } from '@/lib/deepdive/types';
import { outOfQuota, readSince } from '@/lib/deepdive/youtube';
import { readHistory } from '@/lib/snapshots';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const YEAR = 365 * 86_400, HALF_HOUR = 1_800_000;
const ok = (id: string) => /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(id);
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
/** A campaign belongs to the plan, whichever deck on the loop it's opened from. */
async function planOf(id: string) { const deck = ok(id) ? await load<Deck>(`dd:deck:${id}`) : null, plan = deck?.before ?? id; return deck ? { plan, deck: plan === id ? deck : await load<Deck>(`dd:deck:${plan}`) ?? deck } : null; }

/** What the form starts with: the plan they typed, or the campaign that's already running on the channel. */
async function guess(deck: Deck): Promise<{ name?: string; dates: CampDate[] } | null> {
  const m = deck.mark, dates: CampDate[] = [];
  if (m?.nextDate) dates.push({ kind: m.next === 'album' ? 'album' : 'first', date: m.nextDate });
  if (dates.length) return { name: m?.nextName, dates };
  const read = await load<ChannelRead>(`dd:read:${deck.channelId}`); if (!read) return null;
  const A = analyse(read), e = A.eras[A.eras.length - 1], day = (s: string) => s.slice(0, 10); if (!e || Date.now() - Date.parse(e.start) > 150 * 86_400_000) return null;
  const single = e.clips.filter(c => c.fmt === 'omv').sort((p, q) => p.at.localeCompare(q.at))[0] ?? e.lead;
  dates.push({ kind: 'first', date: day(single.at) }); if (e.drop && day(e.drop) >= day(single.at)) dates.push({ kind: 'album', date: day(e.drop) });
  return { ...(e.named ? { name: e.name } : {}), dates };
}

/** Everything in it can already be seen on the channel. */
async function known(c: Camp, g: { name?: string; dates: CampDate[] } | null) {
  if (!c.dates.length && !c.name) return true;
  const same = (p?: string, q?: string) => (p ?? '').trim().toLowerCase() === (q ?? '').trim().toLowerCase();
  return !!g && (!c.name || same(c.name, g.name)) && c.dates.every(d => g.dates.some(q => q.date === d.date && q.kind === d.kind) && (!d.name || same(d.name, g.name)));
}

/** GET ?id=slug → the live page for a deep dive, or { on: false } when campaign mode is off. */
export async function GET(req: NextRequest) {
  const at = await planOf(req.nextUrl.searchParams.get('id') ?? ''); if (!at) return json({ error: 'missing' }, 404);
  const { plan, deck } = at, [camp, a, y] = await Promise.all([load<Camp>(`dd:camp:${plan}`), accessOf(plan), whois(req)]), edit = canEdit(a, y);
  // Dates that aren't out there yet are the team's until they show them. To anyone else, this is just a deep dive.
  if (!canOpen(a, y) || camp && !canSee(a, y, camp.priv)) return json({ on: false });
  if (!camp) return json(deck.canGoLive && edit ? { on: false, can: true, guess: await guess(deck) } : { on: false });
  const key = `dd:now:${plan}`, [had, ideas] = await Promise.all([load<{ camp: string; live: Live; clips?: Mini[] }>(key), load<Idea[]>(`dd:ideas:${plan}`).then(v => v ?? [])]), same = had?.camp === camp.on;
  // An idea can join the plan, or be ticked off, between readings. The uploads are the same, so it costs nothing to look again.
  if (had?.clips) had.live.todo = planOn(had.clips, Date.parse(had.live.checked), deck, ideas);
  if (had && same && Date.now() - Date.parse(had.live.checked) < HALF_HOUR) return json({ on: true, camp, live: had.live });
  // The deck draws straight away with the last page we had, then asks again for a new one.
  if (req.nextUrl.searchParams.get('quick')) return json({ on: true, camp, ...(had && same ? { live: had.live, old: true } : {}) });
  try {
    if (!await mayPeek()) return had && same ? json({ on: true, camp, live: had.live }) : json({ on: true, camp, error: 'full' }, 429);
    const win = windowOf(camp, Date.now()), made = Date.parse(deck.mark?.at ?? deck.readAt), read = await readSince(deck.channelId, Math.min(win.from, Math.max(made, Date.now() - 180 * 86_400_000)), list => {
      const clips = sortClips({ at: new Date().toISOString(), channel: { name: deck.artist }, uploads: list, remarks: [], playlists: null, pulse: {} } as unknown as ChannelRead).clips, inside = clips.filter(c => Date.parse(c.at) >= win.from), xs = inside.length ? inside : clips.slice(-5), f = focusOf(xs);
      return Array.from(new Set([...(f ? [f.id] : []), ...[...xs].sort((p, q) => q.views - p.views).map(c => c.id)]));
    });
    if (!read) return json({ on: true, camp, error: 'missing' }, 404);
    read.channel.name = deck.artist;
    // Our own readings, plus the nightly ones for artists the team already tracks.
    const mine = await load<Reading[]>(`dd:log:${deck.channelId}`) ?? [], nightly = await readHistory(deck.channelId).catch(() => []);
    const log: Reading[] = [...mine, ...nightly.map(h => ({ at: `${h.ts}T05:00:00Z`, views: h.views, subs: h.subs })), ...(deck.mark?.views ? [{ at: deck.mark.at, views: deck.mark.views, subs: deck.mark.subs }] : [])];
    const live = buildLive(read, camp, deck, log, ideas), day = read.at.slice(0, 10);
    // Comments in other languages, once each. The words don't change, so neither does the English.
    const said = await load<Record<string, { text: string; from?: string } | null>>(`dd:say:${deck.channelId}`) ?? {}, fresh = live.quotes.filter(q => !(q.text in said));
    let shown = new Map(Object.entries(said));
    if (fresh.length) {
      const ask = writerOn() && await mayTranslate() ? askClaude(req.headers) : null, out = await english(fresh.map(q => q.text), ask);
      shown = new Map([...Array.from(shown), ...Array.from(out)]);
      // Without anyone to translate it, a comment is left out today and tried again next time.
      if (ask) await save(`dd:say:${deck.channelId}`, Object.fromEntries(Array.from(shown).slice(-200)), 60 * 86_400);
    }
    live.quotes = live.quotes.flatMap(q => { const v = shown.get(q.text); return v ? [{ ...q, ...v, ...(v.from ? { was: q.text } : {}) }] : []; });
    await Promise.all([
      save(key, { camp: camp.on, live, clips: sortClips(read).clips.map(mini) }, 7 * 86_400),
      save(`dd:log:${deck.channelId}`, [...mine.filter(r => r.at.slice(0, 10) !== day), { at: read.at, views: read.channel.views, subs: read.channel.subs, ...(win.mode === 'campaign' ? { camp: { from: win.from, views: live.views } } : {}) }].slice(-400), YEAR),
    ]);
    return json({ on: true, camp, live });
  } catch (e) {
    console.error('[deep-dive/live]', e instanceof Error ? e.message : e);
    // Yesterday's page is worth more than an apology.
    return had && same ? json({ on: true, camp, live: had.live }) : json({ on: true, camp, error: outOfQuota(e) ? 'full' : 'broke' }, outOfQuota(e) ? 429 : 502);
  }
}

/** POST { id, name, dates } turns campaign mode on or changes the dates. { id, off: true } turns it off. The deck itself is never touched. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: string; off?: boolean; name?: unknown; dates?: unknown } | null, at = await planOf(body?.id ?? '');
  if (!body || !at || !ours(req)) return json({ error: 'missing' }, 404);
  if (!await mayEdit(visitor(req.headers))) return json({ error: 'slow' }, 429);
  if (!at.deck.canGoLive && !await load<Camp>(`dd:camp:${at.plan}`)) return json({ error: 'older' }, 403);
  const [had, a, y] = await Promise.all([load<Camp>(`dd:camp:${at.plan}`), accessOf(at.plan), whois(req)]); if (!canEdit(a, y)) return json({ error: 'theirs' }, 403);
  const camp = body.off ? null : cleanCamp(body, Date.now()), priv = !!camp && !await known(camp, a?.typed ? null : await guess(at.deck));
  // Dates already on the channel, or none at all, need nobody's name. New ones do, and so does changing someone's.
  if (!y.me && (priv || had?.priv || had?.dates.length && !a?.device)) return json({ error: 'sign' }, 401);
  if (!camp) { await save(`dd:camp:${at.plan}`, null, 1); return json({ on: false }); }
  if (priv) { camp.priv = true; await claim(at.plan, a, y.me!, a ? undefined : { slug: at.plan, artist: at.deck.artist, avatar: at.deck.avatar, what: 'deep dive', made: at.deck.made ?? at.deck.readAt }); }
  await save(`dd:camp:${at.plan}`, camp, YEAR);
  return json({ on: true, camp });
}
