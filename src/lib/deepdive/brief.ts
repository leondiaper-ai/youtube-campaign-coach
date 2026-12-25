/**
 * The questions. Nobody should have to know what to ask, so the options come from their own channel:
 * the campaigns we found, and the things we noticed while reading.
 */
import { cleanAnswers } from './answers';
import { eraLabel } from './direct';
import { analyse, cap, day, days, isNews, month, plural, short, words } from './analyse';
import { auditSlide, favesSlide, jobCover } from './jobs';
import { buildLooks } from './look';
import { buildDeck } from './story';
import type { ChannelRead, Clip } from './types';
import { buildFacts } from './facts';
import { readWorld } from './world';

export type Option = { value: string; label: string; hint?: string; clip?: string; /** Two or three words of what we've already found, for a small card. */ tag?: string; /** We found the record but not its name, so ask. */ unnamed?: boolean };
export type Question = { key: string; ask: string; help?: string; many?: boolean; options: Option[]; /** Only asked when a record is coming. */ album?: boolean; /** Only asked for these jobs. */ for?: string[] };

/** The first big idea in a few words, when it's a problem. */
const WRONG: Record<string, string> = { nolive: 'Missing live versions', onefmt: 'One version per song', quiet: 'Long gaps', old: 'Out-of-date descriptions', noshorts: 'No Shorts', stopped: 'Shorts have stopped', busy: 'Too few full videos', build: 'No warm-up' };
const tagged = (s?: string) => (s && s.length <= 24 ? s : undefined);

export function buildBrief(read: ChannelRead) {
  const A = analyse(read);
  const found: string[] = [`${plural(A.long.length, 'full-length video')}${A.shorts.length ? ` and ${plural(A.shorts.length, 'Short')}` : ', and no Shorts'}`];
  if (A.eras.length) found.push(`${cap(plural(A.eras.length, 'campaign'))}, back to ${A.eras[0].start.slice(0, 4)}`);
  const st = A.standout && !A.standout.clip.song && isNews(A.standout.clip) ? null : A.standout;
  if (st) found.push(`One ${st.clip.short ? 'Short' : 'video'} that ran ${Math.round(st.times)} times ahead of the rest`);
  const names = readWorld(read, A).things.filter(q => q.kind !== 'word').slice(0, 2).map(q => q.name);
  if (names.length) found.push(`${names.join(' and ')}, again and again`);
  const old = A.signs.signs.filter(s => s.problem === 'old news' || s.problem === 'wrong artist').length;
  if (old) found.push(`${cap(words(old))} big ${old === 1 ? 'video' : 'videos'} with an out-of-date description`);
  if (A.coming?.other) found.push(`The new ${A.coming.kind} spelt two ways`);
  if (A.fans.length) found.push(`${read.remarks.length.toLocaleString('en-GB')} fan comments`);

  const recent = [...A.eras].reverse().slice(0, 4);
  /* What they came for, asked straight. Under each one, what we've already found, so the choice makes itself. */
  const d = buildDeck(read, cleanAnswers({ next: 'none', have: ['live'] }), buildLooks(read, {}), 'x'), said = (id: string) => d.slides.find(s => s.id === id)?.say.head.replace(/\n/g, ' '), last = A.eras[A.eras.length - 1], fav = favesSlide(A), audit = auditSlide(A);
  const fresh = last?.drop && A.now - Date.parse(last.drop) < 200 * 86_400_000 && Date.parse(last.drop) <= A.now, clipOf = (id: string) => d.slides.find(s => s.id === id)?.art;
  const after: Option = { value: 'after', label: fresh ? `${cap(eraLabel(last))} is out. How did it do?` : 'How did the last one do?', hint: last ? `${fresh ? '' : `${cap(eraLabel(last))}. `}What worked, against last time, and what’s next` : undefined, clip: last?.cover.id, tag: last ? tagged(cap(eraLabel(last))) : undefined };
  const firstIdea = String(d.slides.find(s => s.id === 'idea1')?.data?.key ?? '');
  const jobs: Option[] = [
    ...(fresh ? [after] : []),
    { value: 'fix', label: 'What’s wrong, and how do we fix it?', hint: said('idea1'), clip: clipOf('idea1'), tag: WRONG[firstIdea] },
    { value: 'good', label: 'What’s the channel good at?', hint: jobCover('good', A, cleanAnswers({}), null, audit)?.[0], clip: clipOf('works'), tag: tagged(jobCover('good', A, cleanAnswers({}), null, audit)?.[0].match(/^(.+) work here\.$/)?.[1]) },
    ...(fav || said('fans') ? [{ value: 'fans', label: 'What do the fans love?', hint: fav?.say.head.split('\n')[0] ?? said('fans'), clip: fav?.art ?? clipOf('fans'), tag: tagged(fav?.say.head.match(/^(.+) is the one/)?.[1]) }] : []),
    ...(audit.slide ? [{ value: 'audit', label: 'Audit everything we’ve got', hint: `${audit.have.toLocaleString('en-GB')} uploads. ${cap(plural(audit.gaps, 'gap'))} on the biggest songs`, clip: audit.slide.art, tag: cap(plural(audit.gaps, 'gap')) }] : []),
    { value: 'plan', label: 'Give us a release plan', hint: 'Album, single or tour. Week by week, every format', clip: clipOf('last'), tag: 'Week by week' },
    ...(fresh || !last ? [] : [after]),
    { value: 'all', label: 'All of it', hint: 'The full deep dive' },
  ];

  const questions: Question[] = [
    { key: 'job', ask: 'What do you need?', options: jobs },
    {
      key: 'who', for: ['all'], ask: 'Who’s this for?', options: [
        { value: 'artist', label: 'The artist' }, { value: 'manager', label: 'Management' }, { value: 'label', label: 'The label team' }, { value: 'youtube', label: 'YouTube' },
      ],
    },
    ...(recent.length > 1 ? [{
      key: 'era', for: ['all'], ask: 'Which one should we look at closest?', help: 'We’ll tell the whole channel story either way.',
      options: recent.map(e => ({ value: e.id, label: cap(eraLabel(e)), hint: `${month(e.drop ?? e.start)} · ${plural(e.clips.length, 'upload')}`, clip: e.cover.id, ...(e.named || !e.drop ? {} : { unnamed: true }) })),
    }] : []),
    {
      key: 'next', for: ['plan', 'all'], ask: 'What’s coming up?', options: [
        ...(A.coming ? [{ value: 'found', label: A.coming.name, hint: A.coming.date ? `${A.coming.kind === 'EP' ? 'EP' : cap(A.coming.kind)}, out ${day(A.coming.date, true)}` : 'It’s already in the descriptions' }] : []),
        { value: 'album', label: 'An album or EP' }, { value: 'single', label: 'A single' }, { value: 'tour', label: 'A tour' }, { value: 'none', label: 'Nothing confirmed' },
      ],
    },
    {
      key: 'singles', ask: 'How many singles still to come before it?', album: true, options: [
        { value: '0', label: 'None', hint: 'They’re already out, or it’s landing in one go' }, { value: '1', label: 'One' }, { value: '2', label: 'Two' }, { value: '3', label: 'Three or more' },
      ],
    },
    {
      key: 'moment', ask: 'What’s the big moment around it?', album: true, options: [
        { value: 'show', label: 'A launch show' }, { value: 'film', label: 'A film or filmed session' }, { value: 'none', label: 'Not decided yet', hint: 'We’ll suggest one' },
      ],
    },
    {
      key: 'have', for: ['fix', 'plan', 'all'], ask: 'What have you got to work with?', help: 'Tap all that apply.', many: true, options: [
        { value: 'live', label: 'Live footage' }, { value: 'bts', label: 'Studio or backstage' }, { value: 'archive', label: 'Older unseen stuff' }, { value: 'phone', label: 'The artist and a phone' }, { value: 'none', label: 'Not much right now' },
      ],
    },
  ];
  const clip = (c: Clip) => ({ id: c.id, label: c.label, short: c.short, hd: c.hd });
  return {
    coming: A.coming ? { name: A.coming.name, date: A.coming.date, next: A.coming.kind === 'single' ? 'single' : 'album' } : null,
    artist: A.artist, handle: read.channel.handle, id: read.channel.id, avatar: read.channel.avatar, last: A.last?.at ?? null, found, facts: buildFacts(read, A), questions,
    enough: A.eras.length > 0 && A.long.length >= 5,
    // Real videos make better backdrops than sleeves and lyric cards.
    wall: Array.from(new Map([...A.eras.slice(-2).flatMap(e => e.clips.filter(c => !c.short)), ...A.top.slice(0, 12)].map(c => [c.id, c])).values()).sort((a, b) => Number(b.fmt === 'omv' || b.fmt === 'live') - Number(a.fmt === 'omv' || a.fmt === 'live')).slice(0, 18).map(clip),
  };
}
