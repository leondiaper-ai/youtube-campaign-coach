import { cookies } from 'next/headers';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { getLabelWorkspace } from '@/lib/labels';
import { keeps, readLock, redis, signedIn } from '@/lib/siteLock';
import { DAY_KEY, totals, type Row } from '@/lib/usage';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'What gets used' };

function Table({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  const most = Math.max(1, ...rows.map(r => r.week));
  return <section className="mb-10">
    <h2 className="bigtype m-0 mb-3 text-[clamp(1.8rem,6vw,2.4rem)] leading-none">{title}</h2>
    <table className="w-full border-collapse text-[16px]">
      <thead><tr className="text-left text-[14px] text-[#5d574e]"><th className="font-semibold py-2">Part</th><th className="font-semibold py-2 pl-3 text-right">Last 7 days</th><th className="font-semibold py-2 pl-3 text-right">Last 30</th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.name} className="border-t border-black/10">
        <th scope="row" className="py-3 text-left font-semibold">{r.name}<span aria-hidden className="block mt-1.5 h-[5px] rounded-full bg-[#1f5c49]" style={{ width: `${Math.round(r.week / most * 100)}%` }} /></th>
        <td className="py-3 pl-3 text-right tabular-nums font-bold align-top">{r.week}{r.before > 0 && <span className="block text-[14px] font-medium text-[#5d574e]">{r.before} the week before</span>}</td>
        <td className="py-3 pl-3 text-right tabular-nums align-top">{r.month}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}

export default async function UsagePage() {
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
  const [kept, lock, jar] = await Promise.all([redis<string[]>(days.map(d => ['HGETALL', DAY_KEY(d)])).catch(() => null), readLock().catch(() => null), cookies()]);
  const counts = (kept ?? []).map(flat => { const day: Record<string, number> = {}; for (let i = 0; flat && i < flat.length; i += 2) day[flat[i]] = Number(flat[i + 1]) || 0; return day; });
  const me = { cookies: jar } as unknown as Parameters<typeof signedIn>[0];
  // Which label opens its pages, and how often, is only for the team.
  const team = !!lock && ((lock.on && await signedIn(me, lock)) || await keeps(me, lock));
  const parts = totals(counts, k => /^(label|deck):/.test(k) ? null : k), decks = totals(counts, k => k.startsWith('deck:') ? k.slice(5) : null);
  const labels = totals(counts, k => !k.startsWith('label:') ? null : team ? getLabelWorkspace(k.slice(6))?.name ?? null : 'All label workspaces');
  return <main className="min-h-screen bg-paper text-ink">
    <AppHeader nav={[{ href: '/growth', label: 'Channel Health' }, { href: '/campaigns', label: 'Active Campaigns' }, { href: '/coach', label: 'Coach' }, { href: '/teams', label: 'Workspaces' }, { href: '/resources', label: 'Resources' }]} />
    <div className="max-w-[760px] mx-auto px-6 pb-16">
      <PageTitle title="What gets used" lede="How many times each part has been opened. Counts only: never who, or which artist." />
      {!kept ? <p className="text-[17px]">The counts won’t load right now. Try again in a minute.</p>
        : !parts.length && !decks.length && !labels.length ? <p className="text-[17px]">Nothing counted yet. It starts with the next page someone opens.</p>
        : <><Table title="The tools" rows={parts} /><Table title="Labels" rows={labels} /><Table title="Deep dives" rows={decks} />
          {!team && labels.length > 0 && <p className="text-[15px] text-[#5d574e]">Sign in to see each label on its own.</p>}</>}
    </div>
  </main>;
}
