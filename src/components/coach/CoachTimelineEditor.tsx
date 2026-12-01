'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import DeleteCampaignButton from './DeleteCampaignButton';
import type { ChannelContext } from '@/lib/planEngine';

type Props = {
  slug: string;
  artist: string;
  campaignName: string;
  timeline: string;
  channelCtx: ChannelContext | null;
  campaignStartDate?: string;
  trackingStartDate?: string | null;
  market?: string;
};

export default function CoachTimelineEditor(props: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(props.timeline);
  const [start, setStart] = useState(props.trackingStartDate ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timelineChanged = draft.trim() !== props.timeline.trim();
  const startChanged = start !== (props.trackingStartDate ?? '');
  const changed = timelineChanged || startChanged;

  async function save() {
    if (!changed || saving) return;
    setSaving(true);
    setError(null);
    try {
      const uploadWindow = startChanged ? { trackingStartDate: start || null } : {};
      const res = await fetch('/api/coach', {
        method: timelineChanged ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(timelineChanged ? {
          artist: props.artist, timeline: draft.trim(), channelCtx: props.channelCtx,
          customSlug: props.slug, campaignName: props.campaignName,
          campaignStartDate: props.campaignStartDate ?? null, market: props.market,
          ...uploadWindow,
        } : { slug: props.slug, ...uploadWindow }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not save the timeline.');
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the timeline.');
    } finally { setSaving(false); }
  }

  return (
    <section className="mt-7 pt-4 border-t border-line">
      <div className="mb-3"><DeleteCampaignButton slug={props.slug} name={props.campaignName} labelled
        onDeleted={() => { router.push(`/coach${props.market && props.market !== 'uk' ? `?market=${props.market}` : ''}`); router.refresh(); }} /></div>
      <button type="button" aria-expanded={open} aria-controls="coach-timeline-editor"
        onClick={() => { setError(null); setDraft(props.timeline); setStart(props.trackingStartDate ?? ''); setOpen(!open); }}
        className="text-micro font-bold uppercase tracking-widest text-muted hover:text-ink">
        Adjust timeline {open ? '▾' : '▸'}
      </button>
      {open && (
        <form id="coach-timeline-editor" className="mt-3" onSubmit={e => { e.preventDefault(); void save(); }}>
          <div className="mb-4">
            <label htmlFor="coach-timeline-start" className="block text-meta font-semibold">Campaign tracking start (optional)</label>
            <input id="coach-timeline-start" type="date" value={start} disabled={saving}
              onChange={e => { setStart(e.target.value); setError(null); }}
              aria-describedby="coach-timeline-start-help"
              className="mt-1 rounded-control border border-line-strong bg-surface px-3 py-2 text-meta" />
            <p id="coach-timeline-start-help" className="mt-1 text-micro text-secondary">
              Include videos and Shorts published from this date. Leave blank to use the timeline and matched uploads.
            </p>
          </div>
          <label htmlFor="coach-timeline-text" className="sr-only">Campaign timeline</label>
          <textarea id="coach-timeline-text" value={draft} onChange={e => setDraft(e.target.value)}
            disabled={saving} rows={Math.max(6, draft.split('\n').length + 1)}
            className="w-full rounded-control border border-line-strong bg-surface p-3 text-meta text-ink font-mono leading-relaxed resize-y" />
          {error && <p role="alert" className="text-meta text-negative mt-2">{error}</p>}
          <div className="flex flex-wrap gap-3 mt-3">
            <button type="submit" disabled={!changed || saving}
              className="rounded-control bg-ink text-white px-4 py-2 text-meta font-semibold disabled:opacity-40">
              {saving ? 'Saving…' : timelineChanged ? 'Save & Regenerate' : 'Save'}
            </button>
            <button type="button" disabled={saving} onClick={() => setOpen(false)}
              className="rounded-control border border-line px-4 py-2 text-meta text-muted">Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
