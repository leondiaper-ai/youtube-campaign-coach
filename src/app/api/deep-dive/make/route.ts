import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cleanAnswers } from '@/lib/deepdive/answers';
import { buildLooks } from '@/lib/deepdive/look';
import { load, save } from '@/lib/deepdive/store';
import { buildDeck } from '@/lib/deepdive/story';
import type { ChannelRead, Frame } from '@/lib/deepdive/types';
import { readFrames } from '@/lib/deepdive/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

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
    const deck = buildDeck(read, answers, looks, slug, frames);
    await save(`dd:deck:${slug}`, deck, DAY * 365);
    return NextResponse.json({ slug });
  } catch (e) {
    console.error('[deep-dive/make]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'broke' }, { status: 502 });
  }
}
