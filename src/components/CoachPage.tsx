'use client';

import { getLabelWorkspace } from '@/lib/labels';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { SectionHead } from '@/components/ui';

import { useState, useCallback, useEffect, useRef, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import DeleteCampaignButton from './coach/DeleteCampaignButton';
import {
  deriveFromLive,
  daysSince,
  fmtNum,
  STATUS_COLOR,
  type ChannelState,
  type LiveSnap,
  type Derived,
} from '@/lib/artists';
import {
  type ChannelContext,
} from '@/lib/planEngine';
import { type PlanIndexEntry } from '@/lib/planStore';
import { getGeographicMarketId, getMarket, labelsDirectoryHref } from '@/lib/market';
import { getTeam, teamUrl } from '@/lib/teams';

// ── Design tokens ────────────────────────────────────────────────────────

const INK = '#0E0E0E';
const PAPER = '#FAF7F2';
const SOFT = '#F6F1E7';
const BORDER = '#E8E3DA';
const MUTED = '#9B9589';
const SIGNAL = '#FF4A1C';

// ── Types ────────────────────────────────────────────────────────────────

type ArtistOption = {
  slug: string;
  name: string;
  channelHandle?: string;
};

type ChannelData = LiveSnap & {
  subs7Delta?: number | null;
  views7Delta?: number | null;
};

// ── Main Component ───────────────────────────────────────────────────────

export default function CoachPage({
  artistOptions,
  savedPlans = [],
  startWith,
  market = 'uk',
  marketName = 'United Kingdom',
}: {
  artistOptions: ArtistOption[];
  savedPlans?: PlanIndexEntry[];
  /** Came here to plan for this artist, so they're already picked. */
  startWith?: string;
  /** Workspace this planner belongs to. Saved campaigns are filed here. */
  market?: string;
  marketName?: string;
}) {
  const router = useRouter();
  const [deletedSlugs, setDeletedSlugs] = useState<string[]>([]);
  const visiblePlans = savedPlans.filter(p => !deletedSlugs.includes(p.slug));
  const [allPlans, setAllPlans] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [artistName, setArtistName] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [channelData, setChannelData] = useState<ChannelData | null>(null);
  const [derived, setDerived] = useState<Derived | null>(null);
  const [channelCtx, setChannelCtx] = useState<ChannelContext | null>(null);
  const [loadingChannel, setLoadingChannel] = useState(false);

  const [timeline, setTimeline] = useState('');
  /* Appended to every internal link so saving or opening a campaign keeps
     the planner in its own workspace. */
  const q = market === 'uk' ? '' : `?market=${market}`;
  const [planLoading, setPlanLoading] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const [opening, startTransition] = useTransition();
  const [savedUrl, setSavedUrl] = useState<string | null>(null);

  // ── Artist selection ───────────────────────────────────────────────────

  const handleArtistSelect = useCallback(
    async (slug: string) => {
      setSelectedSlug(slug);
      const artist = artistOptions.find((a) => a.slug === slug);
      if (!artist) {
        setArtistName('');
        setChannelData(null);
        setDerived(null);
        setChannelCtx(null);
        return;
      }
      setArtistName(artist.name);

      if (artist.channelHandle) {
        setLoadingChannel(true);
        try {
          const res = await fetch(
            `/api/channel?q=${encodeURIComponent(artist.channelHandle)}`
          );
          if (res.ok) {
            const data: ChannelData = await res.json();
            if (data && !data.error) {
              setChannelData(data);

              const d = deriveFromLive(data, {
                subs7Delta: data.subs7Delta ?? null,
                views7Delta: data.views7Delta ?? null,
              });
              setDerived(d);

              const lastDays = daysSince(data.lastUploadAt);
              const momentum = deriveMomentum(data);
              const ctx: ChannelContext = {
                state: d?.status ?? 'COLD',
                uploads30d: data.uploads30d ?? 0,
                shorts30d: data.shorts30d ?? 0,
                subs: data.subs ?? undefined,
                views7Delta: data.views7Delta ?? null,
                subs7Delta: data.subs7Delta ?? null,
                lastUploadDaysAgo: lastDays ?? undefined,
                momentum,
              };
              setChannelCtx(ctx);
              setLoadingChannel(false);
              return;
            }
          }
        } catch {
          // fall through
        }
        setLoadingChannel(false);
      }
      setChannelData(null);
      setDerived(null);
      setChannelCtx(null);
    },
    [artistOptions]
  );
  useEffect(() => { if (startWith) void handleArtistSelect(startWith); }, [startWith, handleArtistSelect]);

  // ── Plan generation ────────────────────────────────────────────────────

  const handleGenerate = useCallback(async () => {
    if (submitting.current || savedUrl) return;
    if (!timeline.trim() || !artistName.trim()) {
      setError(!timeline.trim() ? 'Add at least one dated campaign moment.' : 'Enter an artist name.');
      return;
    }
    submitting.current = true;
    setError('');
    setPlanLoading(true);
    let persisted = false;

    try {
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          market, artist: artistName.trim(), timeline, channelCtx, campaignName: campaignName || null,
        }),
      });
      const saved = await res.json().catch(() => null);
      if (!res.ok) throw new Error(saved?.error || 'The campaign could not be saved. Try again.');
      if (typeof saved?.slug !== 'string' || !/^[a-z0-9-]+$/.test(saved.slug)) {
        throw new Error('Coach could not confirm the saved campaign. Check Saved Campaigns before retrying.');
      }
      const workspace = saved.market ?? market;
      const url = `/coach/${saved.slug}${workspace === 'uk' ? '' : `?market=${encodeURIComponent(workspace)}`}`;
      persisted = true;
      setSavedUrl(url);
      startTransition(() => router.push(url));
    } catch (err) {
      setError(err instanceof TypeError
        ? 'Connection interrupted. Check your connection and try again.'
        : err instanceof Error ? err.message : 'The campaign could not be saved. Try again.');
    } finally {
      if (!persisted) submitting.current = false;
      setPlanLoading(false);
    }
  }, [timeline, artistName, channelCtx, campaignName, market, router, savedUrl]);

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen" style={{ background: PAPER, color: INK }}>
      <Nav market={market} />
      <div className="max-w-[1180px] mx-auto px-6 pb-16">
        <PageTitle title="Coach" lede={`Open a campaign to see what it needs next, or paste release dates to plan a new one. ${marketName} workspace.`} />
        {visiblePlans.length > 0 && <section className="mb-14">
          <SectionHead title="Campaigns" meta={`${visiblePlans.length} saved`} />
          <ul className="m-0 list-none p-0">
            {(allPlans ? visiblePlans : visiblePlans.slice(0, 8)).map((p) => (
              <li key={p.slug} className="flex items-center gap-2 border-b border-line">
                <Link href={`/coach/${p.slug}${q}`} className="group grid min-w-0 flex-1 items-center gap-x-6 gap-y-1 py-4 text-ink no-underline sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_11rem]">
                  <span className="bigtype text-[clamp(1.9rem,4vw,2.7rem)] leading-[.94] group-hover:underline [overflow-wrap:anywhere]">{p.artist}</span>
                  <span className="text-[15px] font-semibold">{p.campaignName && p.campaignName !== p.artist && p.campaignName !== `${p.artist} Campaign` ? p.campaignName : ''}</span>
                  <span className="text-[13px] font-semibold text-secondary tabular-nums sm:text-right">{p.eventCount} {p.eventCount === 1 ? 'date' : 'dates'}, updated {new Date(p.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                </Link>
                <DeleteCampaignButton slug={p.slug} name={p.campaignName} onDeleted={() => {
                  setDeletedSlugs(prev => [...prev, p.slug]); router.refresh();
                }} />
              </li>
            ))}
          </ul>
          {visiblePlans.length > 8 && <button type="button" aria-expanded={allPlans} onClick={() => setAllPlans(!allPlans)}
            className="mt-5 min-h-[44px] rounded-full border-2 border-ink px-5 text-body font-bold text-ink hover:bg-ink hover:text-white">
            {allPlans ? 'Show recent only' : `Show all ${visiblePlans.length}`}
          </button>}
        </section>}
        <div id="plan" className="max-w-[800px] scroll-mt-6">
        <SectionHead title="Plan a new campaign" />

        {/* A market with no roster cannot use the dropdown below, and the
            free-text fallback gives no hint that adding a channel is even
            possible. Say so, once, at the top. */}
        {artistOptions.length === 0 && (
          <div style={{
            marginBottom: 24, padding: '14px 16px', border: `1px solid ${BORDER}`,
            borderRadius: 8, background: SOFT,
          }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: INK, marginBottom: 4 }}>
              No artists in this workspace yet
            </div>
            <div style={{ fontSize: 13, color: '#5A5650', lineHeight: 1.5, marginBottom: 10 }}>
              You can still plan a campaign by typing an artist name below. To pull in
              YouTube data as well, add the channel first.
            </div>
            <a
              href={`/campaigns?market=${market}`}
              style={{
                display: 'inline-block', padding: '8px 14px', background: INK, color: '#fff',
                fontSize: 12, fontWeight: 700, borderRadius: 6, textDecoration: 'none',
              }}
            >
              Add artist / channel
            </a>
          </div>
        )}

        {/* Artist Selector */}
        <div style={{ marginBottom: 24 }}>
          <Label text="Artist" />
          {artistOptions.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <select
                value={selectedSlug}
                onChange={(e) => handleArtistSelect(e.target.value)}
                style={{
                  flex: '1 1 220px', minWidth: 0,
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: `1px solid ${BORDER}`,
                  background: '#FFFFFF',
                  fontSize: 14,
                  color: INK,
                  cursor: 'pointer',
                  appearance: 'none',
                }}
              >
                <option value="">Select an artist...</option>
                {artistOptions.map((a) => (
                  <option key={a.slug} value={a.slug}>
                    {a.name}
                  </option>
                ))}
              </select>
              <span
                style={{
                  fontSize: 12,
                  color: MUTED,
                  alignSelf: 'center',
                  whiteSpace: 'nowrap',
                }}
              >
                or
              </span>
              <input
                type="text"
                value={!selectedSlug ? artistName : ''}
                onChange={(e) => {
                  setSelectedSlug('');
                  setArtistName(e.target.value);
                  setChannelData(null);
                  setDerived(null);
                  setChannelCtx(null);
                }}
                placeholder="Type a name"
                style={{
                  flex: '1 1 220px', minWidth: 0,
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: `1px solid ${BORDER}`,
                  background: '#FFFFFF',
                  fontSize: 14,
                  color: INK,
                }}
              />
            </div>
          ) : (
            <input
              type="text"
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              placeholder="Artist name"
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: 8,
                border: `1px solid ${BORDER}`,
                background: '#FFFFFF',
                fontSize: 14,
                color: INK,
              }}
            />
          )}
        </div>

        {/* Campaign / release name — the "world" of the campaign */}
        <div style={{ marginBottom: 24 }}>
          <Label text="Campaign Name" />
          <input
            type="text"
            value={campaignName}
            onChange={(e) => setCampaignName(e.target.value)}
            placeholder={'Album, EP or single name — e.g. "Master Complicator"'}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 8,
              border: `1px solid ${BORDER}`,
              background: '#FFFFFF',
              fontSize: 14,
              color: INK,
            }}
          />
          <div style={{ fontSize: 11, color: MUTED, marginTop: 6 }}>
            Names the rollout so everyone knows the world they&rsquo;re in. Optional — defaults to the artist name.
          </div>
        </div>

        {loadingChannel && (
          <div
            style={{
              fontSize: 13,
              color: MUTED,
              marginBottom: 20,
              padding: '8px 14px',
              background: SOFT,
              borderRadius: 8,
            }}
          >
            Loading channel data...
          </div>
        )}

        {/* ── Channel State (compact) ─────────────────────────────── */}
        {channelData && derived && !loadingChannel && (
          <ChannelStrip data={channelData} derived={derived} />
        )}

        {/* ── Timeline Input ──────────────────────────────────────── */}
        <div style={{ marginBottom: 28 }}>
          <Label text="Campaign Timeline" />
          <textarea
            aria-label="Campaign Timeline"
            value={timeline}
            onChange={(e) => {
              setTimeline(e.target.value);
              if (error) setError('');
            }}
            placeholder={`Paste dates, releases, tour, festivals — any format:\n\n15 June — Single release "Track Name"\n28 June — Album drop\nJuly — Tour starts\n3 August — Festival\nSeptember — Documentary`}
            rows={8}
            style={{
              width: '100%',
              padding: '14px 16px',
              borderRadius: 10,
              border: `1px solid ${BORDER}`,
              background: '#FFFFFF',
              fontSize: 14,
              color: INK,
              lineHeight: 1.6,
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />

          {error && (
            <div role="alert"
              style={{
                padding: '8px 14px',
                borderRadius: 8,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#991B1B',
                fontSize: 13,
                marginTop: 10,
              }}
            >
              {error}
            </div>
          )}

          {savedUrl ? <p role="status" className="text-meta mt-3">
            {opening && 'Opening campaign… '}<Link href={savedUrl}>Open Campaign Page →</Link>
          </p> : <button
            onClick={handleGenerate}
            disabled={planLoading}
            aria-busy={planLoading}
            style={{
              width: '100%',
              marginTop: 12,
              padding: '14px 24px',
              borderRadius: 10,
              border: 'none',
              background: planLoading ? '#D1D5DB' : INK,
              color: '#FFFFFF',
              fontSize: 15,
              fontWeight: 800,
              cursor: planLoading ? 'not-allowed' : 'pointer',
              letterSpacing: '0.02em',
            }}
          >
            {planLoading ? 'Building and saving…' : 'Build Rollout'}
          </button>}
        </div>

        </div>
      </div>
    </div>
  );
}

// ── Channel strip — compact, one-line channel context ────────────────────

function ChannelStrip({ data, derived }: { data: ChannelData; derived: Derived }) {
  const sc = STATUS_COLOR[derived.status];
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 24,
        padding: '10px 14px',
        borderRadius: 8,
        background: '#FFFFFF',
        border: `1px solid ${BORDER}`,
        fontSize: 12,
        flexWrap: 'wrap',
      }}
    >
      {/* Status dot + label */}
      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: sc.dot,
            flexShrink: 0,
          }}
        />
        <span style={{ fontWeight: 700, color: sc.fg, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {derived.status}
        </span>
      </span>

      <Separator />

      {/* Key numbers */}
      <Stat label="Subs" value={data.subs != null ? fmtNum(data.subs) : '—'} />
      <Stat
        label="7d views"
        value={data.views7Delta != null ? `${data.views7Delta >= 0 ? '+' : ''}${fmtNum(data.views7Delta)}` : '—'}
        color={data.views7Delta != null && data.views7Delta > 0 ? '#0C6A3F' : undefined}
      />
      <Stat label="Uploads 30d" value={String(data.uploads30d ?? 0)} />
      <Stat label="Shorts 30d" value={String(data.shorts30d ?? 0)} />
      {data.lastUploadAt && (
        <Stat label="Last upload" value={`${daysSince(data.lastUploadAt)}d ago`} />
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <span style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
      <span style={{ color: MUTED, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</span>
      <span style={{ fontWeight: 700, color: color ?? INK, fontSize: 13 }}>{value}</span>
    </span>
  );
}

function Separator() {
  return <span style={{ width: 1, height: 14, background: BORDER, flexShrink: 0 }} />;
}

// ── Helpers ──────────────────────────────────────────────────────────────

function deriveMomentum(data: ChannelData): 'rising' | 'flat' | 'falling' {
  const v7 = data.views7Delta;
  if (v7 == null) return 'flat';
  if (v7 > 5000) return 'rising';
  if (v7 < -1000) return 'falling';
  return 'flat';
}

// ── Sub-components ───────────────────────────────────────────────────────

/**
 * Every destination carries the market, and a market with its own board
 * navigates to THAT board — not to a generic equivalent.
 *
 * Two mistakes are corrected here. The first was leaving these links
 * unscoped, which dropped an Australian user into the UK workspace. The
 * second was worse: a "Campaign Board" link pointing at a second dashboard
 * I had built, when Australia already had one at /team/australia with
 * fourteen artists on it. Two dashboards for one team is not a nav bug, it
 * is a product mistake — so the duplicate is deleted and this points at the
 * board the team actually uses, token and all.
 *
 * Markets without a board (the UK) get neither link, so the UK nav is
 * exactly what it was.
 */
function Nav({ market = 'uk' }: { market?: string }) {
  const labelWorkspace = getLabelWorkspace(market);
  if (labelWorkspace) return <AppHeader workspace={labelWorkspace.name} nav={[
    { href: `/growth?market=${market}`, label: 'Channel Health' },
    { href: `/campaigns?market=${market}`, label: 'Active Campaigns' },
    { href: `/coach?market=${market}`, label: 'Coach' },
  ]} />;
  const m = getMarket(market);
  const directoryMarket = getGeographicMarketId(m?.id);
  const q = !m || m.id === 'uk' ? '' : `?market=${m.id}`;
  const team = m?.teamSlug ? getTeam(m.teamSlug) : null;
  /* The board the team actually works from. A market with its own board goes
     to THAT board, token and all; the UK has never had one, so its nearest
     equivalent is the campaign list — labelled for what it is rather than
     borrowing the board's name. */
  const href = team ? teamUrl(team) : `/campaigns${q}`;
  const label = team ? 'Campaign Board' : 'Active Campaigns';
  return <AppHeader workspace={m?.orgName} nav={[
    ...(team ? [] : [{ href: `/growth${q}`, label: 'Channel Health' }]),
    { href, label },
    { href: `/coach${q}`, label: 'Coach' },
    ...(team ? [] : [{ href: `/teams${q}`, label: 'Workspaces' }]),
    ...(directoryMarket ? [{ href: labelsDirectoryHref(directoryMarket), label: 'Labels' }] : []),
    ...(team ? [] : [{ href: `/resources${q}`, label: 'Resources' }]),
  ]} />;
}

function Label({ text }: { text: string }) {
  return (
    <label
      style={{
        display: 'block',
        fontSize: 15,
        fontWeight: 700,
        color: INK,
        marginBottom: 6,
      }}
    >
      {text}
    </label>
  );
}
