import type { GeographicMarketId } from './market';

/** Label workspaces share observations, but keep their own roster and working records.
 * They deliberately do not appear in MARKET_IDS or regional workspace lists.
 */
export type LabelWorkspace = {
  slug: string; workspaceId: string; name: string; logo?: string;
  showDeepDives?: boolean;
  website?: string; rosterSource?: string; rosterCheckedAt?: string; roster: string[];
  /** Directory placement. Access and artist membership have their own rules. */
  directoryMarkets: GeographicMarketId[];
};
export const LABELS: Record<string, LabelWorkspace> = {
  partisan: {
    slug: 'partisan', workspaceId: 'label-partisan', name: 'Partisan Records', directoryMarkets: ['uk'],
    logo: '/label-logos/partisan.svg', website: 'https://partisanrecords.com/',
    rosterSource: 'https://partisanrecords.com/artists/', rosterCheckedAt: '2026-10-27',
    roster: ['Beth Orton', 'Blondshell', 'Cameron Winter', 'Cigarettes After Sex',
      'Cymande', 'DJ Rashad', 'Ezra Collective', 'Fela Kuti', 'Femi Kuti', 'Geese',
      'Grian Chatten', 'IDLES', 'Interpol', 'Julia Cumming', 'Just Mustard', 'kaeto',
      'Laura Marling', 'Lip Critic', 'Maple Glider', 'Morphine', 'NoSo', 'Paul Banks',
      'PJ Harvey', 'Sun’s Signature', 'TTSSFU', 'Westerman', 'Witch Post'],
  },
  futureclassic: {
    slug: 'futureclassic', workspaceId: 'label-futureclassic', name: 'Future Classic', directoryMarkets: ['au'],
    logo: '/label-logos/futureclassic.svg', website: 'https://www.futureclassic.com/',
    rosterSource: 'https://www.futureclassic.com/', rosterCheckedAt: '2026-11-11',
    /* Opened blank on purpose, so the roster is confirmed with the label rather
       than inferred from their public site. An empty roster does NOT mean the
       label has no artists — futureclassic.com listed 33 clients on 11 Nov 2026,
       mixing label, management and publishing. Channels join through `markets`,
       which is what "Add artist" writes, so this workspace fills up without the
       list below changing and nobody later reads it as a check that found none. */
    roster: [],
  },
  'universal-music-philippines': {
    slug: 'universal-music-philippines',
    workspaceId: 'label-universal-music-philippines',
    name: 'Universal Music Philippines',
    directoryMarkets: ['asia'],
    showDeepDives: false,
    roster: [],
  },
  community: {
    slug: 'community', workspaceId: 'label-community', name: 'Community Records', directoryMarkets: ['us'],
    logo: '/label-logos/community.jpg', website: 'https://www.communityrecords.org/',
    rosterSource: 'https://www.communityrecords.org/artists', rosterCheckedAt: '2026-11-12',
    // Start with an empty workspace; the label confirms which catalogue artists to track.
    roster: [],
  },
};
export function labelsForDirectory(market?: GeographicMarketId) {
  return Object.values(LABELS)
    .filter(label => !market || label.directoryMarkets.includes(market))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getLabelWorkspace(value: string | null | undefined): LabelWorkspace | null {
  const name = value?.trim().toLowerCase();
  return Object.values(LABELS).find(l => l.slug === name || l.workspaceId === name || l.name.toLowerCase() === name) ?? null;
}
export function normaliseLabelArtist(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}
export function isLabelArtist(label: LabelWorkspace, artist: { name: string; markets?: string[] }) {
  return artist.markets?.includes(label.workspaceId) === true || label.roster.some(name => normaliseLabelArtist(name) === normaliseLabelArtist(artist.name));
}

/** Existing channel metadata survives joining a label; new channels don't join UK implicitly. */
export function joinLabelRoster<T extends { markets?: string[] }>(label: LabelWorkspace, incoming: T, existing?: T): T {
  const record = existing ?? incoming;
  return { ...record, markets: Array.from(new Set([...(existing ? existing.markets ?? ['uk'] : []), label.workspaceId])) };
}

export function labelRecordKey(label: LabelWorkspace | null, slug: string) {
  return label ? `${label.workspaceId}:${slug}` : slug;
}
export function labelPlanSlug(label: LabelWorkspace | null, slug: string) {
  const suffix = label ? `--${label.workspaceId}` : '';
  return suffix && !slug.endsWith(suffix) ? `${slug}${suffix}` : slug;
}

const isLabelId = (market: string) => market.toLowerCase().startsWith('label-');
/** An artist only labels work with, and no team of ours. */
export const onlyOnLabels = (artist: { markets?: string[] }) => !!artist.markets?.length && artist.markets.every(isLabelId);
/** The shared artist list without saying which label works with whom, for anywhere that isn't that label's own page. */
export function withoutLabels<T extends { markets?: string[] }>(artists: T[]): T[] {
  return artists.filter(a => !onlyOnLabels(a)).map(a => a.markets?.some(isLabelId) ? { ...a, markets: a.markets.filter(m => !isLabelId(m)) } : a);
}
