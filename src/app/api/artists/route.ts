import { getLabelWorkspace, joinLabelRoster, onlyOnLabels, withoutLabels } from '@/lib/labels';
import { labelRefused } from '@/lib/labelAccess';
import { getAllArtists } from '@/lib/marketScope';
import { NextRequest, NextResponse } from 'next/server';
import { fetchChannelSnapLite, resolveChannelIdWithSearch } from '@/lib/youtube';
import { writeLiveSnap, writeChannelMapping, readLiveSnap } from '@/lib/kvCache';
import { safeMergeSnap } from '@/lib/youtube/normalizeChannelData';
import { addCustomArtist, listCustomArtists, removeArtistFromMarket, removeCustomArtist, slugify } from '@/lib/artistStore';
import type { Artist } from '@/lib/artists';

export const dynamic = 'force-dynamic';

export async function GET() {
  const list = await listCustomArtists();
  return NextResponse.json({ artists: withoutLabels(list) });
}

/* Adding an artist resolves the channel against YouTube and then writes the
   first snapshot — several seconds of real work on a large catalogue. With no
   ceiling declared this route took Vercel's default, and once the per-video
   snapshot write landed the request began dying before the artist was saved:
   the dialog just failed. */
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!process.env.YOUTUBE_API_KEY) {
    return NextResponse.json({ error: 'YOUTUBE_API_KEY not set' }, { status: 503 });
  }
  const body = await req.json().catch(() => null);
  const input: string | undefined = body?.input;
  const phase: Artist['phase'] = body?.phase ?? 'PRE';
  const ownership: 'virgin' | 'observed' | undefined = body?.ownership;
  if (!input || typeof input !== 'string') {
    return NextResponse.json({ error: 'Missing input (YouTube handle / URL / name).' }, { status: 400 });
  }

  const refused = await labelRefused(req, { markets: [body?.market] });
  if (refused) return refused;

  // Resolve to a channel ID first so we store a stable identifier.
  const channelId = await resolveChannelIdWithSearch(input);
  if (!channelId) {
    return NextResponse.json({ error: `Could not find a YouTube channel for "${input}".` }, { status: 404 });
  }

  // Pull a snap so we have the display name + verify it exists.
  // This is a one-time action (adding an artist), so a live API call is OK.
  const snap = await fetchChannelSnapLite(channelId);
  if (!snap || snap.error || !snap.title) {
    return NextResponse.json(
      { error: `Channel resolved but live fetch failed${snap?.error ? `: ${snap.error}` : ''}.` },
      { status: 502 }
    );
  }

  // Write to KV cache immediately so the artist shows data right away
  // Safe merge in case there's existing data (re-add scenario)
  if (snap.channelId) {
    const existing = await readLiveSnap(snap.channelId);
    const merged = safeMergeSnap(existing, snap);
    await writeLiveSnap(snap.channelId, merged);
    const handle = snap.handle || channelId;
    await writeChannelMapping(handle, snap.channelId);
  }

  const slug = slugify(snap.handle?.replace(/^@/, '') || snap.title);
  if (!slug) {
    return NextResponse.json({ error: 'Could not derive a slug from the channel.' }, { status: 400 });
  }

  let artist: Artist = {
    slug,
    name: snap.title,
    channelHandle: snap.handle || channelId,
    phase,
    custom: true,
    artistType: ownership === 'virgin' ? 'managed' : 'observed',
    ownership: ownership ?? 'observed',
  };
  const labelWorkspace = getLabelWorkspace(body?.market);
  if (labelWorkspace) {
    const all = await getAllArtists();
    const handle = (artist.channelHandle ?? '').toLowerCase();
    const existing = all.find(a => a.channelHandle?.toLowerCase() === handle);
    artist = joinLabelRoster(labelWorkspace, artist, existing);
  }
  const list = await addCustomArtist(artist);
  // Return channelId at the top level too — callers (e.g. the Team Board modal)
  // need it to register the channel for tracking.
  return NextResponse.json({ channelId: snap.channelId, artist, artists: withoutLabels(list) });
}

// PATCH — update fields on an existing custom artist (e.g. campaignStartDate)
export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const slug: string | undefined = body?.slug;
  if (!slug) return NextResponse.json({ error: 'missing slug' }, { status: 400 });

  const all = await listCustomArtists();
  const existing = all.find((a) => a.slug === slug);
  if (!existing) {
    return NextResponse.json({ error: `Custom artist "${slug}" not found` }, { status: 404 });
  }

  if (onlyOnLabels(existing)) {
    const refused = await labelRefused(req, { markets: existing.markets });
    if (refused) return refused;
  }

  // Merge allowed fields
  const updated: Artist = { ...existing };
  if (body.campaignStartDate !== undefined) updated.campaignStartDate = body.campaignStartDate;
  if (body.phase !== undefined) updated.phase = body.phase;
  if (body.campaign !== undefined) updated.campaign = body.campaign;
  if (body.nextMomentLabel !== undefined) updated.nextMomentLabel = body.nextMomentLabel;
  if (body.nextMomentDate !== undefined) updated.nextMomentDate = body.nextMomentDate;
  if (body.ownership !== undefined) updated.ownership = body.ownership;
  if (body.artistType !== undefined) updated.artistType = body.artistType;

  const list = await addCustomArtist(updated);
  return NextResponse.json({ artist: withoutLabels([updated])[0] ?? updated, artists: withoutLabels(list) });
}

export async function DELETE(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug');
  if (!slug) return NextResponse.json({ error: 'missing slug' }, { status: 400 });
  const existing = (await listCustomArtists()).find(a => a.slug === slug);
  if (existing && onlyOnLabels(existing)) {
    const refused = await labelRefused(req, { markets: existing.markets });
    if (refused) return refused;
  }
  // An artist a label also works with stays on the label's list when we take them off ours.
  const ours = existing?.markets?.filter(m => !m.toLowerCase().startsWith('label-')) ?? [];
  const shared = ours.length > 0 && ours.length < (existing?.markets?.length ?? 0);
  let list = shared ? [] : await removeCustomArtist(slug);
  if (shared) for (const market of ours) list = await removeArtistFromMarket(slug, market);
  return NextResponse.json({ artists: withoutLabels(list) });
}
