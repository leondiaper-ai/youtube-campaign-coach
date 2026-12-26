/**
 * The loop. Every campaign that finishes teaches the next one: what we said to do, whether they did it, and how it went
 * against their last. It keeps no artist, title, date or artwork, and nothing is used until the owner has said yes to it.
 */
import { sides } from './after';
import { analyse, type Analysis } from './analyse';
import type { ChannelRead, Deck, Era, StageCheck } from './types';
import { hash, SLUG } from './people';
import { load, save, store } from './store';

type Verdict = 'done' | 'partly' | 'missing';
export type Case = { id: string; at: string; /** An album or a run of singles. */ kind: string; /** There was a plan of ours before it. */ planned: boolean; said: { key: string; verdict: Verdict }[]; parts: { key: StageCheck['key']; verdict: Verdict }[] };
/** Worked out from view counts, so it lives by YouTube's rules on keeping them: 30 days, or 36 months once they've approved it. */
export type Went = { ahead: boolean };
export type Learned = { key: string; think: string; proof: string; did: { n: number; ahead: number }; didnt: { n: number; ahead: number } };

const DAY = 86_400, keepFigures = () => (process.env.YOUTUBE_KEEP_APPROVED === 'on' ? 1095 : 30) * DAY;
export const MIN = 5, GAP = 0.25;
const PART: Record<StageCheck['key'], [string, string]> = {
  build: ['a proper warm-up before release', 'Start the warm-up before the first single, with Shorts people can follow.'],
  hero: ['main videos for the big singles', 'Give the big singles a proper video each.'],
  extend: ['a second version of the singles', 'Plan the second version of each single before the first one goes out.'],
  release: ['a full release week', 'Fill release week. Don’t leave it to one upload.'],
  always: ['something new in the weeks after', 'Book the weeks after release before release day.'],
};

const caseId = (channelId: string, era: Era) => `c-${hash(`${channelId}:${era.id}`).slice(0, 20)}`;
/** Out for two weeks. A run of singles is only over once it's been quiet for eight, with no record on the way. */
export function finished(A: Analysis, era: Era): boolean {
  const gone = (s: string) => (A.now - Date.parse(s)) / 86_400_000;
  return era.drop ? gone(era.drop) >= 14 : !A.coming && era.clips.every(c => gone(c.at) >= 56);
}
/** One campaign, with everything that says whose it was left out. */
export function caseOf(channelId: string, A: Analysis, era: Era, stages: StageCheck[], said: { key: string; verdict: Verdict }[], planned: boolean): { case: Case; went: Went | null } {
  const s = sides(A, era), both = !!s.then && s.then.vids.length > 0 && s.now.vids.length > 0;
  // The older videos have had longer, so being ahead already means something. Being behind may only mean it's early.
  return { case: { id: caseId(channelId, era), at: new Date(A.now).toISOString().slice(0, 7), kind: era.kind, planned, said: said.map(({ key, verdict }) => ({ key, verdict })), parts: stages.map(q => ({ key: q.key, verdict: q.verdict as Verdict })) }, went: both ? { ahead: s.now.views > s.then!.views * 1.05 } : null };
}
export async function remember(got: ReturnType<typeof caseOf>) {
  const s = store(); if (!s) return;
  await Promise.all([save(`dd:case:${got.case.id}`, got.case, 1095 * DAY), s.zadd('dd:cases', { score: Date.now(), member: got.case.id }), got.went && save(`dd:went:${got.case.id}`, got.went, keepFigures())]);
}

/** Two groups, side by side. It says what happened, never why. */
export function tally(rows: { case: Case; went: Went | null }[]): Learned[] {
  const count = (xs: typeof rows) => ({ n: xs.length, ahead: xs.filter(r => r.went!.ahead).length }), known = rows.filter(r => r.went);
  return (Object.keys(PART) as StageCheck['key'][]).flatMap(key => {
    const of = (v: Verdict) => known.filter(r => r.case.parts.some(p => p.key === key && p.verdict === v)), did = count(of('done')), didnt = count(of('missing').concat(of('partly')));
    if (did.n < MIN || didnt.n < MIN || did.ahead / did.n - didnt.ahead / didnt.n < GAP) return [];
    return [{ key, think: PART[key][1], proof: `${did.ahead} of ${did.n} campaigns with ${PART[key][0]} are already ahead of their last one. Without it, ${didnt.ahead} of ${didnt.n}.`, did, didnt }];
  });
}
export const advice = (rows: { case: Case }[]) => { const all = rows.reduce<Verdict[]>((n, r) => n.concat(r.case.said.map(q => q.verdict)), []); return { given: all.length, done: all.filter(v => v === 'done').length, partly: all.filter(v => v === 'partly').length }; };

export async function cases() {
  const s = store(); if (!s) return [];
  const ids = await s.zrange<string[]>('dd:cases', 0, 499, { rev: true });
  const rows = await Promise.all(ids.map(async id => { const [c, went] = await Promise.all([load<Case>(`dd:case:${id}`), load<Went>(`dd:went:${id}`)]); return c ? { case: c, went } : null; }));
  return rows.filter((r): r is { case: Case; went: Went | null } => !!r);
}
export const approved = async () => await load<Record<string, { think: string; at: string }>>('dd:lessons') ?? {};
export const setApproved = (v: Record<string, { think: string; at: string }>) => save('dd:lessons', v, 1095 * DAY);
/** What the owner has agreed to, for the headline writer to think with. */
export const lessons = async () => Object.values(await approved()).map(l => l.think);

/** Never in the way: if this fails, the deck is still made. */
export async function learnFrom(read: ChannelRead, deck: Deck, planned: boolean) {
  const A = analyse(read), l = deck.learnt; if (deck.phase !== 'after' || !l || !SLUG.test(deck.id)) return;
  const era = A.eras.find(e => e.id === l.era), s = store(); if (!era || !s) return;
  if (!finished(A, era)) { const id = caseId(read.channel.id, era); await Promise.all([s.del(`dd:case:${id}`, `dd:went:${id}`), s.zrem('dd:cases', id)]); console.log('[deep-dive/learn] not over yet'); return; }
  await remember(caseOf(read.channel.id, A, era, l.stages as StageCheck[], l.said, planned)); console.log('[deep-dive/learn] kept');
}
