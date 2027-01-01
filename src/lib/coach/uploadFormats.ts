import type { ContentAction } from '../planEngine';

export const ASSET_FORMATS = {
  musicVideo: { single: 'Music video', plural: 'Music videos' },
  lyric: { single: 'Lyric video', plural: 'Lyric videos' },
  visualiser: { single: 'Visualiser', plural: 'Visualisers' },
  performance: { single: 'Performance video', plural: 'Performance videos' },
  audio: { single: 'Official audio', plural: 'Official audio uploads' },
  trailer: { single: 'Trailer', plural: 'Trailers' },
  documentary: { single: 'Documentary', plural: 'Documentaries' },
  commentary: { single: 'Track breakdown', plural: 'Track breakdowns' },
  announcement: { single: 'Announcement video', plural: 'Announcement videos' },
  recap: { single: 'Recap video', plural: 'Recap videos' },
  unconfirmed: { single: 'Video format to confirm', plural: 'Video formats to confirm' },
  short: { single: 'Short', plural: 'Shorts' },
  community: { single: 'Community post', plural: 'Community posts' },
  livestream: { single: 'Livestream', plural: 'Livestreams' },
} as const;

export type AssetFormat = keyof typeof ASSET_FORMATS;
type VideoFormat = Exclude<AssetFormat, 'short' | 'community' | 'livestream' | 'unconfirmed'>;

const namedFormats: [VideoFormat, RegExp][] = [
  ['lyric', /\blyric(?:s)? (?:video|visuali[sz]er)\b/i],
  ['visualiser', /\bvisuali[sz]er\b/i],
  ['musicVideo', /\b(?:official (?:music )?video|music video)\b/i],
  ['performance', /\b(?:live (?:session|performance|video)|acoustic (?:performance|version|video)|performance video)\b/i],
  ['audio', /\bofficial audio\b/i],
  ['trailer', /\btrailer\b/i],
];

export function explicitVideoFormat(title: string): VideoFormat | undefined {
  // A lyric visualiser is a single asset. Treat other mixed-format descriptions as open.
  const matches = namedFormats.filter(([format, pattern]) => pattern.test(
    format === 'visualiser' ? title.replace(/\blyric(?:s)? visuali[sz]er\b/gi, '') : title,
  ));
  return matches.length === 1 ? matches[0][0] : undefined;
}

export function scheduledAssetFormat(action: Pick<ContentAction, 'title' | 'format'>): AssetFormat {
  if (action.format === 'short') return 'short';
  if (action.format === 'community' || action.format === 'post') return 'community';
  if (action.format === 'live') return 'livestream';

  // Generated titles put the asset type ahead of the song name.
  const label = action.title.split(' — ')[0];
  const named = explicitVideoFormat(label);
  if (named) return named;
  if (/\b(?:trailer|teaser)\b/i.test(label)) return 'trailer';
  if (/^documentary\b/i.test(label)) return 'documentary';
  if (/^track-by-track breakdown\b/i.test(label)) return 'commentary';
  if (/\bannouncement video\b/i.test(label)) return 'announcement';
  if (/\brecap\b/i.test(label)) return 'recap';
  if (label === 'Premiere' && action.title.startsWith('Premiere — ')) return 'musicVideo';
  return 'unconfirmed';
}
