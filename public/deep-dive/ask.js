/** The taps only a team can give us: what's in the way, and how it felt. The words behind each key are in `src/lib/deepdive/lens.ts`. */
/** Advice that's done at a desk. Nobody needs to film anything, so nobody's asked about footage or budget. */
const DESK = ['refresh', 'playlists', 'spotlight', 'related', 'comments', 'spread', 'collab'];
export const WHYS = { footage: 'No footage', time: 'No time', budget: 'No budget', signoff: 'Needs sign-off', access: 'No access to the channel', artist: 'Artist isn’t keen', fit: 'Not right for us' };
export const whys = p => (DESK.includes(p) ? ['time', 'access', 'signoff', 'fit'] : ['footage', 'time', 'budget', 'signoff', 'artist', 'fit']);
/** Something to try instead, straight away. That's what they get for telling us. */
const TRY = {
  footage: 'A lyric video needs no filming, and one phone clip is enough for a Short.', budget: 'It can cost nothing. Start with a phone clip or a simple lyric video.',
  time: 'Do the smallest bit this week: one Short, from something already filmed.', signoff: 'Send them this deep dive. The reason and YouTube’s advice are both in it.',
  access: 'Whoever runs the channel can add you in YouTube Studio, under Settings, then Permissions.', artist: 'Start with something that asks nothing of them, like a clip from a show that’s already filmed.', fit: 'Fair enough. You know them best.',
};
const OWN = {
  premiere: { time: 'It’s a setting, not a job. Choose Premiere when you schedule the upload.', budget: 'A Premiere is free. It’s a setting when you schedule the upload.', footage: 'You can Premiere a lyric video or a visualiser too.' },
  refresh: { time: 'Just do the most-watched video. Leave the rest.' }, comments: { time: 'Just do the most-watched video. Leave the rest.' }, related: { time: 'Just link the Short with the most views. Leave the rest.' },
  playlists: { time: 'Just tidy the one people see first. Leave the rest.' }, spotlight: { time: 'It’s one setting in YouTube Studio, under Customisation.' }, spread: { time: 'Schedule them all in one go, and YouTube puts each one out for you.' }, collab: { time: 'It’s part of uploading, so add them then.' },
};
export const instead = (p, w) => OWN[p]?.[w] ?? TRY[w];

export const AGAIN = { omv: 'Official videos', shorts: 'Shorts', live: 'Live or acoustic', bts: 'Behind the scenes', lyric: 'Lyric videos', premiere: 'The Premiere', build: 'The build-up' };
export const CHANGE = { earlier: 'Start earlier', film: 'Film more', signoff: 'Get sign-off sooner', more: 'Post more often', after: 'Keep going after release', budget: 'Set some budget aside', same: 'Nothing, it worked' };
const row = (k, list) => `<div class="chips">${Object.keys(list).map(v => `<button data-felt="${k}:${v}" aria-pressed="false">${list[v]}</button>`).join('')}</div>`;
export const feltHtml = () => `<section class="felt"><h2>How did it feel?</h2><p>The numbers only say so much. Tap any that fit.</p><h3>What would you do again?</h3>${row('again', AGAIN)}<h3>What would you change?</h3>${row('change', CHANGE)}<p class="hush2">We only count the taps. Nobody sees who made them.</p></section>`;

/** Which pages hold people. A page counts as read once it's been on screen long enough to read it, by someone who's there. */
export function watch({ page, busy, send, signal }) {
  const on = new Map(), told = new Set(), want = new Map(); let here = Date.now();
  const flush = () => { const es = []; on.forEach((ms, k) => { for (const e of [ms >= 800 && `see:${k}`, ms >= want.get(k) && `read:${k}`]) if (e && !told.has(e)) { told.add(e); es.push(e); } }); if (es.length) send(es); };
  const t = setInterval(() => {
    if (document.hidden || busy() || Date.now() - here > 45e3) return;
    const s = page(), k = s?.className.match(/\bs-([a-z]+)/)?.[1]; if (!k) return;
    if (!want.has(k)) want.set(k, Math.min(10e3, Math.max(3e3, s.textContent.trim().split(/\s+/).length * 120)));
    on.set(k, (on.get(k) ?? 0) + 400);
  }, 400);
  for (const e of ['scroll', 'pointerdown', 'pointermove', 'keydown']) addEventListener(e, () => { here = Date.now(); }, { signal, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }, { signal }); addEventListener('pagehide', flush, { signal });
  signal.addEventListener('abort', () => { clearInterval(t); flush(); });
}
