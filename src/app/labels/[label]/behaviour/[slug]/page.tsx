import { AppHeader } from '@/components/ui/AppHeader';
import { BehaviourFrame } from '@/components/BehaviourFrame';
import { notFound } from 'next/navigation';
import CampaignBehaviour from '@/components/CampaignBehaviour';
import ChannelAuditButton from '@/components/ChannelAuditButton';
import { getLabelWorkspace } from '@/lib/labels';
import { getArtistsForMarket } from '@/lib/marketScope';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Channel Behaviour — Label Watcher', robots: { index: false, follow: false } };

export default async function LabelBehaviourPage({ params }: { params: Promise<{ label: string; slug: string }> }) {
  const { label: labelSlug, slug } = await params;
  const label = getLabelWorkspace(labelSlug);
  if (!label || label.slug !== labelSlug) notFound();
  const artists = (await getArtistsForMarket(label.workspaceId)).sort((a, b) => a.name.localeCompare(b.name));
  const artist = artists.find(a => a.slug === slug);
  if (!artist) notFound();
  const home = '/labels/' + label.slug;
  return <div className="min-h-screen bg-paper text-ink">
    <AppHeader workspace={label.name} nav={[]} />
    <div className="max-w-[1180px] mx-auto px-6 pb-16">
      <BehaviourFrame artists={artists.map(a => ({ slug: a.slug, name: a.name }))} current={artist.slug} to={home + '/behaviour/'} back={home} backLabel="Channel Health"
        actions={<ChannelAuditButton slug={artist.slug} name={artist.name} />}>
        <CampaignBehaviour key={artist.slug} slug={artist.slug} artistName={artist.name} />
      </BehaviourFrame>
    </div>
  </div>;
}
