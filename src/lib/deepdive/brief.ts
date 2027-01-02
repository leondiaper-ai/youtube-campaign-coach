/**
 * The questions. Nobody should have to know what to ask, so the options come from their own channel:
 * the campaigns we found, and the things we noticed while reading.
 */
import { cleanAnswers } from './answers';
import { bigSongs, eraLabel, standing } from './direct';
import { analyse, cap, day, days, isNews, plural, short, words } from './analyse';
import { auditSlide, favesSlide, jobCover } from './jobs';
import { buildLooks } from './look';
import { buildDeck } from './story';
import type { ChannelRead, Clip, Era } from './types';
import { buildFacts } from './facts';
import { hotOne, hotWhy, momentPicks, nameOf, pickHint } from './moment';
import { KINDS, lastTime, madeLast } from './compare';
import { readWorld } from './world';

export type Option = { value: string; label: string; hint?: string; clip?: string; /** Two or three words of what we've already found, for a small card. */ tag?: string; /** On the one we'd start with: the reason. */ why?: string; /** Its own title on the big card, two lines. */ title?: string; /** Only offered for these jobs. */ for?: string[] };
export type Question = { key: string; ask: string; help?: string; many?: boolean; options: Option[]; /** Only asked when a record is coming. */ album?: boolean; /** Only when a record or a single is coming, or only when it isn't. */ release?: boolean; /** Only asked for these jobs. */ for?: string[] };

/** Enough to place a release we can't name: the day, and the songs that came with it. */
function whichOne(e: Era): string {
  const on = Array.from(new Set(e.clips.filter(c => !c.short && c.song && c.at.slice(0, 10) === e.drop!.slice(0, 10)).map(c => c.label)));
  return `${on.length >= 2 ? `The one from ${day(e.drop!, true)}, with ${on[0]} and ${on[1]} on it.` : `The one from ${day(e.drop!, true)}.`} The channel doesn’t say. Skip it if you’re not sure.`;
}
/** The first big idea in a few words, when it's a problem. */
const WRONG: Record<string, string> = { nolive: 'Missing live versions', onefmt: 'One version per song', quiet: 'Long gaps', old: 'Out-of-date descriptions', noshorts: 'No Shorts', stopped: 'Shorts have stopped', busy: 'Too few full videos', build: 'No warm-up' };
/** Everyone gets the same few questions, unless the clock's running or the campaign's already over. */
const ASKED = ['plan', 'fix', 'good', 'fans', 'audit', 'all'];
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

  /* What they came for, asked straight. Under each one, what we've already found, so the choice makes itself. */
  const d = buildDeck(read, cleanAnswers({ next: 'none', have: [] }), buildLooks(read, {}), 'x'), said = (id: string) => d.slides.find(s => s.id === id)?.say.head.replace(/\n/g, ' '), last = A.eras[A.eras.length - 1], fav = favesSlide(A), audit = auditSlide(A);
  const fresh = last?.drop && A.now - Date.parse(last.drop) < 200 * 86_400_000 && Date.parse(last.drop) <= A.now, clipOf = (id: string) => d.slides.find(s => s.id === id)?.art;
  const after: Option = { value: 'after', label: fresh ? `${cap(eraLabel(last))} is out. How did it do?` : 'How did the last one do?', hint: last ? `${fresh ? '' : `${cap(eraLabel(last))}. `}What worked, against last time, and what’s next` : undefined, clip: last?.cover.id, tag: last ? tagged(cap(eraLabel(last))) : undefined };
  const firstIdea = String(d.slides.find(s => s.id === 'idea1')?.data?.key ?? '');
  const picks = momentPicks(read, A), hot = hotOne(picks);
  const moment: Option = { value: 'moment', label: 'One video’s taking off. What now?', hint: hot ? nameOf(hot.clip) : undefined, clip: picks[0]?.clip.id, tag: hot ? tagged(nameOf(hot.clip)) : 'What to do next' };
  const jobs: Option[] = [
    ...(fresh ? [after] : []),
    { value: 'fix', label: 'What’s wrong, and how do we fix it?', hint: said('idea1'), clip: clipOf('idea1'), tag: WRONG[firstIdea] },
    { value: 'good', label: 'What’s the channel good at?', hint: jobCover('good', A, cleanAnswers({}), null, audit)?.[0], clip: clipOf('works'), tag: tagged(jobCover('good', A, cleanAnswers({}), null, audit)?.[0].match(/^(.+) work here\.$/)?.[1]) },
    ...(fav || said('fans') ? [{ value: 'fans', label: 'What do the fans love?', hint: fav?.say.head.split('\n')[0] ?? said('fans'), clip: fav?.art ?? clipOf('fans'), tag: tagged(fav?.say.head.match(/^(.+) is the one/)?.[1]) }] : []),
    ...(audit.slide ? [{ value: 'audit', label: 'Audit everything we’ve got', hint: `${audit.have.toLocaleString('en-GB')} uploads. ${cap(plural(audit.gaps, 'gap'))} on the biggest songs`, clip: audit.slide.art, tag: cap(plural(audit.gaps, 'gap')) }] : []),
    ...(picks.length ? [moment] : []),
    { value: 'plan', label: 'Give us a release plan', hint: 'Album, single or tour. Week by week, every format', clip: clipOf('last'), tag: 'Week by week' },
    ...(fresh || !last ? [] : [after]),
    { value: 'all', label: 'All of it', hint: 'The full deep dive' },
  ];

  /* We've read the channel, so we say where we'd start and why. Everything else is one tap away. */
  // A video that's flying won't wait. Everything else will.
  const lead: [string, string] = hot ? ['moment', hotWhy(hot)] : fresh && last ? ['after', `${cap(eraLabel(last))} is out. See what worked and what to do next.`]
    : A.coming && jobs.some(o => o.value === 'plan') ? ['plan', `${A.coming.name} is on the way. Get every format lined up.`]
    : WRONG[firstIdea] ? ['fix', said('idea1') ?? '']
    : audit.slide && audit.gaps ? ['audit', `${cap(plural(audit.gaps, 'gap'))} on the biggest songs. See which to fill first.`]
    : ['all', 'What’s working, what’s missing and what to do next.'];
  jobs.sort((a, b) => Number(b.value === lead[0]) - Number(a.value === lead[0]));
  jobs[0].why = lead[1];
  if (lead[0] === 'moment') jobs[0].title = 'This one’s\nflying'; if (lead[0] === 'after') jobs[0].title = 'How did\nit do?'; if (lead[0] === 'plan') jobs[0].title = 'Plan the\nnext one';
  const live = standing(A, 'live').is === 'best' ? 'Does best on this channel' : firstIdea === 'nolive' ? 'What’s missing most' : undefined;

  const big = bigSongs(A, 1), pics = A.top.filter(c => c.fmt === 'omv' && c.id !== big[0]?.id);
  const questions: Question[] = [
    { key: 'job', ask: 'We’d start here.', options: jobs },
    { key: 'clip', for: ['moment'], ask: 'Which one?', help: hot ? undefined : 'Pick the one that’s moving.', options: picks.map(p => ({ value: p.clip.id, label: nameOf(p.clip), hint: pickHint(p), clip: p.clip.id })) },
    // Only when the whole deck is about that record. Anywhere else it's a quiz they didn't ask for. Say what we saw, so it's clear which one we mean.
    ...(last && !last.named && last.drop && last.kind !== 'singles' ? [{ key: 'name', for: ['after'], ask: 'What’s this release called?', help: whichOne(last), options: [] }] : []),
    {
      key: 'next', for: ASKED, ask: 'What’s coming next?', options: [
        ...(A.coming ? [{ value: 'found', label: A.coming.name, hint: A.coming.date ? `${A.coming.kind === 'EP' ? 'EP' : cap(A.coming.kind)}, out ${day(A.coming.date, true)}` : 'It’s already in the descriptions' }] : []),
        { value: 'album', label: 'Album or EP' }, { value: 'single', label: 'Single' }, { value: 'tour', label: 'Tour' }, { value: 'none', label: 'Nothing planned', for: ASKED.filter(j => j !== 'plan') },
      ],
    },
    {
      key: 'singles', ask: 'Singles still to come?', album: true, options: [
        { value: '0', label: 'None' }, { value: '1', label: 'One' }, { value: '2', label: 'Two' }, { value: '3', label: 'Three or more' },
      ],
    },
    {
      key: 'planned', release: true, for: ASKED, ask: 'Which videos are planned?', help: 'Tap any. We’ll check it against last time.', many: true, options: [
        ...KINDS.map(k => ({ value: k.key, label: k.name, hint: lastTime(madeLast(last, k)) })), { value: 'none', label: 'Nothing yet' },
      ],
    },
    {
      // Their call, not ours. Under each one, what the channel says about it.
      key: 'asset', for: ASKED, ask: 'What’s your best asset?', help: 'We’ll show you how to get more out of it.', options: [
        ...(big[0] ? [{ value: 'song', label: 'A big song', hint: `${big[0].name}, ${short(big[0].views)} views`, clip: big[0].id }] : []),
        { value: 'live', label: 'The live show', clip: standing(A, 'live').best?.id ?? standing(A, 'acoustic').best?.id, ...(live ? { hint: live } : {}) },
        { value: 'people', label: 'The artist on camera', clip: standing(A, 'bts').best?.id ?? standing(A, 'interview').best?.id ?? pics[2]?.id },
        { value: 'look', label: 'The visuals', clip: pics[0]?.id },
        { value: 'fans', label: 'The fans', ...(read.remarks.length >= 20 ? { hint: `${read.remarks.length.toLocaleString('en-GB')} comments read` } : {}), clip: pics[1]?.id },
      ],
    },
    {
      key: 'have', release: false, for: ASKED, ask: 'What footage have you got?', help: 'Tap any that fit.', many: true, options: [
        { value: 'live', label: 'Live', ...(live ? { hint: live } : {}) }, { value: 'bts', label: 'Behind the scenes' }, { value: 'archive', label: 'Old, unseen clips' }, { value: 'phone', label: 'Just a phone' }, { value: 'none', label: 'Nothing yet' },
      ],
    },
  ];
  const clip = (c: Clip) => ({ id: c.id, label: c.label, short: c.short, hd: c.hd });
  return {
    coming: A.coming ? { name: A.coming.name, date: A.coming.date, next: A.coming.kind === 'single' ? 'single' : 'album' } : null,
    artist: A.artist, handle: read.channel.handle, id: read.channel.id, avatar: read.channel.avatar, last: A.last?.at ?? null, found, facts: buildFacts(read, A), questions,
    enough: A.eras.length > 0 && A.long.length >= 5,
    // Real videos make better backdrops than sleeves and lyric cards.
    wall: Array.from(new Map([...picks.map(p => p.clip), ...A.eras.slice(-2).flatMap(e => e.clips.filter(c => !c.short)), ...A.top.slice(0, 12)].map(c => [c.id, c])).values()).sort((a, b) => Number(b.fmt === 'omv' || b.fmt === 'live') - Number(a.fmt === 'omv' || a.fmt === 'live')).slice(0, 24).map(clip),
  };
}
