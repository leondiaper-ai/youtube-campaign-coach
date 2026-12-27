import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { MARKETS } from '@/lib/market';

export const metadata = {
  title: 'Resources — YouTube Campaign System',
  description: 'Campaigns and artist intelligence for Virgin Music on YouTube.',
};

export default async function ResourcesPage({ searchParams }: { searchParams: Promise<{ market?: string }> }) {
  const query = await searchParams;
  const market = query.market && MARKETS[query.market] ? query.market : 'uk';
  const suffix = `?market=${market}`;
  return (
    <main className="min-h-screen bg-paper text-ink">
      <AppHeader
        nav={[
          { href: `/growth${suffix}`, label: 'Channel Health' },
          { href: `/campaigns${suffix}`, label: 'Active Campaigns' },
          { href: `/coach${suffix}`, label: 'Coach' },
          { href: `/teams${suffix}`, label: 'Workspaces' },
          { href: `/resources${suffix}`, label: 'Resources' },
        ]}
        workspace={MARKETS[market].orgName}
      />

      <div className="max-w-[1180px] mx-auto px-6">
        <PageTitle
          title="Resources"
          lede="Campaigns, artist intelligence and the method behind the numbers, in one place."
        />

        {/* ── The hub ──────────────────────────────────────────────────
            With the file list gone this page is one door, and the hub is
            what is behind it: campaigns and artist intelligence as they
            stand today rather than as they stood on the day a deck was
            exported. */}
        <a href="/intelligence" className="flex min-h-[240px] flex-col items-start rounded-card bg-[#111] p-6 sm:p-8 mb-10 text-[#f6efe0] no-underline">
          <h2 className="bigtype m-0 text-[clamp(2.6rem,7vw,4.6rem)] leading-[.88] text-balance">The YouTube Hub</h2>
          <p className="mt-3 mb-6 max-w-[46ch] text-bodyLg font-medium text-[#b9b3a6]">Every live campaign, and what we’ve learned about each artist.</p>
          <span className="mt-auto inline-flex min-h-[48px] items-center rounded-full bg-[#f6efe0] px-6 text-[15px] font-bold text-[#111]">Open the hub</span>
        </a>

        {/* ─── The list is gone, deliberately ──────────────────────────
            Twenty-five decks, reports and downloads across five headings
            used to sit here. The hub above carries the same work as a
            live index, so the list was a second, ageing description of
            it — and the failure mode of two descriptions is that nobody
            can tell which is current.

            Nothing is deleted: RESOURCE_GROUPS still holds every item in
            src/lib/resources.ts, and every file is still at its own URL.
            Restoring the list is re-adding the map that used to be here.
            If a deck needs linking in the meantime, it belongs on the
            hub. */}

        <p className="mb-12 text-[16px] font-semibold"><a href="/usage" className="inline-block py-3 underline underline-offset-4">See what gets used</a></p>
      </div>
    </main>
  );
}
