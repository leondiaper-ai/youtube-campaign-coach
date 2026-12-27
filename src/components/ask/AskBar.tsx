'use client';

import { useRef, useState } from 'react';
import { pageLead } from '@/lib/ask/lead';
import './ask.css';

/** Paragraphs, and runs of lines that start with a dash as lists. */
function blocks(text: string): (string | string[])[] {
  const out: (string | string[])[] = [];
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const item = line.match(/^[-•*]\s+(.*)/)?.[1], last = out[out.length - 1];
    if (!item) out.push(line); else if (Array.isArray(last)) last.push(item); else out.push([item]);
  }
  return out;
}

/** Ask Claude about what's on this page. Only the team or label whose page it is sees it, never the page people are sent. */
export default function AskBar({ title, ideas, url, slim }: { title: string; ideas: string[]; url: string; /** On a page that has a job of its own: smaller, and the ideas stay on one line on a phone. */ slim?: boolean }) {
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<{ asked: string; answer?: string; check?: string[]; error?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const latest = useRef(0);
  const busy = !!state && !state.answer && !state.error;

  async function ask(text: string) {
    const asked = text.trim();
    if (!asked || busy) return;
    const turn = ++latest.current;
    setQuestion(asked); setCopied(false); setState({ asked });
    try {
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: asked, lead: pageLead() }),
      });
      const data = await res.json().catch(() => ({}));
      if (turn === latest.current) setState(res.status === 401 ? { asked, error: 'You’ve been signed out. Refresh the page to sign in again.' } : res.ok && data.answer ? { asked, answer: data.answer, check: data.check } : { asked, error: data.error ?? 'That didn’t work. Try again in a minute.' });
    } catch { if (turn === latest.current) setState({ asked, error: 'That didn’t work. Check your connection and try again.' }); }
  }

  return <section className={slim ? 'ask slim' : 'ask'} aria-labelledby="ask">
    <h2 id="ask">{title}</h2>
    <form onSubmit={event => { event.preventDefault(); void ask(question); }}>
      <input value={question} onChange={event => setQuestion(event.target.value)} maxLength={400} aria-label={title} placeholder="Type a question" enterKeyHint="send" />
      <button type="submit" disabled={busy || !question.trim()}>{busy ? 'Thinking…' : 'Ask'}</button>
    </form>
    {!state && <ul>{ideas.map(idea => <li key={idea}><button type="button" onClick={() => void ask(idea)}>{idea}</button></li>)}</ul>}
    <div aria-live="polite">
      {busy && <p className="wait">Reading the figures…</p>}
      {state?.error && <p className="wait">{state.error}</p>}
      {state?.answer && <div className="answer">
        <p className="q">{state.asked}</p>
        <div className="a">{blocks(state.answer).map((block, i) => Array.isArray(block) ? <ul key={i}>{block.map((line, n) => <li key={n}>{line}</li>)}</ul> : <p key={i}>{block}</p>)}</div>
        {!!state.check?.length && <p className="fine">Check before you use: {state.check.join(', ')}. {state.check.length === 1 ? 'It isn’t one of our figures' : 'They aren’t our figures'}.</p>}
        <div className="act2">
          <button type="button" onClick={() => void navigator.clipboard.writeText(state.answer!).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy'}</button>
          <button type="button" onClick={() => { setState(null); setQuestion(''); }}>Ask something else</button>
          <span>A little help from AI. Double check it before you share.</span>
        </div>
      </div>}
    </div>
  </section>;
}
