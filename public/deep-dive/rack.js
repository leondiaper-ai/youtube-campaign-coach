/** The fairground on the first page: one pavilion for each thing you can ask for. Every building shows what it's for. */
const INK = '#0e1550', B = 'var(--b)';
const col = (x, y, w, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${100 - y}"${r ? ` rx="${r}"` : ''}/>`;
/** Expo '67's dome, with some of the panels still to go in. */
const dome = () => {
  const out = [], R = 49, w = 14, h = w * .866, gone = new Set([4, 9, 13, 20, 27, 31]); let n = 0;
  for (let row = 0; row < 5; row++) for (let i = -8; i < 9; i++) {
    const y = 100 - row * h, up = (i + row) % 2 === 0, x = 50 + i * w / 2, p = up ? [[x - w / 2, y], [x + w / 2, y], [x, y - h]] : [[x - w / 2, y - h], [x + w / 2, y - h], [x, y]];
    if (p.some(([a, b]) => Math.hypot(a - 50, b - 100) > R)) continue;
    const c = [p.reduce((q, v) => q + v[0], 0) / 3, p.reduce((q, v) => q + v[1], 0) / 3], pts = p.map(([a, b]) => `${(c[0] + (a - c[0]) * .86).toFixed(1)},${(c[1] + (b - c[1]) * .86).toFixed(1)}`).join(' ');
    out.push(gone.has(n++) ? `<polygon points="${pts}" fill="none" stroke="currentColor" stroke-width=".9" stroke-dasharray="1.6 1.4"/>` : `<polygon points="${pts}"/>`);
  }
  return `${out.join('')}<path d="M1 100a49 49 0 0 1 98 0" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
};
const heart = (x, y, k) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k})" d="M0 9C-15 -2 -10 -13 -3 -11.5 -1 -11 0 -9 0 -8 0 -9 1 -11 3 -11.5 10 -13 15 -2 0 9Z"/>`;
const round = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2)).join('');
const ART = {
  // The monorail runs on, stop after stop.
  plan: `<rect x="48.6" y="4" width="2.8" height="60"/><path d="M30 24q20-13 40 0l-9 5H39z"/><rect x="0" y="66" width="100" height="4.5"/>${[12, 50, 88].map(x => `<path d="M${x - 8} 70h16l-5 8v22h-6V78z"/>`).join('')}<path d="M10 64V52q0-8 10-8h52q14 0 20 20z"/><g fill="${B}">${[18, 30, 42, 54].map(x => `<rect x="${x}" y="49" width="8.5" height="7" rx="1.4"/>`).join('')}<path d="M67 49h6q6 1 9 7H67z"/></g>`,
  // Last time and this time, side by side.
  after: `<g fill="none" stroke="currentColor" stroke-width="1.8">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<path d="M12 ${98 - i * 7}h30"/>`).join('')}<path d="M12 100V48h6v-8h18v8h6v52"/></g>${col(56, 26, 32)}<rect x="62" y="16" width="20" height="12"/><rect x="70.6" y="2" width="2.8" height="16"/><g fill="${B}">${[34, 45, 56, 67, 78, 89].map(y => `<rect x="61" y="${y}" width="22" height="4.4"/>`).join('')}</g><rect x="42" y="66" width="15" height="3.4"/>`,
  // Six columns should be seven.
  fix: `<path d="M0 40Q50 22 100 40v7H0z"/><rect x="48.4" y="12" width="3.2" height="22"/><path d="M51 13l17 5.5-17 5.5z"/>${[4, 18.5, 33, 62, 76.5, 91].map(x => col(x, 47, 6)).join('')}<rect x="48.4" y="48" width="4.6" height="51" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3.4 2.6"/><rect x="0" y="95" width="42" height="5"/><rect x="60" y="95" width="40" height="5"/>`,
  // Straight up.
  moment: `${[[2, 88], [12, 82], [22, 86], [70, 84], [80, 80], [90, 87]].map(([x, y]) => col(x, y, 8)).join('')}<path d="M50 1C63 14 66 32 65 58l10 13v15l-13-8H38l-13 8V71l10-13C34 32 37 14 50 1Z"/><g fill="${B}"><circle cx="50" cy="34" r="7.4"/><rect x="36" y="58" width="28" height="3"/><rect x="36" y="64" width="28" height="3"/></g><circle cx="50" cy="34" r="4"/><path d="M42 81h16l-8 19z"/>`,
  // The best one's the tallest, with the ball on top.
  good: `${[[1, 72], [17, 60], [33, 66], [49, 44], [65, 52]].map(([x, y]) => `<path d="M${x} 100V${y + 6.5}a6.5 6.5 0 0 1 13 0V100z"/>`).join('')}<path d="M81 100l5.4-68h3.2L95 100z"/><circle cx="88" cy="22" r="10.5"/><path d="M74 25q14 7 28 -6" fill="none" stroke="${B}" stroke-width="1.8"/>`,
  audit: dome(),
  // The ride everyone queues for.
  fans: `<path d="M50 48L30 100M50 48l20 52" fill="none" stroke="currentColor" stroke-width="3.4"/><circle cx="50" cy="46" r="34" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="50" cy="46" r="27" fill="none" stroke="currentColor" stroke-width="1.1"/><g stroke="currentColor" stroke-width="1.1">${round(10, a => `<path d="M50 46L${(50 + 34 * Math.cos(a)).toFixed(1)} ${(46 + 34 * Math.sin(a)).toFixed(1)}"/>`)}</g>${round(10, a => heart(50 + 36 * Math.cos(a), 47 + 36 * Math.sin(a), .62))}<circle cx="50" cy="46" r="10.5" fill="${B}"/>${heart(50, 47.5, .95)}<rect x="22" y="96" width="56" height="4"/>`,
  // The whole world of it.
  all: `<path d="M50 80L34 100h32z"/><circle cx="50" cy="45" r="34"/><g fill="none" stroke="${B}" stroke-width="1.7"><ellipse cx="50" cy="45" rx="13" ry="34"/><ellipse cx="50" cy="45" rx="25.5" ry="34"/><path d="M50 11v68M16 45h68M21 28q29 9 58 0M21 62q29 -9 58 0"/></g><g fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="50" cy="45" rx="48" ry="13" transform="rotate(-24 50 45)"/><ellipse cx="50" cy="45" rx="48" ry="11" transform="rotate(22 50 45)"/></g>`,
};
const PAVILIONS = [
  ['plan', 'Release<br>coming?', '#38d0c4'], ['after', 'Compare<br>the last one', '#ffe9c2'], ['fix', 'What’s<br>wrong?', '#ff5136'], ['moment', 'Gone<br>viral?', '#ffc530'],
  ['good', 'What’s<br>working?', '#c5e84a'], ['audit', 'What’s<br>missing?', '#6cb2ff'], ['fans', 'Fan<br>favourites', '#ff9cc4'], ['all', 'The full<br>deep dive', '#ff8b2b'],
];
export const FLAT = PAVILIONS.map(([, , c]) => [c, INK]);
const draw = job => `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true" fill="currentColor">${ART[job]}</svg>`;
const plain = s => s.replace(/[&<>"]/g, q => `&#${q.charCodeAt(0)};`);
/** The same buildings as posters, once we know who it's about. The small line is what we've already found. */
export const cardHtml = o => { const [job, name, c] = PAVILIONS.find(s => s[0] === o.value); return `<button class="j-${job}${o.why ? ' lead' : ''}" data-v="${job}" style="--c:${c};--k:${INK};--b:${c}"><b>${o.title ? plain(o.title).replace('\n', '<br>') : name}</b>${o.why ? `<small>${plain(o.why)}</small>` : o.tag ? `<small>${plain(o.tag)}</small>` : ''}${draw(job)}</button>${o.why ? '<p class="or">Or pick one</p>' : ''}`; };
export const rackHtml = want => `<div class="dusk" aria-hidden="true"><div class="sun"></div></div><div class="fair" role="group" aria-label="Or start with what you need">${PAVILIONS.map(([job, name, c], i) => `<button type="button" class="pav${job === (want ?? 'plan') ? ' on' : ''}" data-job="${job}" aria-pressed="${job === want}" style="--c:${c};--i:${i}">${draw(job)}<b>${name}</b></button>`).join('')}</div>`;
/** Their picture as the globe at the middle of the fair, with the rings going round it. */
export const globe = img => `<span class="orb" aria-hidden="true">${img}<svg viewBox="0 0 100 100" fill="none" stroke="currentColor"><g class="r1"><ellipse cx="50" cy="50" rx="49" ry="15"/><circle cx="99" cy="50" r="2.6" fill="currentColor" stroke="none"/></g><g class="r2"><ellipse cx="50" cy="50" rx="49" ry="12"/><circle cx="1" cy="50" r="2" fill="currentColor" stroke="none"/></g></svg></span>`;

/** Lights one pavilion every few seconds, and the sun goes with it, until someone takes over. */
export function flick(el, pick) {
  const all = [...el.children], sun = el.previousElementSibling.firstElementChild; let at = Math.max(0, all.findIndex(b => b.classList.contains('on'))), timer = 0, until = 0, going = 0;
  // The buildings change width as they light up, so the sun keeps pace until they've settled.
  const follow = () => { going = 0; if (!el.isConnected) return; const r = all[at].getBoundingClientRect(), box = el.parentElement.getBoundingClientRect(); sun.style.transform = `translateX(${(r.left - box.left + r.width / 2).toFixed(1)}px)`; going = performance.now() < until ? requestAnimationFrame(follow) : 0; };
  const chase = (ms = 900) => { until = performance.now() + ms; if (!going) follow(); };
  const face = (i, move = true) => {
    at = i; all.forEach((b, n) => b.classList.toggle('on', n === i)); chase();
    if (move && el.scrollWidth > el.clientWidth + 4) el.scrollTo({ left: Math.max(0, all[i].offsetLeft - (el.clientWidth - all[i].offsetWidth) / 2), behavior: 'smooth' });
  };
  const halt = () => { clearInterval(timer); timer = 0; };
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches && !all.some(b => b.getAttribute('aria-pressed') === 'true')) timer = setInterval(() => { if (!el.isConnected) return halt(); if (!document.hidden) face((at + 1) % all.length); }, 3200);
  el.addEventListener('pointerdown', halt); el.addEventListener('wheel', halt, { passive: true }); el.addEventListener('scroll', () => chase(120), { passive: true });
  const size = () => { if (el.isConnected) chase(60); else removeEventListener('resize', size); }; addEventListener('resize', size);
  all.forEach((b, i) => {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { halt(); face(i, false); } });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { halt(); face(i); } });
    b.addEventListener('click', () => { halt(); const was = b.getAttribute('aria-pressed') === 'true'; all.forEach(x => x.setAttribute('aria-pressed', x === b && !was)); face(i); pick(was ? null : b.dataset.job, b.querySelector('b').innerText.replace(/\s+/g, ' ')); });
  });
  chase(400); document.fonts?.ready.then(() => chase(200));
  return halt;
}
