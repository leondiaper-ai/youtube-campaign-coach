import Link from 'next/link';
import { notFound } from 'next/navigation';
import { glow } from '@/components/ui/glows';
import '@/components/board.css';
import '@/components/briefing.css';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { getLabelWorkspace } from '@/lib/labels';
import { getArtistsForMarket } from '@/lib/marketScope';
import { deepDiveFor } from '@/lib/deepDiveLink';
import { readAllLiveSnaps } from '@/lib/kvCache';

export const revalidate = 600;

export default async function LabelDeepDivesPage({
  params,
}: {
  params: Promise<{ label: string }>;
}) {
  const { label: slug } = await params;
  const label = getLabelWorkspace(slug);
  if (!label || label.showDeepDives === false) notFound();

  const artists = await getArtistsForMarket(label.workspaceId);
  const snaps = await readAllLiveSnaps(artists.flatMap(a => a.channelHandle ? [a.channelHandle] : []));
  const reports = artists
    .map(artist => ({ artist, report: deepDiveFor(artist.name) }))
    .filter((entry): entry is typeof entry & { report: NonNullable<typeof entry.report> } => entry.report !== null)
    .sort((a, b) => a.artist.name.localeCompare(b.artist.name));

  const mq = `?market=${label.workspaceId}`;
  return (
    <main className="min-h-screen bg-paper text-ink">
      <AppHeader workspace={label.name} nav={[
        { href: `/growth${mq}`, label: 'Channel Health' },
        { href: `/campaigns${mq}`, label: 'Active Campaigns' },
        { href: `/coach${mq}`, label: 'Coach' },
      ]} />
      <div className="max-w-[1180px] mx-auto px-6 pb-16">
        <PageTitle title="Deep dives" lede={reports.length ? 'A close look at one artist’s channel: what’s working, what’s missing and what to do next.' : 'There are no deep dives for these artists yet. They’ll show here when they’re ready.'} />
        <div className="ways">
          {reports.map(({ artist, report }, i) => {
            const face = artist.channelHandle && snaps.get(artist.channelHandle)?.thumbnail;
            return (
              <Link key={artist.slug} href={report.href} className="way night" style={glow(i)}>
                <div className="head">
                  <h3 className="bigtype">{artist.name}</h3>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {face && <img src={face} alt="" width={84} height={84} className="face" referrerPolicy="no-referrer" />}
                </div>
                <p>{report.title}</p>
                <div className="foot"><span className="text-[14px] font-semibold text-[#d6cfc0]">{report.updated ? `Updated ${report.updated}` : ''}</span><span className="go">Open</span></div>
              </Link>
            );
          })}
        </div>
      </div>
    </main>
  );
}
