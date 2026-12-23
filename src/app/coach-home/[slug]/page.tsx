import ArtistCoach from '@/components/ArtistCoach';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <ArtistCoach slug={(await params).slug} />;
}
