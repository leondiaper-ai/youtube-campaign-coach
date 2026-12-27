'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { snapshotParts, snapshotPlan, type SnapshotInput } from '@/lib/channelSnapshot';
import './board.css';

/** Where a page's snapshots get their plan written. Without it, as on the pages we send to YouTube, a snapshot is just the figures and a next step. */
const PlanUrl = createContext<string | null>(null);
export const SnapshotPlans = ({ url, children }: { url?: string | null; children: ReactNode }) => <PlanUrl.Provider value={url ?? null}>{children}</PlanUrl.Provider>;

type Plan = { text: string; check: string[] };

/** One button for a quick channel snapshot, the same everywhere. It shows what you're about to send, then shares or copies it. */
export default function ShareSnapshot({ snapshot, slug, className = 'btn' }: { snapshot: SnapshotInput; slug: string; className?: string }) {
  const url = useContext(PlanUrl);
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<Plan | 'writing' | null>(null);
  const [said, setSaid] = useState('');
  const [phone, setPhone] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);

  const { figures, next } = snapshotParts(snapshot), writing = plan === 'writing', written = writing ? null : plan;
  const text = `${figures}\n\n${written?.text ?? next}`;

  async function write() {
    setPhone(!!navigator.share && window.matchMedia('(pointer:coarse)').matches); setOpen(true);
    if (!url || plan) return;
    setPlan('writing');
    try {
      const res = await fetch(`${url}&artist=${encodeURIComponent(slug)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ job: 'snapshot' }), signal: AbortSignal.timeout(30_000) });
      const data = await res.json(), told = res.ok && data.answer ? snapshotPlan(data.answer) : null;
      setPlan(told ? { text: told, check: data.check ?? [] } : null);
    } catch { setPlan(null); }
  }
  const copy = () => navigator.clipboard.writeText(text).then(() => 'Copied', () => 'Couldn’t copy it. Try again.').then(words => { setSaid(words); window.setTimeout(() => setSaid(''), 2200); });
  const share = () => navigator.share({ title: `${snapshot.name} on YouTube`, text }).catch((error: Error) => { if (error.name !== 'AbortError') void copy(); });

  // It can sit inside a row that opens when you tap it.
  return <span className="contents" onClick={event => event.stopPropagation()}>
    <button type="button" className={className} onClick={() => void write()}>Share snapshot</button>
    {open && <dialog ref={ref} className="sheet slim" aria-label={`Channel snapshot for ${snapshot.name}`} onClose={() => { setOpen(false); setSaid(''); }} onClick={event => { if (event.target === ref.current) ref.current?.close(); }}>
      <button type="button" className="shut" onClick={() => ref.current?.close()} aria-label="Close">×</button>
      <div className="head"><h2 className="bigtype">{snapshot.name}</h2><p>{writing ? 'Channel snapshot. Writing the plan…' : 'Channel snapshot, ready to send.'}</p></div>
      <div className="main">
        <pre className="m-0 whitespace-pre-wrap text-[16px] leading-[1.55]" style={{ fontFamily: 'inherit' }} aria-live="polite">{writing ? `${figures}\n\nReading the channel and writing a plan…` : text}</pre>
        <div className="flex flex-wrap gap-2 mt-6">
          {phone && <button type="button" className="btn solid" disabled={writing} onClick={share}>Share</button>}
          <button type="button" className={phone ? 'btn' : 'btn solid'} disabled={writing} onClick={copy}><span aria-live="polite">{said || 'Copy'}</span></button>
        </div>
        {written && <p className="m-0 mt-4 text-[14px] text-[#5d574e]">{written.check.length ? `Check ${written.check.join(', ')} before you send it. ` : ''}A little help from AI. Double check it before you share.</p>}
      </div>
    </dialog>}
  </span>;
}
