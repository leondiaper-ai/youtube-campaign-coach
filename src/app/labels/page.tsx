import Link from 'next/link';
import { labelsForDirectory } from '@/lib/labels';
import { glow } from '@/components/ui/glows';
import '@/components/board.css';
import '@/components/briefing.css';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { getGeographicMarketId, labelsDirectoryHref, MARKETS } from '@/lib/market';

export const metadata = { title: 'Label Workspaces — VMG YouTube' };

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ market?: string | string[] }> }) {
  const query = await searchParams;
  const market = getGeographicMarketId(Array.isArray(query.market) ? query.market[0] : query.market);
  const suffix = market ? `?market=${market}` : '';
  const labels = labelsForDirectory(market);
  const workspace = market ? MARKETS[market].orgName : undefined;
  return (
    <main className="min-h-screen bg-paper text-ink">
      <AppHeader workspace={workspace} nav={[
        { href: `/growth${suffix}`, label: 'Channel Health' },
        { href: `/campaigns${suffix}`, label: 'Active Campaigns' },
        { href: `/coach${suffix}`, label: 'Coach' },
        { href: `/teams${suffix}`, label: 'Workspaces' },
        { href: market ? labelsDirectoryHref(market) : '/labels', label: 'Labels' },
        { href: `/resources${suffix}`, label: 'Resources' },
      ]} />
      <div className="max-w-[1180px] mx-auto px-6 pb-16">
        <PageTitle title="Labels" lede="Each label has its own channels, campaigns and plans. Pick one to open it." />
        {labels.length === 0 && market && <p className="text-[17px] font-semibold">No labels are set up for {MARKETS[market].name} yet.</p>}
        {labels.length > 0 && <div className="ways">
          {labels.map((label, i) => (
            <a key={label.slug} href={`/labels/${label.slug}`} className="way night" style={glow(i)}>
              <h3 className="bigtype">{label.name}</h3>
              <div className="foot">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {label.logo ? <img src={label.logo} alt="" width={76} height={76} className="plate" /> : <span />}
                <span className="go">Open</span>
              </div>
            </a>
          ))}
        </div>}
        {market && <Link href="/labels" className="btn mt-6">See every label</Link>}
      </div>
    </main>
  );
}
