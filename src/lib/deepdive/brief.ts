/**
 * The questions. Nobody should have to know what to ask, so the options come from their own channel:
 * the campaigns we found, and the things we noticed while reading.
 */
import { analyse, cap, days, month, plural, short, words } from './analyse';
import type { ChannelRead, Clip } from './types';

export type Option = { value: string; label: string; hint?: string; clip?: string };
export type Question = { key: string; ask: string; help?: string; many?: boolean; options: Option[] };

export function buildBrief(read: ChannelRead) {
  const A = analyse(read);
  const found: string[] = [`${plural(A.long.length, 'full-length video')}${A.shorts.length ? ` and ${plural(A.shorts.length, 'Short')}` : ', and no Shorts'}`];
  if (A.eras.length) found.push(`${plural(A.eras.length, 'campaign')}, back to ${A.eras[0].start.slice(0, 4)}`);
  if (A.standout) found.push(`One ${A.standout.clip.short ? 'Short' : 'video'} that ran ${Math.round(A.standout.times)} times ahead of the rest`);
  const old = A.signs.signs.filter(s => s.problem !== 'no mention').length;
  if (old) found.push(`${cap(words(old))} big ${old === 1 ? 'video' : 'videos'} with an out-of-date description`);
  if (A.fans.length) found.push(`${read.remarks.length.toLocaleString('en-GB')} fan comments`);

  const recent = [...A.eras].reverse().slice(0, 4);
  const focus: Option[] = [];
  const st = A.standout;
  if (st?.clip.short) focus.push({ value: 'standout', label: `${st.clip.label} flew. What now?`, hint: `${short(st.clip.views)} views on one Short`, clip: st.clip.id });
  if ((A.quietLong ?? 0) > 45) focus.push({ value: 'quiet', label: 'It’s gone quiet between records', hint: `Last full-length video: ${days(A.quietLong!)} ago`, clip: A.lastLong?.id });
  if (!A.shorts.length) focus.push({ value: 'shorts', label: 'We’re not doing Shorts', hint: 'None on the channel yet' });
  if (A.top[0]) focus.push({ value: 'old', label: 'The old songs do all the work', hint: `${A.top[0].label}: ${short(A.top[0].views)} views`, clip: A.top[0].id });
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
      options: recent.map(e => ({ value: e.id, label: cap(e.name), hint: `${month(e.drop ?? e.start)} · ${plural(e.clips.length, 'upload')}`, clip: e.cover.id })),
    }] : []),
    {
      key: 'next', ask: 'What’s coming up?', options: [
        { value: 'album', label: 'An album or EP' }, { value: 'single', label: 'A single' }, { value: 'tour', label: 'A tour' }, { value: 'none', label: 'Nothing confirmed' },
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
    artist: A.artist, handle: read.channel.handle, id: read.channel.id, avatar: read.channel.avatar, found, questions,
    enough: A.eras.length > 0 && A.long.length >= 5,
    wall: Array.from(new Map([...A.eras.slice(-2).flatMap(e => e.clips.filter(c => !c.short)), ...A.top.slice(0, 12)].map(c => [c.id, c])).values()).slice(0, 18).map(clip),
  };
}
