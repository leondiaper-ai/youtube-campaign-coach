import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cleanAnswers } from '@/lib/deepdive/answers';
import { buildLooks } from '@/lib/deepdive/look';
import { askClaude, writerOn } from '@/lib/deepdive/claude';
import { load, mayWrite, save, visitor } from '@/lib/deepdive/store';
import { started } from '@/lib/deepdive/after';
import { analyse } from '@/lib/deepdive/analyse';
import { buildDeck } from '@/lib/deepdive/story';
import type { Camp } from '@/lib/deepdive/live';
import { inEnglish } from '@/lib/deepdive/tongue';
import type { ChannelRead, Deck, Frame } from '@/lib/deepdive/types';
import { factSheet, linesOf, write, type Said } from '@/lib/deepdive/writer';
import { readFrames } from '@/lib/deepdive/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 240;

const DAY = 86_400;

/**
 * POST { id, answers } → a finished deep dive with its own link. Uses the read already saved, so it costs no allowance.
 * With { before }, it's checked against that plan: a live read while the campaign runs, then the full read once it's out.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: string; answers?: unknown; before?: unknown } | null;
  if (!body || !/^UC[\w-]{22}$/.test(body.id ?? '')) return NextResponse.json({ error: 'id' }, { status: 400 });
  try {
    const read = await load<ChannelRead>(`dd:read:${body.id}`);
    if (!read) return NextResponse.json({ error: 'stale' }, { status: 409 });
    const first = typeof body.before === 'string' && /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(body.before) ? await load<Deck>(`dd:deck:${body.before}`) : null, camp = first ? await load<Camp>(`dd:camp:${body.before}`) : null, album = camp?.dates.find(d => d.kind === 'album');
    // Dates added in campaign mode are newer than whatever was typed when the plan was made.
    const held = first?.channelId === body.id ? first?.mark ?? null : null, mark = held && album ? { ...held, next: 'album' as const, nextName: camp?.name ?? held.nextName, nextDate: album.date } : held;
    if (mark && !read.uploads.some(u => u.at > mark.at)) return NextResponse.json({ error: 'early' }, { status: 409 });
    if (mark && !started(analyse(read), mark)) return NextResponse.json({ error: 'soon' }, { status: 409 });
    let frames = await load<Record<string, Frame>>(`dd:stills3:${body.id}`) ?? {};
    const looks = buildLooks(read, frames), answers = cleanAnswers(body.answers);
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
    const paid = writerOn() && await mayWrite(visitor(req.headers));
    if (paid) {
      try {
        // What the last decks said travels with this one, so no two artists get the same lines.
        const said = await load<Said[]>('dd:said') ?? [];
        const w = await write(deck, factSheet(deck, read, said), askClaude(req.headers));
        const lines = linesOf(w.deck);
        if (lines.length) await save('dd:said', [...said.filter(q => q.artist !== deck.artist), { artist: deck.artist, lines }].slice(-40), DAY * 365);
        console.log('[deep-dive/write]', slug, JSON.stringify({ idea: w.idea, kept: Object.keys(w.deck.plain?.say ?? {}).length, dropped: w.dropped }));
        deck = { ...w.deck, plain: undefined };
      } catch (e) { console.error('[deep-dive/write]', e instanceof Error ? e.message : e); }
    }
    deck = { ...await inEnglish(deck, paid ? askClaude(req.headers) : null), canGoLive: true };
    await save(`dd:deck:${slug}`, deck, DAY * 365);
    // The first deck is never touched. The link between them is kept beside it.
    if (mark) await save(`dd:${deck.phase === 'during' ? 'live' : 'after'}:${mark.id}`, slug, DAY * 365);
    return NextResponse.json({ slug });
  } catch (e) {
    console.error('[deep-dive/make]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'broke' }, { status: 502 });
  }
}
