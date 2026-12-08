import Link from 'next/link';
import { labelsForDirectory } from '@/lib/labels';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { getGeographicMarketId, labelsDirectoryHref, MARKETS } from '@/lib/market';

export const metadata = { title: 'Label Workspaces — VMG YouTube' };

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ market?: string | string[] }> }) {
  const query = await searchParams;
  const market = getGeographicMarketId(Array.isArray(query.market) ? query.market[0] : query.market);
  const suffix = market ? `?market=${market}` : '';
  const labels = labelsForDirectory(market);
  const workspace = market ? MARKETS[market].orgName : 'VMG · Label workspaces';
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
        <PageTitle title="Labels" lede="Dedicated YouTube workspaces for label partners. Choose a label to view its roster, campaigns, plans and deep dives." />
        {labels.length === 0 && market && <p className="rounded-card border border-line bg-surface p-5 text-body text-secondary">
          No label workspaces are configured for {MARKETS[market].name}.
        </p>}
        {labels.length > 0 && <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {labels.map(label => (
            <a key={label.slug} href={`/labels/${label.slug}`} className="flex items-center gap-5 rounded-lg border border-line bg-surface p-6 text-ink no-underline hover:border-ink/40 transition-colors">
              {label.logo && <img src={label.logo} alt="" width={60} height={60} className="h-14 w-14 object-contain shrink-0" />}
              <div className="min-w-0">
                <h2 className="font-bold text-xl">{label.name}</h2>
                <p className="text-sm text-muted mt-1">Open YouTube workspace →</p>
              </div>
            </a>
          ))}
        </div>}
        {market && <Link href="/labels" className="inline-block mt-5 font-semibold text-electric underline">Browse all labels</Link>}
      </div>
    </main>
  );
}
