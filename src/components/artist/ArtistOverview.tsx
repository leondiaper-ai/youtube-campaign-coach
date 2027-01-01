/* ═══════════════════════════════════════════════════════════════════════
   THE ARTIST OVERVIEW — the top of every artist page.

   Ordered by what a reader needs first rather than by where the data
   comes from, because the brief is a five-second test:

     1  who this is, and is it healthy        (status + momentum)
     2  how people are reacting               (one real comment)
     3  what should I do about it             (next action, near the top)
     4  what is being watched right now       (recent format split)
     5  where in the world                    (top three markets)
     6  what specifically is performing       (thumbnail grids)

   The deeper analysis — launch assessment, fix now, missed reach — follows
   underneath on the same page. Nothing here links away to find it.

   ── TWO DESIGN RULES, BOTH ABOUT NOT MISLEADING AT A GLANCE ───────────

   RANKING BASIS IS ALWAYS NAMED. The grids rank by views added in the last
   7 days where we hold enough daily per-video history, and by lifetime
   views where we do not — and they say which, every time, because those
   two orderings answer completely different questions and look identical.

   LIFETIME NEVER TAKES THE BIG TYPE. See FormatBlock.
   ═══════════════════════════════════════════════════════════════════════ */

import { Gate } from '@/components/coach/CoachStage';
import { formatPerformance, ROSTER_SUPPORT_BENCHMARK, FORMAT_LABEL, FORMAT_PLURAL, PROVISIONAL_AT } from '@/lib/formatPerformance';
import { after } from 'next/server';
import { withHistory } from '@/lib/catalogueStore';
import { historyOnItsWay } from '@/lib/catalogueCollect';
import { commentDemand, ROSTER_COMMENTS_PER_1K } from '@/lib/commentDemand';
import {
  fmtNum, daysSince,
  type ChannelState, type RecentUpload, type Artist, weekEnded,
} from '@/lib/artists';
import { resolveRowFormatSplit } from '@/lib/formatSplit';
import { readFormatDays } from '@/lib/formatHistory';
import { classifyUploadFormat } from '@/lib/formatClassifier';
import type { RankedGrid } from '@/lib/videoMomentum';
import { channelMove } from '@/lib/channelMove';
import NextMove from './NextMove';
import { adviceFor } from '@/lib/deepDiveAdvice';
import FormatBlock from './FormatBlock';
import ArtistMarkets from './ArtistMarkets';
import AudienceLine from './AudienceLine';
import MoreRow from './MoreRow';
import { kindsOut, whatsMissing } from '@/lib/missing';
import { shortName } from '@/lib/nextMove';
import { Metric, VideoGrid, RULE, GAIN, LOSS } from './primitives';

/** A share, keeping one decimal where rounding would erase the number. */
function sharePct(x: number): string {
  if (x <= 0) return '0%';
  if (x < 0.01) return '<1%';
  if (x < 0.1) return `${(x * 100).toFixed(1)}%`;
  return `${Math.round(x * 100)}%`;
}


export interface ArtistOverviewProps {
  workspaceName?: string;
  slug: string;
  artist: Artist;
  snap: { thumbnail?: string | null; channelId?: string; views?: number | null; lastUploadAt?: string | null; recentUploads?: RecentUpload[] } | null;
  nc: {
    views: number | null;
    subs: number | null;
    cadence: { uploads30d: number };
    movementConfidence?: string | null;
    movementFreshness?: string | null;
    lastKnownGood?: { views7d: number | null; daysAgo: number | null };
  };
  derived: { reason?: string | null } | null;
  status: ChannelState;
  uploads: RecentUpload[];
  subs7: number | null;
  views7: number | null;
  viewsWoW?: number | null;
  /** Watcher's own recommendation — not a second one invented here. */
  moves: {
    primary: { label: string; action: string };
    secondary: { label: string; action: string } | null;
  };
  /** Kept in the contract for callers and future use, not rendered here —
   *  the action bar owns showing the pin state. */
  pinned: boolean;
  /**
   * Ranked grids, computed by the caller.
   *
   * They are NOT computed here because the same ranking decides which video
   * the "next action" names. Computing it in two places is how a page ends
   * up recommending one video while the grid beneath it shows another
   * leading — which is exactly the bug this arrangement removes.
   */
  topLongform: RankedGrid;
  /* The launch module, injected rather than imported. It needs upload
     history and deltas this component does not take, and it belongs
     directly above the performing grids — the newest asset is the
     thing a reader asks about first, and it was sitting four sections
     below them. */
  launchSlot?: React.ReactNode;
  /** Things to get to when there's time. Last in the list. */
  laterSlot?: React.ReactNode;
  askSlot?: (hasMove: boolean) => React.ReactNode;
  fixSlot?: React.ReactNode;
  /** Our own page: show what the deep dive said. */
  ownPage?: boolean;
  /** Whether the people reading can open the artist's YouTube Studio. */
  studio?: boolean;
  topShorts: RankedGrid;
}

export default async function ArtistOverview({
  slug, artist, snap, nc, derived, status, uploads, subs7, views7, viewsWoW, moves: _moves, pinned: _pinned,
  topLongform, topShorts, launchSlot, laterSlot, fixSlot, askSlot, ownPage = false, studio = true, workspaceName = 'Virgin Music Group',
}: ArtistOverviewProps) {
  const days = snap?.channelId ? await readFormatDays(snap.channelId) : [];
  const split = resolveRowFormatSplit(uploads, days, snap?.views ?? null);

  /* Which format earns its cost ON THIS CHANNEL. Every page here tells a
     team to build more formats around a release; this is the only thing
     that says which one to build. Computed from the uploads already
     loaded — no extra call. */
  /* ── CATALOGUE FIRST, CACHE AS FALLBACK ────────────────────────────
     The cached window is ~100 recent uploads inside 365 days, which for a
     heritage channel is nothing. CHVRCHES has 324M lifetime views and that
     window returned NO readable format — so the panel fell back to roster
     norms ranking visualiser first, when their own catalogue says lyric
     video by a wide margin (median 1.68M across 12, against 100K across 3
     visualisers). The fallback was not merely silent, it was backwards.

     When a stored catalogue exists the window opens to the whole channel,
     because a format's history is the point. Age bias is NOT corrected —
     see the note rendered under the bars. */
  const { catalogue, whole, everything } = await withHistory(slug, uploads);
  const reading = await historyOnItsWay(artist, catalogue?.fetchedAt, after) && !whole;
  const perf = formatPerformance(everything, whole ? 36_500 : 365);
  const leadingFormat = perf.bestSupport ? (FORMAT_PLURAL[perf.bestSupport.type] ?? perf.bestSupport.label) : null;
  const closeAlternative = !perf.clear && perf.support.length > 1
    ? (FORMAT_PLURAL[perf.support[1].type] ?? perf.support[1].label).toLowerCase() : null;
  /* Free — commentCount is already on every cached upload. */
  const demand = commentDemand(uploads);
  // Show the actual videos behind the comment signal, not a generic channel link.
  const discussionVideos = uploads
    .filter(u => u.id && typeof u.commentCount === 'number' && u.commentCount > 0)
    .sort((a, b) => (b.commentCount ?? 0) - (a.commentCount ?? 0))
    .slice(0, 3);

  const shorts = uploads.filter(u => classifyUploadFormat(u) === 'short');
  const longform = uploads.filter(u => classifyUploadFormat(u) !== 'short');

  // When YouTube is days behind, the last full week it gave us, and when that ended.
  const held = views7 == null && nc.lastKnownGood?.daysAgo != null && (nc.lastKnownGood.views7d ?? 0) > 0 ? nc.lastKnownGood : null;
  const weekViews = views7 ?? held?.views7d ?? null, ended = held ? weekEnded(held.daysAgo!) : null;
  const lastUpDays = snap?.lastUploadAt ? daysSince(snap.lastUploadAt) : null;

  const move = channelMove({
    name: artist.name, everything, whole, lastUploadAt: snap?.lastUploadAt, grids: { longform: topLongform, shorts: topShorts },
    views7, viewsWoW, uploads30: nc.cadence.uploads30d,
  });

  const moving = [topLongform, topShorts].flatMap(grid => grid.basis === 'recent' ? grid.items.filter(v => (v.recentGain ?? 0) > 0) : []).sort((a, b) => (b.recentGain ?? 0) - (a.recentGain ?? 0));
  const called = (title: string) => { const name = shortName(title, artist.name); return name ? `“${name}”` : title.length > 48 ? `“${title.slice(0, 46).trim()}…”` : `“${title}”`; };
  const biggest = [...topLongform.items, ...topShorts.items].sort((a, b) => b.views - a.views)[0];
  const movingSays = moving[0] ? `${called(moving[0].title)} is up ${fmtNum(moving[0].recentGain ?? 0)} views this week` : biggest ? `${called(biggest.title)} has ${fmtNum(biggest.views)} views` : 'We don’t have any videos for this channel yet';
  const missing = whatsMissing(everything, whole, Date.now(), perf.bestSupport?.type);
  const dive = ownPage ? adviceFor(artist.name, everything) : null;
  const worksSays = leadingFormat && perf.support[0]
    ? `${leadingFormat}${closeAlternative ? ` and ${closeAlternative} do` : perf.bestSupport?.type === 'BTS' ? ' does' : ' do'} best after the main video, usually around ${fmtNum(perf.support[0].median)} views`
    : perf.variants[0] ? `${perf.variants[0].label} does best`
    : whole ? 'Nothing yet to compare with the main videos' : reading ? 'We’re reading the full channel now. Open this again in a minute' : 'Not enough here yet to say';

  // Match the shared Watcher table: these labels describe publishing activity, not overall channel health.
  const uploads30d = nc.cadence.uploads30d;
  const activityLabel = uploads30d >= 4 ? 'ACTIVE' : uploads30d >= 1 ? 'OCCASIONAL' : 'INACTIVE';
  const statusTheme = activityLabel === 'ACTIVE'
    ? { fg: '#0C6A3F', dot: '#1FBE7A' }
    : activityLabel === 'OCCASIONAL'
      ? { fg: '#7A5A00', dot: '#F5C542' }
      : { fg: '#625E56', dot: '#97938B' };

  return (
    <>
      {/* ═══ 1. WHO, AND IS IT HEALTHY ═══════════════════════════ */}
      <header className="band crown">
        {/* No "Tracked project" badge and no second Watcher mark here: the
            action bar directly above already carries both, and on the live
            page they read as a stutter rather than as emphasis. */}
        {workspaceName && <p className="m-0 text-[14px] font-semibold text-[#b9b3a6]">{workspaceName}</p>}
        <h1
          className="bigtype m-0 mt-2 leading-[.86] text-balance [overflow-wrap:anywhere]"
          style={{ fontSize: 'clamp(3.6rem,11vw,8rem)' }}
        >
          {artist.name}
        </h1>
        {(() => {
          const raw = artist.channelHandle?.trim();
          const id = snap?.channelId && /^UC[A-Za-z0-9_-]{22}$/.test(snap.channelId) ? snap.channelId : null;
          const handle = raw?.startsWith('@') ? raw : null;
          const url = id
            ? `https://www.youtube.com/channel/${id}`
            : handle && /^@[A-Za-z0-9._-]+$/.test(handle)
              ? `https://www.youtube.com/${handle}`
              : raw && /^UC[A-Za-z0-9_-]{22}$/.test(raw)
                ? `https://www.youtube.com/channel/${raw}`
                : null;
          if (!url) return null;
          return <div className="flex flex-wrap items-center gap-3 mt-4 text-[13px]">
            {handle && <span className="font-semibold text-[#b9b3a6]">{handle}</span>}
            {!handle && id && <span className="font-mono text-[13px] text-[#b9b3a6]">{id}</span>}
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-bold underline underline-offset-4 text-[#f6efe0]">
              View YouTube channel <span aria-hidden="true">↗</span>
            </a>
          </div>;
        })()}
        <p className="m-0 mt-3 text-[14px] font-semibold"><span style={{ color: statusTheme.dot }}>●</span> {{ ACTIVE: 'Active', OCCASIONAL: 'Now and then', INACTIVE: 'Quiet' }[activityLabel]} <span className="text-[#b9b3a6]">· {uploads30d} {uploads30d === 1 ? 'upload' : 'uploads'} in 30 days</span></p>
        {snap?.thumbnail && <Gate src={snap.thumbnail.replace(/=[^=/]*$/, '=s400')} />}
      </header>
      <NextMove move={move} studio={studio} />
      {askSlot?.(!!move)}
      {/* ═══ MOMENTUM ═══════════════════════════════════════════ */}
      <section className="mt-[var(--step)]">
        <h2 className="sr-only">The latest figures</h2>
        <div className="grid grid-cols-3 gap-4 sm:gap-7">
          <Metric
            value={weekViews != null ? `+${fmtNum(weekViews)}` : nc.views != null ? fmtNum(nc.views) : '—'}
            label="Views"
            period={views7 != null ? 'Last 7 days' : ended ? `Week to ${ended}` : 'All time'}
            total={weekViews == null ? 'This week isn’t in yet' : nc.views != null ? `${fmtNum(nc.views)} all time` : undefined}
            tone={weekViews != null && weekViews > 0 ? GAIN : undefined}
          />
          <Metric
            value={subs7 != null ? `${subs7 >= 0 ? '+' : ''}${fmtNum(subs7)}` : nc.subs != null ? fmtNum(nc.subs) : '—'}
            label="Subscribers"
            period={subs7 != null ? 'Last 7 days' : 'In total'}
            total={subs7 == null ? 'This week isn’t in yet' : nc.subs != null ? `${fmtNum(nc.subs)} in total` : undefined}
            tone={subs7 != null ? (subs7 > 0 ? GAIN : subs7 < 0 ? LOSS : undefined) : undefined}
          />
          <Metric
            value={String(nc.cadence.uploads30d)}
            label="Uploads"
            period="Last 30 days"
            total={lastUpDays != null ? `Latest ${lastUpDays < 1 ? 'today' : lastUpDays === 1 ? 'yesterday' : `${lastUpDays} days ago`}` : undefined}
          />
        </div>
        {/* ── THE AUDIENCE HAS NOT LEFT ──────────────────────────────
            Only prints when the channel is quiet AND the comment rate is
            well above the roster norm, because that combination is the
            argument: this looks finished and is not. On a busy channel
            the same number is just a number, so it stays off.

            Says "talked about", never "positive". A comment count cannot
            tell praise from a pile-on — that needs the text, which is
            what the per-artist comment scan is for. */}
        {demand?.isLatent && (
          <div className="talk">
            <b className="bigtype">{demand.vsRoster.toFixed(1)}× the comments</b>
            <p>Fans here comment that much more than on a typical channel, with {demand.uploads90 === 0 ? 'nothing new' : `only ${demand.uploads90} ${demand.uploads90 === 1 ? 'upload' : 'uploads'}`} in 90 days. Reply to a few, and give them something new.</p>
            {discussionVideos.length > 0 && <details>
              <summary>See where they’re talking</summary>
              <ul>{discussionVideos.map(u => <li key={u.id}>
                <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(u.id)}`} target="_blank" rel="noopener noreferrer">{u.title} ↗</a> <span>{fmtNum(u.commentCount ?? 0)} comments</span>
              </li>)}</ul>
            </details>}
          </div>
        )}

      </section>

      {/* ═══ HOW PEOPLE ARE REACTING ═══════════════════════════ */}
      <AudienceLine slug={slug} />

      {/* ═══ LOOK CLOSER ═════════════════════════════════════════
          Everything else we know, one line each. On a phone these were
          eight sections in a row and nobody could find the end. The line
          has to be the answer, not a label, or it's only a menu.
          In order: what's happening, what works here, what isn't there yet. */}
      <section className="closers" aria-labelledby="look-closer">
        <h2 id="look-closer" className="bigtype">Look closer</h2>

        <MoreRow name={moving.length ? 'Moving now' : 'Biggest videos'} says={movingSays}>
          {([['Full videos', topLongform, 'long'], ['Shorts', topShorts, 'short']] as const).map(([name, grid, format], i) => <div key={name} className={i ? 'mt-9' : undefined}>
            <h4 className="m-0 text-[17px] font-bold">{name}</h4>
            <p className="m-0 mt-1 mb-4 text-[13px] text-[#5d574e]">{grid.note}</p>
            <VideoGrid items={grid.items} showGain={grid.basis === 'recent'} format={format}
              emptyNote={grid.basis === 'recent' ? `No measured view gains on ${name.toLowerCase()} this week.` : `We don’t have any ${name.toLowerCase()} for this channel.`} />
          </div>)}
        </MoreRow>

        {launchSlot}

        {split && <MoreRow name="Videos or Shorts" says={split.basis === 'recent'
          ? split.shortsShare < 0.01 ? 'Nearly all of this week’s views were on full videos'
            : split.longformShare < 0.01 ? 'Nearly all of this week’s views were on Shorts'
              : `${100 - Math.round(split.shortsShare * 100)}% of this week’s views were on full videos, ${Math.round(split.shortsShare * 100)}% on Shorts`
          : `${sharePct(split.longformShare)} of all-time views we can see are on full videos`}>
          <FormatBlock
            split={split}
            lifetimeCounts={{ longform: longform.length, shorts: shorts.length }}
          />
        </MoreRow>}

        <ArtistMarkets slug={slug} />

        <MoreRow name="What works here" says={worksSays}>
          <div className="max-w-[640px]">
            {/* ── NOTHING READABLE YET ──────────────────────────────
                The section still prints. The question it answers —
                what should we make after the video — does not stop
                being worth answering because this channel has not made
                enough yet to answer it from its own history. So the
                roster figures stand in, which is what a team has to aim
                at until the channel has its own number. */}
            {/* ── THE CHANNEL'S OWN FORMATS ──────────────────────────
                Shown before falling back to the roster, because this is
                the channel's real answer. Peter Gabriel publishes no
                lyric videos, visualisers or BTS at all — he publishes
                every song twice, as a Bright-Side and a Dark-Side mix.
                Blank read as "we cannot tell"; this says what he does. */}
            {perf.support.length === 0 && perf.variants.length > 0 && (
              <>
                <div className="text-[13px] text-ink mt-2.5 leading-snug">
                  <strong>{perf.variants[0].label}</strong>
                  <span className="text-[#5d574e]">
                    {' '}— {(perf.variants[0].median / (perf.variants[1].median || 1)).toFixed(1)}× the{' '}
                    {perf.variants[1].label}
                  </span>
                </div>
                <div className="mt-3 space-y-1.5">
                  {perf.variants.map((v, i) => (
                    <div key={v.label} className="flex items-center gap-2 text-[13px] whitespace-nowrap">
                      <span className="w-[108px] shrink-0 text-ink/70 truncate" title={v.label}>{v.label}</span>
                      <span className="flex-1 h-[6px] rounded-sm overflow-hidden" style={{ background: RULE }}>
                        <span
                          className="block h-full"
                          style={{ width: `${Math.max((v.median / perf.variants[0].median) * 100, 3)}%`, background: i === 0 ? GAIN : '#B8B0A2' }}
                        />
                      </span>
                      <span className="w-[46px] shrink-0 text-right tabular-nums font-bold text-ink">
                        {fmtNum(v.median)}
                      </span>
                      <span className="w-[34px] shrink-0 text-right tabular-nums text-[#5d574e]">
                        n{v.count}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-[13px] text-[#5d574e] mt-2.5 leading-relaxed">
                  This channel&rsquo;s own formats. No lyric videos, visualisers or
                  BTS to compare.
                </div>
              </>
            )}
            {perf.support.length === 0 && perf.variants.length === 0 && (
              <>
                <div className="text-[13px] text-ink/70 mt-2.5 leading-snug">
                  {catalogue?.videos.length
                    ? <>We can&rsquo;t find two or more of any other kind, like lyric videos, visualisers or live, in all {catalogue.retrieved} uploads.</>
                    : reading
                      ? <>We&rsquo;re going through every video on the channel. It takes about a minute.</>
                      : <>We can only see the last year of uploads here, and there aren&rsquo;t two of any one kind to compare.</>}
                </div>
                <div className="mt-3 space-y-1.5">
                  {(['VISUALIZER', 'LIVE', 'LYRIC_VIDEO', 'BTS'] as const).map((t) => {
                    const b = ROSTER_SUPPORT_BENCHMARK[t];
                    return (
                      <div key={t} className="flex items-center gap-2 text-[13px] whitespace-nowrap">
                        <span className="w-[76px] shrink-0 text-ink/70">{FORMAT_LABEL[t]}</span>
                        <span className="flex-1 h-[6px] rounded-sm overflow-hidden" style={{ background: RULE }}>
                          <span className="block h-full" style={{ width: `${(b.ratio / 0.4) * 100}%`, background: '#B8B0A2' }} />
                        </span>
                        <span className="w-[92px] shrink-0 text-right tabular-nums text-[#5d574e]">
                          {Math.round(b.ratio * 100)}% of video
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="text-[13px] text-[#5d574e] mt-2.5 leading-relaxed">
                  What each kind typically gets on the channels we follow, next to the
                  main video on the same channel. A rough guide until this one has its own.
                </div>
              </>
            )}
            {perf.support.length > 0 && (
              <>
            {perf.bestSupport && leadingFormat && (
              <p className="m-0 text-[14px] text-[#5d574e]">Views on a typical one of each, beside the main video.</p>
            )}

            <div className="mt-3 space-y-1.5">
              {perf.support.map((r) => {
                const top = Math.max(...perf.support.map(s => s.median)) || 1;
                return (
                  <div
                    key={r.type}
                    className="flex items-center gap-2 text-[13px] whitespace-nowrap"
                    title={`${r.count} upload${r.count === 1 ? '' : 's'}, median age ${r.medianAgeDays} days. Median views per upload, so one hit does not carry a format. Views accumulate, so an older format has had longer to gather them.`}
                  >
                    <span className="w-[76px] shrink-0 text-ink/70">
                      {r.label}
                      {r.count <= PROVISIONAL_AT && (
                        <span
                          className="text-[#5d574e]"
                          title={`Only ${r.count} uploads — indicative, not settled.`}
                        > ·</span>
                      )}
                    </span>
                    <span className="flex-1 h-[6px] rounded-sm overflow-hidden" style={{ background: RULE }}>
                      <span
                        className="block h-full"
                        style={{ width: `${Math.max((r.median / top) * 100, 3)}%`, background: r === perf.support[0] ? GAIN : '#B8B0A2' }}
                      />
                    </span>
                    <span className="w-[46px] shrink-0 text-right tabular-nums font-bold text-ink">
                      {fmtNum(r.median)}
                    </span>
                  </div>
                );
              })}
            </div>

            <details className="mt-2.5 text-[13px] text-[#5d574e] leading-relaxed">
              <summary className="cursor-pointer hover:text-ink/65">About these figures</summary>
            {catalogue?.videos.length ? (
              <div className="text-[13px] text-[#5d574e] mt-2.5 leading-relaxed">
                Across all {catalogue.retrieved} uploads
                {catalogue.oldest ? `, back to ${catalogue.oldest.slice(0, 7)}` : ''}.
                Median views per upload, so one hit does not carry a format.
                Views accumulate, so an older format has had longer to gather them
                {perf.support.length > 0
                  ? ` — ${FORMAT_PLURAL[perf.support[0].type] ?? perf.support[0].label} here have a median age of ${Math.round(perf.support[0].medianAgeDays / 30.44)} months.`
                  : '.'}
              </div>
            ) : (
              <div className="text-[13px] text-[#5d574e] mt-2.5 leading-relaxed">
                From the recent upload window only, not the full catalogue.
              </div>
            )}

            </details>
              </>
            )}
          </div>
        </MoreRow>

        {dive && <MoreRow name="From the deep dive" says={dive.tips[0] ?? 'Everything we suggested that we can check is up'}>
          {dive.tips.length > 1 && <ul className="m-0 p-0 list-none grid gap-2 max-w-[60ch] text-[16px] leading-snug">{dive.tips.slice(1).map(tip => <li key={tip}>{tip}</li>)}</ul>}
          <p className="mt-4 mb-4 text-[14px] text-[#5d574e]">From {dive.made}, so some of it may be done by now.</p>
          <a className="btn" href={dive.href} target="_blank" rel="noopener noreferrer">Read the deep dive ↗</a>
        </MoreRow>}

        {missing && <MoreRow name="What’s missing" says={missing.says}>
          <p className="m-0 mb-3 text-[14px] text-[#5d574e]">Full-length videos {whole ? 'on the channel' : 'in the uploads we can see'}, and when the last of each went up.</p>
          <dl className="kinds">{kindsOut(everything).kinds.map(k => <div key={k.kind}>
            <dt>{k.name.charAt(0).toUpperCase() + k.name.slice(1)}</dt>
            <dd>{k.newest ? <a href={`https://www.youtube.com/watch?v=${k.newest.id}`} target="_blank" rel="noopener noreferrer">{new Date(k.newest.publishedAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })} ↗</a> : 'None found'}</dd>
            <dd>{k.count || '–'}</dd>
          </div>)}</dl>
        </MoreRow>}

        {laterSlot}
      </section>
    </>
  );
}
