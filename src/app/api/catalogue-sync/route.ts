/* Roster-wide catalogue collection.
 *
 *   GET                      what is stored, and which artists are missing
 *   POST { slugs: [...] }    collect those artists
 *   POST { next: 8 }         collect the next N artists with no catalogue
 *
 * By hand, for when you can't wait: pages and the morning run now do this
 * themselves (lib/catalogueCollect.ts). Writes only under `cat:`.
 *
 * QUOTA. One unit per 50-video playlist page plus one per 50-video detail
 * batch, so a 155-video channel costs 8 and a 509-video channel 22. The
 * whole Virgin roster is roughly 1,700 against a 10,000/day budget — but
 * it is batched and manual so one request can never run away with it.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAllArtists } from '@/lib/marketScope';
import type { Artist } from '@/lib/artists';
import { readCatalogueIndex } from '@/lib/catalogueStore';
import { collectHistory } from '@/lib/catalogueCollect';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Stop a single request from spending more than this, in API units. */
const UNIT_CEILING = 400;
const MAX_PER_REQUEST = 12;

function estimateUnits(videos: number) {
  return Math.ceil(videos / 50) * 2;
}

export async function GET() {
  const artists = (await getAllArtists()).filter((a: Artist) => !!a.channelHandle);
  const index = await readCatalogueIndex();
  const have = new Set(index.map(e => e.slug));
  const missing = artists.filter(a => !have.has(a.slug));
  return NextResponse.json({
    artists: artists.length,
    stored: index.length,
    storedVideos: index.reduce((n, e) => n + e.retrieved, 0),
    capped: index.filter(e => e.capped).map(e => e.slug),
    missing: missing.map(a => ({ slug: a.slug, name: a.name, handle: a.channelHandle })),
  }, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as any;
  const artists = (await getAllArtists()).filter((a: Artist) => !!a.channelHandle);

  let targets: Artist[];
  if (Array.isArray(body?.slugs) && body.slugs.length) {
    targets = artists.filter(a => body.slugs.includes(a.slug));
  } else {
    const have = new Set((await readCatalogueIndex()).map(e => e.slug));
    const n = Math.min(MAX_PER_REQUEST, Math.max(1, Number(body?.next) || 8));
    targets = artists.filter(a => !have.has(a.slug)).slice(0, n);
  }
  targets = targets.slice(0, MAX_PER_REQUEST);

  const results: any[] = [];
  let units = 0;

  for (const a of targets) {
    if (units >= UNIT_CEILING) {
      results.push({ slug: a.slug, skipped: 'unit ceiling reached for this request' });
      continue;
    }
    try {
      const got = await collectHistory(a);
      units += estimateUnits(got.retrieved);
      results.push({ slug: a.slug, name: a.name, ...got });
    } catch (e: any) {
      results.push({ slug: a.slug, error: String(e?.message ?? e).slice(0, 160) });
    }
  }

  const index = await readCatalogueIndex();
  return NextResponse.json({
    collected: results.filter(r => r.saved).length,
    estimatedUnits: units,
    results,
    storedTotal: index.length,
    remaining: artists.length - index.length,
  }, { headers: { 'cache-control': 'no-store' } });
}
