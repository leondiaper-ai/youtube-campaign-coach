/** What people watch while the deck is being made: the channel in big numbers, one at a time, with the artist's own pictures in a striped doorway. It's still our page: their look arrives with the deck. */
import { esc, pic } from './deck.js';

const HOLD = 4600, READ = 6200, JOBS = ['Finding the one idea', 'Writing it their way', 'Checking every line against the facts'];
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const figure = n => Math.round(n).toLocaleString('en-GB');

/** Starts it and hands back a way to stop. A tap moves it on. */
export function reel(app, brief) {
  const facts = brief.facts, live = app.getAttribute('aria-live'); let at = -1, next, tick, end = '';
  // Real frames where we have them, the thumbnail where we don't.
  const shot = c => pic(c.id, brief.clips[c.id] ?? { hd: c.hd, short: c.short, frame: brief.frames[c.id]?.[0] ?? (c.short ? -1 : 0), zoom: brief.frames[c.id]?.[1] });
  app.className = 'mk in watch'; app.setAttribute('aria-live', 'off'); scrollTo(0, 0);
  app.innerHTML = `<div class="top"><span class="who">${brief.avatar ? `<img src="${esc(brief.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}<span>${esc(brief.artist)}</span></span></div>
    <div class="arch" aria-hidden="true"><div><div><div class="shots">${facts.map(f => `<div>${shot(f.clip)}</div>`).join('')}</div></div></div></div>
    <div class="fact"></div>
    <div class="foot"><p role="status"></p><div class="ticks" aria-hidden="true">${'<i></i>'.repeat(60)}</div></div>`;
  const box = app.querySelector('.fact'), shots = [...app.querySelectorAll('.shots>div')], bars = [...app.querySelectorAll('.ticks i')], job = app.querySelector('[role=status]'), began = performance.now();
  app.querySelectorAll('.shots img').forEach(i => { i.loading = 'eager'; });

  // Long ones come down a step at a time until they clear the progress bar.
  const foot = app.querySelector('.foot'), roof = app.querySelector('.top'), door = app.querySelector('.arch');
  const drop = w => { const side = getComputedStyle(box).alignSelf === 'end', room = foot.offsetTop - (side ? roof.offsetTop + roof.offsetHeight : door.offsetTop + door.offsetHeight) - 24; for (let i = 0; i < 12 && box.offsetHeight > room; i++) w.style.fontSize = `${parseFloat(getComputedStyle(w).fontSize) * .93}px`; };
  // Sized on the finished number, so it never jumps while it counts.
  const fit = () => { const b = box.querySelector('.n'); if (!b) { const w = box.querySelector('.w'); w.style.fontSize = ''; return drop(w); } const now = b.textContent; b.textContent = end; b.style.fontSize = ''; const w = b.scrollWidth, room = box.clientWidth; if (w > room) b.style.fontSize = `${parseFloat(getComputedStyle(b).fontSize) * room / w * .985}px`; drop(b); b.textContent = now; };
  const show = () => {
    at = (at + 1) % facts.length; const f = facts[at]; clearTimeout(next); cancelAnimationFrame(tick);
    shots.forEach((s, i) => s.classList.toggle('on', i === at));
    end = f.n != null ? `${figure(f.n)}${f.unit ?? ''}` : f.big;
    box.className = `fact ${f.kind}`;
    box.innerHTML = `${f.kind === 'number' ? '' : `<p class="k">${f.kind === 'tip' ? 'YouTube’s advice' : 'From the comments'}</p>`}<p class="${f.kind === 'number' ? 'n' : 'w'}">${f.kind === 'quote' ? `“${esc(end)}”` : esc(end).replace(/(\w)-(\w)/g, '$1\u2011$2')}</p><p class="l">${esc(f.line)}</p>${f.note ? `<p class="x">${esc(f.note)}</p>` : ''}`;
    fit();
    if (f.n != null && !calm()) {
      const b = box.querySelector('.n'), t0 = performance.now(), took = f.n > 999 ? 1500 : 900;
      const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / took)), e = 1 - (1 - k) ** 4; b.textContent = `${figure(f.n * e)}${f.unit ?? ''}`; if (k < 1) tick = requestAnimationFrame(step); };
      step(t0);
    }
    next = setTimeout(show, f.kind === 'number' ? HOLD : READ);
  };
  // It can't know exactly how long is left, so it moves quickly at first and never claims to be finished.
  const pace = brief.writes ? 26 : 3, move = () => {
    const s = (performance.now() - began) / 1000, on = Math.floor(bars.length * .96 * (1 - Math.exp(-s / pace)));
    bars.forEach((b, i) => b.classList.toggle('on', i <= on));
    const now = brief.writes ? JOBS[s < 9 ? 0 : s < 28 ? 1 : 2] : 'Putting it together'; if (job.textContent !== now) job.textContent = now;
  };
  move(); show(); const run = setInterval(move, 300); app.addEventListener('click', show); addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
  return () => { clearInterval(run); clearTimeout(next); cancelAnimationFrame(tick); app.removeEventListener('click', show); removeEventListener('resize', fit); if (live) app.setAttribute('aria-live', live); };
}
