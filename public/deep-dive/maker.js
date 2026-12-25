/** The way in: who, a few taps, a look, done. */
import { dress, esc, font, pic, showDeck, slideHtml } from './deck.js';
import { reel } from './reel.js';

const app = document.getElementById('app');
const API = '/api/deep-dive/';
const say = {
  empty: 'Type an artist’s name to start.', none: 'We couldn’t find that channel. Try the @ from their YouTube page, or paste a link.',
  slow: 'That’s a lot of deep dives in one go. Give it an hour.', full: 'We’ve used today’s YouTube allowance. It starts again at 8am, UK time.',
  thin: 'There isn’t enough on this channel yet to tell a proper story. It needs at least one release with a few videos around it.',
  missing: 'That channel isn’t there any more.', broke: 'Something went wrong at our end. Try again in a minute.', early: 'Nothing new has gone up since the first deep dive. Try again once it has.', stale: 'It’s been a while, so we need to read the channel again.',
};
const get = async (path, opts) => { const r = await fetch(API + path, opts); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'broke'), { info: j }); return j; };
const ticks = (on, n = 60) => `<div class="ticks" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>`;
const fmt = n => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : n;

let brief, answers = {}, stepAt = 0;

/* ── Who ── */
function start(message = '') {
  document.body.style.cssText = ''; document.documentElement.style.cssText = ''; document.title = 'YouTube deep dive';
  app.className = 'mk front';
  app.innerHTML = `<div class="top"><span>YouTube deep dive</span></div>
    <div class="mid"><div class="pitch"><h1>Build a deep dive on any artist’s YouTube.</h1>
      <p class="does">We read the whole channel and check it against YouTube’s own advice. You get a deck that says what’s working, what’s missing and exactly what to do next.</p>
      <div class="ask"><form><input id="q" name="q" aria-label="Artist name, @ or YouTube link" placeholder="Artist, @ or link" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search"><button class="go" disabled>Start</button></form>${ticks(0)}<p class="msg" role="status">${esc(message)}</p></div></div>
      <div class="gets" aria-hidden="true"><div class="g1"><b>What’s working</b><span><i style="--v:42%"></i><i style="--v:88%"></i><i style="--v:30%"></i><i style="--v:58%"></i><i style="--v:100%"></i><i style="--v:22%"></i></span></div><div class="g2"><b>What’s missing</b><span><i></i><i class="no"></i><i></i><i class="no"></i></span></div><div class="g3"><b>What to do next</b><span><i>1</i><i>2</i><i>3</i></span></div></div></div>
    <ol class="steps"><li><b>1</b>Name the artist</li><li><b>2</b>Say what you need</li><li><b>3</b>Get the deck, in about a minute</li></ol>`;
  const q = app.querySelector('#q'), go = app.querySelector('.go'), msg = app.querySelector('.msg'), bars = [...app.querySelectorAll('.ticks i')];
  q.addEventListener('input', () => { go.disabled = !q.value.trim(); bars.forEach((b, i) => b.classList.toggle('on', i < q.value.length * 2)); });
  app.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault(); if (!q.value.trim()) return;
    go.disabled = true; msg.textContent = 'Looking…';
    try { const { found } = await get(`find?q=${encodeURIComponent(q.value.trim())}`); if (!found.length) throw new Error('none'); choose(found, q.value); }
    catch (err) { msg.textContent = say[err.message] ?? say.broke; go.disabled = false; }
  });
  if (matchMedia('(pointer:fine)').matches) q.focus({ preventScroll: true });
}
function choose(found, typed) {
  app.innerHTML = `<div class="top"><button data-back>← Back</button></div>
    <div class="mid"><h1>${found.length > 1 ? 'Which one?' : 'Is this them?'}</h1><div class="found">${found.map(f => `<button data-id="${esc(f.id)}">${f.avatar ? `<img src="${esc(f.avatar)}" alt="" referrerpolicy="no-referrer">` : '<span></span>'}<span><b>${esc(f.name)}</b><small>${esc(f.handle)} · ${fmt(f.subs)} subscribers · ${f.uploads} videos</small></span><em>That’s them</em></button>`).join('')}</div>
    <p class="help">Not here? Paste the link to their YouTube channel instead.</p></div><span></span>`;
  app.querySelector('[data-back]').onclick = () => { start(); const q = app.querySelector('#q'); q.value = typed; q.dispatchEvent(new Event('input')); };
  app.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => readIt(found.find(f => f.id === b.dataset.id)); });
}

/* ── Read ── */
async function readIt(f) {
  app.innerHTML = `<div class="top"><span class="who">${f.avatar ? `<img src="${esc(f.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}<span>${esc(f.name)}</span></span></div><div class="mid making"><h1>Going through everything.</h1>${ticks(0)}<p class="help">${f.uploads} videos, the comments, the descriptions. About ten seconds.</p></div><span></span>`;
  const bars = [...app.querySelectorAll('.ticks i')]; let n = 0;
  const run = setInterval(() => { if (n < bars.length * .92) bars[n++].classList.add('on'); }, 170);
  try {
    brief = await get(`read?id=${encodeURIComponent(f.id)}`);
    answers = {}; stepAt = 0; clearInterval(run); bars.forEach(b => b.classList.add('on'));
    ready();
    ask();
  } catch (err) { clearInterval(run); start(say[err.message] ?? say.broke); }
}
function ready() {
    brief.clips = Object.fromEntries(brief.wall.map(c => [c.id, { ...c, frame: brief.frames[c.id]?.[0] ?? 0, zoom: brief.frames[c.id]?.[1] }]));
    brief.looks.forEach(l => font(l.font));
    wear(brief.looks[0]);
}
/** One press on a finished deck, once the record's out. Same channel, same look, nothing to fill in. */
async function again(d, b) {
  const note = b.parentElement.querySelector('[role=status]'); b.disabled = true; note.textContent = 'Reading the channel again…';
  try {
    brief = await get(`read?id=${encodeURIComponent(d.channelId)}&fresh=1`);
    if (!brief.last || brief.last <= d.mark.at) { note.textContent = 'Nothing new has gone up since this one was made. Press it again once it has.'; b.disabled = false; return; }
    ready(); answers = { job: 'after', next: 'none', out: true, look: d.look.id }; wear(brief.looks.find(l => l.id === d.look.id) ?? brief.looks[0]); make(d.id);
  } catch (err) { note.textContent = say[err.message] ?? say.broke; b.disabled = false; }
}
/** From here the page belongs to the artist. */
function wear(l) {
  const css = `${dress(l).split(';')[0]};--bg:${l.bg};--ink:${l.ink};--acc:${l.accent};--dim:color-mix(in srgb,${l.ink} 74%,${l.bg});--line:color-mix(in srgb,${l.ink} 24%,${l.bg})`;
  document.body.style.cssText = css; document.documentElement.style.background = l.bg; document.querySelector('meta[name=theme-color]').content = l.bg;
}
const still = id => pic(id, brief.clips[id] ?? { hd: true, frame: brief.frames[id]?.[0] ?? 0, zoom: brief.frames[id]?.[1] }).match(/<img[^>]+>/)?.[0] ?? '';

/* ── Ask ── */
const steps = () => [...brief.questions.filter(q => (!q.for || q.for.includes(answers.job)) && (!q.album || answers.job !== undefined && ['plan', 'all'].includes(answers.job) && answers.next === 'album')), { key: 'look', ask: 'Pick a look.', help: 'All three come from their own videos. You can change it later.' }];
function frame(inner, at) {
  const all = steps(), w = brief.wall[(at * 2) % brief.wall.length];
  app.className = 'mk';
  app.innerHTML = `<div class="wall" aria-hidden="true">${still(w.id)}</div><div class="top"><button data-back>← Back</button><span class="who">${brief.avatar ? `<img src="${esc(brief.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}<span>${esc(brief.artist)}</span></span></div><div class="mid">${inner}</div>${ticks(Math.round((at + 1) / (all.length + 1) * 60))}`;
  requestAnimationFrame(() => app.querySelector('.wall img')?.classList.add('on'));
  app.querySelector('[data-back]').onclick = () => { if (!stepAt) start(); else { stepAt--; ask(); } };
  scrollTo(0, 0);
}
function ask() {
  const q = steps()[stepAt];
  if (!q) return make();
  if (q.key === 'look') return looks(q);
  const picked = new Set([].concat(answers[q.key] ?? []));
  // The first screen says what we've already spotted, so the questions feel like a conversation, not a form.
  const spotted = stepAt === 0 ? `<p class="help">${esc(brief.found.slice(1).join('. '))}.</p>` : '';
  frame(`<div><h1>${esc(q.ask)}</h1>${q.help ? `<p class="help">${esc(q.help)}</p>` : ''}${spotted}</div><div class="opts">${q.options.map(o => `<button data-v="${esc(o.value)}" aria-pressed="${picked.has(o.value)}"><span class="txt"><b>${esc(o.label)}</b>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span>${o.clip ? `<span class="pic">${still(o.clip)}</span>` : q.many ? '<span class="box"></span>' : ''}</button>`).join('')}</div>${q.many ? '<div class="end"><button class="go">Next</button></div>' : ''}`, stepAt);
  const next = () => { stepAt++; ask(); };
  app.querySelectorAll('.opts [data-v]').forEach(b => {
    b.onclick = () => {
      const v = b.dataset.v;
      if (!q.many) {
        answers[q.key] = v;
        if (q.key === 'job' && v === 'after') { answers = { job: v, next: 'none', out: true, look: brief.looks[0].id }; return make(); }
        if (q.key === 'job') answers = { job: v };
        if (q.key === 'next') { delete answers.nextName; delete answers.nextDate; }
        if (v === 'found') { answers.next = brief.coming.next; answers.nextName = brief.coming.name; if (brief.coming.date) answers.nextDate = brief.coming.date; return brief.coming.date ? next() : when(answers.next); }
        if (q.key === 'next' && v !== 'none') return when(v);
        delete answers.eraName;
        if (q.options.find(o => o.value === v)?.unnamed) return called();
        return next();
      }
      if (v === 'none') picked.clear(); else picked.delete('none');
      picked.has(v) ? picked.delete(v) : picked.add(v);
      app.querySelectorAll('.opts [data-v]').forEach(x => x.setAttribute('aria-pressed', picked.has(x.dataset.v)));
    };
  });
  const go = app.querySelector('.go'); if (go) go.onclick = () => { answers[q.key] = [...picked]; next(); };
}
/** We could see a record came out, but not what it's called. */
function called() {
  frame(`<div><h1>What’s that one called?</h1><p class="help">We can see it came out. The descriptions don’t say its name.</p></div><form class="more"><label>Title<input id="en" maxlength="60" autocomplete="off"></label><div class="end"><button class="go">Next</button></div></form>`, stepAt);
  app.querySelector('[data-back]').onclick = ask;
  app.querySelector('form').onsubmit = e => { e.preventDefault(); answers.eraName = app.querySelector('#en').value.trim(); stepAt++; ask(); };
}
function when(kind) {
  const word = { album: 'record', single: 'single', tour: 'tour' }[kind];
  frame(`<div><h1>Tell us about the ${word}.</h1><p class="help">With a date, the plan is built around it. Leave it blank if it isn’t set.</p></div><div class="more"><label>What’s it called?<input id="nn" maxlength="60" autocomplete="off" value="${esc(answers.nextName ?? '')}"></label><label>When?<input id="nd" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${esc(answers.nextDate ?? '')}"></label></div><div class="end"><button class="go">Next</button><button class="skip">Not sure yet</button></div>`, stepAt);
  const back = app.querySelector('[data-back]'); back.onclick = ask;
  app.querySelector('.go').onclick = () => { answers.nextName = app.querySelector('#nn').value.trim(); answers.nextDate = app.querySelector('#nd').value; stepAt++; ask(); };
  app.querySelector('.skip').onclick = () => { delete answers.nextName; delete answers.nextDate; stepAt++; ask(); };
}
function looks(q) {
  const strip = Array.from({ length: 365 }, (_, i) => (i % 29 === 0 || i % 47 === 3 ? 'l' : i % 11 === 0 ? 's' : ''));
  const era = brief.questions.find(x => x.key === 'era')?.options.find(o => o.value === answers.era)?.label;
  const s = l => ({ id: `m-${l.id}`, scene: 'cover', art: l.cover, say: { kicker: `${brief.artist} on YouTube`, head: `${brief.artist}\n${era ?? 'Deep dive'}` }, data: { strip, from: '2026-01-01', to: '2026-12-31', eras: [] } });
  frame(`<div><h1>${esc(q.ask)}</h1><p class="help">${esc(q.help)}</p></div><div class="looks">${brief.looks.map(l => `<button data-look="${esc(l.id)}"><span class="mini dd">${slideHtml(s(l), { clips: { [l.cover]: brief.clips[l.cover] ?? { hd: true, frame: brief.frames[l.cover]?.[0] ?? 0, zoom: brief.frames[l.cover]?.[1] } } }, l)}</span><b>${esc(l.name)}</b></button>`).join('')}</div>`, stepAt);
  const size = () => app.querySelectorAll('.mini').forEach(m => { const k = m.clientWidth / 1280; m.firstElementChild.style.transform = `scale(${k})`; m.firstElementChild.style.height = `${m.clientHeight / k}px`; });
  size(); addEventListener('resize', size);
  app.querySelectorAll('[data-look]').forEach(b => { b.onclick = () => { removeEventListener('resize', size); answers.look = b.dataset.look; wear(brief.looks.find(l => l.id === answers.look)); make(); }; });
}

/* ── Make ── */
async function make(before) {
  const look = brief.looks.find(l => l.id === answers.look) ?? brief.looks[0], stop = reel(app, brief, look);
  try {
    // Long enough to land one number, even when there's nothing to write.
    const [{ slug }] = await Promise.all([get('make', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: brief.id, answers, ...(before ? { before } : {}) }) }), new Promise(r => setTimeout(r, 4600))]);
    stop(); history.pushState({}, '', `/deep-dive/${slug}`); await open(slug);
  } catch (err) { stop(); if (err.message === 'stale') return readIt({ id: brief.id, name: brief.artist, avatar: brief.avatar, uploads: '' }); start(say[err.message] ?? say.broke); }
}

async function open(slug) {
  try { const d = await get(`deck?id=${encodeURIComponent(slug)}`); document.body.style.cssText = ''; app.className = ''; app.removeAttribute('aria-live'); showDeck(app, d, again); }
  catch { start('That deep dive isn’t here. Make a new one?'); history.replaceState({}, '', '/deep-dive'); }
}
addEventListener('popstate', () => location.reload());

const slug = location.pathname.match(/^\/deep-dive\/([a-z0-9]+-[0-9a-f]{10})\/?$/)?.[1];
slug ? open(slug) : start();
