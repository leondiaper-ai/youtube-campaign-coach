/**
 * The questions. Nobody should have to know what to ask, so the options come from their own channel:
 * the campaigns we found, and the things we noticed while reading.
 */
import { eraLabel } from './direct';
import { analyse, cap, day, days, isNews, month, plural, short, words } from './analyse';
import type { ChannelRead, Clip } from './types';
import { buildFacts } from './facts';
import { readWorld } from './world';

export type Option = { value: string; label: string; hint?: string; clip?: string; /** We found the record but not its name, so ask. */ unnamed?: boolean };
export type Question = { key: string; ask: string; help?: string; many?: boolean; options: Option[]; /** Only asked when a record is coming. */ album?: boolean };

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
  const focus: Option[] = [];
  if (st?.clip.short) focus.push({ value: 'standout', label: `${st.clip.label} flew. What now?`, hint: `${short(st.clip.views)} views on one Short`, clip: st.clip.id });
  if ((A.quietLong ?? 0) > 45) focus.push({ value: 'quiet', label: 'It’s gone quiet between records', hint: `Last full-length video: ${days(A.quietLong!)} ago`, clip: A.lastLong?.id });
  if (!A.shorts.length) focus.push({ value: 'shorts', label: 'We’re not doing Shorts', hint: 'None on the channel yet' });
  const lastRecord = A.eras[A.eras.length - 1];
  if (A.top[0] && (!lastRecord || Date.parse(A.top[0].at) < Date.parse(lastRecord.start))) focus.push({ value: 'old', label: 'The old songs do all the work', hint: `${A.top[0].label}: ${short(A.top[0].views)} views`, clip: A.top[0].id });
  focus.push({ value: 'songs', label: 'Songs come and go too fast', hint: 'Give each one a longer life' });
  focus.push({ value: 'next', label: 'We need the next one to land', hint: 'Get the channel ready' });
  const top = focus.slice(0, 4);

  const questions: Question[] = [
    {
      key: 'who', ask: 'Who’s this for?', options: [
        { value: 'artist', label: 'The artist' }, { value: 'manager', label: 'Management' }, { value: 'label', label: 'The label team' }, { value: 'youtube', label: 'YouTube' },
      ],
    },
    ...(recent.length > 1 ? [{
      key: 'era', ask: 'Which one should we look at closest?', help: 'We’ll tell the whole channel story either way.',
      options: recent.map(e => ({ value: e.id, label: cap(eraLabel(e)), hint: `${month(e.drop ?? e.start)} · ${plural(e.clips.length, 'upload')}`, clip: e.cover.id, ...(e.named || !e.drop ? {} : { unnamed: true }) })),
    }] : []),
    {
      key: 'next', ask: 'What’s coming up?', options: [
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
      key: 'have', ask: 'What have you got to work with?', help: 'Tap all that apply. We won’t suggest things you can’t make.', many: true, options: [
        { value: 'live', label: 'Live footage' }, { value: 'bts', label: 'Studio or backstage' }, { value: 'archive', label: 'Older unseen stuff' }, { value: 'phone', label: 'The artist and a phone' }, { value: 'none', label: 'Not much right now' },
      ],
    },
    { key: 'focus', ask: 'What’s on your mind most?', help: 'From what we just read.', options: [...top, { value: 'all', label: 'Just show me everything' }] },
  ];
  const clip = (c: Clip) => ({ id: c.id, label: c.label, short: c.short, hd: c.hd });
  return {
    coming: A.coming ? { name: A.coming.name, date: A.coming.date, next: A.coming.kind === 'single' ? 'single' : 'album' } : null,
    artist: A.artist, handle: read.channel.handle, id: read.channel.id, avatar: read.channel.avatar, found, facts: buildFacts(read, A), questions,
    enough: A.eras.length > 0 && A.long.length >= 5,
    // Real videos make better backdrops than sleeves and lyric cards.
    wall: Array.from(new Map([...A.eras.slice(-2).flatMap(e => e.clips.filter(c => !c.short)), ...A.top.slice(0, 12)].map(c => [c.id, c])).values()).sort((a, b) => Number(b.fmt === 'omv' || b.fmt === 'live') - Number(a.fmt === 'omv' || a.fmt === 'live')).slice(0, 18).map(clip),
  };
}
