'use client';

import { behaviourRoster } from '@/lib/behaviourRoster';
import { useState, useCallback } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { getLabelWorkspace, labelRecordKey } from '@/lib/labels';
import type { CampaignNote } from '@/lib/campaignStore';
import CampaignBehaviour from './CampaignBehaviour';
import { BehaviourFrame } from './BehaviourFrame';
import {
  DecisionCard, DecisionSectionHeader,
  SectionIssueNote, getGrowthRead,
  type CardData, type AvailableArtist, type CardApi,
} from './CampaignDecisionCard';


// ─── Board ──────────────────────────────────────────────────────────────
export default function CampaignStatusBoard({
  initialCards,
  availableArtists,
  market = 'uk',
}: {
  initialCards: CardData[];
  availableArtists: AvailableArtist[];
  /** Keeps the two "← Dashboard" links inside this market's Watcher. */
  market?: string;
}) {
  const mq = market === 'uk' ? '' : `?market=${market}`;
  const labelWorkspace = getLabelWorkspace(market);
  const labelApi: CardApi | undefined = labelWorkspace ? {
    addNote: async (slug, text) => {
      const res = await fetch('/api/campaign-notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: labelRecordKey(labelWorkspace, slug), text }) });
      return res.ok ? (await res.json()).notes ?? null : null;
    },
    deleteNote: async (slug, noteId) => {
      const res = await fetch(`/api/campaign-notes?slug=${encodeURIComponent(labelRecordKey(labelWorkspace, slug))}&noteId=${encodeURIComponent(noteId)}`, { method: 'DELETE' });
      return res.ok ? (await res.json()).notes ?? null : null;
    },
  } : undefined;
  const [cards, setCards] = useState<CardData[]>(initialCards);
  const [available, setAvailable] = useState<AvailableArtist[]>(availableArtists);
  const [showAdd, setShowAdd] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [snapshotStatus, setSnapshotStatus] = useState<string | null>(null);
  const [snapshotSaving, setSnapshotSaving] = useState(false);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Derive the view from the URL on every render. Next preserves this client
  // component when only the query changes; a useState initializer would keep
  // the old artist open after the user returns to the campaigns board.
  const behaviourSlug = searchParams.get('behaviour');

  const openBehaviour = useCallback((slug: string | null) => {
    if (!slug && searchParams.get('partner') === 'youtube-uk') {
      router.push('/youtube-uk');
      return;
    }
    const sp = new URLSearchParams(Array.from(searchParams.entries()));
    if (slug) sp.set('behaviour', slug);
    else sp.delete('behaviour');
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname, searchParams]);

  async function handlePin(slug: string) {
    setPinning(true);
    try {
      await fetch('/api/active-campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, market }),
      });
      window.location.reload();
    } finally {
      setPinning(false);
    }
  }

  async function handleUnpin(slug: string) {
    await fetch(`/api/active-campaigns?slug=${encodeURIComponent(slug)}&market=${encodeURIComponent(market)}`, { method: 'DELETE' });
    const removed = cards.find((c) => c.slug === slug);
    setCards((prev) => prev.filter((c) => c.slug !== slug));
    if (removed) setAvailable((prev) => [...prev, { slug: removed.slug, name: removed.name }]);
  }

  function handleNotesChange(slug: string, notes: CampaignNote[]) {
    setCards((prev) => prev.map((c) => (c.slug === slug ? { ...c, notes } : c)));
  }

  async function handleSaveSnapshot() {
    setSnapshotSaving(true);
    setSnapshotStatus(null);
    try {
      const res = await fetch('/api/weekly-snapshots', { method: 'POST' });
      const data = await res.json();
      if (data.error) {
        setSnapshotStatus(`Error: ${data.error}`);
      } else {
        setSnapshotStatus(
          `${data.captured} captured · ${data.skipped} skipped${data.errors?.length ? ` · ${data.errors.length} errors` : ''} (${data.weekId})`
        );
      }
    } catch (e: any) {
      setSnapshotStatus(`Error: ${e?.message ?? 'Failed'}`);
    } finally {
      setSnapshotSaving(false);
      setTimeout(() => setSnapshotStatus(null), 8000);
    }
  }

  // ─── Group cards by Growth OS decision ─────────────────────────────
  const pushCards: CardData[] = [];
  const fixCards: CardData[] = [];
  const buildCards: CardData[] = [];
  const holdCards: CardData[] = [];

  for (const card of cards) {
    // Following a campaign is a team decision, independent of channel activity.
    if (card.boardStatus === 'COLD') {
      holdCards.push(card);
      continue;
    }
    const read = getGrowthRead(card);
    switch (read.decision) {
      case 'PUSH': pushCards.push(card); break;
      case 'FIX': fixCards.push(card); break;
      case 'HOLD': holdCards.push(card); break;
    }
  }

  // Within each section, sort by priority then by views (highest first)
  const sortByPriorityAndViews = (a: CardData, b: CardData) => {
    if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
    return (b.views7Delta ?? 0) - (a.views7Delta ?? 0);
  };
  pushCards.sort(sortByPriorityAndViews);
  fixCards.sort(sortByPriorityAndViews);
  buildCards.sort(sortByPriorityAndViews);
  holdCards.sort(sortByPriorityAndViews);

  // ─── Behaviour view with Spotify-style sidebar ──────────────────
  const behaviourCard = behaviourSlug
    ? cards.find((c) => c.slug === behaviourSlug) ?? available.find((a) => a.slug === behaviourSlug)
    : null;
  if (behaviourSlug && behaviourCard) {
    // Membership comes from this workspace's full roster, independently of pins.
    const sidebarCampaigns = behaviourRoster<{ slug: string; name: string; thumbnail?: string | null; boardStatus?: string }>([...cards, ...available]);

    const partner = searchParams.get('partner') === 'youtube-uk';
    return (
      <BehaviourFrame artists={sidebarCampaigns} current={behaviourSlug} onPick={openBehaviour}
        back={partner ? '/youtube-uk' : `/campaigns${mq}`} backLabel={partner ? 'YouTube UK Watcher' : 'Active Campaigns'}>
        <CampaignBehaviour key={behaviourSlug} slug={behaviourSlug} artistName={behaviourCard.name} />
      </BehaviourFrame>
    );
  }

  return (
    <>
      <div className="mb-8">
        {!showAdd ? (
          <button type="button" className="btn solid" onClick={() => setShowAdd(true)}>+ Add campaign</button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="pick max-sm:w-full"
              aria-label="Artist to add"
              defaultValue=""
              onChange={(e) => { if (e.target.value) handlePin(e.target.value); }}
              disabled={pinning}
            >
              <option value="" disabled>
                {available.length === 0 ? 'All artists already added' : 'Choose an artist'}
              </option>
              {available.map((a) => (
                <option key={a.slug} value={a.slug}>{a.name}</option>
              ))}
            </select>
            <button type="button" className="btn" onClick={() => setShowAdd(false)}>Cancel</button>
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="py-10">
          <div className="bigtype text-[2.6rem] leading-none mb-2">No campaigns yet</div>
          <div className="text-[16px] font-medium">Add an artist to start following their campaign.</div>
        </div>
      ) : (
        <div className="space-y-14">
          {/* ─── PUSH — Strong performance, ready to scale ──────────── */}
          {pushCards.length > 0 && (
            <div>
              <DecisionSectionHeader decision="PUSH" subtitle="Working. Do more of it." count={pushCards.length} />
              <SectionIssueNote cards={pushCards} />
              <div className="space-y-6">
                {pushCards.map((card) => (
                  <DecisionCard
                    key={card.slug}
                    card={card}
                    api={labelApi}
                    onUnpin={handleUnpin}
                    onNotesChange={handleNotesChange}
                    onViewBehaviour={openBehaviour}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ─── FIX — High reach, weak conversion ──────────────────── */}
          {fixCards.length > 0 && (
            <div>
              <DecisionSectionHeader decision="FIX" subtitle="Lots of views, few new subscribers" count={fixCards.length} />
              <SectionIssueNote cards={fixCards} />
              <div className="space-y-6">
                {fixCards.map((card) => (
                  <DecisionCard
                    key={card.slug}
                    card={card}
                    api={labelApi}
                    onUnpin={handleUnpin}
                    onNotesChange={handleNotesChange}
                    onViewBehaviour={openBehaviour}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ─── BUILD — Early signal or underfed ───────────────────── */}
          {buildCards.length > 0 && (
            <div>
              <DecisionSectionHeader decision="BUILD" subtitle="Early days, or not enough going out" count={buildCards.length} />
              <SectionIssueNote cards={buildCards} />
              <div className="space-y-6">
                {buildCards.map((card) => (
                  <DecisionCard
                    key={card.slug}
                    card={card}
                    api={labelApi}
                    onUnpin={handleUnpin}
                    onNotesChange={handleNotesChange}
                    onViewBehaviour={openBehaviour}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ─── HOLD — No clear signal or inactive ─────────────────── */}
          {holdCards.length > 0 && (
            <div>
              <DecisionSectionHeader decision="HOLD" subtitle="No clear signal yet, or not much posted lately." count={holdCards.length} />
              <div className="space-y-6">
                {holdCards.map((card) => (
                  <DecisionCard
                    key={card.slug}
                    card={card}
                    api={labelApi}
                    onUnpin={handleUnpin}
                    onNotesChange={handleNotesChange}
                    onViewBehaviour={openBehaviour}
                  />
                ))}
              </div>
            </div>
          )}

        </div>
      )}
    </>
  );
}
