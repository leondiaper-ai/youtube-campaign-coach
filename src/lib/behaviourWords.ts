import type { UploadFormat } from './formatClassifier';

/** What the channel behaviour page can fairly say about a stretch of uploads. */
export type KindRow = { format: UploadFormat; meta: { isLongform: boolean }; count: number; totalViews: number; avgViews: number };

const PLAIN: Partial<Record<UploadFormat, string>> = {
  omv: 'music videos', lyric: 'lyric videos', visualiser: 'visualisers', live: 'live videos', acoustic: 'acoustic versions', bts: 'behind the scenes videos',
  documentary: 'documentaries', interview: 'interviews', audio: 'audio uploads', tour: 'tour videos',
};

/** The kind of full video that does best. Nothing when there's only one kind to go on: that isn't a winner, it's all there was. */
export function bestFull(rows: KindRow[]): { name: string; avg: number; count: number } | null {
  const [top, next] = rows.filter(r => r.meta.isLongform && r.count >= 2).sort((a, b) => b.avgViews - a.avgViews);
  const name = top && next && top.avgViews > next.avgViews ? PLAIN[top.format] : undefined;
  return name ? { name, avg: top.avgViews, count: top.count } : null;
}

/** Every full video together, to set beside the Shorts. */
export function allFull(rows: KindRow[]): { avg: number; count: number } | null {
  const full = rows.filter(r => r.meta.isLongform), count = full.reduce((n, r) => n + r.count, 0);
  return count ? { avg: full.reduce((n, r) => n + r.totalViews, 0) / count, count } : null;
}

/** How often something goes up, over the whole stretch, so a burst followed by silence doesn't read as steady. */
export function pace(uploads: number, days: number): string {
  if (!uploads || !days) return 'Nothing posted';
  const gap = days / uploads;
  if (gap < 0.75) return `About ${Math.round(uploads / days)} uploads a day`;
  return gap < 1.5 ? 'About one upload a day' : `About one upload every ${Math.round(gap)} days`;
}

/** A video's own title, cut at a word if it's long. */
export function called(title: string, max = 60): string {
  const t = title.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return `“${t}”`;
  const cut = t.slice(0, max), at = cut.lastIndexOf(' ');
  return `“${cut.slice(0, at > max / 2 ? at : max).replace(/[\s,.:;|([–—-]+$/, '')}…”`;
}
