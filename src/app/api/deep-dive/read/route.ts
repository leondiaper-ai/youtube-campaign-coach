import { NextRequest, NextResponse } from 'next/server';
import { buildBrief } from '@/lib/deepdive/brief';
import { writerOn } from '@/lib/deepdive/claude';
import { buildLooks, lookPicks, sleevePicks } from '@/lib/deepdive/look';
import { load, mayRead, save, visitor } from '@/lib/deepdive/store';
import type { ChannelRead, Frame } from '@/lib/deepdive/types';
import { outOfQuota, readArt, readChannel, readFrames } from '@/lib/deepdive/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const DAY = 86_400;

/** GET ?id=UC… → what we noticed, the questions to ask, and three looks. Saved for a day. */
export async function GET(req: NextRequest) {
  // Coming back once the record's out needs today's numbers, not this morning's.
  const id = req.nextUrl.searchParams.get('id') ?? '', old = req.nextUrl.searchParams.get('fresh') ? 3_600_000 : DAY * 1000;
  if (!/^UC[\w-]{22}$/.test(id)) return NextResponse.json({ error: 'id' }, { status: 400 });
  try {
    let read = await load<ChannelRead>(`dd:read:${id}`);
    let frames = await load<Record<string, Frame>>(`dd:stills3:${id}`) ?? {};
    if (!read || Date.now() - Date.parse(read.at) > old) {
      if (!await mayRead(visitor(req.headers))) return NextResponse.json({ error: 'slow' }, { status: 429 });
      read = await readChannel(id);
      if (!read) return NextResponse.json({ error: 'missing' }, { status: 404 });
      await save(`dd:read:${id}`, read, DAY * 2);
      frames = {};
    }
    const brief = buildBrief(read);
    if (!brief.enough) return NextResponse.json({ error: 'thin', artist: brief.artist, videos: read.uploads.length }, { status: 422 });
    const need = lookPicks(read).filter(v => !frames[v]), art = !frames['@avatar'] && !frames['@banner'];
    if (need.length || art) {
      const hd = new Map(read.uploads.map(u => [u.id, u.hd])), flat = new Set(sleevePicks(read));
      const [own, stills] = await Promise.all([art ? readArt(read.channel) : {}, readFrames(need, v => !!hd.get(v), undefined, v => flat.has(v))]);
      frames = { ...frames, ...own, ...stills };
      await save(`dd:stills3:${id}`, frames, DAY * 2);
    }
    const looks = buildLooks(read, frames);
    return NextResponse.json({ ...brief, looks, banner: frames['@banner'] ? read.channel.banner : '', writes: writerOn(), frames: Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, [f.n, f.zoom ?? 1]])) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[deep-dive/read]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: outOfQuota(e) ? 'full' : 'broke' }, { status: outOfQuota(e) ? 429 : 502 });
  }
}
