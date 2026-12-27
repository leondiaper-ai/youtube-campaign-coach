'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

export const call = async (body: object) => {
  try {
    const res = await fetch('/api/site-lock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), data = await res.json().catch(() => ({}));
    return { ok: res.ok, ...data } as { ok: boolean; error?: string; can?: boolean; keeper?: boolean };
  } catch { return { ok: false, error: 'That didn’t work. Check your connection and try again.' }; }
};

const field = 'w-full min-h-[56px] rounded-full px-6 bg-[#f6efe0] text-[#111] text-[17px] font-semibold placeholder:text-[#6a645b]';
const button = 'min-h-[52px] px-7 rounded-full bg-[#f6efe0] text-[#111] text-[16px] font-bold disabled:opacity-60';

export function Frame({ title, children }: { title: string; children: ReactNode }) {
  return <main className="min-h-screen flex items-center px-6 py-16 text-[#f6efe0]" style={{ background: 'radial-gradient(120% 80% at 100% 0%, #5a1d12, #111 60%)' }}>
    <div className="w-full max-w-[460px] mx-auto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/virgin-music-group.svg" width={71} height={47} alt="Virgin Music Group" className="h-[47px] w-auto mb-8" />
      <h1 className="bigtype m-0 text-[clamp(3rem,13vw,4.6rem)] leading-[.9]">{title}</h1>
      <div className="mt-5 grid gap-4 text-[17px] font-medium text-[#e4dccb]">{children}</div>
    </div>
  </main>;
}

const Wrong = ({ children }: { children?: string }) => children ? <p role="alert" className="m-0 font-semibold text-[#ffb59f]">{children}</p> : null;

export function SignIn({ to }: { to: string }) {
  const [password, setPassword] = useState(''), [error, setError] = useState<string>(), [busy, setBusy] = useState(false);
  async function go(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(undefined);
    const got = await call({ do: 'in', password });
    if (got.ok) window.location.assign(to); else { setError(got.error); setBusy(false); }
  }
  return <Frame title="Come on in.">
    <p className="m-0">This is the team’s site. Type the team password and you’ll stay signed in on this phone or computer for three months.</p>
    <form onSubmit={go} className="grid gap-3 justify-items-start">
      <input type="text" name="username" autoComplete="username" value="team" readOnly hidden />
      <input className={field} type="password" name="password" autoComplete="current-password" aria-label="Team password" placeholder="Team password" value={password} onChange={e => setPassword(e.target.value)} autoFocus />
      <Wrong>{error}</Wrong>
      <button className={button} disabled={busy || !password}>{busy ? 'Checking…' : 'Sign in'}</button>
    </form>
    <p className="m-0 text-[15px]">From a label or territory? Use the link you were sent instead.</p>
  </Frame>;
}

export function Choose({ on, chosen }: { on: boolean; chosen: boolean }) {
  const [state, setState] = useState<'looking' | 'no' | 'choose' | 'home' | 'done'>('looking'), [key, setKey] = useState(''), [first, setFirst] = useState(''), [again, setAgain] = useState('');
  const [error, setError] = useState<string>(), [busy, setBusy] = useState(false), [live, setLive] = useState(on), [show, setShow] = useState(false);
  useEffect(() => {
    // After the #, so it never reaches a log.
    const given = window.location.hash.slice(1); setKey(given);
    void call({ do: 'check', key: given }).then(got => { setState(!got.can ? 'no' : got.keeper && chosen ? 'home' : 'choose'); if (!got.can && got.error) setError(got.error); });
  }, [chosen]);
  async function save(event: FormEvent) {
    event.preventDefault(); setError(undefined);
    if (first !== again) return setError('Those two don’t match.');
    setBusy(true);
    const got = await call({ do: 'set', key, password: first }); setBusy(false);
    if (!got.ok) return setError(got.error);
    window.history.replaceState(null, '', window.location.pathname); setFirst(''); setAgain(''); setLive(true); setState('done');
  }
  async function flip() {
    setBusy(true); setError(undefined);
    const got = await call({ do: live ? 'off' : 'on' }); setBusy(false);
    if (got.ok) setLive(!live); else setError(got.error);
  }
  if (state === 'looking') return <Frame title="One sec…"><p className="m-0">Checking your link.</p></Frame>;
  if (state === 'no') return <Frame title="Not this link."><p className="m-0">{error ?? 'It’s been used, or it’s run out. Ask Claude for a new one.'}</p></Frame>;
  if (state === 'choose') return <Frame title="Choose the team password.">
    <p className="m-0">Once you save it, the main site asks everyone for it. Nobody can add, change or delete a campaign without it.</p>
    <p className="m-0">Label pages, territory boards, pages for YouTube, campaigns you’ve sent and every deck stay open as they are.</p>
    <form onSubmit={save} className="grid gap-3 justify-items-start">
      <input type="text" name="username" autoComplete="username" value="team" readOnly hidden />
      <input className={field} type={show ? 'text' : 'password'} autoComplete="new-password" aria-label="New password" placeholder="Three or four words is easiest" value={first} onChange={e => setFirst(e.target.value)} />
      <input className={field} type={show ? 'text' : 'password'} autoComplete="new-password" aria-label="New password again" placeholder="Same again" value={again} onChange={e => setAgain(e.target.value)} />
      <label className="flex items-center gap-2 text-[15px] min-h-[32px]"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} className="w-5 h-5" /> Show it</label>
      <Wrong>{error}</Wrong>
      <button className={button} disabled={busy || !first || !again}>{busy ? 'Saving…' : 'Save and turn the login on'}</button>
    </form>
  </Frame>;
  return <Frame title={state === 'done' ? 'The login’s on.' : live ? 'The login’s on.' : 'The login’s off.'}>
    <p className="m-0">{live ? 'Send the password to your team however you’d normally share one. You’re already signed in on this phone.' : 'Anyone with the main link can open the site and change things, as before.'}</p>
    <p className="m-0">Bookmark this page. It only works on this phone, and it’s where you change the password or turn the login {live ? 'off' : 'back on'}.</p>
    <Wrong>{error}</Wrong>
    <div className="flex flex-wrap gap-3">
      <a className={`${button} inline-flex items-center`} href="/growth">Open the site</a>
      <button className="min-h-[52px] px-6 rounded-full font-bold text-[16px] shadow-[inset_0_0_0_2px_#ffffff66]" onClick={() => { setError(undefined); setState('choose'); }}>Change the password</button>
      <button className="min-h-[52px] px-6 rounded-full font-bold text-[16px] shadow-[inset_0_0_0_2px_#ffffff66]" disabled={busy} onClick={() => void flip()}>{live ? 'Turn the login off' : 'Turn the login on'}</button>
    </div>
  </Frame>;
}
