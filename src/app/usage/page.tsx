import { cookies } from 'next/headers';
import { getLabelWorkspace } from '@/lib/labels';
import { OWNER_COOKIE, totals, type Row } from '@/lib/usage';
import { ENOUGH, readBoard, TOOLS, type Board } from '@/lib/usageBoard';
import { isUsageOwner } from '@/lib/usageOwner';
import Changes from './Changes';
import Knock from './Knock';

export const dynamic = 'force-dynamic';
// The same as a page that isn't there.
export const metadata = { title: 'Page not found' };

const TOOL: Record<string, string> = { ...Object.fromEntries(TOOLS.map(t => [t.id, t.name])), rest: 'Everything else' };
const H2 = ({ children }: { children: string }) => <h2 className="bigtype m-0 mt-12 text-[clamp(2rem,8vw,2.8rem)] leading-none">{children}</h2>;

function Card({ c }: { c: Board['cards'][number] }) {
  const { t, week } = c, enough = week[t.from] >= ENOUGH, most = Math.max(1, ...week), moved = c.rate !== null && c.was !== null && c.before[t.from] >= ENOUGH && enough ? c.rate - c.was : null;
  return <section className="rounded-[28px] p-5 sm:p-7 text-[#111]" style={{ background: `radial-gradient(120% 120% at 0% 0%, ${t.c[1]}, ${t.c[0]})` }}>
    <div className="flex items-baseline justify-between gap-3"><h2 className="bigtype m-0 text-[30px] leading-none">{t.name}</h2><a href={t.href} className="text-[15px] font-bold underline underline-offset-4 py-2">Open</a></div>
    <p className="m-0 mt-4 flex items-end gap-3"><b className="bigtype text-[clamp(5rem,24vw,8rem)] leading-[.8]">{c.rate === null ? '–' : `${c.rate}%`}</b>{moved !== null && <span className="pb-1 text-[16px] font-bold">{moved > 0 ? `up from ${c.was}%` : moved < 0 ? `down from ${c.was}%` : 'same as last week'}</span>}</p>
    <p className="m-0 mt-3 text-[17px] font-semibold leading-snug">{t.says}, last 7 days{c.rate !== null && !enough ? `. Only ${week[t.from]} so far, so don’t read much into it` : ''}</p>
    <ul className="list-none p-0 m-0 mt-5 grid gap-2.5">{t.steps.map((s, i) => <li key={s.label} className="text-[16px] font-semibold"><span className="flex justify-between gap-3"><span>{s.label}</span><b className="tabular-nums">{week[i].toLocaleString('en-GB')}</b></span><span aria-hidden className="block mt-1 h-[8px] rounded-full bg-black/10"><span className="block h-full rounded-full bg-[#111]" style={{ width: `${Math.round(week[i] / most * 100)}%` }} /></span></li>)}</ul>
    {c.back && c.back.last > 0 && <p className="m-0 mt-4 text-[16px] font-semibold">{c.back.again} of last week’s {c.back.last} {c.back.last === 1 ? 'person' : 'people'} came back</p>}
    <p className="m-0 mt-5 pt-4 border-t border-black/20 text-[16px] font-semibold leading-snug">{c.stuck ? <><b>Fix this first: </b>{t.fix[c.stuck.at]} {c.stuck.lost}% stop there.</> : `Too early to say what to fix. It needs about ${ENOUGH} ${t.unit} in a week.`}</p>
  </section>;
}

function Opened({ title, rows }: { title: string; rows: Row[] }) {
  return rows.length ? <><h3 className="bigtype m-0 mt-7 mb-1 text-[24px]">{title}</h3><ul className="list-none p-0 m-0">{rows.map(r => <li key={r.name} className="flex justify-between gap-4 border-t border-white/15 py-3 text-[16px]"><span className="font-semibold">{r.name}</span><span className="tabular-nums text-right"><b>{r.week}</b><span className="text-[#a9a294]"> this week, {r.month} in 30 days</span></span></li>)}</ul></> : null;
}

export default async function UsagePage() {
  if (!isUsageOwner((await cookies()).get(OWNER_COOKIE)?.value)) return <Knock />;
  const b = await readBoard().catch(() => null);
  const shell = (x: React.ReactNode) => <main className="min-h-screen text-[#f6efe0] px-5 sm:px-10 pt-10 pb-16" style={{ background: 'radial-gradient(90% 700px at 100% 0%, #5a1d12, #111 70%)' }}><div className="max-w-[1100px] mx-auto"><h1 className="bigtype m-0 text-[clamp(3.4rem,15vw,7rem)] leading-[.86]">How it’s going.</h1>{x}</div></main>;
  if (!b) return shell(<p className="mt-5 text-[17px]">The counts won’t load right now. Try again in a minute.</p>);
  const parts = totals(b.days, k => /^(label|deck|step|broke|load|slow|bloom):/.test(k) ? null : k), decks = totals(b.days, k => k.startsWith('deck:') ? k.slice(5) : null), labels = totals(b.days, k => k.startsWith('label:') ? getLabelWorkspace(k.slice(6))?.name ?? null : null);
  return shell(<>
    <p className="mt-4 mb-8 text-[17px] font-medium text-[#e4dccb] max-w-[46ch]">One number for each tool: how often it does its job. Only you can see this page, and your own visits aren’t counted.</p>
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 items-start">{b.cards.map(c => <Card key={c.t.id} c={c} />)}</div>
    <div className="max-w-[680px]">
      <H2>Anything broken?</H2>
      {b.broke.length ? <ul className="list-none p-0 mt-4">{b.broke.slice(0, 12).map(x => <li key={`${x.tool}${x.part}`} className="flex justify-between gap-4 border-t border-white/15 py-3 text-[16px]"><span><b>{TOOL[x.tool] ?? x.tool}</b><span className="block text-[#d6cfc0] break-words">{x.part}</span></span><span className="tabular-nums text-right"><b>{x.n}</b> this week<span className="block text-[#d6cfc0]">{x.today} today</span></span></li>)}</ul> : <p className="mt-4 text-[17px]">Nothing’s broken in the last 7 days that we’ve caught.</p>}
      <H2>Anything slow?</H2>
      {b.speed.length ? <ul className="list-none p-0 mt-4">{b.speed.map(s => <li key={s.tool} className="flex justify-between gap-4 border-t border-white/15 py-3 text-[16px]"><b>{TOOL[s.tool] ?? s.tool}</b><span>{s.all < ENOUGH ? `Only ${s.all} so far` : s.slow ? `${s.slow}% took over 4 seconds` : 'Quick'}</span></li>)}</ul> : <p className="mt-4 text-[17px]">Nothing timed yet.</p>}
      <p className="mt-3 text-[15px] text-[#a9a294]">Speed is timed on Watcher, Coach and the pages around them. Channel Surf, Brain Cook and Bloom aren’t timed.</p>
      <Changes tools={TOOLS.map(t => ({ id: t.id, name: t.name }))} changes={b.changes} />
      <details className="mt-12 border-t border-white/15"><summary className="min-h-[56px] flex items-center cursor-pointer text-[17px] font-bold">Every page, label and deck</summary><Opened title="Pages" rows={parts} /><Opened title="Labels" rows={labels} /><Opened title="Deep dive decks" rows={decks} /></details>
      <p className="mt-10 text-[15px] text-[#a9a294]">“People” is a close guess: someone who changes phone or wifi can count twice. Steps for Watcher, Coach and Bloom started on 1 January 2027.</p>
    </div>
  </>);
}
