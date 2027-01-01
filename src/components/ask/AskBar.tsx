'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { pageLead } from '@/lib/ask/lead';
import { angleOf } from '@/lib/ask/angles';
import type { Look } from '@/lib/ask/look';
import { neat, shape } from '@/lib/ask/shape';
import { fmtNum } from '@/lib/artists';
import './ask.css';

/** Ask Claude about what's on this page. Only the team or label whose page it is sees it, never the page people are sent. */
export default function AskBar({ title, ideas, url, slim, then }: { title: string; ideas: string[]; url: string; /** Offered once there's an answer to carry on from. */ then?: string; /** On a page that has a job of its own: smaller, and the ideas stay on one line on a phone. */ slim?: boolean }) {
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<{ asked: string; answer?: string; check?: string[]; error?: string; link?: { href: string; label: string; line: string }; look?: Look } | null>(null);
  const [copied, setCopied] = useState(false);
  const latest = useRef(0), box = useRef<HTMLElement>(null);
  // What they've had so far, so the next answer isn't the same one again.
  const [had, setHad] = useState<{ asked: string; told: string }[]>([]);
  const told = state?.answer ? shape(state.answer) : null;
  const busy = !!state && !state.answer && !state.error;

  async function ask(text: string) {
    const asked = text.trim();
    if (!asked || busy) return;
    const turn = ++latest.current;
    setQuestion(asked); setCopied(false); setState({ asked });
    try {
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: asked, lead: pageLead(), told: had.filter(h => h.asked !== asked).slice(-3).map(h => `${h.asked} ${h.told}`) }),
      });
      const data = await res.json().catch(() => ({}));
      if (turn === latest.current && res.ok && data.answer) setHad(all => [...all.filter(h => h.asked !== asked), { asked, told: String(data.answer) }]);
      if (turn === latest.current) setState(res.status === 401 ? { asked, error: 'You’ve been signed out. Refresh the page to sign in again.' } : res.ok && data.answer ? { asked, answer: data.answer, check: data.check, link: data.link, look: data.look } : { asked, error: data.error ?? 'That didn’t work. Try again in a minute.' });
    } catch { if (turn === latest.current) setState({ asked, error: 'That didn’t work. Check your connection and try again.' }); }
  }

  const left = state?.answer ? [...(then && state.asked !== then ? [then] : []), ...ideas.filter(idea => !had.some(h => h.asked === idea || (angleOf(idea) && angleOf(idea) === angleOf(h.asked))))] : state ? [] : ideas;

  return <section ref={box} className={slim ? 'ask slim' : 'ask'} aria-labelledby="ask">
    <h2 id="ask">{title}</h2>
    <form onSubmit={event => { event.preventDefault(); void ask(question); }}>
      <input value={question} onChange={event => setQuestion(event.target.value)} maxLength={400} aria-label={title} placeholder="Type a question" enterKeyHint="send" />
      <button type="submit" disabled={busy || !question.trim()}>{busy ? 'Thinking…' : 'Ask'}</button>
    </form>
    <div aria-live="polite">
      {busy && <p className="wait">Reading the figures…</p>}
      {state?.error && <p className="wait">{state.error}</p>}
      {state?.answer && told && <div className="answer">
        <p className="q">{state.asked}</p>
        {told.head && <h3 className="head">{told.head}</h3>}
        <div className="a">{told.body.map((block, i) => Array.isArray(block)
          ? <ol key={i}>{block.map((s, n) => <li key={n}>{s.name && <b>{s.name}</b>}{s.text}</li>)}</ol>
          : <p key={i}>{block}</p>)}</div>
        {!!state.check?.length && <p className="fine">Check before you use: {state.check.join(', ')}. {state.check.length === 1 ? 'It isn’t one of our figures' : 'They aren’t our figures'}.</p>}
        {!!(state.look?.videos.length || state.look?.artists.length) && <div className="see"><h4>Have a look</h4>
          {state.look.videos.length > 0 && <ul className="vids">{state.look.videos.map(v => <li key={v.id}><a href={v.short ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width={160} height={90} loading="lazy" />
            <span><b>{v.title}</b><small>{v.artist ? `${v.artist}, ` : ''}{fmtNum(v.views)} views <span aria-hidden="true">↗</span></small></span></a></li>)}</ul>}
          {state.look.artists.length > 0 && <ul className="who">{state.look.artists.map(a => <li key={a.href}><Link href={a.href}>{a.name} <span aria-hidden="true">→</span></Link></li>)}</ul>}
        </div>}
        {state.link && <div className="on"><p>{state.link.line}</p><Link href={state.link.href}>{state.link.label}</Link></div>}
        <div className="act2">
          <button type="button" onClick={() => void navigator.clipboard.writeText(neat(state.answer!)).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy'}</button>
          <span>A little help from AI. Double check it before you share.</span>
        </div>
      </div>}
    </div>
    {left.length > 0 && <ul aria-label={state ? 'Ask next' : undefined}>{left.map(idea => <li key={idea}><button type="button" onClick={() => { if (state) box.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); void ask(idea); }}>{idea}</button></li>)}</ul>}
  </section>;
}
