import { LESSONS } from '@/lib/deepdive/intel';
import { PAST } from '@/lib/deepdive/library';
import type { RecentUpload } from '@/lib/artists';
import { adviceFor } from '@/lib/deepDiveAdvice';
import { DEEP_DIVE_BY_NAME, normaliseName, SEEDED_DEEP_DIVES } from '@/lib/intelligence/deepDives';

/**
 * What the Ask box can lean on besides the figures: what about thirty deep dives taught us, and what we already concluded
 * about this artist. Thinking only. A deep dive's figures were true the week it was made, so none of them come through.
 */
const month = (iso: string) => new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const points = (list: { point: string }[], most: number) => Array.from(new Set(list.map(p => p.point))).filter(p => !/\d{3}|\d%/.test(p)).slice(0, most);

/** The argument of a deep dive, without the sentences that lean on that week's figures. The ones that name the problem come first. */
const argument = (thesis: string, room = 1100) => {
  const said = thesis.replace(/([.!?])\s+(?=[A-Z“"])/g, '$1\n').split('\n').filter(s => !/\d{2}|%|\bdeck\b|proposals|confirmed campaign plan/i.test(s));
  const names = (s: string) => /\b(gap|problem|opportunity|missing|recommend|audience is|dormant|build more)\b/i.test(s) ? 0 : 1;
  return said.map((s, i) => ({ s, i })).sort((a, b) => names(a.s) - names(b.s) || a.i - b.i).reduce((all, { s }) => all.length + s.length > room ? all : `${all} ${s}`.trim(), '');
};

export function lessons(artist?: string) {
  const own = normaliseName(artist ?? '');
  return { our_lessons: LESSONS.map(l => l.think), ideas_from_other_deep_dives: PAST.filter(p => normaliseName(p.artist) !== own).map(p => p.idea) };
}

type OwnDive = { made?: string; still_to_do?: string[]; main_point?: string; big_idea?: string; already_works?: string[]; gaps_then?: string[]; ideas?: string[] };
/** Our own deep dive on this artist, if there is one, without the advice that's been done since. */
export function ownDive(artist: string, uploads: RecentUpload[] = []): OwnDive | undefined {
  const name = normaliseName(artist), dive = SEEDED_DEEP_DIVES[DEEP_DIVE_BY_NAME[name] ?? ''], idea = PAST.find(p => normaliseName(p.artist) === name)?.idea, said = adviceFor(artist, uploads);
  const still = said ? { made: said.made, still_to_do: said.tips } : undefined;
  if (!dive) return idea || still ? { ...still, big_idea: idea } : undefined;
  const works = points(dive.channelStrengths, 5);
  return {
    made: month(dive.deckUpdated), still_to_do: said?.tips, main_point: argument(dive.coreThesis), big_idea: idea, already_works: works, gaps_then: points(dive.channelGaps, 5),
    ideas: points([...dive.strategicOpportunities, ...dive.recommendedContentDirections, ...dive.recommendedCampaignArchitecture].filter(p => !works.includes(p.point)), 8),
  };
}
