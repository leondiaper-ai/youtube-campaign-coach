import { LESSONS } from '@/lib/deepdive/intel';
import { PAST } from '@/lib/deepdive/library';
import { DEEP_DIVE_BY_NAME, normaliseName, SEEDED_DEEP_DIVES } from '@/lib/intelligence/deepDives';

/**
 * What the Ask box can lean on besides the figures: what about thirty deep dives taught us, and what we already concluded
 * about this artist. Thinking only. A deep dive's figures were true the week it was made, so none of them come through.
 */
const month = (iso: string) => new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const points = (list: { point: string }[], most: number) => Array.from(new Set(list.map(p => p.point))).filter(p => !/\d{3}|\d%/.test(p)).slice(0, most);

export function lessons(artist?: string) {
  const own = normaliseName(artist ?? '');
  return { our_lessons: LESSONS.map(l => l.think), ideas_from_other_deep_dives: PAST.filter(p => normaliseName(p.artist) !== own).map(p => p.idea) };
}

/** Our own deep dive on this artist, if there is one. */
export function ownDive(artist: string) {
  const name = normaliseName(artist), dive = SEEDED_DEEP_DIVES[DEEP_DIVE_BY_NAME[name] ?? ''], idea = PAST.find(p => normaliseName(p.artist) === name)?.idea;
  if (!dive) return idea ? { big_idea: idea } : undefined;
  const works = points(dive.channelStrengths, 5);
  return {
    made: month(dive.deckUpdated), big_idea: idea, already_works: works, gaps_then: points(dive.channelGaps, 5),
    ideas: points([...dive.strategicOpportunities, ...dive.recommendedContentDirections, ...dive.recommendedCampaignArchitecture].filter(p => !works.includes(p.point)), 8),
  };
}
