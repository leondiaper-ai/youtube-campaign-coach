export type LinkedWeeklyFinding = { category: string; headline: string; context: string; action: string; videoId?: string; videoTitle?: string };
const categories = new Set(['growth','catalogue','conversion','cadence','momentum','formats']);
export function groupWeeklyInsights<T extends { slug: string }>(items: T[]): (T & { related: T[] })[] {
  const groups = new Map<string, T & { related: T[] }>();
  for (const item of items) {
    const previous = groups.get(item.slug);
    if (previous) previous.related.push(item);
    else groups.set(item.slug, { ...item, related: [] });
  }
  return Array.from(groups.values());
}
export function readWeeklyFindings(params: Pick<URLSearchParams, 'get'>, artistName: string): LinkedWeeklyFinding[] {
  const bundled = params.get('weeklyFindings');
  let rows: {category?: unknown;text?: unknown;action?: unknown;videoId?: string;videoTitle?: string}[] = [];
  if (bundled && bundled.length < 12000) {
    try { const value = JSON.parse(bundled); if (Array.isArray(value)) rows = value.slice(0,4); } catch {}
  }
  if (!rows.length) rows = [{category:params.get('weeklyCategory'),text:params.get('weeklySignal'),action:params.get('weeklyAction'),videoId:params.get('weeklyVideoId') ?? undefined,videoTitle:params.get('weeklyTitle') ?? undefined}];
  return rows.filter(r => r && typeof r.category === 'string' && categories.has(r.category) && typeof r.text === 'string' && r.text.startsWith(artistName + ': ') && typeof r.action === 'string' && r.action.length > 0).map(r => ({category:r.category as string,headline:(r.text as string).slice(artistName.length+2),context:'',action:r.action as string,videoId:typeof r.videoId === 'string' ? r.videoId : undefined,videoTitle:typeof r.videoTitle === 'string' ? r.videoTitle : undefined}));
}
