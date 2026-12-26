import { unstable_cache } from 'next/cache';
import { coloursOf, loud, mix, readable } from '@/lib/deepdive/look';

/** The one colour a campaign page lights up in, taken from the artist's own channel picture, then their biggest video. */
export type CampaignLook = { lit: string; lift: string };

const HOSTS = /^(yt\d\.(ggpht|googleusercontent)\.com|i\.ytimg\.com)$/;
const strength = (hex: string) => {
  const p = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), top = Math.max(...p);
  return top ? (top - Math.min(...p)) / top : 0;
};
/** Null when the picture has no colour to speak of: a black and white sleeve shouldn't become a muddy brown page. */
export function lookFrom(colours: string[]): CampaignLook | null {
  const found = colours.find(c => strength(c) >= 0.38);
  if (!found) return null;
  const lit = readable(loud(found), '#111111', 5);
  return { lit, lift: mix(lit, '#ffffff', 0.42) };
}

async function colours(url: string): Promise<string[]> {
  if (!HOSTS.test(new URL(url).hostname)) return [];
  const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) return [];
  const sharp = (await import('sharp')).default;
  return coloursOf(await sharp(Buffer.from(await res.arrayBuffer())).resize(64, 64, { fit: 'cover' }).removeAlpha().raw().toBuffer(), 3).colours;
}

const read = unstable_cache(async (urls: string[]): Promise<CampaignLook | null> => {
  let failed = false;
  for (const url of urls) {
    const look = lookFrom(await colours(url).catch(() => { failed = true; return []; }));
    if (look) return look;
  }
  // A picture that didn't load isn't an artist with no colour, so don't remember it for a week.
  if (failed) throw new Error('picture not read');
  return null;
}, ['campaign-look-v1'], { revalidate: 7 * 86_400 });
export const campaignLook = (urls: string[]) => read(urls).catch(() => null);
