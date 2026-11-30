/** The caller supplies its scoped roster. Pins and channel activity never limit behaviour access. */
export function behaviourRoster<T extends { slug: string; name: string }>(artists: T[]): T[] {
  const bySlug = new Map<string, T>();
  for (const artist of artists) if (artist.slug && !bySlug.has(artist.slug)) bySlug.set(artist.slug, artist);
  return Array.from(bySlug.values()).sort((a, b) => a.name.localeCompare(b.name));
}
