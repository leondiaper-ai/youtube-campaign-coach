import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cleanAnswers } from '@/lib/deepdive/answers';
import { buildLooks } from '@/lib/deepdive/look';
import { askClaude, writerOn } from '@/lib/deepdive/claude';
import { load, mayWrite, save, visitor } from '@/lib/deepdive/store';
import { buildDeck } from '@/lib/deepdive/story';
import type { ChannelRead, Frame } from '@/lib/deepdive/types';
import { factSheet, linesOf, write, type Said } from '@/lib/deepdive/writer';
import { readFrames } from '@/lib/deepdive/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 240;

const DAY = 86_400;

/** POST { id, answers } → a finished deep dive with its own link. Uses the read already saved, so it costs no allowance. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: string; answers?: unknown } | null;
  if (!body || !/^UC[\w-]{22}$/.test(body.id ?? '')) return NextResponse.json({ error: 'id' }, { status: 400 });
  try {
    const read = await load<ChannelRead>(`dd:read:${body.id}`);
    if (!read) return NextResponse.json({ error: 'stale' }, { status: 409 });
    let frames = await load<Record<string, Frame>>(`dd:stills2:${body.id}`) ?? {};
    const looks = buildLooks(read, frames), answers = cleanAnswers(body.answers);
    const slug = `${(read.channel.handle || read.channel.name).replace(/^@/, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'artist'}-${randomBytes(5).toString('hex')}`;
    // First pass says which videos are on show, so only those need a still.
    const draft = buildDeck(read, answers, looks, slug, frames);
    const need = Object.entries(draft.clips).filter(([v]) => !frames[v]);
    if (need.length) {
      frames = { ...frames, ...await readFrames(need.map(([v]) => v), v => !!draft.clips[v]?.hd, v => !!draft.clips[v]?.short) };
      await save(`dd:stills2:${body.id}`, frames, DAY * 2);
    }
    let deck = buildDeck(read, answers, looks, slug, frames);
    // The plain deck is finished and true before this starts, so the writing can fail without anyone noticing.
    if (writerOn() && await mayWrite(visitor(req.headers))) {
      try {
        // What the last decks said travels with this one, so no two artists get the same lines.
        const said = await load<Said[]>('dd:said') ?? [];
        const w = await write(deck, factSheet(deck, read, said), askClaude(req.headers));
        const lines = linesOf(w.deck);
        if (lines.length) await save('dd:said', [...said.filter(q => q.artist !== deck.artist), { artist: deck.artist, lines }].slice(-40), DAY * 365);
        console.log('[deep-dive/write]', slug, JSON.stringify({ idea: w.idea, kept: Object.keys(w.deck.plain?.say ?? {}).length, dropped: w.dropped }));
        // On a test link the two versions can be compared. On the live site only the finished one is kept.
        deck = process.env.VERCEL_ENV === 'preview' ? { ...w.deck, compare: true } : { ...w.deck, plain: undefined };
      } catch (e) { console.error('[deep-dive/write]', e instanceof Error ? e.message : e); }
    }
    await save(`dd:deck:${slug}`, deck, DAY * 365);
    return NextResponse.json({ slug });
  } catch (e) {
    console.error('[deep-dive/make]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'broke' }, { status: 502 });
  }
}
