'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Board } from '@/lib/usageBoard';

const pct = (x: number | null) => x === null ? '–' : `${x}%`;
/** One change at a time, and whether the number moved. */
export default function Changes({ tools, changes }: { tools: { id: string; name: string }[]; changes: Board['changes'] }) {
  const router = useRouter(), [tool, setTool] = useState(tools[0].id), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function send(body: object) {
    setBusy(true); setError('');
    const ok = await fetch('/api/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.ok).catch(() => false);
    setBusy(false); if (ok) { setText(''); router.refresh(); } else setError('That didn’t save. Try again.');
  }
  return <section className="mt-12">
    <h2 className="bigtype m-0 text-[clamp(2rem,8vw,2.8rem)] leading-none">Did it work?</h2>
    <p className="mt-3 mb-4 text-[16px] text-[#d6cfc0]">Change one thing at a time and note it here. You’ll see the number for the week before and the week after.</p>
    <form className="grid gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); void send({ tool, change: text }); }}>
      <div className="flex flex-wrap gap-2">{tools.map(t => <button key={t.id} type="button" aria-pressed={tool === t.id} onClick={() => setTool(t.id)} className={`min-h-[44px] px-4 rounded-full text-[15px] font-bold ${tool === t.id ? 'bg-[#f6efe0] text-[#111]' : 'shadow-[inset_0_0_0_2px_#ffffff44]'}`}>{t.name}</button>)}</div>
      <div className="flex gap-2"><input value={text} onChange={e => setText(e.target.value)} maxLength={140} aria-label="What did you change?" placeholder="What did you change?" className="min-w-0 flex-1 min-h-[52px] rounded-full px-5 bg-[#f6efe0] text-[#111] text-[16px] font-semibold placeholder:text-[#6a645b]" /><button disabled={busy || !text.trim()} className="min-h-[52px] px-6 rounded-full bg-[#ff5a4f] text-[#111] font-bold disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button></div>
      {error && <p role="alert" className="m-0 font-semibold text-[#ffb59f]">{error}</p>}
    </form>
    <ul className="list-none p-0 mt-5">{changes.map(c => <li key={c.at} className="border-t border-white/15 py-4">
      <p className="m-0 text-[17px] font-bold">{c.text}</p>
      <p className="m-0 mt-1 text-[15px] text-[#d6cfc0]">{c.name}, {new Date(c.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' })}. {c.since < 1 ? 'Check back tomorrow.' : !c.sure ? `${pct(c.before)} before, ${pct(c.after)} since. Too few people to trust yet.` : `${pct(c.before)} before, ${pct(c.after)} in the ${c.since === 7 ? 'week' : c.since === 1 ? 'day' : `${c.since} days`} after. ${c.after! > c.before! + 2 ? 'Keep it.' : c.after! < c.before! - 2 ? 'It went down. Think about undoing it.' : 'No real difference.'}`}</p>
      <button type="button" disabled={busy} onClick={() => void send({ drop: c.at })} className="min-h-[36px] text-[14px] underline underline-offset-4 text-[#a9a294]">Remove</button>
    </li>)}</ul>
  </section>;
}
