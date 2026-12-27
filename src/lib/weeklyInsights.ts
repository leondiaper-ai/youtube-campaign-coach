/** One entry per artist, so nobody shows up three times in a week. The rest of what we found goes in `related`. */
export function groupWeeklyInsights<T extends { slug: string }>(items: T[]): (T & { related: T[] })[] {
  const groups = new Map<string, T & { related: T[] }>();
  for (const item of items) {
    const previous = groups.get(item.slug);
    if (previous) previous.related.push(item);
    else groups.set(item.slug, { ...item, related: [] });
  }
  return Array.from(groups.values());
}
