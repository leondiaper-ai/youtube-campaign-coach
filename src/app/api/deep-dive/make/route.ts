import { randomBytes } from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { cleanAnswers } from '@/lib/deepdive/answers';
import { buildLooks } from '@/lib/deepdive/look';
import { askClaude, writerOn } from '@/lib/deepdive/claude';
import { bank, bankOld, learnFrom, lessons, lookAgain } from '@/lib/deepdive/learn';
import { accessOf, canOpen, canSee, claim, keep, ours, stamp, whois, type Access } from '@/lib/deepdive/people';
import { tookOn, type Idea } from '@/lib/deepdive/ideas';
import { beside, facts, isApproved, keepFact } from '@/lib/deepdive/market';
import { hideable, veil } from '@/lib/deepdive/veil';
import { broke } from '@/lib/usageBroke';
import { count, ticksFor } from '@/lib/deepdive/pulse';
import { load, mayFill, mayWrite, save, visitor } from '@/lib/deepdive/store';
import { started } from '@/lib/deepdive/after';
import { analyse, type Analysis } from '@/lib/deepdive/analyse';
import { buildDeck } from '@/lib/deepdive/story';
import type { Camp } from '@/lib/deepdive/live';
import { inEnglish } from '@/lib/deepdive/tongue';
import type { Answers, ChannelRead, Deck, Frame } from '@/lib/deepdive/types';
import { factSheet, linesOf, write, type Said } from '@/lib/deepdive/writer';
import { readChannel, readFrames } from '@/lib/deepdive/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 240;

const DAY = 86_400;
const same = (a?: string, b?: string | null) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
/** The record they named is the one the channel has already announced, with the same date. */
const public_ = (ans: Answers, A: Analysis) => !!A.coming && (!ans.nextName || same(ans.nextName, A.coming.name)) && (!ans.nextDate || ans.nextDate === A.coming.date?.slice(0, 10));

/**
 * POST { id, answers } → a finished deep dive with its own link. Uses the read already saved, so it costs no allowance.
 * With { before }, it's checked against that plan: a live read while the campaign runs, then the full read once it's out.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: string; answers?: unknown; before?: unknown } | null;
  if (!body || !ours(req) || !/^UC[\w-]{22}$/.test(body.id ?? '')) return NextResponse.json({ error: 'id' }, { status: 400 });
  try {
    const read = await load<ChannelRead>(`dd:read:${body.id}`), answers = cleanAnswers(body.answers);
    if (!read) return NextResponse.json({ error: 'stale' }, { status: 409 });
    const first = typeof body.before === 'string' && /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(body.before) ? await load<Deck>(`dd:deck:${body.before}`) : null, all = first ? await load<Camp>(`dd:camp:${body.before}`) : null, [from, y] = await Promise.all([first ? accessOf(first.id) : null, whois(req)]), camp = all && canSee(from, y, all.priv) ? all : null, album = camp?.dates.find(d => d.kind === 'album');
    if (first && !canOpen(from, y)) return NextResponse.json({ error: 'missing' }, { status: 404 });
    // Dates added in campaign mode are newer than whatever was typed when the plan was made.
    const held = first?.channelId === body.id ? first?.mark ?? null : null, mark = held && album ? { ...held, next: 'album' as const, nextName: camp?.name ?? held.nextName, nextDate: album.date } : held;
    if (mark && !read.uploads.some(u => u.at > mark.at)) return NextResponse.json({ error: 'early' }, { status: 409 });
    if (mark && !started(analyse(read), mark)) return NextResponse.json({ error: 'soon' }, { status: 409 });
    // A name or a date they typed in belongs to them. One that's already in the channel's own descriptions doesn't.
    const typed = !first && (answers.nextName || answers.nextDate) && !public_(answers, analyse(read)) || !!from?.typed || !!camp?.priv;
    if (typed && !first && !y.me) return NextResponse.json({ error: 'sign' }, { status: 401 });
    let frames = await load<Record<string, Frame>>(`dd:stills3:${body.id}`) ?? {};
    const looks = buildLooks(read, frames);
    const slug = `${(read.channel.handle || read.channel.name).replace(/^@/, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'artist'}-${randomBytes(5).toString('hex')}`;
    // First pass says which videos are on show, so only those need a still.
    const draft = buildDeck(read, answers, looks, slug, frames, mark);
    const need = Object.entries(draft.clips).filter(([v]) => !frames[v]);
    if (need.length) {
      frames = { ...frames, ...await readFrames(need.map(([v]) => v), v => !!draft.clips[v]?.hd, v => !!draft.clips[v]?.short) };
      await save(`dd:stills3:${body.id}`, frames, DAY * 2);
    }
    let deck = buildDeck(read, answers, looks, slug, frames, mark);
    // The plain deck is finished and true before this starts, so the writing can fail without anyone noticing.
    // A record that isn't out there yet never leaves here under its own name. Too short to disguise, and we don't send it at all.
    const secret = typed ? (first ? mark?.nextName : answers.nextName) ?? '' : '', hidden = !secret || hideable(secret), yes = await isApproved();
    const paid = hidden && writerOn() && await mayWrite(visitor(req.headers));
    if (paid) {
      try {
        // What the last decks said travels with this one, so no two artists get the same lines.
        const said = await load<Said[]>('dd:said') ?? [];
        const w = await write(deck, factSheet(deck, read, said, await lessons()), secret ? veil(askClaude(req.headers), secret) : askClaude(req.headers));
        const lines = linesOf(w.deck);
        // Never lines from a private one: the next artist's writer reads these.
        if (lines.length && !typed) await save('dd:said', [...said.filter(q => q.artist !== deck.artist), { artist: deck.artist, lines }].slice(-40), DAY * 365);
        console.log('[deep-dive/write]', slug, JSON.stringify({ ...(typed ? {} : { idea: w.idea }), kept: Object.keys(w.deck.plain?.say ?? {}).length, dropped: w.dropped }));
        deck = { ...w.deck, plain: undefined };
      } catch (e) { console.error('[deep-dive/write]', e instanceof Error ? e.message : e); }
    }
    deck = { ...await inEnglish(deck, paid ? askClaude(req.headers) : null), canGoLive: true, joined: true };
    await learnFrom(read, deck, !!mark).catch(e => console.error('[deep-dive/learn]', e instanceof Error ? e.message : e));
    delete deck.learnt;
    // What they took on, and how each one went, where the plan is scored.
    if (mark && first) tookOn(deck.slides.find(s => s.id === 'score'), analyse(read), first, await load<Idea[]>(`dd:ideas:${mark.id}`) ?? []);
    if (yes) try { const row = beside(read, analyse(read), await facts()); if (row && deck.numbers) deck.numbers.splice(2, 0, row); await keepFact(read.channel.id, read); } catch (e) { console.error('[deep-dive/market]', e instanceof Error ? e.message : e); }
    await save(`dd:deck:${slug}`, deck, DAY * 365);
    // The first deck is never touched. The link between them is kept beside it.
    if (mark) await save(`dd:${deck.phase === 'during' ? 'live' : 'after'}:${mark.id}`, slug, DAY * 365);
    const res = NextResponse.json({ slug }), device = stamp(res, y), what = deck.slides[0].say.kicker.split(' · ')[1] ?? 'Deep dive', card = { slug, artist: deck.artist, avatar: deck.avatar, what, made: deck.made ?? deck.readAt };
    // A check-in belongs to whoever the plan belongs to. Anything else belongs to whoever made it.
    const own: Access = from?.team ? { team: from.team, ...(typed ? { typed: true } : {}), ...(from.shown ? { shown: true } : {}) } : { device, ...(typed ? { typed: true } : {}) };
    await keep(card, own); if (!own.team && y.me) await claim(slug, own, y.me, card);
    await count(ticksFor(answers, deck, yes), !!y.me?.owner).catch(() => {});
    // Once they have their deck, look after what's been learned.
    after(async () => { try { await bank(read); await bankOld(); for (let i = 0; i < 2 && await lookAgain(readChannel, mayFill); i++) console.log('[deep-dive/learn] looked again'); } catch (e) { console.error('[deep-dive/learn]', e instanceof Error ? e.message : e); } });
    return res;
  } catch (e) {
    console.error('[deep-dive/make]', e instanceof Error ? e.message : e); await broke('bloom', 'making a deep dive');
    return NextResponse.json({ error: 'broke' }, { status: 502 });
  }
}
