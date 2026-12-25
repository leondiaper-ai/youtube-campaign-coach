/** The rack on the first page: one sleeve for each thing you can ask for. Flick through it, or pull one out to start there. */
const bars = (hs, w, y = 60) => hs.map((h, i) => `<rect x="${i * 100 / hs.length + .8}" y="${y - h}" width="${w}" height="${h}"/>`).join('');
const heart = 'M0 14C-26 -4 -17 -25 -4 -21 -1.5 -20 0 -17 0 -15 0 -17 1.5 -20 4 -21 17 -25 26 -4 0 14Z';
const tile = (x, y, on) => `<g transform="translate(${x} ${y})">${on ? '<rect width="28" height="17" rx="2.4"/><path d="M11 4.5v8l7-4z" fill="var(--c)"/>' : '<rect x=".8" y=".8" width="26.4" height="15.4" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.4"/>'}</g>`;
const run = (y, xs) => xs.map(([x, w]) => `<rect x="${x}" y="${y}" width="${w}" height="12" rx="6"/>`).join('');
const SLEEVES = [
  ['plan', 'Release<br>coming?', '#b9a0ff', '#111', run(4, [[8, 30], [58, 50]]) + run(22, [[0, 14], [24, 46], [80, 30]]) + run(40, [[6, 12], [24, 12], [42, 12], [60, 12], [78, 12]])],
  ['after', 'Compare<br>the last one', '#0c4b3b', '#f6efe0', bars([18, 34, 24, 12, 28, 16], 14.6, 38) + `<g fill="#c9f53a">${[18, 34, 24, 12, 28, 16].map((h, i) => `<rect x="${i * 100 / 6 + .8}" y="40" width="14.6" height="${h * .6}" opacity="${.85 - i * .06}"/>`).join('')}</g>`],
  ['fix', 'What’s<br>wrong?', '#ff3b2f', '#111', [[2, 34], [11, 46], [20, 30], [29, 54], [72, 26], [81, 44], [90, 58]].map(([x, h]) => `<rect x="${x}" y="${60 - h}" width="7" height="${h}"/>`).join('') + '<rect x="39.8" y="20" width="28.4" height="46" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 3"/>'],
  ['moment', 'Gone<br>viral?', '#19d3c5', '#111', [[4, 5], [13, 7], [22, 5], [31, 8], [40, 6], [49, 9], [58, 24]].map(([x, h]) => `<rect x="${x}" y="${60 - h}" width="7" height="${h}"/>`).join('') + '<path d="M67 60V20h-9L74 0l16 20h-9v40z"/>'],
  ['good', 'What’s<br>working?', '#c9f53a', '#111', bars([14, 22, 18, 34, 28, 58], 14.6)],
  ['audit', 'What’s<br>missing?', '#2546ff', '#f6efe0', [[4, 2, 1], [36, 2, 0], [68, 2, 1], [4, 22, 1], [36, 22, 1], [68, 22, 0], [4, 42, 0], [36, 42, 1], [68, 42, 1]].map(t => tile(...t)).join('')],
  ['fans', 'Fan<br>favourites', '#ff9fce', '#111', [[4.6, '#111'], [3.5, '#ff3b2f'], [2.4, '#ff9fce'], [1.3, '#111']].map(([k, c]) => `<path d="${heart}" transform="translate(35 41) scale(${k * .35})" fill="${c}"/>`).join('')],
  ['all', 'The full<br>deep dive', '#ffb81f', '#111', [58, 46, 34, 22, 10].map((r, i) => `<circle cx="34" cy="52" r="${r}" fill="${i % 2 ? '#ffb81f' : '#111'}"/>`).join('')],
];
export const FLAT = SLEEVES.map(([, , c, k]) => [c, k]);
const plain = s => s.replace(/[&<>"]/g, q => `&#${q.charCodeAt(0)};`);
/** The same sleeves, laid flat, once we know who it's about. The small line is what we've already found. */
export const sleeveHtml = o => { const [job, name, c, k, art] = SLEEVES.find(s => s[0] === o.value); return `<button class="j-${job}${o.why ? ' lead' : ''}" data-v="${job}" style="--c:${c};--k:${k}"><b>${o.title ? plain(o.title).replace('\n', '<br>') : name}</b>${o.why ? `<small>${plain(o.why)}</small>` : o.tag ? `<small>${plain(o.tag)}</small>` : ''}<svg viewBox="0 0 100 60" preserveAspectRatio="${/fix|good|after|moment/.test(job) ? 'none' : 'xMidYMin slice'}" aria-hidden="true" fill="currentColor">${art}</svg></button>${o.why ? '<p class="or">Or pick one</p>' : ''}`; };
export const rackHtml = want => `<div class="rack" role="group" aria-label="Or start with what you need">${SLEEVES.map(([job, name, c, k, art], i) => `<button type="button" class="sl${job === (want ?? 'plan') ? ' on' : ''}" data-job="${job}" aria-pressed="${job === want}" style="--c:${c};--k:${k};--i:${i}"><i class="disc"></i><span class="card"><b>${name}</b><svg viewBox="0 0 100 60" aria-hidden="true" fill="currentColor">${art}</svg></span></button>`).join('')}</div>`;

/** Turns one sleeve to face you every few seconds, until someone takes over. */
export function flick(el, pick) {
  const all = [...el.children]; let at = Math.max(0, all.findIndex(b => b.classList.contains('on'))), timer = 0;
  const face = (i, move = true) => {
    at = i; all.forEach((b, n) => b.classList.toggle('on', n === i));
    if (move && el.scrollWidth > el.clientWidth) { const w = all[0].offsetWidth, step = w * (1 - .34); el.scrollTo({ left: Math.max(0, i * step - (el.clientWidth - w * 1.3) / 2), behavior: 'smooth' }); }
  };
  const halt = () => { clearInterval(timer); timer = 0; };
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches && !all.some(b => b.getAttribute('aria-pressed') === 'true')) timer = setInterval(() => { if (!el.isConnected) return halt(); if (!document.hidden) face((at + 1) % all.length); }, 2600);
  el.addEventListener('pointerdown', halt); el.addEventListener('wheel', halt, { passive: true });
  all.forEach((b, i) => {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { halt(); face(i, false); } });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { halt(); face(i); } });
    b.addEventListener('click', () => { halt(); const was = b.getAttribute('aria-pressed') === 'true'; all.forEach(x => x.setAttribute('aria-pressed', x === b && !was)); face(i); pick(was ? null : b.dataset.job, b.querySelector('b').innerText.replace(/\s+/g, ' ')); });
  });
  return halt;
}
