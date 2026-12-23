import { notFound } from 'next/navigation';
import GrowthPage from '@/app/growth/page';
import { getLabelWorkspace } from '@/lib/labels';
export const revalidate = 600;
export async function generateMetadata({ params }: { params: Promise<{ label: string }> }) {
  const { label: labelSlug } = await params;
  const label = getLabelWorkspace(labelSlug);
  return { title: label ? `${label.name} — YouTube Watcher` : 'Label Watcher', robots: { index: false, follow: false } };
}
export default async function LabelPage({ params }: { params: Promise<{ label: string }> }) {
  const { label: labelSlug } = await params;
  const label = getLabelWorkspace(labelSlug);
  if (!label || label.slug !== labelSlug) notFound();
  return GrowthPage({ searchParams: Promise.resolve({ market: label.workspaceId }) });
}
