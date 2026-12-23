import { NextRequest, NextResponse } from 'next/server';
import { ARTISTS, mergeArtistLists } from '@/lib/artists';
import { listCustomArtists } from '@/lib/artistStore';
import { readLiveSnapByHandle } from '@/lib/kvCache';
import { readHistory } from '@/lib/snapshots';
import { normalizeChannelData, rawDelta } from '@/lib/youtube/normalizeChannelData';
import { SEEDED_DEEP_DIVES, DEEP_DIVE_BY_NAME, normaliseName } from '@/lib/intelligence/deepDives';
import { deepDiveFor } from '@/lib/deepDiveLink';
import { buildChannelAudit } from '@/lib/channelAudit';
import { readAuditCatalogue, scanAuditCatalogue, mergeAuditUploads } from '@/lib/channelAuditCatalogue';
import { reviewedReleaseSource } from '@/lib/channelAuditSources';
import type { TerritoriesResult } from '@/lib/chartmetric/territories';
export const dynamic = 'force-dynamic';
async function readAudit(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }, formatOverrides: Record<string, import('@/lib/formatClassifier').UploadFormat> = {}) {
  const { slug } = await ctx.params;
  const artist = mergeArtistLists(ARTISTS, await listCustomArtists()).find(a=>a.slug===slug);
  if (!artist) return NextResponse.json({error:'Artist not found'}, {status:404});
  const snap = artist.channelHandle ? await readLiveSnapByHandle(artist.channelHandle) : null;
  if (!snap || snap.error) return NextResponse.json({error:'No usable cached channel reading yet. Refresh channel data before auditing.'},{status:404});
  const [history, catalogue] = await Promise.all([snap.channelId ? readHistory(snap.channelId) : Promise.resolve([]), snap.channelId ? readAuditCatalogue(snap.channelId) : Promise.resolve(null)]);
  const nc = normalizeChannelData(snap,history);
  let markets: TerritoriesResult | null = null;
  // Cache-only: opening an audit must never trigger vendor calls or a full catalogue sweep.
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token && snap.channelId) {
    try { const {Redis} = await import('@upstash/redis'); markets = await new Redis({url,token}).get<TerritoriesResult>('cm:territories:'+snap.channelId); } catch { /* markets are optional */ }
  }
  const available = markets?.ok ? markets : null;
  const territories = available?.countries.slice().sort((a,b)=>b.monthlyViews-a.monthlyViews).slice(0,5).map(t=>({name:t.name,views:t.monthlyViews,estimated:t.isEstimate}));
  const audit = buildChannelAudit({formatOverrides,name:artist.name,slug:artist.slug,dataAt:snap.cachedAt ?? null,uploads:mergeAuditUploads(catalogue,snap),uploadsAt:[catalogue?.fetchedAt,(snap.recentUploads?.length || snap.topEverVideos?.length) ? snap.cachedAt : null].filter((d):d is string=>!!d).sort().pop(),context:{campaign:artist.campaign,nextMomentDate:artist.nextMomentDate,nextMomentLabel:artist.nextMomentLabel},catalogue:catalogue ? {complete:catalogue.complete && catalogue.includesLinkedUploads===true && (!reviewedReleaseSource(snap.channelId!) || catalogue.reviewedReleases?.version===reviewedReleaseSource(snap.channelId!)?.version),reviewedReleases:catalogue.reviewedReleases,linkedUploads:catalogue.uploads.filter(u=>!u.auditReviewedRelease && u.uploaderChannelId && u.uploaderChannelId!==snap.channelId).length,fetchedAt:catalogue.playlistFetchedAt ?? catalogue.fetchedAt,publicVideoCount:catalogue.publicVideoCount,scannedIds:catalogue.scannedIds} : undefined,stats:{subs:nc.subs,lifetimeViews:nc.views,views7d:rawDelta(nc.views7d),views30d:rawDelta(nc.views30d),subs7d:rawDelta(nc.subs7d)},territories,territoryNote:available ? `Chartmetric monthly YouTube views by country · reported ${available.reportingDate ?? 'date unavailable'} · cached ${available.fetchedAt.slice(0,10)}. Artist-level context, not recording-level demand; estimates are marked. No country trend is inferred.` : 'Country data is unavailable in the cache. Open the artist’s Markets section to check the existing territory integration; no market is assumed.'});
  const deck = SEEDED_DEEP_DIVES[DEEP_DIVE_BY_NAME[normaliseName(artist.name)]];
  const link = deepDiveFor(artist.name);
  if (deck || link) {
    const futureMoment = artist.nextMomentDate && Date.parse(artist.nextMomentDate)>Date.now() ? `${artist.nextMomentLabel ?? 'Next recorded moment'}: ${artist.nextMomentDate}. ` : '';
    audit.reference = {title:deck?.title ?? link!.title,href:deck?.deckUrl ?? link?.href ?? null,date:deck?.dataCapturedAt ?? null,points:deck ? [...deck.relevantHistoricalExamples.slice(0,1), ...deck.channelStrengths.slice(0,2)].slice(0,3).map(p=>({point:p.point,basis:p.basis})) : [],note:futureMoment+'Historical deck evidence, not a fresh reading. Use it as a creative and rollout reference; no new album date is assumed. A numeric campaign comparison needs confirmed release dates, matching rollout windows and historical readings at comparable ages. Those have not been established by this audit.'};
  }
  return NextResponse.json(audit,{headers:{'Cache-Control':'private, no-store'}});
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) { return readAudit(req,ctx); }
export const maxDuration = 60;
export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  if (req.headers.get('origin') !== req.nextUrl.origin) return NextResponse.json({error:'Same-origin request required'}, {status:403});
  if (req.headers.get('content-type')?.includes('application/json')) {
    const body = await req.json().catch(()=>null);
    if (body?.action === 'review') {
      const source = body.overrides;
      if (!source || typeof source !== 'object' || Array.isArray(source) || Object.keys(source).length > 5000) return NextResponse.json({error:'Invalid format corrections'}, {status:400});
      return readAudit(req,ctx,source);
    }
  }
  const { slug } = await ctx.params;
  const artist = mergeArtistLists(ARTISTS, await listCustomArtists()).find(a=>a.slug===slug);
  if (!artist) return NextResponse.json({error:'Artist not found'},{status:404});
  const snap = artist.channelHandle ? await readLiveSnapByHandle(artist.channelHandle) : null;
  if (!snap?.channelId) return NextResponse.json({error:'Channel data is not available yet'},{status:404});
  try {
    await scanAuditCatalogue(snap.channelId);
    return GET(req,ctx);
  } catch(e) {
    return NextResponse.json({error:e instanceof Error ? e.message : 'Catalogue scan failed. Existing data is preserved.'},{status:502});
  }
}
