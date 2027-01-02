/** The first page: eight panels, one for each thing you can ask for. Each has a striped sign, the way Expo 67 and Mexico 68 marked their pavilions. */
import { pour } from './metal.js';

const INK = '#111111';
const n = i => `style="--n:${i}"`, fill = 'class="f"';
const arch = (x, y, r, i) => `<path ${n(i)} d="M${x - r} 100V${y}a${r} ${r} 0 0 1 ${2 * r} 0V100"/>`;
const heart = (k, i) => `<path ${n(i)} transform="translate(50 52) scale(${k}) translate(-50 -52)" stroke-width="${(7 / k).toFixed(1)}" d="M50 93C15 66 5 49 5 32A22.6 22.6 0 0 1 50 25A22.6 22.6 0 0 1 95 32C95 49 85 66 50 93Z"/>`;
const SIGNS = {
  // Something on its way up.
  plan: `<path ${n(0)} ${fill} d="M39 50a11 11 0 0 1 22 0z"/>${[20.5, 33.5, 46.5].map((r, i) => `<path ${n(i + 1)} d="M${50 - r} 50a${r} ${r} 0 0 1 ${2 * r} 0"/>`).join('')}${[60, 73, 86, 99].map((y, i) => `<path ${n(i + 1)} d="M0 ${y - 2.5}H100"/>`).join('')}`,
  // The same thing twice, one taller.
  after: `${arch(24, 68, 20.5, 1)}${arch(24, 68, 7.5, 0)}${arch(76, 24, 20.5, 2)}${arch(76, 24, 7.5, 1)}`,
  // Two halves that don't line up.
  fix: [40, 27, 14].map((r, i) => `<path ${n(2 - i)} d="M50 ${46.7 - r}a${r} ${r} 0 0 0 0 ${2 * r}"/><path ${n(2 - i)} d="M50 ${53.3 - r}a${r} ${r} 0 0 1 0 ${2 * r}"/>`).join(''),
  // Going everywhere at once.
  moment: `<circle ${n(0)} ${fill} cx="50" cy="50" r="8"/>${Array.from({ length: 20 }, (_, i) => `<path ${n(1 + i % 2)} ${fill} transform="rotate(${i * 18} 50 50)" d="M48.6 ${i % 2 ? 34 : 36}L45.6 ${i % 2 ? 12 : 0}h8.8L51.4 ${i % 2 ? 34 : 36}z"/>`).join('')}`,
  // Each one beats the last.
  good: [72, 54, 36, 18, 0].map((y, i) => `<path ${n(i)} ${fill} d="M${i * 22} 100V${y + 6}a6 6 0 0 1 12 0V100z"/>`).join(''),
  // One hasn't turned up.
  audit: Array.from({ length: 9 }, (_, i) => `<circle ${n(i % 3 + Math.floor(i / 3))} cx="${14 + 36 * (i % 3)}" cy="${14 + 36 * Math.floor(i / 3)}" ${i === 5 ? 'r="12.5" stroke-width="3"' : `r="14" ${fill}`}/>`).join(''),
  fans: [1, .7, .4].map((k, i) => heart(k, 2 - i)).join('') + `<path ${n(0)} ${fill} transform="translate(50 52) scale(.13) translate(-50 -52)" d="M50 93C15 66 5 49 5 32A22.6 22.6 0 0 1 50 25A22.6 22.6 0 0 1 95 32C95 49 85 66 50 93Z"/>`,
  // The whole world of it.
  all: `<circle ${n(2)} cx="50" cy="50" r="46.5"/><ellipse ${n(1)} cx="50" cy="50" rx="30" ry="46.5"/><ellipse ${n(0)} cx="50" cy="50" rx="12" ry="46.5"/><path ${n(1)} d="M4 50H96"/>`,
};
// Each colour, the lighter one it fades up into, and the one that catches the edge of the metal.
const JOBS = [
  ['plan', 'Release<br>coming?', '#ff3b2f', '#ff8f5a', '#ffb0dc'], ['after', 'Compare<br>the last one', '#a88bff', '#ddceff', '#a5ecff'], ['fix', 'What’s<br>wrong?', '#ffa51a', '#ffe08a', '#ffab8a'], ['moment', 'Gone<br>viral?', '#b4ec2f', '#efffa3', '#93f7d6'],
  ['good', 'What’s<br>working?', '#62c0fa', '#c4ebff', '#cdbcff'], ['audit', 'What’s<br>missing?', '#ff6a1c', '#ffb868', '#ff9db4'], ['fans', 'Fan<br>favourites', '#ff86c0', '#ffd2e6', '#ffcf9e'], ['all', 'The full<br>deep dive', '#e6d8b8', '#fffdf7', '#c4e6ff'],
];
export const FLAT = JOBS.map(([, , c]) => [c, INK]);
export const tint = job => JOBS.find(j => j[0] === job)?.slice(2);
// Light, dark, light: the banding that makes a flat shape read as metal.
const fade = (id, a, b, y) => `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${y * .3}" y1="0" x2="${y * .7}" y2="${y}">${[[0, a], [.3, b], [.47, `color-mix(in srgb,${a} 45%,#fff)`], [.56, a], [.8, b], [1, a]].map(([o, k]) => `<stop offset="${o}" style="stop-color:${k}"/>`).join('')}</linearGradient></defs>`;
export const sign = job => { const [c, hi] = tint(job); return `<svg class="sign" style="--fade:url(#s-${job})" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true" stroke-width="7">${fade(`s-${job}`, hi, c, 100)}${SIGNS[job]}</svg>`; };
const plain = s => s.replace(/[&<>"]/g, q => `&#${q.charCodeAt(0)};`);
/** The same signs as cards, once we know who it's about. The small line is what we've already found. */
export const cardHtml = o => { const [job, name, c, hi] = JOBS.find(s => s[0] === o.value); return `<button class="j-${job}${o.why ? ' lead' : ''}" data-v="${job}" style="--c:${c};--hi:${hi}"><b>${o.title ? plain(o.title).replace('\n', '<br>') : name}</b>${o.why ? `<small>${plain(o.why)}</small>` : o.tag ? `<small>${plain(o.tag)}</small>` : ''}${sign(job)}</button>${o.why ? '<p class="or">Or pick one</p>' : ''}`; };
/** What the tool is called. Change it here, and in index.html, where the share card's words and picture live too. Never put YouTube in it: their rules. What it makes is still a deep dive. */
export const NAME = 'Bloom';
/** YouTube's own badge exactly as they supply it: never recoloured or redrawn, and it has to link to them. */
export const credit = (by = '') => `<p class="credit">${by && `<span>${by}</span>`}<a class="ytd" href="https://www.youtube.com/" target="_blank" rel="noopener"><img src="https://developers.google.com/static/youtube/images/developed-with-youtube-sentence-case-light.png" width="280" height="100" alt="Developed with YouTube"></a></p>`;
/** The end of one deck is the start of the next. Same signs as the first page, and it already knows who it's about. */
const ONWARD = [
  ['plan', 'New album?', 'Let’s plan it.', 'plan', 'album'], ['moment', 'New single?', 'Let’s roll it out.', 'plan', 'single'], ['all', 'Going on tour?', 'Let’s use it.', 'plan', 'tour'],
  ['good', 'What’s working?', 'Let’s do more of it.', 'good'], ['fans', 'What do fans love?', 'Let’s find out.', 'fans'], ['audit', 'What’s missing?', 'Let’s check it all.', 'audit'], ['fix', 'Something off?', 'Let’s fix it.', 'fix'],
];
export const onwardHtml = (artist, job, next) => {
  // A plan's already made if something's on the way, and nobody needs the deck they're reading again.
  const planned = job === 'plan' || (next && next !== 'none'), xs = ONWARD.filter(o => (o[4] ? !planned : o[3] !== job)).slice(0, 6);
  return `<section class="onw"><h2>What’s next for ${plain(artist)}?</h2><p>Pick one and we’ll make it. We already know the channel.</p><div>${xs.map(([s, name, line, j, n]) => { const [c, hi] = tint(s); return `<button data-onward="${j}"${n ? ` data-next="${n}"` : ''} style="--c:${c};--hi:${hi}"><b>${name}</b><small>${line}</small>${sign(s)}</button>`; }).join('')}</div></section>`;
};
/* The end of a deck made since 2 January 2027. Cards that open pages already made, then only what's really next. */
const BEYOND = ['good', 'fans', 'audit'].map(j => ONWARD.find(o => o[3] === j));
const booth = ([s, name, line], attrs, foot = '') => { const [c, hi] = tint(s); return `<button ${attrs} style="--c:${c};--hi:${hi}"><b>${name}</b><small>${line}</small>${foot && `<em>${foot}</em>`}${sign(s)}</button>`; };
const lead = m => Number(['faves', 'audit'].includes(m.slide.id));
/** In the order of the cards, so what opens reads the same way round. */
export const beyond = more => BEYOND.map(o => ({ o, pages: more.filter(m => (m.in ?? 'audit') === o[3]).sort((p, q) => lead(q) - lead(p)) })).filter(g => g.pages.length);
export const beyondHtml = (more, opened) => `<section class="onw onw-in"><h2>There’s more, if you want it.</h2><p>It’s already made. Each one opens right here.</p><div>${beyond(more).map(({ o, pages }) => { const on = pages.every(m => opened.has(m.slide.id)); return booth(o, `data-beyond="${o[3]}" aria-expanded="${on}"`, on ? 'Close' : pages.length === 1 ? plain(pages[0].name) : `${pages.length} more pages`); }).join('')}</div></section>`;
export const nextHtml = (artist, job, next) => {
  const planned = job === 'plan' || job === 'after' || (next && next !== 'none'), xs = [...(planned ? [] : ONWARD.filter(o => o[4])), ...(job === 'all' || job === 'after' ? [] : [['all', 'Want it all?', 'See the full deep dive.', 'all']])];
  return xs.length ? `<section class="onw onw-on"><h2>What’s next for ${plain(artist)}?</h2><div>${xs.map(o => booth(o, `data-onward="${o[3]}"${o[4] ? ` data-next="${o[4]}"` : ''}`)).join('')}</div></section>` : '';
};
/** Where it's gone, said once. Nobody has to sign in: it's there for anyone with more than one artist to look after. */
export const keptHtml = you => `<section class="keep" id="kept"><div>${you.made || you.kept ? `<h2>${you.made ? 'Saved' : 'Kept'}.</h2><p>${you.signed ? 'It’s in your deep dives, on any device.' : 'It’s in your deep dives, in this browser. Sign in and they’ll be on your other devices too.'}</p>` : '<h2>Want to keep this one?</h2><p>It goes in your deep dives, so you can find it again. No sign-up.</p>'}</div>
  <div class="ka">${you.made || you.kept ? '' : '<button class="go" data-a="keep">Keep it</button>'}<button class="${you.made || you.kept ? 'go' : ''}" data-a="another">${you.made || you.kept ? 'Do another artist' : 'Make one for another artist'}</button>${you.made || you.kept ? '<button data-a="mine">Your deep dives</button>' : ''}${(you.made || you.kept) && !you.signed ? '<button data-a="signin">Sign in</button>' : ''}${you.kept ? '<button data-a="unkeep">Take it off my list</button>' : ''}</div><p role="status"></p></section>`;
export const rackHtml = want => `<div class="signs" role="group" aria-label="Or start with what you need">${JOBS.map(([job, name, c, hi], i) => `<button type="button" class="booth${job === (want ?? 'plan') ? ' on' : ''}" data-job="${job}" aria-pressed="${job === want}" style="--c:${c};--hi:${hi}"><b>${name}</b>${sign(job)}</button>`).join('')}</div>`;
/** Their picture in a doorway, with the stripes going out from it. */
export const gate = img => `<span class="gate" aria-hidden="true"><svg viewBox="0 0 200 150" fill="none" stroke="url(#s-gate)" stroke-width="8">${fade('s-gate', 'var(--lift)', 'var(--lit)', 150)}${[60, 76, 92].map((r, i) => `<path ${n(i)} d="M${100 - r} 150V96a${r} ${r} 0 0 1 ${2 * r} 0V150"/>`).join('')}</svg>${img}</span>`;

/** The mist takes the colour of whatever's lit, and sits behind it. The metal goes inside it. */
let now = 'plan';
export function glow(el, job, x) { const [c, hi] = tint(job); now = job; el?.style.setProperty('--lit', c); el?.style.setProperty('--lift', hi); if (x !== undefined) el?.style.setProperty('--x', `${x.toFixed(1)}%`); }
export function shine(app, job = now) {
  const door = app.querySelector('.gate'), page = app.classList.contains('in');
  pour(page ? app : door ?? app.querySelector('.booth.on,.squares .lead'), tint(job), { calm: page ? 2 : door ? 0 : 1, big: page ? .95 : door ? 1.35 : 1.05 });
}

/** Lights one panel every few seconds until someone takes over. The Start button takes its colour. */
export function flick(el, pick) {
  const all = [...el.children]; let at = Math.max(0, all.findIndex(b => b.classList.contains('on'))), timer = 0;
  const face = (i, move = true) => {
    at = i; all.forEach((b, k) => b.classList.toggle('on', k === i)); glow(el.parentElement, JOBS[i][0], el.scrollWidth > el.clientWidth + 4 ? 36 : (i + .5) / all.length * 100); if (el.parentElement) shine(el.parentElement);
    // On a phone the lit panel is wider than the rest, so its place is worked out from the narrow width.
    if (move && el.scrollWidth > el.clientWidth + 4) { const w = Math.min(...all.map(b => b.offsetWidth)); el.scrollTo({ left: Math.max(0, i * w), behavior: 'smooth' }); }
  };
  const halt = () => { clearInterval(timer); timer = 0; };
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches && !all.some(b => b.getAttribute('aria-pressed') === 'true')) timer = setInterval(() => { if (!el.isConnected) return halt(); if (!document.hidden) face((at + 1) % all.length); }, 3400);
  el.addEventListener('pointerdown', halt); el.addEventListener('wheel', halt, { passive: true });
  all.forEach((b, i) => {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { halt(); face(i, false); } });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { halt(); face(i); } });
    b.addEventListener('click', () => { halt(); const was = b.getAttribute('aria-pressed') === 'true'; all.forEach(x => x.setAttribute('aria-pressed', x === b && !was)); face(i); pick(was ? null : b.dataset.job, b.querySelector('b').innerText.replace(/\s+/g, ' ')); });
  });
  face(at, at > 0);
  return halt;
}
