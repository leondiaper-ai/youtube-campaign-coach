'use client';

import { getLabelWorkspace } from '@/lib/labels';
import { AppHeader } from '@/components/ui/AppHeader';

import { useState, useCallback, useRef, useTransition } from 'react';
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
  market = 'uk',
  marketName = 'United Kingdom',
}: {
  artistOptions: ArtistOption[];
  savedPlans?: PlanIndexEntry[];
  /** Workspace this planner belongs to. Saved campaigns are filed here. */
  market?: string;
  marketName?: string;
}) {
  const router = useRouter();
  const [deletedSlugs, setDeletedSlugs] = useState<string[]>([]);
  const visiblePlans = savedPlans.filter(p => !deletedSlugs.includes(p.slug));
  const [selectedSlug, setSelectedSlug] = useState('');
  const [artistName, setArtistName] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [trackingStartDate, setTrackingStartDate] = useState('');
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
          trackingStartDate: trackingStartDate || undefined,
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
  }, [timeline, artistName, channelCtx, campaignName, trackingStartDate, market, router, savedUrl]);

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen" style={{ background: PAPER, color: INK }}>
      <Nav market={market} />
      <div className="max-w-[800px] mx-auto px-6 py-10">

        {/* Page Title */}
        <div style={{ marginTop: 40, marginBottom: 32 }}>
          <h1
            style={{
              fontSize: 36,
              fontWeight: 900,
              lineHeight: 1.15,
              color: INK,
              margin: 0,
            }}
          >
            Content Planner
          </h1>
          <p
            style={{
              fontSize: 15,
              color: '#5A5650',
              lineHeight: 1.6,
              marginTop: 8,
              maxWidth: 480,
            }}
          >
            Paste a campaign timeline. Get a YouTube rollout.
          </p>
          {/* Whose planner this is. Quiet, but it has to be unambiguous —
              saving a campaign into the wrong market is silent and annoying
              to unpick. */}
          <div style={{ marginTop: 10, fontSize: 11, color: MUTED, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700 }}>
            {marketName} workspace
          </div>
        </div>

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
            <div style={{ display: 'flex', gap: 8 }}>
              <select
                value={selectedSlug}
                onChange={(e) => handleArtistSelect(e.target.value)}
                style={{
                  flex: 1,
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
                  flex: 1,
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

        <div style={{ marginBottom: 24 }}>
          <Label text="Campaign tracking start (optional)" htmlFor="coach-tracking-start" />
          <input id="coach-tracking-start" type="date" value={trackingStartDate}
            onChange={(event) => setTrackingStartDate(event.target.value)}
            aria-describedby="coach-tracking-start-help"
            className="rounded-control border border-line-strong bg-surface px-3 py-2 text-meta text-ink" />
          <p id="coach-tracking-start-help" className="mt-1 text-micro text-secondary">
            Already in campaign? Choose when the rollout began to include earlier uploads.
          </p>
        </div>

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

        {visiblePlans.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <Label text="Saved Campaigns" />
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {visiblePlans.map((p) => (
                <div key={p.slug} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Link
                  href={`/coach/${p.slug}${q}`}
                  style={{
                    flex: 1, minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: '#FFFFFF',
                    border: `1px solid ${BORDER}`,
                    textDecoration: 'none',
                    color: INK,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>
                      {p.campaignName}
                    </span>
                    {p.channelState && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: MUTED,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {p.channelState}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 11, color: MUTED }}>
                      {p.eventCount} moments · {p.totalWeeks}w
                    </span>
                    <span style={{ fontSize: 10, color: MUTED }}>
                      {new Date(p.updatedAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                    <span style={{ fontSize: 11, color: MUTED }}>→</span>
                  </div>
                </Link>
                <DeleteCampaignButton slug={p.slug} name={p.campaignName} onDeleted={() => {
                  setDeletedSlugs(prev => [...prev, p.slug]); router.refresh();
                }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            marginTop: 32,
            fontSize: 10,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: '#D1C9BD',
          }}
        >
          Watcher watches · Coach plans · Campaigns track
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
  return (
    <div
      className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em]"
      style={{ color: MUTED }}
    >
      <span>YouTube Campaign System</span>
      <span style={{ color: '#D1C9BD' }}>·</span>
      <a
        href={href}
        className="px-3 py-1.5 rounded-md text-[13px] font-bold hover:bg-[#F6F1E7] transition-colors"
        style={{ color: MUTED }}
      >
        ← {label}
      </a>
      {directoryMarket && <Link href={labelsDirectoryHref(directoryMarket)} className="px-3 py-1.5 text-[13px] text-secondary hover:text-electric">Labels</Link>}
    </div>
  );
}

function Label({ text, htmlFor }: { text: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor}
      style={{
        display: 'block',
        fontSize: 11,
        fontWeight: 700,
        color: MUTED,
        textTransform: 'uppercase',
        letterSpacing: '0.12em',
        marginBottom: 6,
      }}
    >
      {text}
    </label>
  );
}
